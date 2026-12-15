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
4. In `.well-known/assetlinks.json`, replace the two placeholders with SHA-256 fingerprints:
   - the EAS upload key: `eas credentials --platform android` → your build profile → "SHA256
     Fingerprint";
   - once the app is in Google Play: Play Console → Test and release → App integrity → App signing
     key certificate → "SHA-256 certificate fingerprint".
5. In `404.html`, replace `APP_STORE_ID` once the app is in the App Store (Step 5).
6. Make new builds (the domain is native config, D72).

Check: `https://<domain>/.well-known/assetlinks.json` and
`https://<domain>/.well-known/apple-app-site-association` open in a browser, and Google's
[Statement List Tester](https://developers.google.com/digital-asset-links/tools/generator) says
the link is valid.
