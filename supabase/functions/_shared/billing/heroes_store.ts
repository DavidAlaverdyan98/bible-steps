import type { TransactionSql } from '../deps.ts';
import {
  heroesAccessUntil,
  heroesBillingPlans,
  heroesStatus,
  heroesWindow,
  type HeroesPlan,
  type HeroesPurchase,
} from '../domain/heroesBilling.ts';
import type { PurchaseStatus } from '../domain/supportPurchase.ts';

type Saved = {
  id: string;
  user_id: string | null;
  status: PurchaseStatus;
  checked_at: Date;
  replaced_by: string | null;
  last_order_id: string | null;
  plan: HeroesPlan | null;
  paid_until: Date | null;
};
type Window = { order_id: string; ends_at: Date; stopped_at: Date | null };

/** Serialize the two ends of a Play change even if the predecessor has not arrived yet. */
async function lockChain(tx: TransactionSql, p: HeroesPurchase) {
  const ids = [p.storePurchaseId];
  if (p.replacesStorePurchaseId) ids.push(p.replacesStorePurchaseId);
  for (const id of ids.sort()) {
    await tx`select pg_advisory_xact_lock(hashtextextended(${'heroes:' + p.store + ':' + id}, 0))`;
  }
  const rows = await tx<(Saved & { purchase_id: string })[]>`
    select id, user_id, status, checked_at, replaced_by, purchase_id, last_order_id, plan, paid_until
    from admin.heroes_subscriptions
    where store=${p.store} and is_test=${p.isTest} and purchase_id=any(${ids}::text[])
    order by id for update`;
  return {
    current: rows.find((s) => s.purchase_id === p.storePurchaseId),
    prior: rows.find((s) => s.purchase_id === p.replacesStorePurchaseId),
  };
}

async function closeWindows(tx: TransactionSql, id: string, at: string, order: string | null = null) {
  await tx`update admin.heroes_subscription_periods set stopped_at=${at}
    where subscription_id=${id} and least(ends_at,stopped_at) >= ${at}
      and (${order}::text is null or order_id=${order})`;
}

/** D108: persist only store-verified facts. No notice can claim a purchase for an account.
 * Returns whether confirmation can proceed after commit. */
