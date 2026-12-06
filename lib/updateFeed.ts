// Pure helpers for the Care Plan's update feeds, kept free of Next.js so they can be unit-tested with plain Node.

export const RELEASE_REPO = 'CreatiqueMedia/scrollwrite';
export const FEED_FILES = new Set(['latest.yml', 'latest-mac.yml']);

/**
 * electron-updater reads latest.yml next to the installers. The paid feed serves that file from behind the licence
 * check, so its relative file names are made absolute (pointing at the GitHub release) before it is returned.
 */
export function absolutizeFeed(yml: string, tag: string, repo = RELEASE_REPO): string {
  const base = `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/`;
  return yml.replace(/^(\s*(?:-\s+)?(?:url|path):\s*)(['"]?)([^'"\s]+)\2\s*$/gm, (line, head: string, _q, value: string) =>
    /^https?:\/\//i.test(value) ? line : `${head}${base}${encodeURIComponent(value)}`
  );
}

// ---------------- managed FFmpeg ----------------
// Each entry is a plain executable published as a GitHub release asset (one release per FFmpeg build, marked as a
// pre-release so it never becomes the app's "latest" release), with its SHA-256 and the URL of its exact
// corresponding source (FFmpeg builds are GPL: the source must be offered alongside them).

export type FfmpegBinary = { url: string; sha256: string; size: number };
export type FfmpegBuild = { version: string; ffmpeg: FfmpegBinary; ffprobe: FfmpegBinary; source: string };

/** Keyed by `${process.platform}-${process.arch}`. Empty until a verified build is published. */
export const FFMPEG_FEED: Record<string, FfmpegBuild> = {};

export function ffmpegBuildFor(platform: string, arch: string): FfmpegBuild | null {
  return FFMPEG_FEED[`${platform}-${arch}`] ?? null;
}
