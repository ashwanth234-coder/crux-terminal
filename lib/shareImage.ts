/**
 * Shares an image: the phone's share sheet where the browser can share files (X, Telegram, Photos…), else a download.
 * `source`: an image URL (fetched) or a Blob already made (a canvas card). Closing the share sheet is not an error.
 */
export async function shareImage(source: string | Blob, fileName: string, text: string): Promise<void> {
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  const file = new File([blob], fileName, { type: blob.type || "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text });
      return;
    }
  } catch (e) {
    if ((e as Error)?.name === "AbortError") return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** An X post with the text filled in (the image is attached by the trader: X's web intent can't carry one). */
export const xPostUrl = (text: string) => `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
