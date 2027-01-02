import { normalizeRecipeCategory } from './recipeOrganization';
import type { RenderedPageImage } from './pdfPageRenderer';
import {
  matchIngredientToCatalog,
  suggestCategoryFromTitle,
  type ParsedIngredientDraft,
  type ParsedRecipeDraft,
} from './recipePdfParser';
import { supabase } from './supabase';
import { isValidCelsius, roundCanonicalCelsius } from './temperature';
import type { Language, UnifiedIngredient } from '../types/database';

export type AiExtractionErrorCode =
  | 'AI_NOT_CONFIGURED'
  | 'AI_RATE_LIMITED'
  | 'FUNCTION_UNAVAILABLE'
  | 'UNAUTHORIZED'
  | 'ABORTED'
  | 'UNKNOWN';

export class AiExtractionError extends Error {
  code: AiExtractionErrorCode;

  constructor(code: AiExtractionErrorCode, message: string) {
    super(message);
    this.name = 'AiExtractionError';
    this.code = code;
  }
}

interface RawAiIngredient {
  rawLine?: string;
  cleanName?: string;
  cantidadG?: number;
  originalMeasureNote?: string | null;
  needsGramReview?: boolean;
}

interface RawAiRecipe {
  title?: string;
  sourcePage?: number;
  category?: string | null;
  tempHornoC?: number | null;
  steps?: string;
  ingredients?: RawAiIngredient[];
}

