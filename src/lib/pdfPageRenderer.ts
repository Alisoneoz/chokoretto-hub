/**
 * Client-side PDF page metadata, flexible page-range parsing, PDF-to-JPEG canvas rendering,
 * and photo compression helpers for Hybrid AI + Local recipe importing.
 */

export interface RenderedPageImage {
  pageNumber: number;
  mimeType: 'image/jpeg';
  /** Base64 payload WITHOUT the `data:image/jpeg;base64,` prefix */
  base64Data: string;
}

const MAX_RENDER_DIMENSION_PX = 1400;
const JPEG_QUALITY = 0.78;

/**
 * Quickly reads the total page count of a local PDF file using lazy-loaded `pdfjs-dist`.
 */
export async function getPdfPageCount(file: File): Promise<number> {
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const numPages = pdf.numPages;
  await loadingTask.destroy();
  return numPages;
}

/**
 * Parses a human-friendly page range string such as "", "1-10", or "6, 12-15, 49"
 * into a sorted, deduplicated list of 1-indexed page numbers within [1, totalPages].
 */
export function parsePageRangeInput(
  rawInput: string,
  totalPages: number
): { pages: number[]; isValid: boolean } {
  if (totalPages < 1) return { pages: [], isValid: false };

  const trimmed = rawInput.trim();
  if (trimmed === '') {
    return {
      pages: Array.from({ length: totalPages }, (_, idx) => idx + 1),
      isValid: true,
    };
  }

  const pageSet = new Set<number>();
  const tokens = trimmed.split(/[,;]+/).map((t) => t.trim()).filter(Boolean);

  if (tokens.length === 0) {
    return { pages: [], isValid: false };
  }

  for (const token of tokens) {
    const rangeMatch = token.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 1 ||
        end < start ||
        end > totalPages
      ) {
        return { pages: [], isValid: false };
      }
      for (let p = start; p <= end; p++) {
        pageSet.add(p);
      }
      continue;
    }

    if (/^\d+$/.test(token)) {
      const single = Number(token);
      if (!Number.isInteger(single) || single < 1 || single > totalPages) {
        return { pages: [], isValid: false };
      }
      pageSet.add(single);
      continue;
    }

    return { pages: [], isValid: false };
  }

  const pages = Array.from(pageSet).sort((a, b) => a - b);
  return { pages, isValid: pages.length > 0 };
}

/**
 * Renders specific 1-indexed PDF pages to lightweight JPEG base64 images via HTML5 Canvas.
 * Supports immediate AbortSignal cancellation between pages.
 */
export async function renderPdfPagesToJpeg(
  file: File,
  pageNumbers: number[],
  onProgress?: (currentIndex: number, totalSelected: number) => void,
  signal?: AbortSignal
): Promise<RenderedPageImage[]> {
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  if (signal?.aborted) {
    throw new DOMException('PDF rendering aborted', 'AbortError');
  }

  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  if (signal?.aborted) {
    throw new DOMException('PDF rendering aborted', 'AbortError');
  }

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const rendered: RenderedPageImage[] = [];

  try {
    for (let i = 0; i < pageNumbers.length; i++) {
      if (signal?.aborted) {
        throw new DOMException('PDF rendering aborted', 'AbortError');
      }

      const pageNumber = pageNumbers[i];
      onProgress?.(i + 1, pageNumbers.length);

      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const longestSide = Math.max(baseViewport.width, baseViewport.height, 1);
      const scale = Math.min(2.0, MAX_RENDER_DIMENSION_PX / longestSide);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Could not initialize 2D canvas context');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvas,
        canvasContext: ctx,
        viewport,
      }).promise;

      const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
      const base64Data = dataUrl.split(',')[1] ?? '';

      rendered.push({
        pageNumber,
        mimeType: 'image/jpeg',
        base64Data,
      });

      // Release canvas memory eagerly on large PDFs
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    await loadingTask.destroy();
  }

  return rendered;
}

/**
 * Compresses an uploaded recipe photo/screenshot (JPG/PNG/WebP) to a lightweight JPEG base64 payload.
 */
export async function compressImageFileToJpeg(
  file: File,
  pageNumber: number
): Promise<RenderedPageImage> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode image: ${file.name}`));
      el.src = objectUrl;
    });

    const longestSide = Math.max(img.naturalWidth, img.naturalHeight, 1);
    const ratio =
      longestSide > MAX_RENDER_DIMENSION_PX
        ? MAX_RENDER_DIMENSION_PX / longestSide
        : 1;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    const base64Data = dataUrl.split(',')[1] ?? '';

    canvas.width = 0;
    canvas.height = 0;

    return {
      pageNumber,
      mimeType: 'image/jpeg',
      base64Data,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
