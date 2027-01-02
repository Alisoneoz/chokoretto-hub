/**
 * Client-side PDF text extractor powered by lazily loaded `pdfjs-dist`.
 * Handles both single-column documents and 2-column culinary slide decks
 * (e.g., Ingredients on left, Procedure on right) by analyzing (x, y) coordinates,
 * font sizes, vertical column gutters, and repeating header/footer boilerplate.
 */

export interface PdfExtractionResult {
  pageCount: number;
  /** Full extracted text with `--- PAGE N ---` and `--- TITLE: ... ---` markers */
  text: string;
  /** Total non-whitespace characters extracted across all pages */
  charCount: number;
  /** True when the PDF appears to be scanned images with little or no selectable text */
  likelyScanned: boolean;
}

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  hasEOL?: boolean;
}

interface PositionedItem {
  str: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
}

interface ReconstructedLine {
  text: string;
  x: number;
  endX: number;
  y: number;
  maxFontSize: number;
}

const SIDE_BY_SIDE_HEADER_REGEX =
  /^(?:ingredientes?|ingredients?|procedimiento|preparaci[oó]n|elaboraci[oó]n|m[eé]todo|method|instructions?|montaje|armado)\s*:?$/i;

const TRIVIA_HEADER_REGEX =
  /^(?:¿?\s*sab[ií]as\s+que|dato\s+curioso|curiosidad|did\s+you\s+know)/i;

const BULLET_PREFIX_REGEX = /^(?:[•·▪◦►‣*-]|\d+[.)])\s+/;

const FOOTER_NOISE_REGEX =
  /^(?:clase\s+\d+\s*:|p[aá]gina\s+\d+|page\s+\d+|\d+\s*(?:de|\/|of)\s*\d+$)/i;

/**
 * Groups positioned text items within a single column region into ordered horizontal lines.
 */
function buildColumnLines(items: PositionedItem[]): ReconstructedLine[] {
  if (items.length === 0) return [];

  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3.5) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: Array<{ y: number; items: PositionedItem[] }> = [];
  for (const item of sorted) {
    const lastRow = rows[rows.length - 1];
    const tolerance = Math.max(3.5, Math.min(item.fontSize * 0.45, 9));
    if (lastRow && Math.abs(lastRow.y - item.y) <= tolerance) {
      lastRow.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  return rows
    .map((row) => {
      row.items.sort((a, b) => a.x - b.x);
      let text = '';
      let prevEndX: number | null = null;
      let maxFontSize = 0;

      for (const piece of row.items) {
        if (piece.fontSize > maxFontSize) maxFontSize = piece.fontSize;
        if (prevEndX !== null) {
          const gap = piece.x - prevEndX;
          if (gap > 1.8 && !text.endsWith(' ') && !piece.str.startsWith(' ')) {
            text += ' ';
          }
        }
        text += piece.str;
        prevEndX = piece.x + piece.width;
      }

      const first = row.items[0];
      const last = row.items[row.items.length - 1];
      return {
        text: text.replace(/\s+/g, ' ').trim(),
        x: first.x,
        endX: last.x + last.width,
        y: row.y,
        maxFontSize,
      };
    })
    .filter((line) => line.text.length > 0);
}

/**
 * Joins wrapped continuation lines that belong to a bulleted ingredient item
 * (e.g. "• 220 gramos de queso" + "Mascarpones") OR a numbered procedure step
 * (e.g. "2. En un Bowl, disolver..." + "huevos, y el resto del azúcar.").
 */
function joinWrappedBulletLines(lines: ReconstructedLine[]): string[] {
  const result: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const current = lines[i];
    const prev = i > 0 ? lines[i - 1] : null;
    const prevText = result.length > 0 ? result[result.length - 1] : null;

    const prevIsListItem =
      prevText !== null &&
      (/^[•·▪◦►‣*-]\s+/.test(prevText) || /^\d+[.)]\s+/.test(prevText));

    const isContinuation =
      prev !== null &&
      prevIsListItem &&
      !BULLET_PREFIX_REGEX.test(current.text) &&
      !SIDE_BY_SIDE_HEADER_REGEX.test(current.text) &&
      !TRIVIA_HEADER_REGEX.test(current.text) &&
      !/^\d+(?:[.,]\d+)?\s*(?:g|gr|gramos|kg|ml|l|taza|cda|cdta)/i.test(current.text) &&
      prev.y - current.y > 0 &&
      prev.y - current.y <= Math.max(prev.maxFontSize * 1.9, 24) &&
      current.x >= prev.x - 6 &&
      current.x <= prev.x + 42 &&
      !(
        current.text.length <= 32 &&
        i + 1 < lines.length &&
        BULLET_PREFIX_REGEX.test(lines[i + 1].text) &&
        prev.y - current.y > prev.maxFontSize * 1.45
      );

    if (isContinuation) {
      result[result.length - 1] = `${prevText} ${current.text}`.replace(/\s+/g, ' ').trim();
    } else {
      result.push(current.text);
    }
  }

  return result;
}

