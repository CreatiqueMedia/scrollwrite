import { NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";

const execFileAsync = promisify(execFile);

const CANDIDATE_PATHS = [
  "/opt/homebrew/bin/ffmpeg",
  "/usr/local/bin/ffmpeg",
  "/usr/bin/ffmpeg",
];

function findFfmpegBinary(): string | null {
  for (const candidate of CANDIDATE_PATHS) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // Continue checking candidates
    }
  }
  return null;
}

function findBrewBinary(): string | null {
  for (const candidate of ["/opt/homebrew/bin/brew", "/usr/local/bin/brew"]) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // Continue checking candidates
    }
  }
  return null;
}

export async function GET() {
  const binaryPath = findFfmpegBinary();
  const brewPath = findBrewBinary();

  if (!binaryPath) {
    return NextResponse.json({
      installed: false,
      binaryPath: null,
      brewAvailable: Boolean(brewPath),
      brewPath,
      version: null,
    });
  }

  try {
    const { stdout } = await execFileAsync(binaryPath, ["-version"], { timeout: 5000 });
    const firstLine = (stdout.split(/\r?\n/)[0] || "").trim();
    return NextResponse.json({
      installed: true,
      binaryPath,
      brewAvailable: Boolean(brewPath),
      brewPath,
      version: firstLine || "ffmpeg available",
    });
  } catch (err) {
    return NextResponse.json({
      installed: false,
      binaryPath,
      brewAvailable: Boolean(brewPath),
      brewPath,
      version: null,
      error: err instanceof Error ? err.message : "Failed to inspect ffmpeg version",
    });
  }
}
