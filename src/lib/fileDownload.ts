/**
 * Saves text as a file in the browser. Returns false where there is no
 * browser download (iOS and Android apps), so callers can say so instead of
 * claiming a file was saved.
 */
export function downloadTextFile(content: string, filename: string, mimeType: string): boolean {
  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined'
  ) {
    return false;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}