const PAGES_PER_AI_BATCH = 3;
const FREE_TIER_PACING_MS = 1200;

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('AI extraction aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort() {
      window.clearTimeout(timer);
      reject(new DOMException('AI extraction aborted', 'AbortError'));
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Calls the `extract-recipes` Supabase Edge Function in polite batches of up to 3 page images,
 * then deterministically matches every extracted ingredient against `tca_venezuela` + `custom_ingredients`.
 */
export async function extractRecipesWithAi(params: {
  pages: RenderedPageImage[];
  catalog: UnifiedIngredient[];
  language: Language;
  onProgress?: (processedPages: number, totalPages: number) => void;
  signal?: AbortSignal;
}): Promise<ParsedRecipeDraft[]> {
  const { pages, catalog, language, onProgress, signal } = params;

  if (!supabase) {
    throw new AiExtractionError('FUNCTION_UNAVAILABLE', 'Supabase is not configured');
  }

  const drafts: ParsedRecipeDraft[] = [];
  let processed = 0;

  for (let start = 0; start < pages.length; start += PAGES_PER_AI_BATCH) {
    if (signal?.aborted) {
      throw new AiExtractionError('ABORTED', 'AI extraction cancelled');
    }

    const batch = pages.slice(start, start + PAGES_PER_AI_BATCH);
    onProgress?.(Math.min(processed + 1, pages.length), pages.length);

    let data: unknown = null;
    let error: unknown = null;

    // Client-side resilience: retry once after a short wait if Gemini hits a transient 503 spike
    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal?.aborted) {
        throw new AiExtractionError('ABORTED', 'AI extraction cancelled');
      }

      const invokeRes = await supabase.functions.invoke('extract-recipes', {
        body: {
          pages: batch,
          language,
        },
      });

      data = invokeRes.data;
      error = invokeRes.error;

      if (!error) break;

      const ctx = (error as { context?: Response }).context;
      let errText = String((error as { message?: string }).message ?? '');
      let errCode = '';
      if (ctx && typeof ctx.json === 'function') {
        try {
          const cloned = (await ctx.clone().json()) as { code?: string; error?: string };
          if (cloned.code) errCode = cloned.code;
          if (cloned.error) errText = cloned.error;
        } catch {
          // ignore
        }
      }

      const isTransient503 =
        ctx?.status === 503 ||
        errCode === 'AI_OVERLOADED' ||
        errText.includes('(503)') ||
        errText.includes('UNAVAILABLE') ||
        errText.toLowerCase().includes('high demand');

      if (isTransient503 && attempt === 0) {
        await sleepWithAbort(3000, signal);
        continue;
      }
      break;
    }

    if (signal?.aborted) {
      throw new AiExtractionError('ABORTED', 'AI extraction cancelled');
    }

    if (error) {
      // Inspect Supabase FunctionsHttpError response body (JSON or plain text) so errors are never opaque
      let parsedCode: string | null = null;
      let parsedMessage = (error as { message?: string }).message || 'Edge Function error';

      const ctx = (error as { context?: Response }).context;
      if (ctx) {
        try {
          const rawText = await ctx.clone().text();
          if (rawText) {
            try {
              const errBody = JSON.parse(rawText) as { code?: string; error?: string; message?: string };
              if (errBody.code) parsedCode = errBody.code;
              if (errBody.error) parsedMessage = errBody.error;
              else if (errBody.message) parsedMessage = `HTTP ${ctx.status}: ${errBody.message}`;
              else parsedMessage = `HTTP ${ctx.status}: ${rawText.slice(0, 240)}`;
            } catch {
              parsedMessage = `HTTP ${ctx.status}: ${rawText.slice(0, 240)}`;
            }
          } else {
            parsedMessage = `HTTP ${ctx.status}: ${parsedMessage}`;
          }
        } catch {
          if (ctx.status) {
            parsedMessage = `HTTP ${ctx.status}: ${parsedMessage}`;
          }
        }
      }

      if (parsedCode === 'AI_NOT_CONFIGURED') {
        throw new AiExtractionError('AI_NOT_CONFIGURED', parsedMessage);
      }
      if (parsedCode === 'AI_RATE_LIMITED' || ctx?.status === 429) {
        throw new AiExtractionError('AI_RATE_LIMITED', parsedMessage);
      }
      if (parsedCode === 'UNAUTHORIZED' || ctx?.status === 401) {
        throw new AiExtractionError('UNAUTHORIZED', parsedMessage);
      }
      if (
        ctx?.status === 404 ||
        parsedMessage.toLowerCase().includes('failed to send a request') ||
        parsedMessage.toLowerCase().includes('not found')
      ) {
        throw new AiExtractionError('FUNCTION_UNAVAILABLE', parsedMessage);
      }

      throw new AiExtractionError('UNKNOWN', parsedMessage);
    }

    const rawRecipes = Array.isArray((data as { recipes?: unknown[] })?.recipes)
      ? ((data as { recipes: RawAiRecipe[] }).recipes)
      : [];

    for (let rIdx = 0; rIdx < rawRecipes.length; rIdx++) {
      const raw = rawRecipes[rIdx];
      const title = typeof raw.title === 'string' ? raw.title.trim() : '';
      const rawIngs = Array.isArray(raw.ingredients) ? raw.ingredients : [];
      if (!title && rawIngs.length === 0) continue;

      const parsedIngredients: ParsedIngredientDraft[] = rawIngs
        .map((ing, iIdx) => {
          const rawLine = (ing.rawLine ?? ing.cleanName ?? '').trim();
          const cleanName = (ing.cleanName ?? ing.rawLine ?? '').trim();
          if (!rawLine && !cleanName) return null;

          const qty =
            typeof ing.cantidadG === 'number' && Number.isFinite(ing.cantidadG) && ing.cantidadG >= 0
              ? Math.round(ing.cantidadG * 100) / 100
              : 0;

          const match = matchIngredientToCatalog(cleanName, catalog);

          return {
            localId: `ai-ing-${start}-${rIdx}-${iIdx}-${Date.now()}`,
            rawLine: rawLine || cleanName,
            extractedName: cleanName || rawLine,
            cantidad_g: qty,
            originalMeasureNote:
              typeof ing.originalMeasureNote === 'string' &&
              ing.originalMeasureNote.trim().length > 0
                ? ing.originalMeasureNote.trim()
                : null,
            needsGramReview: Boolean(ing.needsGramReview) || qty <= 0,
            matchedIngredient: match.matchedIngredient,
            confidence: match.confidence,
          } satisfies ParsedIngredientDraft;
        })
        .filter((item): item is ParsedIngredientDraft => item !== null);

      if (parsedIngredients.length === 0) continue;

      const normalizedCategory =
        normalizeRecipeCategory(raw.category) ?? suggestCategoryFromTitle(title);

      const rawTemp =
        typeof raw.tempHornoC === 'number' &&
        Number.isFinite(raw.tempHornoC) &&
        isValidCelsius(raw.tempHornoC)
          ? roundCanonicalCelsius(raw.tempHornoC)
          : null;

      drafts.push({
        localId: `ai-draft-${start}-${rIdx}-${Date.now()}`,
        selected: true,
        title: title || `Receta ${drafts.length + 1}`,
        description: typeof raw.steps === 'string' ? raw.steps.trim() : '',
        categoria: normalizedCategory,
        tempHornoC: rawTemp,
        sourcePage: typeof raw.sourcePage === 'number' ? raw.sourcePage : batch[0]?.pageNumber ?? null,
        ingredients: parsedIngredients,
      });
    }

    processed += batch.length;
    onProgress?.(processed, pages.length);

    // Polite pacing between batches to stay comfortably inside Google AI Studio free-tier RPM
    if (start + PAGES_PER_AI_BATCH < pages.length) {
      await sleepWithAbort(FREE_TIER_PACING_MS, signal);
    }
  }

  return drafts;
}