/**
 * Detects if body items on a page form a 2-column layout (such as Ingredients on the left
 * and Procedure on the right) and returns the split X coordinate if found.
 */
function detectTwoColumnSplitX(
  bodyItems: PositionedItem[],
  pageWidth: number
): number | null {
  if (bodyItems.length < 6 || pageWidth <= 0) return null;

  // Signal 1: Explicit "Ingredientes:" and "Procedimiento/Preparación:" sitting at similar Y
  const ingHeader = bodyItems.find((item) =>
    /^(?:ingredientes?|ingredients?)\s*:?$/i.test(item.str.trim())
  );
  const procHeader = bodyItems.find((item) =>
    /^(?:procedimiento|preparaci[oó]n|elaboraci[oó]n|m[eé]todo|method|instructions?)\s*:?$/i.test(
      item.str.trim()
    )
  );

  if (
    ingHeader &&
    procHeader &&
    Math.abs(ingHeader.y - procHeader.y) <= 45 &&
    procHeader.x - ingHeader.x > pageWidth * 0.18
  ) {
    // Place the split just before the right column header
    return procHeader.x - 14;
  }

  // Signal 2: Clear vertical gutter across multiple horizontal rows in the middle third of the page
  const minSplit = pageWidth * 0.28;
  const maxSplit = pageWidth * 0.62;
  const step = 12;

  let bestSplitX: number | null = null;
  let bestScore = 0;

  for (let candidateX = minSplit; candidateX <= maxSplit; candidateX += step) {
    let crossingCount = 0;
    let leftCount = 0;
    let rightCount = 0;

    for (const item of bodyItems) {
      const start = item.x;
      const end = item.x + item.width;
      if (start < candidateX && end > candidateX + 4) {
        crossingCount += 1;
      } else if (end <= candidateX + 4) {
        leftCount += 1;
      } else {
        rightCount += 1;
      }
    }

    if (crossingCount === 0 && leftCount >= 4 && rightCount >= 4) {
      const balanceScore = Math.min(leftCount, rightCount);
      if (balanceScore > bestScore) {
        bestScore = balanceScore;
        bestSplitX = candidateX;
      }
    }
  }

  return bestSplitX;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 12;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

interface RawPageData {
  pageNum: number;
  pageWidth: number;
  pageHeight: number;
  items: PositionedItem[];
}

/**
 * Extracts text page-by-page from a user-selected File using lazily loaded `pdfjs-dist`.
 * Automatically separates 2-column slide layouts, preserves prominent recipe titles via
 * `--- TITLE: ... ---`, joins wrapped bullet lines, and removes repeating school/deck boilerplate.
 */
export async function extractTextFromPdfFile(
  file: File,
  onProgress?: (currentPage: number, totalPages: number) => void,
  signal?: AbortSignal,
  selectedPages?: number[]
): Promise<PdfExtractionResult> {
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  if (signal?.aborted) {
    throw new DOMException('PDF extraction aborted', 'AbortError');
  }

  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  if (signal?.aborted) {
    throw new DOMException('PDF extraction aborted', 'AbortError');
  }

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const totalPdfPages = pdf.numPages;
  const pagesToRead =
    selectedPages && selectedPages.length > 0
      ? selectedPages.filter((p) => p >= 1 && p <= totalPdfPages)
      : Array.from({ length: totalPdfPages }, (_, idx) => idx + 1);

  const pageCount = pagesToRead.length;
  const rawPages: RawPageData[] = [];

  // Pass 1: Collect positioned text items with font sizes across selected pages
  for (let idx = 0; idx < pagesToRead.length; idx++) {
    if (signal?.aborted) {
      await loadingTask.destroy();
      throw new DOMException('PDF extraction aborted', 'AbortError');
    }
    const pageNum = pagesToRead[idx];
    onProgress?.(idx + 1, pageCount);
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();

    const items: PositionedItem[] = [];
    for (const raw of textContent.items as PdfTextItemLike[]) {
      if (typeof raw.str !== 'string' || raw.str.trim().length === 0) continue;
      const t = Array.isArray(raw.transform) ? raw.transform : [12, 0, 0, 12, 0, 0];
      const fontSize =
        typeof raw.height === 'number' && raw.height > 0
          ? raw.height
          : Math.hypot(Number(t[0]) || 0, Number(t[1]) || 0) || 12;

      items.push({
        str: raw.str,
        x: Number(t[4]) || 0,
        y: Number(t[5]) || 0,
        width: typeof raw.width === 'number' ? raw.width : raw.str.length * (fontSize * 0.5),
        fontSize,
      });
    }

    rawPages.push({
      pageNum,
      pageWidth: viewport.width,
      pageHeight: viewport.height,
      items,
    });
  }

  await loadingTask.destroy();

  // Pass 2: Identify repeating deck/school boilerplate lines (appearing on >= 3 pages in top/bottom bands)
  const edgeTextPageFrequency = new Map<string, number>();
  if (pageCount >= 3) {
    for (const p of rawPages) {
      const seenOnPage = new Set<string>();
      const topThreshold = p.pageHeight * 0.78;
      const bottomThreshold = p.pageHeight * 0.14;
      for (const item of p.items) {
        if (item.y >= topThreshold || item.y <= bottomThreshold) {
          const norm = item.str.replace(/\s+/g, ' ').trim().toLowerCase();
          if (norm.length >= 2 && !seenOnPage.has(norm)) {
            seenOnPage.add(norm);
            edgeTextPageFrequency.set(norm, (edgeTextPageFrequency.get(norm) ?? 0) + 1);
          }
        }
      }
    }
  }

  const boilerplateSet = new Set<string>();
  const repeatCutoff = Math.max(3, Math.ceil(pageCount * 0.25));
  for (const [text, count] of edgeTextPageFrequency.entries()) {
    if (count >= repeatCutoff) {
      boilerplateSet.add(text);
    }
  }

  // Pass 3: Reconstruct each page cleanly (Title -> Left Column -> Right Column)
  const pageChunks: string[] = [];
  let nonWhitespaceChars = 0;

  for (const p of rawPages) {
    const topBandY = p.pageHeight * 0.78;
    const bottomBandY = p.pageHeight * 0.12;

    // Filter out repeating school/header/footer boilerplate and bottom slide footers
    const cleanItems = p.items.filter((item) => {
      const trimmed = item.str.replace(/\s+/g, ' ').trim();
      const norm = trimmed.toLowerCase();

      if ((item.y >= topBandY || item.y <= bottomBandY) && boilerplateSet.has(norm)) {
        return false;
      }

      if (item.y <= bottomBandY && FOOTER_NOISE_REGEX.test(trimmed)) {
        return false;
      }

      // Drop bottom-margin slide section/page stamps like "MASAS QUEBRADAS 1" or "CLASE 9: VERRINES"
      if (
        item.y <= p.pageHeight * 0.09 &&
        trimmed.length <= 45 &&
        trimmed === trimmed.toUpperCase()
      ) {
        return false;
      }

      return true;
    });

    if (cleanItems.length === 0) {
      pageChunks.push(`--- PAGE ${p.pageNum} ---`);
      continue;
    }

    const medianFont = computeMedian(cleanItems.map((i) => i.fontSize));
    const titleFontThreshold = Math.max(medianFont * 1.38, 17);

    // Extract prominent title items in the upper 32% of the page
    const titleTopY = p.pageHeight * 0.68;
    const titleItems = cleanItems.filter(
      (item) => item.y >= titleTopY && item.fontSize >= titleFontThreshold
    );
    const titleItemSet = new Set(titleItems);
    const bodyItems = cleanItems.filter((item) => !titleItemSet.has(item));

    const titleLines = buildColumnLines(titleItems)
      .map((l) => l.text)
      .filter((txt) => !SIDE_BY_SIDE_HEADER_REGEX.test(txt) && !FOOTER_NOISE_REGEX.test(txt));
    const pageTitle = titleLines.join(' ').replace(/\s+/g, ' ').trim();

    // Detect 2-column layout in bodyItems (e.g. Ingredients left, Procedure right)
    // First isolate any full-width bottom band (such as "¿Sabías que..." trivia paragraphs
    // that span across both columns below the Ingredients/Procedure zone).
    const splitX = detectTwoColumnSplitX(bodyItems, p.pageWidth);
    let orderedLines: string[];

    if (splitX !== null) {
      const ingHeader = bodyItems.find((item) =>
        /^(?:ingredientes?|ingredients?)\s*:?$/i.test(item.str.trim())
      );
      const procHeader = bodyItems.find((item) =>
        /^(?:procedimiento|preparaci[oó]n|elaboraci[oó]n|m[eé]todo|method|instructions?)\s*:?$/i.test(
          item.str.trim()
        )
      );
      const columnsTopY = Math.max(
        ingHeader?.y ?? p.pageHeight,
        procHeader?.y ?? p.pageHeight
      );

      // Reconstruct full-width horizontal lines below the column headers to detect
      // any full-width bottom section (crossing splitX OR starting with "¿Sabías que...")
      const allBodyLines = buildColumnLines(bodyItems);
      let bottomBandTopY: number | null = null;

      for (const row of allBodyLines) {
        if (row.y >= columnsTopY - 12) continue;

        const isTriviaHeading = TRIVIA_HEADER_REGEX.test(row.text);
        const crossesSplitCleanly =
          row.x < splitX - 18 &&
          row.endX > splitX + 40 &&
          !BULLET_PREFIX_REGEX.test(row.text) &&
          !SIDE_BY_SIDE_HEADER_REGEX.test(row.text);

        if (isTriviaHeading || crossesSplitCleanly) {
          if (bottomBandTopY === null || row.y > bottomBandTopY) {
            bottomBandTopY = row.y + 8;
          }
        }
      }

      const twoColItems =
        bottomBandTopY !== null
          ? bodyItems.filter((item) => item.y > bottomBandTopY!)
          : bodyItems;
      const bottomFullWidthItems =
        bottomBandTopY !== null
          ? bodyItems.filter((item) => item.y <= bottomBandTopY!)
          : [];

      const leftItems = twoColItems.filter((item) => item.x + item.width <= splitX + 6);
      const rightItems = twoColItems.filter((item) => item.x + item.width > splitX + 6);

      const leftLines = joinWrappedBulletLines(buildColumnLines(leftItems));
      const rightLines = joinWrappedBulletLines(buildColumnLines(rightItems));
      const bottomLines = buildColumnLines(bottomFullWidthItems).map((l) => l.text);

      orderedLines = [...leftLines, ...rightLines, ...bottomLines];
    } else {
      orderedLines = joinWrappedBulletLines(buildColumnLines(bodyItems));
    }

    // Filter any remaining boilerplate footer lines
    orderedLines = orderedLines.filter((line) => !FOOTER_NOISE_REGEX.test(line));

    const pageOutputParts = [`--- PAGE ${p.pageNum} ---`];
    if (pageTitle.length >= 2) {
      pageOutputParts.push(`--- TITLE: ${pageTitle} ---`);
    }
    if (orderedLines.length > 0) {
      pageOutputParts.push(orderedLines.join('\n'));
    }

    const pageText = pageOutputParts.join('\n');
    nonWhitespaceChars += orderedLines.join('').replace(/\s+/g, '').length + pageTitle.length;
    pageChunks.push(pageText);
  }

  const avgCharsPerPage = pageCount > 0 ? nonWhitespaceChars / pageCount : 0;
  const likelyScanned = nonWhitespaceChars < 25 || (pageCount >= 2 && avgCharsPerPage < 15);

  return {
    pageCount,
    text: pageChunks.join('\n\n'),
    charCount: nonWhitespaceChars,
    likelyScanned,
  };
}
