/**
 * Sanitizes a raw string into a safe filename or filename stem.
 */
export function sanitizeFilename(raw: string, fallback = "download"): string {
  const clean = (input: string): string =>
    input
      .trim()
      .toLowerCase()
      .replace(/\.{2,}/g, "-")
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/-+\./g, ".")
      .replace(/^[-.]+|[-.]+$/g, "")
      .slice(0, 120);

  const sanitized = clean(raw);
  if (sanitized.length > 0) {
    return sanitized;
  }

  const sanitizedFallback = clean(fallback);
  return sanitizedFallback.length > 0 ? sanitizedFallback : "download";
}

/**
 * Triggers a browser file download from an in-memory string using an Object URL
 * and revokes the URL immediately after triggering the click.
 */
export function downloadBlobFile(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const downloadAnchor = document.createElement("a");
  downloadAnchor.href = url;
  downloadAnchor.download = sanitizeFilename(filename, "download");
  document.body.appendChild(downloadAnchor);
  try {
    downloadAnchor.click();
  } finally {
    downloadAnchor.remove();
    URL.revokeObjectURL(url);
  }
}
