import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const runtime = "nodejs";

function sanitizeFilename(input: unknown): string {
  const raw = typeof input === "string" && input.trim().length > 0
    ? input.trim()
    : `scrollwrite-export-${Date.now()}.webm`;
  const base = path.basename(raw).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base || `scrollwrite-export-${Date.now()}.webm`;
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    const scrollWriteDir = path.join(os.homedir(), "ScrollWrite");
    await fs.mkdir(scrollWriteDir, { recursive: true });

    let filename = `scrollwrite-export-${Date.now()}.webm`;
    let fileBuffer: Buffer | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      filename = sanitizeFilename(formData.get("filename"));
      const fileEntry = formData.get("file");
      if (fileEntry && typeof fileEntry === "object" && "arrayBuffer" in fileEntry) {
        const ab = await (fileEntry as Blob).arrayBuffer();
        fileBuffer = Buffer.from(ab);
      } else {
        const base64Data = formData.get("base64");
        if (typeof base64Data === "string" && base64Data.length > 0) {
          fileBuffer = Buffer.from(base64Data, "base64");
        }
      }
    } else {
      const body = await req.json().catch(() => null);
      if (body && typeof body === "object") {
        filename = sanitizeFilename(body.filename);
        if (typeof body.base64 === "string" && body.base64.length > 0) {
          fileBuffer = Buffer.from(body.base64, "base64");
        } else if (typeof body.content === "string") {
          fileBuffer = Buffer.from(body.content, "utf8");
        }
      }
    }

    if (!fileBuffer) {
      return NextResponse.json({ error: "Missing export file payload" }, { status: 400 });
    }

    const outputPath = path.join(scrollWriteDir, filename);
    await fs.writeFile(outputPath, fileBuffer);

    return NextResponse.json({
      ok: true,
      folderName: "ScrollWrite",
      folderPath: scrollWriteDir,
      filePath: outputPath,
      filename,
      bytesWritten: fileBuffer.byteLength,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save export file";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
