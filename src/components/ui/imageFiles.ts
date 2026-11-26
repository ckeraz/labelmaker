/** File-picker `accept` value for label images. */
export const PNG_JPG_ACCEPT = "image/png,image/jpeg,.png,.jpg,.jpeg";

/** Longest side kept for uploads. 2000 px is ~170 mm at 300 dpi — larger than any label. */
const MAX_SIDE_PX = 2000;

export interface ReadImage {
  name: string;
  mime: "image/png" | "image/jpeg";
  dataUrl: string;
  widthPx: number;
  heightPx: number;
}

/** PNG or JPEG by MIME type, falling back to the extension when the browser gives none. */
export function pngOrJpegMime(file: File): ReadImage["mime"] | null {
  if (file.type === "image/png") return "image/png";
  if (file.type === "image/jpeg") return "image/jpeg";
  if (file.type !== "") return null;
  const name = file.name.toLowerCase();
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  return null;
}

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

/**
 * Read a PNG/JPG for use on a label. Images larger than 2000 px on their
 * longest side are scaled down (PNG stays PNG, so transparency is kept) to
 * keep templates, autosave and print/PDF output small.
 */
export async function readPngOrJpg(file: File): Promise<ReadImage> {
  const mime = pngOrJpegMime(file);
  if (!mime) throw new Error(`${file.name} is not a PNG or JPG image.`);
  let dataUrl = await readDataUrl(file);
  const img = new Image();
  img.src = dataUrl;
  try {
    await img.decode();
  } catch {
    throw new Error(`${file.name} could not be opened as an image.`);
  }
  let widthPx = img.naturalWidth;
  let heightPx = img.naturalHeight;
  const scale = MAX_SIDE_PX / Math.max(widthPx, heightPx);
  if (scale < 1) {
    widthPx = Math.round(widthPx * scale);
    heightPx = Math.round(heightPx * scale);
    const canvas = document.createElement("canvas");
    canvas.width = widthPx;
    canvas.height = heightPx;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, widthPx, heightPx);
      dataUrl = canvas.toDataURL(mime, 0.92);
    } else {
      widthPx = img.naturalWidth;
      heightPx = img.naturalHeight;
    }
  }
  return { name: file.name, mime, dataUrl, widthPx, heightPx };
}
