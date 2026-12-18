# website/

The Bible Steps website, served by GitHub Pages on the invite domain (O10, D20, D77). Step 4 adds
only what invite links need; Step 5 adds the real pages.

| File | What it does |
|---|---|
| `.nojekyll` | Makes GitHub Pages serve the `.well-known` folder (Jekyll skips dot folders). |
| `.well-known/apple-app-site-association` | Lets iOS open `https://<domain>/i/…` in the app (universal link). |
| `.well-known/assetlinks.json` | Lets Android open `https://<domain>/i/…` in the app (app link, `autoVerify`). |
| `404.html` | GitHub Pages has no routing, so `/i/<code>` lands here: an "Open in Bible Steps" button and the store links, for people without the app. |
| `index.html` | A placeholder home page. |

## Before invite links work (David)

1. Buy the domain (O10) and put it in `src/config/inviteDomain.ts` (`INVITE_DOMAIN`). That's the
   only place in the code.
2. Publish this folder with GitHub Pages. Pages serves only a repository's root or `/docs` folder
   (free accounts: public repositories only), so the simplest way is a small public repository
   holding a copy of this folder's files at its root. Set the custom domain in its Pages settings
   (GitHub adds a `CNAME` file) and turn on "Enforce HTTPS".
3. In `.well-known/apple-app-site-association`, replace `APPLE_TEAM_ID` with your Team ID
   (developer.apple.com → Membership details).
4. `.well-known/assetlinks.json` lists the SHA-256 fingerprints of the keys that sign the app:
   - the EAS upload key (done, Dec 18, 2026; from `eas credentials --platform android` → your
     build profile → "SHA256 Fingerprint"). It covers the builds EAS signs: development, preview
     and anything installed straight from EAS;
   - the Play App Signing key (Step 5, once the app is in Google Play): Play Console → Test and
     release → App integrity → App signing key certificate → "SHA-256 certificate fingerprint".
     Google re-signs Play installs with this key, so links in the Play build open the app only
     after it is added. Add it as a second string in `sha256_cert_fingerprints`, after the upload
     key (a comma after the first one; JSON has no comments, and a placeholder string could make
     Android reject the file). Keep both.
5. In `404.html`, replace `APP_STORE_ID` once the app is in the App Store (Step 5).
6. Make new builds (the domain is native config, D72).

Check: `https://<domain>/.well-known/assetlinks.json` and
`https://<domain>/.well-known/apple-app-site-association` open in a browser, and Google's
[Statement List Tester](https://developers.google.com/digital-asset-links/tools/generator) says
the link is valid.
