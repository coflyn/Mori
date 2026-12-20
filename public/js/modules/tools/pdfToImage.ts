// pdfToImage.js — Convert PDF pages into high quality images (JPG or PNG)
// Uses pdf.js, fully offline
import { ensurePdfJs } from "./pdfCompressor.ts";

// Returns { pages: [{ pageNum, blob, width, height }], numPages, totalSize }; scale 1.5 = standard, 2 = HD
export async function pdfToImages(
  file: unknown,
  {
    format = "image/jpeg",
    scale = 1.5,
    quality = 0.92,
    onProgress = null,
  }: { format?: string; scale?: number; quality?: number; onProgress?: ((current: number, total: number) => void) | null } = {},
) {
  if (!file || !(file instanceof Blob || file instanceof File)) {
    throw new Error("Invalid PDF file provided.");
  }

  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("pdfToImages requires a DOM environment.");
  }

  await ensurePdfJs();

  const pdfjs = window.pdfjsLib;
  if (!pdfjs) {
    throw new Error("PDF rendering engine is not available.");
  }

  pdfjs.GlobalWorkerOptions.workerSrc = "js/vendor/pdf.worker.min.js";

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(arrayBuffer),
    cMapPacked: true,
  });

  const pdfDoc = await loadingTask.promise;
  const numPages = pdfDoc.numPages;

  if (!numPages || numPages === 0) {
    throw new Error("PDF document has no readable pages.");
  }

  const pages = [];
  let totalSize = 0;

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    onProgress?.(pageNum, numPages);

    // Yield to browser event loop for UI responsiveness
    await new Promise((resolve) => setTimeout(resolve, 0));

    const page = await pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext("2d")!;

    if (format === "image/jpeg") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    await page.render({
      canvasContext: ctx,
      viewport,
    }).promise;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, format, quality),
    );

    if (blob) {
      pages.push({
        pageNum,
        blob,
        width: canvas.width,
        height: canvas.height,
      });
      totalSize += blob.size;
    }

    // Clean up canvas memory
    canvas.width = 0;
    canvas.height = 0;
  }

  return {
    pages,
    numPages,
    totalSize,
  };
}
