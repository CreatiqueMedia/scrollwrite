# ScrollWrite Studio

Turn essays, scripts and notes into narrated scrolling videos, social cuts, excerpts and clip-wrapped uploads. It runs as an installable PWA in the browser, and in **Local Mode** it adds a server on your own computer for FFmpeg work.

## Quick start

```bash
npm install          # also syncs the pdf.js worker into public/
npm run local        # builds and serves at http://127.0.0.1:3000 (this computer only)
npm run dev          # development server, also bound to 127.0.0.1
```

Open http://127.0.0.1:3000. To install it as an app, use the browser's "Install" icon in the address bar.

## Distribution

ScrollWrite ships two ways:

1. **Hosted PWA (Native Mode).** Deployed to a public domain (planned: https://scrollwrite.theawakenedhybrid.com) with `netlify.toml`. Everything runs in the visitor's browser. The local API refuses any host but localhost (403), so the Studio detects that, disables Local Mode, and shows **Get the desktop app**, which links to `NEXT_PUBLIC_DESKTOP_DOWNLOAD_URL` (default https://theawakenedhybrid.com/scrollwrite#download).
2. **Desktop app (Native + Local Mode)** for macOS (.dmg, Apple Silicon and Intel) and Windows (NSIS installer), in `desktop/`. It runs the ScrollWrite server on the user's computer, ships FFmpeg, checks the computer on first launch, and updates itself from GitHub Releases. See [`desktop/README.md`](desktop/README.md).

```bash
npm run desktop:install   # once
npm run desktop:dev       # Electron on top of next dev
npm run desktop:build     # unpacked app for this platform
npm run desktop:dist      # installers for this platform
```

## The two modes

| | Native | Local · FFmpeg |
|---|---|---|
| Where it runs | the browser; works offline once installed | the browser plus the local Next.js server |
| Rendering | WebCodecs H.264 + AAC, faster than real time | same |
| Long videos | stream straight to a file in Chrome/Edge (no length limit); elsewhere built in memory, up to roughly 20–30 minutes | same, plus saving to `Documents/ScrollWrite` |
| Intro / outro | title cards drawn into the video | title cards, and real video clips joined with FFmpeg |
| FFmpeg | not needed | detected automatically; one-click install with winget (Windows) or Homebrew (macOS) |

## The workflow

1. **Step 1, Paste or Load Text.** Paste, type, or load `.md`, `.txt`, `.html` or `.pdf`. PDFs are read with pdf.js; scanned PDFs fall back to OCR (tesseract.js). Then **Save Text**, which lights up **Move to Step 2**.
2. **Step 2, Presets & Settings.** Choose **Narrator** or **Scroll Only** and one of three presets each. Set the frame (9:16, 16:9, 1:1, 4:5), font, size, alignment, colours, padding, speed and duration (**Fit Duration to Text**), with a live preview. Then **Save Settings**, which lights up **Move to Step 3**.
3. **Step 3, Export.** Export as MP4 or WebM, at your chosen quality, to a download, straight to a file, or to the local folder. Progress and Cancel are shown, then a preview player.

Go Back is on every step. Alt+← and Alt+→ move between steps.

**Other tabs:**
- **Social Media Prep:** re-renders every chosen format from the text (never cropped), with an optional hook banner. Also makes `.srt` and `.vtt` captions (timed from the narration when there is one), PNG thumbnails, and caption and hashtag counts per platform.
- **Intro / Outro Clips:** title cards, and in Local Mode, intro and outro video files joined to the scroll video. FFmpeg scales and pads every clip, sets one frame rate, and gives 48 kHz stereo audio to clips that have none.
- **Excerpts:** splits the text by headings (or about every 120 words) and renders the sections you pick as separate shorts.
- **Voice & Audio:** the Kokoro-82M neural narrator, which runs in the browser and works offline after the first download, plus a music bed with ducking under the voice.
- **Export Log:** every export, kept in the browser, with "Show in folder" in Local Mode.

The project autosaves in the browser.

## Local API (Local Mode)

| Route | What it does |
|---|---|
| `GET /api/ffmpeg/status` | FFmpeg / ffprobe paths, version and source (bundled with the desktop app, or system), and which installer is available |
| `GET /api/system/check` | the desktop prerequisite check: OS, free space for exports, memory, FFmpeg and FFprobe |
| `POST /api/ffmpeg/install` | installs FFmpeg (winget or Homebrew), streaming progress |
| `POST /api/export-file` | streams a file into `~/Documents/ScrollWrite` (or `clips/`), up to 16 GB |
| `POST /api/assemble` | intro + video + outro, normalised and joined with FFmpeg |
| `POST /api/merge-segments` | joins exported parts (lossless where possible) |
| `POST /api/reveal-export` | opens the folder in Explorer / Finder / the file manager |

**FFmpeg discovery:** `FFMPEG_PATH`, then `PATH`, then the usual winget, Homebrew, Chocolatey, Scoop and `/usr` locations. The desktop app sets `FFMPEG_PATH` / `FFPROBE_PATH` to its bundled copies; if one will not run, discovery moves on to a system install.

**Security:** the server binds to `127.0.0.1`. Every route rejects a non-localhost `Host` or `Origin`, and state-changing calls need the `X-ScrollWrite: 1` header, which another website cannot send. File names are reduced to safe basenames inside the ScrollWrite folder.

## Checks

```bash
npx tsc --noEmit
npm run lint
npm run build
node scripts/e2e-smoke.mjs http://127.0.0.1:3000 msedge   # with the app running; uses installed Edge or Chrome
```

The smoke test pastes text, goes through Steps 1–3 with a music bed, exports an MP4, checks it with ffprobe (1080×1920 H.264 plus an audio track), and checks the project survives a reload.

## Roadmap: toward a full desktop-grade studio

See `docs/STUDIO_ANALYSIS_2026-12-03.md` for the full analysis. Still to do:

1. **A desktop app for Local Mode.** Done (2026-12-03): Electron in `desktop/`, with bundled FFmpeg, a first-run check, auto-update and a dock/Start-menu icon. See `desktop/README.md`.
2. **Render in a Web Worker.** Move `lib/export.ts` into `workers/export.worker.ts` with `OffscreenCanvas`, so the page stays fully responsive during long exports. Today it runs on the main thread and yields regularly.
3. **Narration-locked scrolling.** Scroll each paragraph to the reading line as it is spoken, instead of a constant speed over the narration's length.
4. **Burned-in captions** (word-highlight styles for Shorts, Reels and TikTok), and hardware encoding in Local Mode (NVENC, QuickSync, VideoToolbox) for 4K.
5. **A project library** in IndexedDB (many projects, duplicate, import/export a `.scrollwrite` file), and a cross-session asset library for music, intros and outros.
6. **More voices and languages** (Kokoro has more voices; Piper is already a dependency), and per-paragraph voice changes for dialogue.
7. **Publishing:** YouTube upload through its API, and copy-ready post kits per platform.
8. **CI:** `.github/workflows/ci.yml` runs the type-check, lint and build on every push (done); the smoke test is still to be added to it.
9. **Cleanup:** the November components that the Studio no longer uses (`ExportPanel`, `GuidedWorkflowSteps`, `DashboardTab`, `SocialMediaPrepTab`, `SegmentationAndHardwareCard`, `BookReaderModal`, etc.) can be retired once nothing is wanted from them.
