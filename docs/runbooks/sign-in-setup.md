# Email and Facebook sign-in: server setup (D105)

David does every step here by hand, in the Supabase dashboard and in Meta's developer site. Never
run `supabase config push`: `supabase/config.jsonc` is for the local stack only (it points
Facebook at a fake test server). Secrets (the SMTP password, the Facebook App Secret) go only into
the dashboard fields named below, never into the project, chat or logs. Supabase renames its menus
often: if a name below doesn't match, find the setting by its description and fix this file.

Do the **dev project** first, test it on the phone, then repeat for **production** (differences at
the end).

## 1. The database migration (before the app reaches anyone)

Link the project (`npx supabase link --project-ref <ref>`), then:

```
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

The dry run must list `20261231130000_d105_no_names.sql`. It removes names and pictures from the
auth tables and clears the password when an address is confirmed (the unconfirmed-email attack).
If the project refuses the one-time clean-up of existing rows, the migration still applies and
prints a warning; each account is then cleaned at its next sign-in.

## 2. Authentication → Sign In / Providers → Email

- Enable Email provider: **on**
- Confirm email: **on**
- Secure email change: **on** (the default)
- Secure password change: **on** (the app signs in again with the current password first)
- Minimum password length: **8**; password requirements: none
- Email OTP expiration: **900** seconds (15 minutes)
- Email OTP length: **6**
- Minimum interval between emails per user ("max frequency"): **60** seconds

## 3. Phone confirmation (stops sign-up from telling who has an account)

Open `https://<ref>.supabase.co/auth/v1/settings?apikey=<publishable key>` in a browser (the
publishable key is public). It must show `"mailer_autoconfirm":false` and
`"phone_autoconfirm":false`. If `phone_autoconfirm` is `true`, open Authentication → Sign In /
Providers → Phone and turn **Confirm phone** on, leaving the Phone provider itself off, then
reload the address. With phone auto-confirm on, Supabase answers an email sign-up for an existing
address with "User already registered".

## 4. Authentication → Emails → SMTP Settings

The built-in sender allows only a couple of emails an hour and only to team members.

- Enable custom SMTP: **on**, with a transactional email service (for example Resend, Brevo or
  Postmark). Host, port, username and password come from that service; paste the password here
  only.
- Sender email: an address on our domain (O10), for example `no-reply@<domain>`, with the
  service's SPF and DKIM records added to the domain. Sender name: **Bible Steps**.
- Then Authentication → Rate Limits: emails sent per hour **30** (raise it if testers hit it);
  leave sign-ups and sign-ins, and token verifications, at their defaults (30 per 5 minutes per IP).

## 5. Authentication → Emails → Templates

| Template | Subject | Body |
|---|---|---|
| Confirm signup | `Bible Steps: կոդ · code · код` | paste all of `supabase/templates/confirm.html` |
| Reset password | `Bible Steps: կոդ · code · код` | paste all of `supabase/templates/recovery.html` |

Leave the other templates (magic link, invite, change email, reauthentication) as they are: the
app doesn't use them. The two bodies print only `{{ .Token }}`: no link, no address, nothing the
person typed.

## 6. Authentication → URL Configuration → Redirect URLs

- Add `biblesteps://auth-callback` (where Facebook comes back to the app).
- **Dev project only:** also add `exp://**`, so Facebook works in Expo Go. Never on production.

## 7. Facebook

**Meta for Developers (developers.facebook.com)**, one app for both projects:

1. Create an app with the use case "Authenticate and request data from users with Facebook Login".
2. Facebook Login → Settings: Client OAuth login **on**, Web OAuth login **on**, Enforce HTTPS **on**,
   Use Strict Mode for redirect URIs **on**. Valid OAuth Redirect URIs:
   `https://<dev-ref>.supabase.co/auth/v1/callback` (and later the production one).
3. Permissions: only **public_profile** and **email**. No other permission, no Facebook SDK, no app
   events.
4. App settings → Basic: privacy policy URL, terms URL, "User data deletion" → data deletion
   instructions URL (the page that says how to delete the account, R28), app icon, category.
5. Switch the app to **Live** (in development mode only people with a role in the app can sign in).

**Supabase: Authentication → Sign In / Providers → Facebook**

- Enable: **on**. Facebook client ID: the Meta **App ID**. Secret: the Meta **App Secret** (paste
  it here only).
- The callback URL shown there is the one for step 2 above.

## 8. Check on the dev project (once, with a real phone)

After a real Google sign-in and a real Facebook sign-in (Facebook still needs the app setting on
in a development build, below), run in the SQL editor:

```sql
select i.provider, u.raw_user_meta_data, i.identity_data
  from auth.users u join auth.identities i on i.user_id = u.id
 order by i.last_sign_in_at desc nulls last
 limit 5;
```

No row may hold `name`, `full_name`, `given_name`, `family_name`, `nickname`, `picture` or
`avatar_url`. Then sign in again with the same account and run it again.

## 9. Turning on the Facebook button

Only after steps 7 and 8 work: set `FACEBOOK_SIGN_IN_ENABLED = true` in
`src/config/signInFlags.ts`, commit, and publish it with the next build or `eas update`. It needs no
new build (no native code).

## Production differences

- Steps 1 to 7 again on the production project, with its own `<ref>`.
- Redirect URLs: only `biblesteps://auth-callback`. **No `exp://`.**
- Meta app: add `https://<prod-ref>.supabase.co/auth/v1/callback` to the Valid OAuth Redirect URIs.
