import { NextResponse } from "next/server";
import { spawn } from "node:child_process";
import fs from "node:fs";

function findBrewBinary(): string | null {
  for (const candidate of ["/opt/homebrew/bin/brew", "/usr/local/bin/brew"]) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // Continue
    }
  }
  return null;
}

export async function POST() {
  const brewPath = findBrewBinary();
  if (!brewPath) {
    return NextResponse.json(
      {
        ok: false,
        error: "Homebrew was not found at /opt/homebrew/bin/brew or /usr/local/bin/brew. Install Homebrew first or install ffmpeg manually.",
      },
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };

      send({ percent: 10, stage: "Starting Homebrew ffmpeg install..." });

      const child = spawn(brewPath, ["install", "ffmpeg"], {
        env: {
          ...process.env,
          PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || "/usr/bin:/bin"}`,
        },
      });

      let progress = 15;
      const timer = setInterval(() => {
        progress = Math.min(90, progress + 7);
        send({ percent: progress, stage: "Installing ffmpeg packages..." });
      }, 1500);

      let stderrTail = "";
      child.stderr.on("data", (chunk: Buffer) => {
        stderrTail = (stderrTail + chunk.toString()).slice(-1000);
      });

      child.on("error", (err) => {
        clearInterval(timer);
        send({ percent: 100, stage: "Install failed", ok: false, error: err.message });
        controller.close();
      });

      child.on("close", (code) => {
        clearInterval(timer);
        if (code === 0) {
          send({ percent: 100, stage: "FFmpeg installed successfully.", ok: true });
        } else {
          send({
            percent: 100,
            stage: "FFmpeg installation exited with an error.",
            ok: false,
            error: stderrTail.trim() || `brew exited with code ${code}`,
          });
        }
        controller.close();
      });
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
