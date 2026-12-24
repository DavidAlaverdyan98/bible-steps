-- D92, Step 3: who can see the supporter badge (R26, R35, D24, D92).
-- * profiles.show_supporter_badge: "Show my badge to others", off by default, saved only by the
--   update-profile Edge Function (no client write policy exists on profiles).
-- * public.shows_supporter_badge(user): true only while the person is an active supporter AND the
--   setting is on. Others get this one boolean and nothing else: never the amount, plan, dates
--   or purchases, and no hint that a badge is hidden. Not callable by clients.
-- * get_friends() gains a last column, supporter. Older apps ignore it; newer apps treat a
--   missing column as false.
-- * get_support_status() gains badge_visible: the caller's own setting.

alter table public.profiles
  add column show_supporter_badge boolean not null default false;

-- The same rule as get_support_status() for "counts as support now": a monthly plan that is
-- active, cancelled or in its grace period, not past paid_until, not replaced by a newer plan,
-- and real (test purchases count only where admin.support_settings allows them).
create function public.is_active_supporter(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.support_purchases p
     where p.user_id = p_user
       and p.kind = 'monthly'
       and p.status in ('active', 'cancelled', 'grace_period')
       and p.paid_until > now()
       and (not p.is_test or public.support_counts_test_purchases())
       and not exists (select 1 from public.support_purchases n where n.replaces_id = p.id)
  );
$$;

create function public.shows_supporter_badge(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select pr.show_supporter_badge from public.profiles pr where pr.user_id = p_user),
    false
  ) and public.is_active_supporter(p_user);
$$;

revoke all on function public.is_active_supporter(uuid) from public, anon, authenticated;
revoke all on function public.shows_supporter_badge(uuid) from public, anon, authenticated;
grant execute on function public.is_active_supporter(uuid) to service_role;
grant execute on function public.shows_supporter_badge(uuid) to service_role;

-- ---------------------------------------------------------------------------------------------
-- get_friends(): unchanged but for the last column (a return type can only change by drop and
-- create; the grants are given again below).
drop function public.get_friends();

-- ---------------------------------------------------------------------------------------------
-- get_friends(): returns ONLY the R35 fields (and, D92, whether the badge shows) for accepted friends of auth.uid(), hiding anyone
-- blocked in either direction (R35, R36, D71, D75).
-- current_streak reads the D4 cache in public.streaks and decays stale caches to 0 when the
-- friend has missed an unprotected day in their saved time zone (no grace days, D71; travel
-- protection respected per D3/D50).
create function public.get_friends()
returns table (
  friend_id uuid,
  username text,
  avatar_id text,
  current_streak integer,
  active_course_ids text[],
  supporter boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_rec record;
  v_today date;
begin
  if v_uid is null then
    return;
  end if;

  for v_rec in
    with accepted as (
      select f.user_b as fid
        from public.friendships f
       where f.user_a = v_uid
         and f.status = 'accepted'
      union all
      select f.user_a as fid
        from public.friendships f
       where f.user_b = v_uid
         and f.status = 'accepted'
    ),
    visible as (
      select a.fid
        from accepted a
       where not exists (
         select 1
           from public.blocks_reports br
          where br.kind = 'block'
            and (
              (br.reporter_id = v_uid and br.target_id = a.fid)
              or (br.reporter_id = a.fid and br.target_id = v_uid)
            )
       )
    )
    select
      p.user_id as fid,
      p.username::text as uname,
      p.avatar_id as aid,
      p.time_zone as tz,
      s.current as cached_streak,
      s.last_goal_date as last_streak_date,
      coalesce(
        (
          select array_agg(e.course_id order by e.added_at, e.course_id)
            from public.course_enrollment e
           where e.user_id = p.user_id
             and e.active = true
        ),
        '{}'::text[]
      ) as courses
    from visible v
    join public.profiles p on p.user_id = v.fid
    left join public.streaks s on s.user_id = p.user_id
    order by lower(p.username::text) nulls last, p.user_id
  loop
    -- Guard AT TIME ZONE so an empty or Postgres-unrecognised IANA zone on one friend's profile
    -- falls back to UTC rather than failing get_friends() for all of their friends.
    if v_rec.tz is null or v_rec.tz = '' then
      v_today := (now() at time zone 'UTC')::date;
    else
      begin
        v_today := (now() at time zone v_rec.tz)::date;
      exception
        when invalid_parameter_value then
          v_today := (now() at time zone 'UTC')::date;
      end;
    end if;

    friend_id := v_rec.fid;
    username := v_rec.uname;
    avatar_id := v_rec.aid;
    active_course_ids := v_rec.courses;
    -- D92: only an active supporter who turned the badge on; false says nothing more.
    supporter := public.shows_supporter_badge(v_rec.fid);

    -- Conservative D50 cache-decay check: treats any protected zero-session day in [T-7, T-2] as
    -- consuming the 7-day cooldown (if that day happened while streak was 0, this conservatively
    -- shows 0 for up to 1 day until the friend's next sync replays the full streak).
    if v_rec.cached_streak is null or v_rec.cached_streak = 0 or v_rec.last_streak_date is null then
      current_streak := 0;
    elsif v_rec.last_streak_date >= (v_today - 1) then
      current_streak := v_rec.cached_streak;
    elsif v_rec.last_streak_date = (v_today - 2)
      and exists (
        select 1
          from public.daily_activity da
         where da.user_id = v_rec.fid
           and da.local_date = (v_today - 1)
           and da.protected
      )
      and not exists (
        select 1
          from public.daily_activity da2
         where da2.user_id = v_rec.fid
           and da2.local_date between (v_today - 7) and (v_today - 2)
           and da2.protected
           and da2.sessions = 0
      ) then
      current_streak := v_rec.cached_streak;
    else
      current_streak := 0;
    end if;

    return next;
  end loop;
end;
$$;

revoke all on function public.get_friends() from public, anon, authenticated;
grant execute on function public.get_friends() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- get_support_status(): the caller's own setting is added as badge_visible.
drop function public.get_support_status();
create function public.get_support_status()
returns table (
  is_supporter boolean,
  store text,
  plan_id text,
  is_cancelled boolean,
  paid_until timestamptz,
  lamps text[],
  badge_visible boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select auth.uid() as uid, public.support_counts_test_purchases() as tests_count
  ),
  current_plan as (
    select p.store, p.plan_id, p.status, p.paid_until
      from public.support_purchases p, me
     where me.uid is not null
       and p.user_id = me.uid
       and p.kind = 'monthly'
       and p.status in ('active', 'cancelled', 'grace_period')
       and p.paid_until > now()
       and (not p.is_test or me.tests_count)
       and not exists (select 1 from public.support_purchases n where n.replaces_id = p.id)
     order by p.paid_until desc, p.id desc
     limit 1
  ),
  collected as (
    select coalesce(array_agg(l.lamp_id order by l.period_start, l.id), '{}') as lamps
      from public.support_lamps l
      join public.support_purchases p on p.id = l.purchase_id
      cross join me
     where me.uid is not null
       and l.user_id = me.uid
       and l.lamp_id is not null
       and (not p.is_test or me.tests_count)
  )
  select
    c.store is not null,
    c.store,
    c.plan_id,
    coalesce(c.status = 'cancelled', false),
    c.paid_until,
    collected.lamps,
    coalesce((select pr.show_supporter_badge from public.profiles pr, me
               where pr.user_id = me.uid), false)
  from collected
  left join current_plan c on true;
$$;

revoke all on function public.get_support_status() from public, anon, authenticated;
grant execute on function public.get_support_status() to authenticated;
