/**
 * expo-sharing for the extension. On the phone BECOME opens the share sheet for a recording or for its words. A browser
 * extension has no share sheet; the nearest thing it has is saving the file, so the same call downloads it.
 */
import { readBytes } from "./file-system";

export async function isAvailableAsync() { return true; }
export async function shareAsync(uri: string, options: { mimeType?: string; dialogTitle?: string } = {}) {
  const name = decodeURIComponent(uri.split("/").pop() ?? "BECOME");
  const url = URL.createObjectURL(new Blob([readBytes(uri) as BlobPart], { type: options.mimeType ?? "application/octet-stream" }));
  try {
    const link = document.createElement("a");
    link.href = url; link.download = name; link.style.display = "none";
    document.body.appendChild(link); link.click(); link.remove();
    await new Promise((r) => setTimeout(r, 1000)); // the download has its own copy once it has started
  } finally { URL.revokeObjectURL(url); }
}
