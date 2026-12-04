# ScrollWrite Studio: analysis and recommendations (2026-12-03)

> **Status, later the same day: the P0 and P1 items below are implemented and tested** (see the README).
> - The Studio is rebuilt on the real engine.
> - Real export, with narration and music in the file, plus streaming to a file for long videos.
> - pdf.js and OCR loading.
> - Social re-renders, captions and thumbnails; Excerpts.
> - Title cards, plus FFmpeg intro/outro assembly.
> - Project autosave and a persistent export log.
> - Local API on one folder, cross-platform FFmpeg discovery and install, localhost-only guard.
> - Clutter moved to the ignored `_archive/`.
>
> **Verified in Edge on Windows:**
> - the smoke test (`scripts/e2e-smoke.mjs`);
> - a narrated export (Kokoro speech in a 48 kHz AAC track);
> - 9:16 and 1:1 social cuts with the hook;
> - captions and thumbnails;
> - FFmpeg assembly of three mismatched clips;
> - merge;
> - the guard refusing a foreign Host, a foreign Origin and a missing header.
>
> **Still open:** the roadmap in the README (desktop packaging, worker rendering, narration-locked scrolling, burned-in captions, project library, CI). The Homebrew install path was not tested here (no Mac).

Analysed at commit `099c34a` ("add post-splash Native/Local mode selector before studio dashboard"). The analysis reads the code statically; nothing was built or run on Windows. Your goals are taken from your Gemini sessions:
- "ScrollWrite Studio", a bundled app with scroll text to video, intro/outro clips and social media preparation;
- the horizontal Step 1 → 2 → 3 flow, with Go Back buttons;
- Native Mode (PWA, up to 5 min) and Local Mode (local Next.js + FFmpeg, longer);
- "a well rounded fully capable local and pwa app";
- the `scrollwrite_app.html` reference contract: telemetry strip, editor, presets, Fit Duration, scrubbing, and narration caps of 1.15x and 120 px/s.

---

## 1. The headline: the new Studio is a shell, and the real engine is disconnected

`app/page.tsx` renders only `IntroSplash` → the mode picker → `HorizontalStudioDeck`. **`HorizontalStudioDeck.tsx` imports nothing from the app.** It is 33 KB of self-contained UI state. Every working piece built in November is now reachable from nowhere:

| Working code, now unused | What it does |
|---|---|
| `components/Editor.tsx` | markdown editor, word/char counts, sample, clear |
| `components/PreviewCanvas.tsx` + `lib/layout.ts` + `lib/draw.ts` | the live scroll preview, scrubbing, drag-to-scrub, wrapped layout |
| `components/ExportPanel.tsx` + `lib/export.ts` | real MP4 export (WebCodecs H.264 + `mp4-muxer`, WebM fallback), 5-minute parts, merge |
| `lib/narration.ts` + `lib/neuralTts.ts` | narration with the 1.15x / 120 px/s caps, Kokoro neural voice |
| `components/WorkPresetsBar.tsx`, `Step3CustomPresetsSection.tsx`, `lib/presetEngine.ts`, `lib/scrollPresets.ts` | presets |
| `components/SegmentationAndHardwareCard.tsx`, `lib/segmentation.ts`, `lib/hardwareProfile.ts` | splitting long videos by hardware |
| `components/SocialMediaPrepTab.tsx`, `DashboardTab.tsx`, `GuidedWorkflowSteps.tsx`, `ResearchTabs.tsx`, `BookReaderModal.tsx` | earlier tabs |

What the deck does instead:
- **Export is not real.** `handleExportVideo` writes "… ready" into a message and adds a log entry. No canvas is drawn, no file is produced and nothing is downloaded.
- **There is no preview.** Step 2's sliders (speed, font size, duration) change numbers that nothing draws.
- **PDF loading is a regex over raw bytes** (`/\(([^()\\]{2,120})\)/g`). It only finds text in uncompressed PDF streams, and most real PDFs use compressed (Flate) streams, so it returns nothing or garbage. `pdfjs-dist` is already a dependency and `public/pdf.worker.min.mjs` is already shipped.
- **Intro / Outro** checks `/api/ffmpeg/status` and then says "Pipeline queued" without queuing anything. The clip names are fixed strings (`intro-bumper.mp4`); there is no file picker.
- **Social Media Prep** has aspect, hook and caption fields that feed nothing.
- **Export Log** lives in memory and is lost on reload.

This is why changes "were not made" in the Gemini sessions: each regex or heredoc patch replaced the visible shell, never the wiring underneath.

## 2. Gaps in the engine itself (true even once it's wired back)

