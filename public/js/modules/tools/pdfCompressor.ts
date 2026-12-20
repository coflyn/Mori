// pdfCompressor.js: shrinks the images inside a PDF with pdf-lib, text and links stay untouched
import { ensurePdfLib } from "../../utils/pdfHelper.ts";

let pdfjsLibPromise: Promise<any> | null = null;
export async function ensurePdfJs() {
  if (typeof window === "undefined") return null;
  if (window.pdfjsLib) return window.pdfjsLib;
  if (!pdfjsLibPromise) {
    pdfjsLibPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "js/vendor/pdf.min.js";
      script.onload = () => {
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            "js/vendor/pdf.worker.min.js";
        }
        resolve(window.pdfjsLib);
      };
      script.onerror = () => {
        pdfjsLibPromise = null;
        reject(new Error("Failed to load pdf.min.js"));
      };
      document.head.appendChild(script);
    });
  }
  return pdfjsLibPromise;
}

type PdfImage = { channels: number; width: number; height: number; jpeg: boolean };

const LEVELS = {
  low: { maxSide: 2200, quality: 0.8 },
  medium: { maxSide: 1600, quality: 0.65 },
  high: { maxSide: 1100, quality: 0.5 },
};

// Returns { name, channels } for images a canvas can redraw safely, otherwise null (CMYK, masks, fax scans)
export function readPdfImage(stream: any, { PDFName, PDFNumber, PDFArray, PDFRawStream }: any): PdfImage | null {
  const dict = stream.dict;
  const get = (key: string) => dict.lookup(PDFName.of(key));
  const is = (value: unknown, name: string) => value === PDFName.of(name);
  if (!is(get("Subtype"), "Image") || get("ImageMask") || get("Decode")) return null;
  if (get("Mask") instanceof PDFArray || get("SMask")?.dict?.has(PDFName.of("Matte"))) return null;

  let filter = get("Filter");
  let parms = get("DecodeParms");
  if (filter instanceof PDFArray) {
    if (filter.size() !== 1) return null;
    filter = filter.lookup(0);
    if (parms instanceof PDFArray) parms = parms.lookup(0);
  }
  if (parms?.keys?.().length) return null;

  let space = get("ColorSpace");
  let channels = is(space, "DeviceRGB") ? 3 : is(space, "DeviceGray") ? 1 : 0;
  if (space instanceof PDFArray && is(space.lookup(0), "ICCBased")) {
    const profile = space.lookup(1);
    channels = profile instanceof PDFRawStream ? profile.dict.lookup(PDFName.of("N"))?.asNumber() : 0;
  }
  const number = (key: string) => (get(key) instanceof PDFNumber ? get(key).asNumber() : 0);
  const image = { channels, width: number("Width"), height: number("Height") };
  if ((channels !== 1 && channels !== 3) || number("BitsPerComponent") !== 8) return null;
  if (is(filter, "DCTDecode")) return { ...image, jpeg: true };
  if (is(filter, "FlateDecode")) return { ...image, jpeg: false };
  return null;
}

async function shrinkImage(
  stream: any,
  image: PdfImage,
  { maxSide, quality }: { maxSide: number; quality: number },
  decode: (stream: any) => { decode(): Uint8Array },
) {
  const { width, height, channels } = image;
  let source: Blob | ImageData;
  if (image.jpeg) {
    source = new Blob([stream.contents], { type: "image/jpeg" });
  } else {
    const raw = decode(stream).decode();
    if (raw.length < width * height * channels) return null;
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let i = 0, j = 0; j < rgba.length; i += channels, j += 4) {
      rgba[j] = raw[i];
      rgba[j + 1] = raw[channels === 3 ? i + 1 : i];
      rgba[j + 2] = raw[channels === 3 ? i + 2 : i];
      rgba[j + 3] = 255;
    }
    source = new ImageData(rgba, width, height);
  }

  const bitmap = await createImageBitmap(source, { imageOrientation: "none" });
  const canvas = document.createElement("canvas");
  try {
    if (bitmap.width !== width || bitmap.height !== height) return null;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size >= stream.contents.length) return null;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}

// blob is null when the PDF cannot be made smaller
export async function compressPdfFile(
  file: unknown,
  {
    level = "medium",
    onProgress = null,
  }: { level?: string; onProgress?: ((current: number, total: number) => void) | null } = {},
) {
  if (!file || !(file instanceof Blob || file instanceof File)) {
    throw new Error("Invalid PDF file provided.");
  }

  await ensurePdfLib();
  const lib = window.PDFLib;
  if (!lib?.PDFDocument) throw new Error("PDF processing engine is not available.");
  const { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } = lib;

  const pdf = await PDFDocument.load(await file.arrayBuffer(), {
    updateMetadata: false,
    ignoreEncryption: true,
  });
  if (pdf.isEncrypted) throw new Error("This PDF is password-protected.");

  const streams: [unknown, any][] = pdf.context
    .enumerateIndirectObjects()
    .filter(([, object]: [unknown, unknown]) => object instanceof PDFRawStream);
  // Transparency masks must stay grayscale
  const masks = new Set(
    streams.flatMap(([, { dict }]) => [dict.get(PDFName.of("SMask")), dict.get(PDFName.of("Mask"))]),
  );
  const images = streams
    .filter(([ref]) => !masks.has(ref))
    .map(([ref, stream]) => ({ ref, stream, image: readPdfImage(stream, lib) }))
    .filter(({ image }) => image) as { ref: unknown; stream: any; image: PdfImage }[];

  for (const [index, { ref, stream, image }] of images.entries()) {
    onProgress?.(index + 1, images.length);
    // Let the progress text paint
    await new Promise((r) => setTimeout(r, 0));
    let small = null;
    try {
      small = await shrinkImage(stream, image, LEVELS[level as keyof typeof LEVELS] || LEVELS.medium, decodePDFRawStream);
    } catch (error) {
      console.warn("[Mori] PDF image kept as is:", error);
    }
    if (!small) continue;
    const dict = stream.dict.clone(pdf.context);
    dict.delete(PDFName.of("DecodeParms"));
    dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
    dict.set(PDFName.of("Width"), pdf.context.obj(small.width));
    dict.set(PDFName.of("Height"), pdf.context.obj(small.height));
    if (image.channels === 1) dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
    pdf.context.assign(ref, PDFRawStream.of(dict, small.bytes));
  }

  const bytes = await pdf.save({ useObjectStreams: true });
  const isSmaller = bytes.length < file.size;
  return {
    blob: isSmaller ? new Blob([bytes], { type: "application/pdf" }) : null,
    originalSize: file.size,
    compressedSize: bytes.length,
    numPages: pdf.getPageCount(),
  };
}
