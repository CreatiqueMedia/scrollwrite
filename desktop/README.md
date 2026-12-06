# ScrollWrite Studio desktop app

The desktop app is the full Studio with Local Mode built in: it runs the ScrollWrite server on the user's own computer, ships FFmpeg and FFprobe, checks the computer on first launch, and updates itself from GitHub Releases. Built with Electron and electron-builder.

## How it works

- `npm run desktop:build` builds Next.js with `SCROLLWRITE_DESKTOP=1`, which switches `next.config.ts` to `output: 'standalone'` (the hosted build is unchanged). `scripts/stage-server.mjs` copies `.next/standalone`, `.next/static` and `public/` into `desktop/.stage/server`, and electron-builder packs that into the app's `resources/server`.
- `main.cjs` starts that server in an Electron utility process on `127.0.0.1`. It uses port **47213** (or the port from the last launch) so the page's origin, and the project autosaved in browser storage, stay the same between launches; if that port is taken it picks any free port. Then it opens the Studio window. A second launch focuses the running window (single-instance lock).
- FFmpeg comes from `ffmpeg-static` and FFprobe from `ffprobe-static`, unpacked from the asar archive (`app.asar.unpacked`). The server gets them as `FFMPEG_PATH` / `FFPROBE_PATH`, which `lib/server/local.ts` checks first. If a bundled binary will not run, the server falls back to a system install, and the check page offers the existing winget / Homebrew install.
- **First launch** opens `/setup`: operating system, free space in `Documents/ScrollWrite`, memory, FFmpeg and FFprobe (path, version, bundled or system). It is also in the menu as **Check System Requirements…**.
- **Updates are part of the ScrollWrite Care Plan** (see below). With an active plan, electron-updater checks the plan's feed on launch and every few hours, downloads in the background, notifies, and installs on quit; FFmpeg is kept current the same way. Without the plan the installed version keeps working as it is, and **Check for Updates…** offers the plan. **ScrollWrite Care Plan…** is in the menu. On macOS, updates need a signed app (Squirrel.Mac refuses unsigned updates); unsigned Mac users download new versions from the product page.
- Logs: `%APPDATA%\ScrollWrite Studio\logs\scrollwrite.log` (Windows), `~/Library/Logs/ScrollWrite Studio/scrollwrite.log` (macOS); **Help → Show Log File**.

## Commands (from the repository root)

```bash
npm run desktop:install   # once: installs Electron, electron-builder, ffmpeg-static, ffprobe-static into desktop/
npm run desktop:dev       # next dev on a free port + Electron pointed at it
npm run desktop:build     # unpacked app for this platform (desktop/dist/win-unpacked, mac-arm64, ...)
npm run desktop:dist      # installers for this platform: NSIS .exe on Windows; .dmg + .zip (x64 and arm64) on macOS
```

electron-builder builds Windows installers on Windows and macOS installers on macOS. Releases are built by `.github/workflows/desktop-release.yml` when a `v*` tag is pushed.

Environment overrides, useful when the system drive is short of space:

| Variable | Default | Effect |
|---|---|---|
| `SCROLLWRITE_STAGE_DIR` | `desktop/.stage/server` | where the server is staged |
| `SCROLLWRITE_DESKTOP_OUT` | `desktop/dist` | where installers go |
| `ELECTRON_BUILDER_CACHE`, `electron_config_cache` | user cache folder | electron-builder and Electron download caches |
| `SCROLLWRITE_KEEP_ALL_FFPROBE=1` | off | keep every platform's FFprobe after install (normally only this platform's are kept, about 60 MB instead of 350 MB) |
| `SCROLLWRITE_DISABLE_UPDATES=1` | off | at run time, skip the update check |

## Releasing

1. Set the version by tagging: `git tag v0.2.0 && git push origin v0.2.0`. The workflow sets `desktop/package.json` to the tag's version.
2. The workflow creates a draft release, builds macOS and Windows in parallel, uploads the installers plus `latest.yml` / `latest-mac.yml` (which the updater reads), then publishes the release.
3. The download buttons on https://theawakenedhybrid.com/scrollwrite point at `https://github.com/CreatiqueMedia/scrollwrite/releases/latest`.

The workflow uses the built-in `GITHUB_TOKEN`; no personal token is needed. To build and publish from a computer instead, set `GH_TOKEN` to a token with `contents: write` on the repository and run `npm run desktop:dist -- --publish always`.

## ScrollWrite Care Plan (paid updates)

A subscription (shown as $3.99 a month; the charged price is whatever Stripe Price `STRIPE_PRICE_CARE` is) that keeps the desktop app and its FFmpeg up to date automatically. Everything else stays free: the browser studio, every export, the installed version of the app, and installing or pointing to your own FFmpeg (FFmpeg is GPL software, so users are never locked out of replacing it themselves).

