import type { HeroesAccessInfo, HeroesApi, HeroesProof } from '@/api/heroesApi';
import { memoryKeyValue } from '@/data/keyValue';
import { err, ok } from '@/lib/result';
import type { HeroesData } from '@/state/heroes';

import { createFakeHeroesStore, fakeHeroesOffers, useFakeHeroes } from './fakeHeroesStore';
import { createHeroesFlow } from './heroesFlow';

const access = (change: Partial<HeroesAccessInfo> = {}): HeroesAccessInfo => ({
  status: 'active',
  plan: 'monthly',
  nextPlan: null,
  store: 'google',
  isTest: true,
  simulated: true,
  renews: true,
  paidUntil: '2030-02-01T00:00:00.000Z',
  graceUntil: null,
  accessUntil: '2030-02-01T00:00:00.000Z',
  offlineUntil: '2030-01-08T00:00:00.000Z',
  verifiedAt: '2030-01-01T00:00:00.000Z',
  mine: false,
  ...change,
});

function setup(account: string | null = null) {
  const calls: { fn: string; proof?: HeroesProof }[] = [];
  type Answer = Awaited<ReturnType<HeroesApi['verify']>>;
  const answer: { value: Answer; queue: Answer[] } = { value: ok(access()), queue: [] };
  const next = () => Promise.resolve(answer.queue.shift() ?? answer.value);
  const api: HeroesApi = {
    verify: (proof) => (calls.push({ fn: 'verify', proof }), next()),
    claim: (proof) => (calls.push({ fn: 'claim', proof }), next()),
    access: (proof) => (calls.push({ fn: 'access', ...(proof && { proof }) }), next()),
    pack: () => Promise.resolve(err('locked' as const)),
  };
  const store = createFakeHeroesStore(memoryKeyValue(), 'google');
  let state: HeroesData = { access: null, owner: null };
  let who = account;
  const flow = createHeroesFlow({
    api,
    source: () => store,
    account: () => who,
    state: { get: () => state, set: (a, owner) => (state = { access: a, owner }) },
  });
  store.start(flow.handleProof, flow.handleStoreError);
  return {
    flow,
    store,
    calls,
    answer,
    state: () => state,
    signIn: (id: string | null) => (who = id),
  };
}

const monthly = fakeHeroesOffers()[0]!;

beforeEach(() => useFakeHeroes.setState({ outcome: 'success', offers: 'ready', delayMs: 0 }));

it('D108: a guest buys; the server verifies the store proof and nothing is claimed', async () => {
  const t = setup();
  expect(await t.flow.buy(monthly)).toBe('active');
  expect(t.calls.map((c) => c.fn)).toEqual(['verify']);
  expect(t.calls[0]?.proof).toMatchObject({ store: 'simulated', plan: 'monthly' });
  expect(t.state()).toMatchObject({ owner: null, access: { status: 'active' } });
});

it('D108: a signed-in account buys through verify-heroes, which claims it on the server', async () => {
  const t = setup('user-1');
  t.answer.value = ok(access({ mine: true }));
  expect(await t.flow.buy(monthly)).toBe('active');
  expect(t.calls.map((c) => c.fn)).toEqual(['verify']);
  expect(t.calls[0]?.proof).toMatchObject({ plan: 'monthly' });
  expect(t.state().owner).toBe('user-1');
});

it('D108: cancelling or failing in the store gives nothing', async () => {
  const t = setup();
  useFakeHeroes.setState({ outcome: 'cancelled' });
  expect(await t.flow.buy(monthly)).toBe('cancelled');
  useFakeHeroes.setState({ outcome: 'pending' });
  expect(await t.flow.buy(monthly)).toBe('pending');
  useFakeHeroes.setState({ outcome: 'offline' });
  expect(await t.flow.buy(monthly)).toBe('offline');
  expect(t.calls).toEqual([]);
  expect(t.state().access).toBeNull();
});

it('D108: a purchase claimed by an account is refused to a guest', async () => {
  const t = setup();
  t.answer.value = err('claimed');
  expect(await t.flow.buy(monthly)).toBe('claimed');
  expect(t.state().access).toBeNull();
});

it('D108: at sign-in the store purchase on this phone is claimed', async () => {
  const t = setup();
  await t.flow.buy(monthly);
  t.signIn('user-2');
  t.calls.length = 0;
  // The account has nothing yet; the phone's store purchase is claimed.
  t.answer.queue.push(ok(null), ok(access({ mine: true })));
  expect(await t.flow.refresh()).toBe('ok');
  expect(t.calls.map((c) => c.fn)).toEqual(['access', 'claim']);
  expect(t.state()).toMatchObject({ owner: 'user-2', access: { mine: true } });
});

it('D108: signing out forgets the account access on this phone', async () => {
  const t = setup('user-3');
  t.answer.value = ok(access({ mine: true }));
  await t.flow.refresh();
  expect(t.state().owner).toBe('user-3');
  t.signIn(null);
  t.answer.value = ok(null);
  await t.flow.refresh();
  expect(t.state()).toEqual({ access: null, owner: null });
});

it('D108: restore checks every store purchase; none found says so', async () => {
  const t = setup();
  expect(await t.flow.restore()).toBe('nothing');
  await t.flow.buy(monthly);
  expect(await t.flow.restore()).toBe('restored');
  t.answer.value = err('other_account');
  expect(await t.flow.restore()).toBe('other_account');
  await t.store.forget();
  expect(await t.flow.restore()).toBe('nothing');
});

it('D106: simulated store events reach the server only with the simulated store', async () => {
  const t = setup();
  await t.flow.buy(monthly);
  t.answer.value = ok(access({ status: 'refunded', accessUntil: null, offlineUntil: null }));
  expect(await t.flow.simulate('refund')).toBe('ended');
  expect(t.calls.at(-1)?.proof).toMatchObject({ store: 'simulated', action: 'refund' });
  expect(t.state().access?.status).toBe('refunded');
});

it('D108: a slow server or store never wipes a guest\'s saved access', async () => {
  const t = setup();
  await t.flow.buy(monthly);
  expect(t.state().access?.status).toBe('active');
  for (const e of ['offline', 'failed'] as const) {
    t.answer.value = err(e as 'offline');
    await t.flow.refresh();
    expect(t.state().access?.status).toBe('active');
  }
  // A real answer replaces it: the purchase ended.
  t.answer.value = ok(access({ status: 'expired', accessUntil: null, offlineUntil: null }));
  await t.flow.refresh();
  expect(t.state().access?.status).toBe('expired');
});
