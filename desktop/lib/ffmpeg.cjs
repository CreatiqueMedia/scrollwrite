'use strict';
// Finds the FFmpeg and FFprobe binaries that ship with the desktop app (ffmpeg-static, ffprobe-static).
// Inside a packaged app they live in app.asar.unpacked, because a program cannot be run from inside an asar archive.
const fs = require('node:fs');

function unpacked(p) {
  return typeof p === 'string' ? p.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1') : null;
}

function existing(p) {
  return p && fs.existsSync(p) ? p : null;
}

function bundledFfmpeg() {
  try {
    return existing(unpacked(require('ffmpeg-static')));
  } catch {
    return null;
  }
}

function bundledFfprobe() {
  try {
    return existing(unpacked(require('ffprobe-static').path));
  } catch {
    return null;
  }
}

/** Environment for the ScrollWrite server: lib/server/local.ts reads FFMPEG_PATH / FFPROBE_PATH first. */
function ffmpegEnv() {
  const env = {};
  const ffmpeg = bundledFfmpeg();
  const ffprobe = bundledFfprobe();
  if (ffmpeg) {
    env.FFMPEG_PATH = ffmpeg;
    env.SCROLLWRITE_BUNDLED_FFMPEG = ffmpeg;
  }
  if (ffprobe) {
    env.FFPROBE_PATH = ffprobe;
    env.SCROLLWRITE_BUNDLED_FFPROBE = ffprobe;
  }
  return env;
}

module.exports = { bundledFfmpeg, bundledFfprobe, ffmpegEnv };