How it fits together:

1. **Buy:** `/plan` on the hosted site → `POST /api/care/checkout` → Stripe Checkout (subscription). Stripe returns to `/plan?session_id=…`, which calls `GET /api/care/license` and shows the licence key `SWC-<subscription id>-<HMAC tag>`. No database: the tag proves we issued the key and Stripe says whether it is paid.
2. **Activate:** in the app, **ScrollWrite Care Plan…** (`/plan` in the local Studio) takes the key. `desktop/lib/care.cjs` sends it to `POST /api/care/activate`, which checks the subscription with Stripe and returns an Ed25519-signed entitlement valid for 8 days. The app verifies it with the public key built into `care.cjs`, refreshes it about daily, keeps it through network outages, and drops it when Stripe says the subscription lapsed.
3. **Update the app:** electron-updater reads `/api/care/updates/<entitlement>/latest.yml` (the entitlement is in the path, because a custom header would also be sent to GitHub's download servers). The route serves the latest GitHub release's `latest.yml` with absolute download URLs.
4. **Update FFmpeg:** `GET /api/care/ffmpeg` (Bearer entitlement) returns this platform's entry from `FFMPEG_FEED` in `lib/updateFeed.ts`. The app downloads ffmpeg and ffprobe, checks size and SHA-256, checks they run, and installs them under `userData/ffmpeg/<version>/`, keeping the previous build. The server uses the managed copy from the next launch (the system check labels it "Kept up to date by the ScrollWrite Care Plan").
5. **Manage:** **Manage billing** (in the app or on `/plan` with the key) opens Stripe's customer portal (`POST /api/care/portal`).

Hosted environment variables (Netlify; billing stays off, answering 503, until all four are set):

| Variable | What it is |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe secret key (use a restricted key with Checkout, Customer portal and Subscriptions read) |
| `STRIPE_PRICE_CARE` | the recurring Price ID |
| `SCROLLWRITE_LICENSE_SECRET` | random secret for licence-key tags (never change it once keys are issued) |
| `SCROLLWRITE_ENTITLEMENT_PRIVATE_KEY` | Ed25519 private key (PEM) whose public half is `ENTITLEMENT_PUBLIC_KEY` in `desktop/lib/care.cjs` |

Optional: `NEXT_PUBLIC_CARE_PRICE` (price text on `/plan`), `SCROLLWRITE_PUBLIC_URL`. In the app, `SCROLLWRITE_CARE_HOST` points it at another host for testing. The Stripe customer portal must be switched on in the Stripe dashboard.

Publishing a managed FFmpeg build: upload `ffmpeg(.exe)` and `ffprobe(.exe)` to a GitHub release marked **pre-release** (so it never becomes the app's "latest" release), publish its exact corresponding source with it, and add an entry to `FFMPEG_FEED` with the URLs, sizes, SHA-256 sums and the source URL.

Tests: `node scripts/test-care.mjs`.

## Signing and notarization

Signing is optional. Without it the installers still build and run, with the warnings below.

**macOS** (repository secrets, or environment variables for a local build):

| Secret | What it is |
|---|---|
| `CSC_LINK` | the **Developer ID Application** certificate exported as .p12 (base64, or a file path / https URL) |
| `CSC_KEY_PASSWORD` | the .p12 password |
| `APPLE_ID` | the Apple ID of the developer account |
| `APPLE_APP_SPECIFIC_PASSWORD` | an app-specific password for it (appleid.apple.com) |
| `APPLE_TEAM_ID` | the 10-character team ID |

With a certificate the app is signed with the hardened runtime and `build/entitlements.mac.plist`; with the three `APPLE_*` values it is also notarized. Without a certificate it is ad-hoc signed (Apple Silicon will not run unsigned code at all).

**Windows:** `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` (a .pfx code-signing certificate).

## Unsigned builds: what users see

- **macOS:** "ScrollWrite Studio can't be opened because Apple cannot check it for malicious software." Open it once with **right-click (or Control-click) → Open → Open**, or **System Settings → Privacy & Security → Open Anyway**. If macOS says the app "is damaged", run `xattr -dr com.apple.quarantine "/Applications/ScrollWrite Studio.app"` in Terminal. Auto-update does not work on unsigned Mac builds.
- **Windows:** SmartScreen shows "Windows protected your PC". Click **More info → Run anyway**. The warning fades as a signed publisher builds reputation; it never appears with an EV certificate.

## FFmpeg license

The bundled FFmpeg and FFprobe builds are GPL-licensed separate programs. `THIRD_PARTY_NOTICES.md` (shipped in the app and under **Help → Third-Party Notices**) names the builds, their licenses and where their source is.
