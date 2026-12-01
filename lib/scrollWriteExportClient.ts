"use client";

export const STORAGE_KEY_SCROLLWRITE_FOLDER_INIT =
  "scrollwrite_profile_folder_initialized_v1";

export interface SaveToScrollWriteResult {
  savedToProfileFolder: boolean;
  folderPath?: string;
  filePath?: string;
  filename: string;
}

export async function saveExportedVideoToScrollWriteFolder(options: {
  blob: Blob;
  filename: string;
  onProgress?: (percent: number, stage: string) => void;
}): Promise<SaveToScrollWriteResult> {
  const { blob, filename, onProgress } = options;
  onProgress?.(82, "Preparing ScrollWrite profile folder...");

  const formData = new FormData();
  formData.append("filename", filename);
  formData.append("file", blob, filename);

  onProgress?.(90, "Writing video to ~/ScrollWrite...");

  try {
    const response = await fetch("/api/export-file", {
      method: "POST",
      body: formData,
    });

    if (response.ok) {
      const data = (await response.json()) as {
        folderPath?: string;
        filePath?: string;
        filename?: string;
      };
      try {
        window.localStorage.setItem(STORAGE_KEY_SCROLLWRITE_FOLDER_INIT, "true");
      } catch {
        // Ignore storage errors
      }
      onProgress?.(100, `Saved to ${data.folderPath || "ScrollWrite"}`);
      return {
        savedToProfileFolder: true,
        folderPath: data.folderPath,
        filePath: data.filePath,
        filename: data.filename || filename,
      };
    }
  } catch {
    // Fallback to download if route is unavailable
  }

  onProgress?.(95, "Starting browser download...");
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);

  try {
    window.localStorage.setItem(STORAGE_KEY_SCROLLWRITE_FOLDER_INIT, "true");
  } catch {
    // Ignore storage errors
  }

  onProgress?.(100, "Export complete");
  return {
    savedToProfileFolder: false,
    filename,
  };
}
