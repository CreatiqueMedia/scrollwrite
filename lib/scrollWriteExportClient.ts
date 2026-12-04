"use client";

export const STORAGE_KEY_SCROLLWRITE_FOLDER_INIT = "scrollwrite_profile_folder_initialized_v1";

/** Headers every state-changing call to the local API must carry (see lib/server/local.ts guardLocal). */
export const LOCAL_API_HEADERS = { "X-ScrollWrite": "1" } as const;

export interface SaveToScrollWriteResult {
  savedToProfileFolder: boolean;
  folderPath?: string;
  filePath?: string;
  filename: string;
}

/** Uploads a file to ~/Documents/ScrollWrite (or its clips/ folder) on the local server; throws if that fails. */
export async function uploadToLocalFolder(
  file: Blob,
  filename: string,
  folder: "exports" | "clips" = "exports"
): Promise<{ filePath: string; folderPath: string; filename: string; bytesWritten: number }> {
  const response = await fetch("/api/export-file", {
    method: "POST",
    headers: {
      ...LOCAL_API_HEADERS,
      "Content-Type": "application/octet-stream",
      "X-Filename": encodeURIComponent(filename),
      ...(folder === "clips" ? { "X-Folder": "clips" } : {}),
    },
    body: file,
  });
  const data = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    filePath?: string;
    folderPath?: string;
    filename?: string;
    bytesWritten?: number;
  };
  if (!response.ok || !data.ok || !data.filePath) {
    throw new Error(data.error || `Local save failed (HTTP ${response.status})`);
  }
  return {
    filePath: data.filePath,
    folderPath: data.folderPath || "",
    filename: data.filename || filename,
    bytesWritten: data.bytesWritten || 0,
  };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Saves to the local ScrollWrite folder when the local server answers, otherwise downloads in the browser. */
export async function saveExportedVideoToScrollWriteFolder(options: {
  blob: Blob;
  filename: string;
  onProgress?: (percent: number, stage: string) => void;
}): Promise<SaveToScrollWriteResult> {
  const { blob, filename, onProgress } = options;
  onProgress?.(90, "Writing video to ~/Documents/ScrollWrite...");
  try {
    const saved = await uploadToLocalFolder(blob, filename);
    try {
      window.localStorage.setItem(STORAGE_KEY_SCROLLWRITE_FOLDER_INIT, "true");
    } catch {
      // storage may be blocked (sandboxed frame)
    }
    onProgress?.(100, `Saved to ${saved.folderPath || "ScrollWrite"}`);
    return { savedToProfileFolder: true, folderPath: saved.folderPath, filePath: saved.filePath, filename: saved.filename };
  } catch {
    // no local server (installed PWA on a phone, static hosting): download instead
  }
  onProgress?.(95, "Starting browser download...");
  downloadBlob(blob, filename);
  onProgress?.(100, "Export complete");
  return { savedToProfileFolder: false, filename };
}
