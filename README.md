# Scrollwright

**Scrollwright** is a Progressive Web App (PWA) built with Next.js that turns markdown text into smooth scrolling videos directly in your browser.

## Features

- **Live Markdown Editor (`components/Editor.tsx`):** Write or paste text, view live word count, load sample markdown, or clear the editor, with an inline pacing guide directly underneath.
- **Real-Time Canvas Preview (`components/PreviewCanvas.tsx`):** Play, pause, reset, and scrub through the scroll animation (`0%`–`100%`) at the selected aspect ratio and duration.
- **Pacing & Duration Controls (`components/ExportPanel.tsx`):** Adjust **Auto-Pace Speed (`px/s`)**, click **Fit Duration to Text**, or manually set **Duration (sec)**, **Side Padding (px)**, **Frame Rate (FPS)**, and **Background** color.
- **Local Video Export (`workers/export.worker.ts` & `lib/export.ts`):** Renders frames off-thread using WebCodecs + `mp4-muxer` when supported, with automatic fallback if needed, and downloads a video file locally.
- **PWA Support (`app/manifest.ts` & `app/sw.ts`):** Configured with a web app manifest, app icons (`192x192` and `512x512`), and Serwist service worker precaching/runtime caching for production builds.

## How Pacing & Fit Duration to Text Work

- **Auto-Pace Speed (`px/s`):** Controls the target vertical scroll speed in pixels per second (`40`–`180 px/s` slider) used when calculating duration.
- **Fit Duration to Text:** Measures the total vertical height (`totalHeight`) of your wrapped markdown text for the current canvas width and side padding, divides by your chosen scroll speed (clamped between `5` and `600` seconds), rounds to whole seconds, and updates **Duration (sec)**.
- **When to click it:** Paste or edit your markdown and set your preferred **Auto-Pace Speed** first, click **Fit Duration to Text** to compute the matching duration, and then fine-tune **Duration (sec)** manually if you want extra lead-in or ending buffer.

## Canvas Presets

- **9:16 Reels / Shorts:** `1080×1920`
- **16:9 Landscape:** `1920×1080`
- **1:1 Square:** `1080×1080`
- **4:5 Portrait:** `1080×1350`

## Running Locally

### Development Mode
