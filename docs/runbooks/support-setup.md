# Support setup: Google Play and the App Store

How David sets up optional support (D92) in both stores, step by step. Rules: R26, R28, R29.
Decisions: D24, D90, D92. Privacy: `docs/privacy.md`.

Checked against the official Google and Apple pages on **Dec 22, 2026**. Store consoles change
their menus often: if a menu name below doesn't match, follow the linked page, then fix this file.

Each store has its own switch, **off by default**: the app shows a store's support screen only when
its switch is on, and the server answers "not available" for a store whose secrets are missing.
Google can be built and tested now; Apple waits for the paid Apple Developer account.

## Contents

1. The in-app purchase library (recommendation)
2. What we sell (product IDs and prices)
3. Google Play, step by step
4. App Store, step by step
5. Secrets and where they go
6. What each store requires on the purchase screen
7. How the server confirms purchases (both stores)

---

## 1. The in-app purchase library

All three candidates need a development build (none runs in Expo Go) and add native code, so
installing one needs David's OK and a new app version (D90).

| | **expo-iap** (recommended) | react-native-iap | react-native-purchases (RevenueCat) |
|---|---|---|---|
| Latest | 6.8.0, Dec 19, 2026 | 17.7.0, Dec 19, 2026 | 12.5.0, Dec 22, 2026 |
| Expo SDK 58 | yes, config plugin `expo-iap` | **no**: Expo support ended in v15, bare React Native only | yes |
| Google Play Billing | 9.1.0 (Google's PBL 8 deadline is Aug 31, 2027) | 9.1.0+ | not stated on the pages read |
| iOS | StoreKit 2 (iOS 16.4+ on SDK 58) | StoreKit 2 | StoreKit (version not stated) |
| Gives our server the raw proof | yes: Android `purchaseToken`, iOS signed transaction (JWS) and `transactionId` | yes | no: purchases are verified by RevenueCat's servers |
| Ties a purchase to our user | `obfuscatedAccountId` (Google), `appAccountToken` (Apple, must be a UUID) | same | its own app user ID |
| Base plans, consumables, restore | yes (`subscriptionOffers` picks the base plan; `finishTransaction({ isConsumable: true })`; `getAvailablePurchases`) | same API | yes |

**Recommendation: expo-iap.** It is the Expo flavour of the OpenIAP project (the old `hyochan/*`
repositories were archived on Nov 16, 2026 and moved to `hyodotdev/openiap`), it uses a current Play
Billing Library and StoreKit 2, and it hands the raw purchase proof to the app so our own Edge
Functions check it with Google and Apple. That keeps R29 and D24 true: the server is the authority.
RevenueCat would make a third company the authority over support status and a new processor of
personal data (a privacy change under R26), for something our server can do itself.
react-native-iap no longer supports Expo.

Install (only after David's OK; it bumps `version` in `app.json`, D90):
`npx expo install expo-iap`, then add `"expo-iap"` to `plugins` in `app.json` and make new
development builds.

Sources:
[expo-iap](https://github.com/hyodotdev/openiap/tree/main/libraries/expo-iap) ·
[OpenIAP Expo setup](https://openiap.dev/docs/setup/expo) ·
[OpenIAP releases](https://www.openiap.dev/docs/updates/releases) ·
[OpenIAP purchase request props](https://www.openiap.dev/docs/types/request-purchase-props) ·
[OpenIAP validation](https://www.openiap.dev/docs/features/validation) ·
[OpenIAP restore](https://www.openiap.dev/docs/apis/restore-purchases) ·
[react-native-iap setup](https://www.openiap.dev/docs/setup/react-native) ·
[archived hyochan/expo-iap](https://github.com/hyochan/expo-iap) ·
[Expo in-app purchases guide](https://docs.expo.dev/guides/in-app-purchases/) ·
[RevenueCat Expo install](https://www.revenuecat.com/docs/getting-started/installation/expo) ·
[Play Billing deprecation FAQ](https://developer.android.com/google/play/billing/deprecation-faq)

---

## 2. What we sell

The same IDs in both stores, so the server has one list. Every monthly plan gives exactly the same
thing (badge and one lamp per paid month, D92); one-time gifts give only a thank-you.

| What | Google Play | App Store | Price (USD) |
|---|---|---|---|
| Monthly | subscription `supporter`, base plans `monthly-1`, `monthly-3`, `monthly-5`, `monthly-10`, `monthly-50`, `monthly-100`, `monthly-300`, `monthly-500` | group "Supporter", subscriptions `supporter.monthly.1` … `supporter.monthly.500` | 1, 3, 5, 10, 50, 100, 300, 500 a month |
| Once | one-time products `gift_10`, `gift_30`, `gift_50`, `gift_100`, `gift_500`, `gift_999_99` | consumables with the same IDs | 10, 30, 50, 100, 500, 999.99 |

ID rules: Google subscription and one-time product IDs start with a lowercase letter or digit; one-time
product IDs may use letters, digits, `_` and `.`; base plan IDs use lowercase letters, digits and
`-`. IDs can never be reused, even after deleting a product.

### Checking that each store accepts these prices

Neither store's help pages list every allowed price, so check in the console **before** you
announce prices, and write the result in the table below.

- **Google Play.** The per-country price ranges are in the table linked from
  [Supported locations](https://support.google.com/googleplay/android-developer/answer/10532353)
  (it only renders in a browser). Since May 2024 the default top price is **US$999.99** for apps,
  one-time products and subscriptions
  ([Android Authority](https://www.androidauthority.com/google-play-store-1000-price-limit-3445833),
  [PhoneArena](https://www.phonearena.com/news/google-raises-the-maximum-price-for-an-app-store-app_id158675));
  higher limits need US$1 million in Play earnings
  ([Increased price limit](https://support.google.com/googleplay/android-developer/answer/16247119)).
  So $500 a month and $999.99 once should fit. **How to check:** type each price into the base plan
  or product; the console refuses a price outside the range and shows the limit. Then open
  "Update prices" and look at the converted local prices: in a country where $500 or $999.99
  converts above the local maximum (Google names **South Korea** as capped lower), set that country
  to its maximum or leave the product unavailable there.
- **App Store.** Apple offers 800 price points per currency by default, from $0.29, and 100 higher
  ones on request up to $10,000
  ([Set a price for an In-App Purchase](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/set-a-price-for-an-in-app-purchase),
  [Subscription pricing](https://developer.apple.com/help/app-store-connect/manage-subscriptions/manage-pricing-for-auto-renewable-subscriptions)).
  Apple's pages don't list the points themselves. **How to check:** open the price menu of each
  product and look for the exact US price. If it isn't there, choose the closest point **at or
  below** it (people should never pay more than the price we announced) and write it here.

| Price | Google Play | App Store | If not accepted, use |
|---|---|---|---|
| $1 / month | to check | to check | $0.99 |
| $3 / month | to check | to check | $2.99 |
| $5 / month | to check | to check | $4.99 |
| $10 / month | to check | to check | $9.99 |
| $50 / month | to check | to check | $49.99 |
| $100 / month | to check | to check | $99.99 |
| $300 / month | to check | to check | $299.99 |
| $500 / month | to check | to check | $499.99 |
| $10 once | to check | to check | $9.99 |
| $30 once | to check | to check | $29.99 |
| $50 once | to check | to check | $49.99 |
| $100 once | to check | to check | $99.99 |
| $500 once | to check | to check | $499.99 |
| $999.99 once | to check (default maximum) | to check | the highest point offered |

The fallbacks are only a starting guess: confirm the one you pick appears in the console. The app
shows the store's own localized price, never a price typed into our code.

---

## 3. Google Play, step by step

You need: the Play developer account (exists), a Google Cloud project (the Firebase project already
used for push, D79, works), and an app build with a billing library already uploaded to a testing
track: Play Console lets you create products only after a build that uses Play Billing exists
([Getting ready](https://developer.android.com/google/play/billing/getting-ready)).

### 3.1 Payments profile (merchant account)

1. Play Console → **Setup → Payments profile** → **Create payments profile**
   ([Create a payments profile](https://support.google.com/paymentscenter/answer/7161426)).
2. Enter the legal name and a street address (no PO box), a primary contact, and public business
   info: website, product category, customer-support email, and the name shown on card statements.
   The business country **can't be changed later**; the bank account must be in the same country.
3. Link it to the developer account if Play Console asks
   ([Getting ready](https://developer.android.com/google/play/billing/getting-ready)).

### 3.2 Upload a build that contains billing

After expo-iap is installed (section 1), build the store-test profile and upload it to **Internal
testing** (D102):
`npx eas-cli@latest build -p android --profile store-test`, then
`npx eas-cli@latest submit -p android --profile store-test --latest`. The preview profile makes an
`.apk`, which Play doesn't accept. Products can be created only after this. Never promote a
store-test release to another track: only `production` builds go to everyone.

### 3.3 The subscription "supporter" with 8 base plans

1. **Monetize with Play → Products → Subscriptions → Create subscription**
   ([Create subscriptions](https://support.google.com/googleplay/android-developer/answer/140504)).
   Product ID `supporter`, name "Supporter" (up to 55 characters).
2. **Add base plan**: ID `monthly-1`, type **Auto-renewing**, billing period **Monthly**, price
   $1 (Google fills in other countries; check them with **Update prices**).
3. Grace period and account hold: keep Google's defaults. Our server treats a grace period as still
   supporting and account hold as not supporting (section 7).
4. **Billing plan and offer changes** (in each base plan): choose **"Charge at the next billing
   date"** (replacement mode `WITHOUT_PRORATION`). Inside one subscription Google allows only this
   or "Charge immediately" (`CHARGE_FULL_PRICE`)
   ([Subscriptions: upgrades and downgrades](https://developer.android.com/google/play/billing/subscriptions)).
   "Next billing date" means nobody pays twice for one month when they change plan.
5. **Save**, then **Activate**. Repeat for the other 7 base plans (up to 250 base plans and offers
   per subscription, 50 active:
   [Understanding subscriptions](https://support.google.com/googleplay/android-developer/answer/12154973)).
6. Add no free trials or offers: support is plain monthly.

### 3.4 The 6 one-time consumable products

1. **Monetize with Play → Products → One-time products → Create product**
   ([Create a one-time product](https://support.google.com/googleplay/android-developer/answer/1153481),
   [One-time products](https://developer.android.com/google/play/billing/one-time-products)).
2. Product ID `gift_10`, title "Thank you gift" style (up to 55 characters), description up to 200
   characters, one purchase option with the price. Leave **Multi-quantity** off.
3. **Activate**. Repeat for `gift_30`, `gift_50`, `gift_100`, `gift_500`, `gift_999_99`.
   "Consumable" isn't a console setting on Google: our server **consumes** each gift after
   recording it, so the same gift can be bought again.

### 3.5 Service account (so the server can ask Google)

1. [Google Cloud console](https://console.cloud.google.com) → the project → **APIs & Services** →
   enable **Google Play Android Developer API**.
2. **IAM & Admin → Service Accounts → Create service account**, e.g. `play-billing-server`. No
   Cloud roles are needed. **Keys → Add key → JSON**. The file downloads once: keep it out of the
   project folder and out of Git, and delete it from the PC after section 5.
3. Play Console → **Users and permissions → Invite new users** → the service account's email.
   App permissions for Bible Steps: **View financial data, orders, and cancellation survey
   responses** and **Manage orders and subscriptions** → **Invite user**.
   Linking a Cloud project under "API access" is no longer needed
   ([Getting started](https://developers.google.com/android-publisher/getting_started)).
4. New permissions can take up to a day to work; a "permission denied" from Google in the first
   hours is normal.

### 3.6 Real-time developer notifications (RTDN)

Google tells us about renewals, cancellations, refunds and plan changes through Cloud Pub/Sub
([Getting ready: RTDN](https://developer.android.com/google/play/billing/getting-ready#configure-rtdn),
[RTDN reference](https://developer.android.com/google/play/billing/rtdn-reference)).

1. Cloud console → **Pub/Sub → Topics → Create topic**, e.g. `play-billing`.
2. On the topic → **Permissions → Add principal**
   `google-play-developer-notifications@system.gserviceaccount.com`, role **Pub/Sub Publisher**.
3. Create a second service account, e.g. `play-rtdn-push` (no key needed). Give the Pub/Sub
   service agent `service-<PROJECT_NUMBER>@gcp-sa-pubsub.iam.gserviceaccount.com` the role
   **Service Account Token Creator** on it.
4. **Create subscription** on the topic: type **Push**, endpoint
   `https://<project-ref>.supabase.co/functions/v1/support-google-notify` (built in Part 3),
   **Enable authentication** with `play-rtdn-push`, **audience** = the same endpoint URL
   ([Authenticate push subscriptions](https://docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions)).
   Google then signs every push with a token our server checks (section 7).
5. Play Console → **Monetize with Play → Monetization setup → Real-time developer notifications**
   → **Enable real-time notifications**, topic `projects/<cloud-project-id>/topics/play-billing`,
   and choose **"Subscriptions, voided purchases, and all one-time products"** (otherwise gift
   purchases and refunds aren't sent). **Send test notification**, then **Save changes**.

### 3.7 License testers

1. Play Console → **Setup → License testing**: add the Gmail addresses of the testers (yourself
   first) ([Test setup](https://developer.android.com/google/play/billing/test/setup),
   [License testing](https://support.google.com/googleplay/android-developer/answer/6062777)).
   They must also be testers of the internal testing track and install from it.
2. Testers pay with **"Test card, always approves"** or **"…always declines"**. Their purchases are
   marked as test purchases, which our server records as **test** (section 7).
3. Test subscriptions run fast: a month renews every **5 minutes**, at most **6 renewals**; the
   grace period lasts 5 minutes and account hold 10. An unacknowledged tester purchase is refunded
   after **3 minutes** ([Test subscriptions](https://developer.android.com/google/play/billing/test/subscriptions)).
4. [Play Billing Lab](https://developer.android.com/google/play/billing/test/setup) can force a
   renewal, a grace period or account hold.

---

## 4. App Store, step by step

You need the paid Apple Developer account (not yet). Everything here waits for it.

### 4.1 Paid Apps Agreement, bank and tax

1. App Store Connect → **Business → Agreements → Paid Apps → View and Agree to Terms**. Only the
   Account Holder can sign, and it can't be undone
   ([Sign and update agreements](https://developer.apple.com/help/app-store-connect/manage-agreements/sign-and-update-agreements)).
2. **Business → Agreements → Tax Forms → Add Tax Info**. Every developer fills in a US form; as a
   non-US person this is usually **W-8BEN** (individual)
   ([Provide tax information](https://developer.apple.com/help/app-store-connect/manage-tax-information/provide-tax-information)).
3. **Banking**: one bank account, the holder's name exactly as the bank has it
   ([Enter banking information](https://developer.apple.com/help/app-store-connect/manage-banking-information/enter-banking-information)).
   The agreement becomes active only when all three are done; until then purchases can't be tested
   or sold.

### 4.2 One subscription group with 8 monthly subscriptions

1. App → **Monetization → Subscriptions** → create the group **"Supporter"**. One group means a
   person can hold only one of the 8 at a time
   ([Offer auto-renewable subscriptions](https://developer.apple.com/help/app-store-connect/manage-subscriptions/offer-auto-renewable-subscriptions)).
2. Add 8 subscriptions: reference name "Supporter $1" …, product ID `supporter.monthly.1` …,
   duration **1 month**, the price (section 2), availability (all countries), a review screenshot,
   and the English and Armenian display names and descriptions (the same text for all 8, only the
   price differs).
3. **Levels**: **Edit Order** and put the most expensive first (level 1 = $500). Apple then treats
   a move to a higher price as an **upgrade** (starts at once, the rest of the old month refunded
   pro rata) and a move to a lower price as a **downgrade** (starts at the next renewal)
   ([Subscriptions overview](https://developer.apple.com/app-store/subscriptions/)). All 8 still give
   the same thing; the levels only decide when a change takes effect.
4. **Family Sharing: leave it off** on every subscription. Once turned on it **can't** be turned off
   ([Turn on Family Sharing](https://developer.apple.com/help/app-store-connect/configure-in-app-purchase-settings/turn-on-family-sharing-for-in-app-purchases)).
   Consumables can't be shared anyway.
5. The first subscription group must be submitted **with a new app version**; later changes can be
   submitted on their own.

### 4.3 The 6 consumable products

App → **Monetization → In-App Purchases → + → Consumable**, reference name and product ID
(`gift_10` …), price, display name and description in both languages, review screenshot
([Create consumable in-app purchases](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/create-consumable-or-non-consumable-in-app-purchases)).
Submit them with the same app version.

### 4.4 Server API key

1. **Users and Access → Integrations → In-App Purchase → Generate**. Account Holder or Admin.
   The `.p8` file downloads **once**
   ([Generate keys for in-app purchases](https://developer.apple.com/help/app-store-connect/configure-in-app-purchase-settings/generate-keys-for-in-app-purchases)).
2. Note the **Key ID** and the **Issuer ID** (shown on the same page) and the app's **Apple ID**
   (App Information, a number), needed to verify production purchases.
3. The server signs a short token with this key for each call to the App Store Server API
   (ES256, `aud` = `appstoreconnect-v1`, at most 60 minutes:
   [Generating tokens](https://developer.apple.com/documentation/appstoreserverapi/generating-json-web-tokens-for-api-requests)).

### 4.5 App Store Server Notifications (version 2)

1. App → **App Information → App Store Server Notifications**
   ([Enter server URLs](https://developer.apple.com/help/app-store-connect/configure-in-app-purchase-settings/enter-server-urls-for-app-store-server-notifications)).
2. **Production URL** and **Sandbox URL**, both
   `https://<project-ref>.supabase.co/functions/v1/support-apple-notify` on the matching Supabase
   project (built in Part 3). Choose **Version 2**. With no sandbox URL, sandbox notices go to the
   production URL; with only a sandbox URL, production sends nothing.
3. Apple retries a failed notice 5 times over about 6 days, in production only
   ([Responding to notifications](https://developer.apple.com/documentation/appstoreservernotifications/responding-to-app-store-server-notifications)).

### 4.6 Sandbox testers

**Users and Access → Sandbox → +**, with an email that isn't already an Apple Account; name, email
and password can't be edited later
([Create a sandbox Apple Account](https://developer.apple.com/help/app-store-connect/test-in-app-purchases/create-a-sandbox-apple-account)).
On the iPhone: Settings → Developer → Sandbox Apple Account. Product changes can take up to an hour
to reach the sandbox. Sandbox purchases are recorded as **test** (section 7).

---

## 5. Secrets and where they go

Names only. Set each on the Supabase project with `npx supabase secrets set NAME=…` typed in your
own terminal (never pasted into chat). For the local Supabase put them in
`supabase/functions/.env.local` (ignored by Git) and run
`npx supabase functions serve --env-file supabase/functions/.env.local`. None goes in the app or
in an `EXPO_PUBLIC_*` variable.

| Name | Store | What it is | Secret? |
|---|---|---|---|
| `GOOGLE_PLAY_PACKAGE_NAME` | Google | the Android package name | no |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | Google | the service account's JSON key (3.5), on one line | **yes** |
| `GOOGLE_RTDN_PUSH_SERVICE_ACCOUNT` | Google | email of `play-rtdn-push` (3.6) | no |
| `GOOGLE_RTDN_AUDIENCE` | Google | the push audience = the notify endpoint URL (3.6) | no |
| `APPLE_BUNDLE_ID` | Apple | the iOS bundle ID | no |
| `APPLE_APP_APPLE_ID` | Apple | the app's numeric Apple ID (4.4) | no |
| `APPLE_IAP_ISSUER_ID` | Apple | issuer ID (4.4) | no, but keep private |
| `APPLE_IAP_KEY_ID` | Apple | key ID (4.4) | no, but keep private |
| `APPLE_IAP_PRIVATE_KEY` | Apple | the `.p8` contents (4.4) | **yes** |

Apple's root certificates are public and ship in the server code
([Apple PKI](https://www.apple.com/certificateauthority/)). If a store's variables are missing,
that store answers "not available" and the other keeps working.

The app has one setting per store in `src/config/supportFlag.ts`: `SUPPORT_GOOGLE_ENABLED`
(Android) and `SUPPORT_APPLE_ENABLED` (iPhone), both on (D92, "First release"). Set one to `false`
to start with the other store; it reaches phones with the next build or `eas update`. Since D106
the Support card shows even when the store returns no prices (no products yet, or a build not
installed from the store); the support screen then says so with "Try again". Preview builds
don't use the store at all: they pay with the test payment source ("Test payment, no money is
taken"), so real purchases are tested only in store-test and production builds (D102).

### Database migrations (David runs these, before the functions)

Always both lines, in this order, with `--remote` (with the Supabase CLI 3.x, `db push` without
it goes to the local Docker database). Link the right project first
(`npx supabase link --project-ref <ref>`), read the dry run's list, and only then push:

```
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

The dry run lists the migrations it would apply and changes nothing. Do the dev project first,
then production.

### Deploying the support functions (David runs these)

```
npx supabase functions deploy verify-support --no-verify-jwt
npx supabase functions deploy support-google-notify --no-verify-jwt
npx supabase functions deploy support-apple-notify --no-verify-jwt
```

All three have `verify_jwt: false` in `supabase/config.jsonc`; the flag makes sure. verify-support
still requires sign-in: it checks the user's Supabase token itself (`getClaims` in
`supabase/functions/_shared/auth.ts`, as sync and the other functions do), which also works with
the new signing keys, and answers 401 without a valid signed-in user. The two notify functions get
no Supabase token at all: Google sends its own OIDC token, Apple a signed body, and each checks that
signature instead, so the gateway's check would refuse every notice.

### Database settings (SQL Editor)

- **Let test purchases count on the dev project** (license testers, sandbox). Off by default, and
  always off on the production project:
  `update admin.support_settings set count_test_purchases = true;`
  (local Supabase: the same line in `http://127.0.0.1:54323`; a `db reset` turns it off again).
- **Review accounts** (D92): the test account you give Apple's or Google's reviewers. Its test
  purchases count like real ones, also on production, until the end date (at most a year). The
  label is a name for the entry, never an email. On the production project:
  ```sql
  insert into admin.support_review_accounts (user_id, label, active_until)
  select id, 'apple-review', now() + interval '60 days' from auth.users
   where email = '<the review account''s email>';
  ```
  See the list: `select label, added_at, active_until from admin.support_review_accounts;`
  Remove one: `delete from admin.support_review_accounts where label = 'apple-review';`
  Deleting the account also removes it.
- **Paid months that found no lamp left** (time to draw a new lamp style; real purchases only):
  `select l.user_id, l.period_start, l.period_end from public.support_lamps l join public.support_purchases p on p.id = l.purchase_id where l.lamp_id is null and not p.is_test order by l.period_start;`
- **Anything that counts supporters or money** must keep `not is_test` in its query: review
  accounts' and testers' purchases are always marked as tests.

---

## 6. What each store requires on the purchase screen

**Both stores**
- The price **as the store gives it** (localized), and that it's **monthly and renews
  automatically** until cancelled.
- What the supporter gets: the badge and one new lamp a month, the same at every amount. Simple
  Bible and Deeper Bible stay free. Bible Heroes is a separate subscription (D108).
  One-time gifts give a thank-you only (Apple 3.1.2(c): describe what the
  user gets for the price).
- How to **cancel or change** the plan, with a link: Google's subscription center
  `https://play.google.com/store/account/subscriptions?sku=supporter&package=<package>`; on iPhone
  the system's manage-subscriptions sheet. Cancelling keeps support until the paid month ends.
- Links to the **Terms of Use** and the **Privacy Policy**, in the app and in the store listing
  (Apple requires both; Apple's standard EULA can serve as the terms).
- No way to subscribe twice by accident (Apple 3.1.2(b)): the screen shows the current plan and
  offers a change, not a second subscription; if the person already supports through the other
  store, the app says so before they pay.

**Google Play** ([Subscriptions policy](https://support.google.com/googleplay/android-developer/answer/9900533),
[Deep links](https://developer.android.com/google/play/billing/subscriptions#deep-link))
- Cost, billing frequency and automatic renewal shown without extra steps; a monthly plan must not
  look cheaper than it is.
- An easy online way to cancel: the subscription center link above, reachable from the support
  screen or Settings.

**App Store** ([Subscriptions](https://developer.apple.com/app-store/subscriptions/),
[Review Guidelines 3.1](https://developer.apple.com/app-store/review/guidelines/#in-app-purchase))
- Subscription name, duration and full renewal price, clearly and prominently.
- A **Restore purchases** button (3.1.1 asks for a restore mechanism). It also helps on Android
  after reinstalling.
- Support must be an in-app purchase (3.1.1), not a link to a web payment; the charity rules
  (3.2.1(vi), 3.2.2(iv)) don't apply because this is support for the app, never a donation (D92).

---

## 7. How the server confirms purchases

The app's side (`src/features/support/payments.ts`, D92 "Real payments"): it asks the store for
prices, opens the payment sheet with the user's UUID, sends the proof to `verify-support`, and only
when the server saved a paid purchase does it show the thank-you and finish the purchase in the
store. Anything else leaves the purchase open; the app checks open purchases at every start and
after signing in. Google acknowledges or consumes on the server, so the app's own finish there may
find it already done; that is expected and harmless.

1. **Purchase:** the app sends the store and its proof (Google `purchaseToken`, Apple `transactionId`) to `verify-support`; the user's UUID is already inside it (`obfuscatedAccountId` / `appAccountToken`).
2. The server asks the store itself (Google `subscriptionsv2` / `productsv2`; Apple Get Transaction Info / Get All Subscription Statuses, signature checked); it never trusts the phone's price, plan or dates.
3. It refuses a purchase tied to another user, saves it, **acknowledges** a Google subscription (within 3 days, or Google refunds it) and **consumes** a Google gift; on Apple the app finishes the transaction.
4. Test purchases (Google `testPurchase`, or `purchaseType` 0; Apple `environment` Sandbox, which includes App Review) are saved as **test** and never count in production.
5. **Renewal:** Google RTDN 2 / Apple `DID_RENEW` → ask the store, move paid-until; each new paid month gives one lamp.
6. **Plan change:** Google gives a new token whose `linkedPurchaseToken` names the old one (RTDN 4), which it replaces; Apple sends `DID_CHANGE_RENEWAL_PREF` and the same original transaction goes on.
7. **Cancellation:** Google RTDN 3 (`CANCELED`) / Apple `DID_CHANGE_RENEWAL_STATUS` (auto-renew off) → support lasts to paid-until; Google RTDN 13 / Apple `EXPIRED` ends it.
8. **Failed payment:** a grace period still counts (Google RTDN 6; Apple `DID_FAIL_TO_RENEW` with `GRACE_PERIOD`); Google account hold (RTDN 5) and Apple billing retry don't.
9. **Refund:** Google voided-purchase notice (the Voided Purchases API as a safety net) / Apple `REFUND` with `revocationDate` → support ends at once; collected lamps stay (D92).
10. **A notice is only a hint:** first prove it's real (Google: the Pub/Sub OIDC token's signature, `email` and `aud`; Apple: the signed payload chained to Apple Root CA G3).
11. Then the server fetches the current state from the store and saves that, so a duplicate or an out-of-order notice changes nothing.
12. Purchase IDs and order IDs are never logged.

Sources for this section:
[RTDN reference](https://developer.android.com/google/play/billing/rtdn-reference) ·
[Process purchases](https://developer.android.com/google/play/billing/integrate#process) ·
[subscriptionsv2](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2) ·
[productsv2](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2) ·
[purchases.products](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.products) ·
[Acknowledge a subscription](https://developers.google.com/android-publisher/api-ref/purchases/subscriptions/acknowledge) ·
[Voided Purchases API](https://developers.google.com/android-publisher/voided-purchases) ·
[App Store Server API](https://developer.apple.com/documentation/appstoreserverapi) ·
[Get Transaction Info](https://developer.apple.com/documentation/appstoreserverapi/get-transaction-info) ·
[Get All Subscription Statuses](https://developer.apple.com/documentation/appstoreserverapi/get-all-subscription-statuses) ·
[Notification types](https://developer.apple.com/documentation/appstoreservernotifications/notificationtype) ·
[Subtypes](https://developer.apple.com/documentation/appstoreservernotifications/subtype) ·
[JWSTransactionDecodedPayload](https://developer.apple.com/documentation/appstoreserverapi/jwstransactiondecodedpayload) ·
[Subscription status values](https://developer.apple.com/documentation/appstoreserverapi/status) ·
[appAccountToken](https://developer.apple.com/documentation/storekit/product/purchaseoption/appaccounttoken(_:)) ·
[Apple's server library (Node)](https://github.com/apple/app-store-server-library-node)
