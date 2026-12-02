/**
 * A picked file as a small square image (256 px, centre-cropped, WebP or JPEG), as base64: what the relay keeps for a token image.
 * A big photo becomes a few KB, so it uploads in a blink.
 */
export async function squareImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
  bitmap.close();
  // WebP where the browser can make it (Safari can't: JPEG there).
  for (const [type, quality] of [["image/webp", 0.85], ["image/webp", 0.6], ["image/jpeg", 0.85], ["image/jpeg", 0.6]] as const) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality));
    if (blob && blob.type === type && blob.size <= 38 * 1024) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = "";
      for (const b of bytes) bin += String.fromCharCode(b);
      return btoa(bin);
    }
  }
  throw new Error("Couldn't shrink this picture. Try another one.");
}