1. **Exported videos are silent.** `lib/export.ts` and the worker encode video only: there is no `AudioEncoder` and no audio track in `mp4-muxer`. Narration plays live through `speechSynthesis`, which cannot be captured. A "Narrator" export has no narrator in it.
2. **The export worker is never started.** Nothing calls `new Worker(...)`, so `workers/export.worker.ts` is dead code and rendering blocks the UI thread. The README says frames are rendered off-thread; they are not.
3. **The 5-minute Native limit is a design choice, not a browser limit.** WebCodecs encodes faster than real time. `mp4-muxer` can stream chunks to a file through a `StreamTarget` or `FileSystemWritableFileStreamTarget` (via `showSaveFilePicker`) instead of holding the whole video in memory. That is how long-form browser export works. Only the MediaRecorder fallback is truly real-time and memory-bound.
4. **Offline narration breaks.** The build warns that `ort-wasm-simd-threaded.jsep.wasm` (21.6 MB) is not precached. The Kokoro model is also fetched at runtime and not cached. Offline, the "neural" voice fails silently back to the system voice or to none.

## 3. Local Mode (the Next.js API) problems

| Problem | Where | Effect |
|---|---|---|
| **Two different output folders** | `export-file` writes `~/ScrollWrite`; `merge-segments` and `reveal-export` use `~/Documents/ScrollWrite` | merge cannot find the parts it just saved; "Reveal" opens the wrong folder |
| **Mac-only FFmpeg** | `status` checks three Unix paths; `merge-segments` hard-codes `/usr/local/bin/ffmpeg`; `install` needs Homebrew | merge fails on Apple Silicon (`/opt/homebrew/bin/ffmpeg`); nothing works on Windows, even though `reveal-export` has a Windows branch |
| **No caller check on any route** | all six routes | your log shows `next start` serving on `Network: http://192.168.1.219:3000`. Anyone on your Wi-Fi can POST to `/api/ffmpeg/install` (runs `brew install`) or `/api/export-file` (writes unlimited bytes into your home folder) |
| **No upload size limit** | `export-file` reads the whole body into memory (and accepts base64) | a large export or a hostile request can exhaust memory |
| **`-safe 0` concat** | `merge-segments` | acceptable here, because inputs are sanitised basenames in one folder; keep that invariant |
| `/api/tts` is a stub | returns 501 | fine, but say so in the UI |

## 4. Repository hygiene

**Tracked in git that shouldn't be:**
- 16 `lib/layout.ts.bak.*` files;
- `components/BookReaderModal.tsx.broken.*`;
- `.backups/` and `.backup_all_wrap/` (22 files);
- `package.json.bak.*`;
- `lighthouse-reports/` (about 7 MB of HTML/JSON);
- `audit-report/`;
- nine one-off patch scripts (`*.sh`, `*-audit*.mjs`).

These are your files; this report recommends, and deletes nothing. Proposal: move what you want to keep to an ignored `_archive/` and add `*.bak*`, `*.broken*`, `lighthouse-reports/` and `audit-report/` to `.gitignore`.

**Other housekeeping:**
- **Three names:** README "Scrollwright", manifest "ScrollWrite — Scroll Text Video PWA", UI "ScrollWrite Studio". Pick ScrollWrite Studio everywhere.
- **README describes the November app,** not the Studio.
- `.gitignore` repeats `.next/`, `node_modules/` and `*.log` three times.
- **No tests and no CI,** although Playwright is already a dev dependency.
- **The way the code has been changed is itself a source of bugs.** Long `node -e` regex rewrites and zsh heredocs pasted from chat produced the `.bak` litter, the half-replaced `page.tsx`, the `zsh: event not found` errors and the `....` file. Edit the files directly in an editor or with an agent working in the repo, commit small, and let git be the backup.

---

## 5. Recommendations, in order

### P0: make it do what it says (about one solid working session)

1. **Wire the deck to the engine through one project state.** Create a `StudioProject` store with React context and a reducer: text, source, preset, layout settings, duration, mode, exports, clips and social settings. Then:
   - **Step 1** = `Editor` + a real loader. Use `pdfjs-dist` for PDF text, offer `tesseract.js` OCR for scanned PDFs (already a dependency), and read `.md`/`.txt` as text. Run `cleanMarkdownInput` on everything.
   - **Step 2** = `WorkPresetsBar` / presets + the **live `PreviewCanvas`** beside the sliders, with Fit Duration to Text computed from the real `layoutScrollText` height ÷ px/s, clamped 5–600 s (the reference contract).
   - **Step 3** = the real `ExportPanel` / `lib/export.ts`. "Export" produces a file, the log records its name, size, duration and codec, and the log persists.

   Delete the deck's duplicate state rather than syncing two copies.
