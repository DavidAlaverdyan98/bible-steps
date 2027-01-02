# website/

The Bible Steps website at **https://bible.day-step.com** (D107). Plain HTML: no build step, no
trackers, no cookies, no outside files. Every page holds the same text in Armenian, English and
Russian; `site.js` shows the one that matches `#hy`, `#en` or `#ru` in the address, else the
browser's language, else Armenian. Without JavaScript all three show, one after the other.

| File | What it does |
|---|---|
| `index.html` | Home: what Bible Steps is, links to the other pages |
| `privacy.html` | Privacy policy (`/privacy`, linked from the app). **Draft for the lawyer** |
| `terms.html` | Terms of use (`/terms`, linked from the app). **Draft for the lawyer** |
| `delete-account.html` | Account deletion: in the app, and by email without it (`/delete-account`, for the Play Console) |
| `support.html` | Help and contact (`/support`, the "Support URL" for App Store Connect) |
| `404.html` + `invite.js` | Unknown paths land here. For `/i/<code>` it is the invite page for people without the app |
| `site.css`, `site.js`, `favicon.png` | Shared look (colours from `src/ui/tokens.ts`) and the language switch |
| `.well-known/apple-app-site-association` | Lets iOS open `/i/…` links in the app |
| `.well-known/assetlinks.json` | Lets Android open `/i/…` links in the app |
| `_headers` | Cloudflare Pages only: security headers, and JSON for the Apple file |
| `.nojekyll` | GitHub Pages only: serve the `.well-known` folder |

The addresses the app uses are set once in `src/config/site.ts` (domain and page paths) and
`src/config/support.ts` (email). If a page moves, change both the file name here and that config.

Texts marked `[…]` in yellow are still to fill in (see "Values still missing" below and the
questions for the lawyer in `docs/privacy.md`).

## Values still missing (David)

1. **Apple Team ID** in `.well-known/apple-app-site-association`: replace `APPLE_TEAM_ID`
   (developer.apple.com → Account → Membership details → Team ID).
2. **Play App Signing key** in `.well-known/assetlinks.json`: once the app is in Google Play,
   Play Console → Test and release → App integrity → App signing key certificate → "SHA-256
   certificate fingerprint". Add it as a second string after the EAS upload key that is already
   there (put a comma after the first one). Keep both. Until then, Play installs open invite links
   in the browser.
3. **App Store ID** in `invite.js`: replace `APP_STORE_ID` once the app is listed.
4. **Store links** on the home page: it says "Coming soon" until the apps are public.
5. **In the legal texts:** your legal name and postal address, the Supabase project's region, and
   the log and backup retention of Supabase and Resend.

## Put it online for free (Cloudflare Pages)

Cloudflare Pages is free, works from a private GitHub repository, serves this folder as it is,
and reads `_headers`.

1. Push the branch to GitHub (you run it: `git push -u origin feature/website`), and merge it
   into `main` when you are happy.
2. dash.cloudflare.com → sign up (free) → **Workers & Pages** → **Create** → **Pages** →
   **Connect to Git** → pick the `bible-steps` repository.
3. Settings: production branch `main`; framework preset **None**; build command empty;
   **build output directory `website`**. Save and deploy. You get an address like
   `bible-steps.pages.dev`; check that it opens.
4. In the project → **Custom domains** → **Set up a domain** → `bible.day-step.com`.
   - If `day-step.com` already uses Cloudflare for DNS, it adds the record itself.
   - If not, add a **CNAME** record at your domain's DNS provider: name `bible`, target
     `bible-steps.pages.dev` (the address from step 3). HTTPS turns on by itself within minutes.
5. Check in a browser:
   - `https://bible.day-step.com/privacy`, `/terms`, `/delete-account`, `/support` open;
   - `https://bible.day-step.com/i/test` shows "A friend invited you";
   - `https://bible.day-step.com/.well-known/assetlinks.json` and
     `/.well-known/apple-app-site-association` open;
   - Google's [Statement List Tester](https://developers.google.com/digital-asset-links/tools/generator)
     says the Android link is valid (site `https://bible.day-step.com`, package
     `am.david.biblesteps`, the SHA-256 fingerprint).
6. Every later push to `main` that changes `website/` updates the site by itself.

**Alternative: GitHub Pages** (free only for public repositories). Make a small public repository,
copy this folder's files to its root, Settings → Pages → deploy from the `main` branch, set the
custom domain `bible.day-step.com` (CNAME record `bible` → `<your-user>.github.io`) and turn on
"Enforce HTTPS". `_headers` is ignored there; everything else works the same.

## Email for help@day-step.com

The address must receive mail before the app ships. A free way: Cloudflare **Email Routing**
(when `day-step.com` uses Cloudflare DNS) forwards `help@day-step.com` to your own inbox.
The code emails are sent separately, by Resend through Supabase (`docs/runbooks/sign-in-setup.md`).
