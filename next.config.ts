import withSerwistInit from '@serwist/next';
import type { NextConfig } from 'next';

const withSerwist = withSerwistInit({
  swSrc: 'app/sw.ts',
  swDest: 'public/sw.js',
  // The ONNX runtime behind the offline neural voice is about 22 MB; precache it so narration works offline.
  maximumFileSizeToCacheInBytes: 32 * 1024 * 1024,
});

// SCROLLWRITE_DESKTOP=1 (set by desktop/scripts/stage-server.mjs) builds the self-contained server the desktop app runs.
// The hosted PWA build is unchanged.
const desktop = process.env.SCROLLWRITE_DESKTOP === '1';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  ...(desktop
    ? {
        output: 'standalone' as const,
        outputFileTracingRoot: process.cwd(),
        // The neural voice (kokoro-js / onnxruntime) runs in the page, and images are unoptimized, so the desktop
        // server needs neither their Node builds nor sharp (about 110 MB).
        outputFileTracingExcludes: {
          '**': ['node_modules/onnxruntime-node/**', 'node_modules/@huggingface/**', 'node_modules/sharp/**', 'node_modules/@img/**'],
        },
      }
    : {}),
};

export default withSerwist(nextConfig);