2. **Persist projects in IndexedDB** (text, settings, export history): autosave, plus "Recent projects" on the mode screen. A reload should never lose work.
3. **Fix Local Mode's folder mismatch:** one `EXPORT_DIR` constant (`~/Documents/ScrollWrite`) shared by all routes.
4. **Lock the local server down:**
   - run it as `next start -H 127.0.0.1`;
   - reject requests whose `Origin`/`Host` is not localhost;
   - cap upload size and stream uploads to disk instead of buffering them;
   - require a per-launch token for `ffmpeg/install`, or remove that route and show install instructions.

### P1: the features that make it a studio

5. **Narration inside the video.**
   - Render Kokoro speech to PCM per paragraph (it returns audio buffers).
   - Get each paragraph's duration and pace the scroll to it, so text and voice stay locked, instead of guessing px/s.
   - Encode the audio with `AudioEncoder` (AAC; Opus for WebM) into the same `mp4-muxer` file.
   - Add an optional music bed with ducking: the deck already has a "background ducking" toggle that does nothing.

   This is the single biggest quality jump.
6. **Remove the 5-minute wall from Native Mode.** Use the `export.worker.ts` with `OffscreenCanvas`, and stream the encoded chunks to disk with `showSaveFilePicker` + `mp4-muxer`'s file-stream target. Memory then stays flat for a 60-minute video.
   - Keep Native vs Local as "browser only" vs "browser + FFmpeg extras", not a length limit.
   - Keep the 5-minute parts only as a fallback where the File System Access API is missing (Firefox, Safari).
7. **Make FFmpeg cross-platform.**
   - Resolve it from `FFMPEG_PATH`, then `PATH` (`where ffmpeg` / `which ffmpeg`), then the known Homebrew paths.
   - The install route uses `winget install Gyan.FFmpeg` on Windows and `brew` on Mac, or just guides the user.
   - `merge-segments` uses the resolved path.
8. **Real Intro / Outro.**
   - **Local:** file pickers upload the clips to the export folder, and FFmpeg normalises them (scale/pad to the project size, matching fps, an added silent audio track when a clip has none) before a concat-filter join, rather than `-c copy`, which fails on mismatched clips.
   - **Native:** title/end cards rendered straight onto the canvas (logo, title, call to action) need no FFmpeg at all.
9. **Social Media Prep that produces files.** Because the video is rendered from text, **re-render at each aspect ratio** instead of cropping: 9:16, 1:1, 4:5 and 16:9 all come out sharp, one click for all. Add:
   - the first-3-second hook burned in as a title card;
   - captions as `.srt`/`.vtt`, generated from the narration timings in item 5;
   - a thumbnail PNG from any frame;
   - the caption and hashtags with a copy button and a character count per platform.
10. **Excerpts:** highlight passages in the text and render each as its own short. A batch queue exports them all, ready for Shorts/Reels/TikTok.

### P2: polish and trust

11. **The telemetry strip** from the reference app (`1080×1920 · 30 FPS · 30px · 24s · MP4`), bound to project state.
12. **Offline:** raise Serwist's `maximumFileSizeToCacheInBytes` for the ORT wasm, cache the Kokoro model in Cache Storage after the first download, and show "neural voice available offline" once it is cached.
13. **Accessibility in the horizontal deck:**
    - move focus to each step's heading on scroll;
    - Go Back / Next with keyboard (Alt+← / Alt+→);
    - honour `prefers-reduced-motion` (no smooth scroll, a shorter splash);
    - `aria-live` for status messages.
14. **Tests and CI.** Playwright end-to-end: load sample → Step 2 → export a 5-second video, then assert the file is non-empty, has a video track, has an audio track in Narrator mode, and is at least 1080p. Add a GitHub Actions build on every push.
15. **Hygiene:** archive the `.bak`/`.broken`/report clutter, unify the name, rewrite the README for the Studio, and fix the `.gitignore` duplicates.
16. **Distribution:** `/Applications/ScrollWrite.app` currently wraps a terminal-started `next start`. Package Local Mode properly so it launches its own server and FFmpeg path on Mac and Windows. Tauri is small; Electron is simpler.

---

## 6. Suggested order of work

1. P0.1 (wire the engine) and P0.3/P0.4 (folder and security). After this, the Studio exports real videos.
2. P1.5 (narration in the file) and P1.6 (no 5-minute wall). After this, it is better than any web tool in its class.
3. P1.8–10 (intro/outro, social, excerpts). After this, it is a studio.
4. P2 throughout, with tests and CI first so nothing breaks again.