export async function saveHeroes(
  tx: TransactionSql,
  purchase: HeroesPurchase,
  checked: string,
  eventId?: string,
): Promise<boolean> {
  const { current, prior } = await lockChain(tx, purchase);
  if (current?.replaced_by) {
    // C arrived before B. Join A to B without reviving B or losing A's owner.
    if (purchase.replacesStorePurchaseId && (!prior?.replaced_by || prior.replaced_by === current.id)) {
      await replace(tx, purchase, current.id, current.user_id, checked);
      if (prior?.user_id) await inheritOwner(tx, current.id, prior.user_id);
    }
    await tx`update admin.heroes_subscriptions set next_check_at=null where id=${current.id}`;
    return false;
  }
  if (current && current.checked_at.getTime() > Date.parse(checked)) return false;
  const [last] = current
    ? await tx<Window[]>`
    select order_id, ends_at, stopped_at from admin.heroes_subscription_periods
    where subscription_id=${current.id} order by starts_at desc limit 1`
    : [];
  const status = heroesStatus(
    current?.status ?? null,
    purchase.status,
    !purchase.orderId || !current?.last_order_id || current.last_order_id === purchase.orderId,
    purchase.store,
  );
  const p = { ...purchase, status };
  const until = heroesAccessUntil(p, checked);
  // A pending replacement must leave the existing plan usable.
  const replacing = !!until && !!p.replacesStorePurchaseId;
  if (replacing && prior?.replaced_by && prior.replaced_by !== current?.id) return false;
  if (prior?.user_id && current?.user_id && prior.user_id !== current.user_id) return false;
  const owner = current?.user_id ?? (replacing ? prior?.user_id : null) ?? null;
  const old = prior?.paid_until ? prior : current;
  const plans = heroesBillingPlans(
    p.store,
    p.planId,
    p.paidUntil,
    old?.plan && old.paid_until ? { plan: old.plan, paidUntil: old.paid_until.toISOString() } : null,
    checked,
    p.renewalPlan,
  );

  const [saved] = await tx<{ id: string }[]>`
    insert into admin.heroes_subscriptions
      (store,is_test,purchase_id,user_id,plan,next_plan,status,renews,paid_until,grace_until,checked_at,last_order_id,next_check_at)
    values (${p.store},${p.isTest},${p.storePurchaseId},${owner},${plans.plan},${p.renews ? plans.next : null},${status},
      ${p.renews},${p.paidUntil},${p.graceUntil},${checked},${p.orderId},
      case when ${p.store === 'apple' && status === 'refunded'} and ${p.paidUntil}::timestamptz > ${checked}
             then ${checked}::timestamptz + interval '6 hours'
           when ${status} in ('expired','refunded') then null
           when ${p.needsAcknowledge} then ${checked}::timestamptz + interval '5 minutes'
           when ${until}::timestamptz is null then ${checked}::timestamptz + interval '6 hours'
           else least(${checked}::timestamptz + interval '6 hours',
             greatest(${checked}::timestamptz + interval '5 minutes',${until}::timestamptz)) end)
    on conflict (store,is_test,purchase_id) do update set
      user_id=coalesce(heroes_subscriptions.user_id,excluded.user_id),
      last_order_id=coalesce(excluded.last_order_id,heroes_subscriptions.last_order_id),
      plan=excluded.plan, next_plan=excluded.next_plan, status=excluded.status, renews=excluded.renews,
      paid_until=excluded.paid_until, grace_until=excluded.grace_until,
      checked_at=excluded.checked_at, next_check_at=excluded.next_check_at
    returning id`;
  if (!saved) throw new Error('heroes_save_failed');
  if (eventId) {
    await tx`insert into admin.billing_events (subscription_id,event_id) values (${saved.id},${eventId})
      on conflict do nothing`;
  }
  if (replacing) await replace(tx, p, saved.id, owner, checked);
  if (!until) {
    if (status === 'refunded' && p.revokedAt && p.orderId)
      await closeWindows(tx, saved.id, p.revokedAt, p.orderId);
    await closeWindows(tx, saved.id, checked);
    return false;
  }
  if (!p.period || !p.orderId) throw new Error('heroes_period_missing');
  const previous = last
    ? {
        end: (last.stopped_at ?? last.ends_at).toISOString(),
        stopped: !!last.stopped_at && last.stopped_at.getTime() <= Date.parse(checked),
      }
    : current
      ? { end: checked, stopped: true }
      : null;
  if (last && last.ends_at.getTime() > Date.parse(until)) await closeWindows(tx, saved.id, until);
  const window = heroesWindow(p, p.period.start, previous, checked, p.period.exact);
  if (window) {
    await tx`insert into admin.heroes_subscription_periods (subscription_id,order_id,starts_at,ends_at)
      values (${saved.id},${p.orderId},${window.start},${window.end})
      on conflict (subscription_id,starts_at) do update set
        order_id=excluded.order_id, ends_at=excluded.ends_at, stopped_at=null`;
  }
  return true;
}

async function inheritOwner(tx: TransactionSql, id: string, owner: string) {
  const rows = await tx<{ user_id: string }[]>`
    with recursive successors(id,replaced_by) as (
      select id,replaced_by from admin.heroes_subscriptions where id=${id}
      union
      select s.id,s.replaced_by from admin.heroes_subscriptions s
      join successors prior on s.id=prior.replaced_by
    )
    update admin.heroes_subscriptions set user_id=coalesce(user_id,${owner})
    where id in (select id from successors) returning user_id`;
  if (rows.some((row) => row.user_id !== owner)) throw new Error('heroes_owner_conflict');
}

async function replace(
  tx: TransactionSql,
  p: HeroesPurchase,
  id: string,
  owner: string | null,
  checked: string,
) {
  const [old] = await tx<{ id: string }[]>`
    insert into admin.heroes_subscriptions
      (store,is_test,purchase_id,user_id,status,renews,checked_at,replaced_by,next_check_at)
    values ('google',${p.isTest},${p.replacesStorePurchaseId},${owner},'replaced',false,${checked},${id},${checked})
    on conflict (store,is_test,purchase_id) do update set
      status='replaced', replaced_by=excluded.replaced_by, renews=false, next_plan=null,
      next_check_at=case when heroes_subscriptions.status='pending' then excluded.checked_at
        when heroes_subscriptions.status='replaced' then heroes_subscriptions.next_check_at end
    returning id`;
  if (old) await closeWindows(tx, old.id, checked);
}
