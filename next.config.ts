import withSerwistInit from '@serwist/next';
import type { NextConfig } from 'next';

const withSerwist = withSerwistInit({
  swSrc: 'app/sw.ts',
  swDest: 'public/sw.js',
  // The ONNX runtime behind the offline neural voice is about 22 MB; precache it so narration works offline.
  maximumFileSizeToCacheInBytes: 32 * 1024 * 1024,
});

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
};

export default withSerwist(nextConfig);
