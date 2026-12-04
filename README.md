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

ScrollWrite has two distribution paths:

1. **Hosted PWA (Native Mode).** Configured with `netlify.toml` to show the browser-only studio. Video processing runs on the visitor's device; hosting and downloads can still incur costs. The local API refuses non-local hosts.
2. **Desktop app (Native + Local Mode)** in `desktop/`. Its packaging supports Windows and macOS installers and bundled FFmpeg; packaging, signing and publication must be completed before offering a download. See [`desktop/README.md`](desktop/README.md).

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
| Intro / outro | title cards, and real video clips joined in the browser (Mediabunny + WebCodecs) | same, plus joining videos that are already rendered with FFmpeg |
| FFmpeg | not needed | detected automatically; one-click install with winget (Windows) or Homebrew (macOS) |

Native Mode is a complete studio on its own: rendering, narration, music, social cuts and intro/outro clips all run in the browser, at hardware speed, and nothing is uploaded. Local Mode adds FFmpeg for joining video files that were rendered elsewhere.

## The workflow

1. **Step 1: Load Text.** Paste, type, or load `.md`, `.txt`, `.html` or `.pdf`. PDFs are read with pdf.js; scanned PDFs fall back to OCR (tesseract.js). Then **Save Text**, which lights up **Move to Step 2**.
2. **Step 2: Presets and Scroll Speed Settings.** Choose **Narrator** or **Scroll Only** and a preset. Adjust the frame, text, speed and duration with a live preview. Then **Save Settings** to continue.
3. **Step 3: Export Video.** Export as MP4 or WebM to a download, straight to a file, or to the local folder. Optionally add clips before exporting, or export the scroll by itself.

Go Back returns to the preceding step. Alt+← and Alt+→ move between steps after the required saves.

**Other tabs:**
- **Social Media Prep:** draft a title, description and hashtags from the text locally (only empty fields are filled), then edit and copy them, with platform counters. Re-render chosen formats with an optional hook, make `.srt` and `.vtt` captions, and create PNG thumbnails.
- **Intro / Outro Clips:** title cards and video clips; each must be 5–30 seconds. Add clips before rendering, or wrap an existing video entirely in the browser. Local Mode also offers a separate FFmpeg joiner. The main video has no 5–30-second restriction. Browser clips must use supported video and audio codecs and are kept only for the session. Older saved card durations are not silently changed: if an enabled card is outside the range, update it before exporting.
- **Intro / outro audio:** choose separate uploaded audio or original locally synthesized instrumental, ocean and fireplace sounds. Each loops over its clip (or title card when there is no clip) and mixes with its existing audio. When a clip and card are both enabled, both appear. The selections are session-only. They apply to browser exports and browser joining, not the separate FFmpeg joiner. Use uploaded audio only when you have the rights.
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
node scripts/e2e-clips.mjs http://127.0.0.1:3000 msedge   # intro/outro clips joined in the browser (needs ffmpeg on PATH to make and inspect test clips)
node scripts/e2e-local-assembly.mjs http://127.0.0.1:3000  # FFmpeg assembly boundaries (needs ffmpeg on PATH)
```

The smoke test pastes text, goes through Steps 1–3 with a music bed, exports an MP4, checks it with ffprobe (1080×1920 H.264 plus an audio track), and checks the project survives a reload. The clips test adds a 16:9 intro with a tone and a silent 4:3 outro in Native Mode, exports, and checks the intro's sound, a silent scroll (the timeline lines up) and the letterboxed outro at the end.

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
10. **Optional cloud render (paid extra, not built).** A hosted FFmpeg service on CreatiqueMedia.com for browsers without WebCodecs and for heavy jobs. It would need sign-in and billing (or abuse limits), a privacy policy for uploaded files, upload limits, and pay-per-minute compute and bandwidth. Native Mode does not need it.
