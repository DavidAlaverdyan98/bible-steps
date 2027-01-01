# Bible Heroes setup: server, private packs and test payments

How David sets up Bible Heroes subscriptions (D108) on the local stack, the dev project and
production. Store products and consoles: `docs/plans/bible-heroes-subscription.md` ("David's store
checklist") and `docs/runbooks/support-setup.md` (same store accounts and notice endpoints).
Privacy: `docs/privacy.md`. David runs every command below that reaches a cloud project.

## 1. What runs where

| Piece | What it does |
|---|---|
| `verify-heroes` | A purchase, "Restore purchases" or a test event: asks the store, saves the purchase, links it to a signed-in account that accepted the terms |
| `claim-heroes` | After sign-in: links this phone's store purchases to the account (asks the store again) |
| `heroes-access` | Is access open now? An account, or a guest's store proof; a store check from the last hour is reused |
| `heroes-pack` | A five-minute link to one hero's paid pack in one language, only with access |
| `reconcile-subscriptions` | Every hour (a scheduler calls it): old records, rate-limit rows and purchases due a store check |
| `heroes-premium` bucket | Private Storage bucket with the paid packs; no client policies, only the server key reads it |

The app never holds a secret. Store proofs are read from the store each time, never saved.

## 2. Secrets (names only)

Set with `npx supabase secrets set NAME=…` typed in your own terminal, never pasted into chat.

| Name | Where | What it is |
|---|---|---|
| `HEROES_RATE_LIMIT_SALT` | dev and production | A long random value (at least 16 characters; for example the output of `openssl rand -hex 32`). Only salted hashes of IP addresses and proofs are stored, kept 24 hours. Without it the Heroes functions answer "not configured". The local stack uses a fixed development salt |
| `HEROES_TEST_PAYMENTS` | **dev project only**, value `on` | Lets preview builds buy with test payments (D106). **Never set it on production.** The local stack always allows them |
| `BILLING_RECONCILE_SECRET` | dev and production | Already set for Support (D92): the scheduler sends it in the `x-billing-secret` header |

The store secrets (Google service account, Apple keys) are the Support ones
(`support-setup.md`, section 5).

## 3. Database (the new migration)

`supabase/migrations/20270102120000_heroes_rate_limits.sql` adds the private rate-limit table.
Local stack: `npx supabase migration up --local`. Cloud (dev first, then production), after
`npx supabase link --project-ref <ref>`:

```
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

## 4. The private bucket

- **Local:** declared in `supabase/config.jsonc`. Create it with `npx supabase seed buckets --local`.
- **Cloud:** Dashboard → Storage → New bucket: name `heroes-premium`, **Public off**, file size
  limit 5 MB, allowed type `application/json`. Add no policies.

Then build and upload the packs (public free lessons and private paid ones, manifests last):

```
npm run packs:upload -- --target local
npm run packs:upload -- --target dev
npm run packs:upload -- --target prod
```

`packs:upload` refuses to run if `heroes-premium` is missing or public.

## 5. Functions (David deploys)

```
npx supabase functions deploy verify-heroes --no-verify-jwt
npx supabase functions deploy claim-heroes --no-verify-jwt
npx supabase functions deploy heroes-access --no-verify-jwt
npx supabase functions deploy heroes-pack --no-verify-jwt
npx supabase functions deploy reconcile-subscriptions --no-verify-jwt
npx supabase functions deploy sync
```

`--no-verify-jwt` because guests call them too; each function checks the session or the store
proof itself.

## 6. The hourly scheduler

A trusted scheduler (for example a Supabase Cron job using `pg_net`, or any cron service) sends
`POST https://<project>.supabase.co/functions/v1/reconcile-subscriptions` every hour with the
header `x-billing-secret: <BILLING_RECONCILE_SECRET>`. Store notifications stay the main way
purchases change; the hourly call catches what they missed. No migration creates the schedule.

## 7. Test payments (development and preview only, D106)

- Development builds on the local stack and preview builds on the dev project use the simulated
  store: purchases start with `sim-`, are saved as test, and the plans screen says "Test
  payment, no money is taken". Its "Test payments" box acts like a store: cancel, resume, failed
  payment (grace), on hold, end now, refund, change plan, and forget this phone's purchase.
- Store-test and production builds never bundle the simulated store; production servers refuse
  `sim-` purchases. Sandbox and license-test purchases through the real stores are accepted in
  production, marked test.

## 8. Account deletion warning (app and website)

The app's Delete account sheet warns when a Bible Heroes plan will renew and links to the store.
The website's deletion page (built later, on another branch) shows the same text:

- **en:** Deleting your account doesn’t cancel Bible Heroes or Support: each keeps renewing in
  Google Play or the App Store until you cancel it there. Manage your subscriptions in the store
  where you bought them. You can still delete your account.
- **hy:** Հաշիվը ջնջելը չի չեղարկում «Աստվածաշնչի հերոսներ» բաժանորդագրությունը կամ
  աջակցությունը․ դրանք կշարունակեն երկարաձգվել Google Play-ում կամ App Store-ում, մինչև այնտեղ
  չեղարկեք։ Կառավարեք ձեր բաժանորդագրությունները այն խանութում, որտեղից գնել եք։ Դուք, միևնույն
  է, կարող եք ջնջել ձեր հաշիվը։
- **ru:** Удаление аккаунта не отменяет подписку «Герои Библии» и поддержку: они будут
  продлеваться в Google Play или App Store, пока вы не отмените их там. Управляйте подписками в
  магазине, где вы их оформили. Удалить аккаунт при этом всё равно можно.

Links for the website: Google Play `https://play.google.com/store/account/subscriptions`, Apple
`https://apps.apple.com/account/subscriptions`.
