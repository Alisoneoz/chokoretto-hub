// ============================================================================
// Chokoretto Hub - Supabase Edge Function: `extract-recipes`
// Multimodal recipe extractor powered by Gemini Flash Structured Outputs.
//
// SECURITY & DOMAIN RULES:
// 1. Verifies the caller's Supabase Auth JWT before invoking Gemini.
// 2. Reads `GEMINI_API_KEY` exclusively from Supabase Edge Function secrets.
// 3. Extracts ONLY recipe structure (title, category, temp, ingredients, steps).
//    NEVER generates or estimates nutrition facts; all nutrition calculations
//    remain 100% deterministic from Venezuela's INN TCA + user Pantry.
// 4. Enforces strict batch size limits (max 3 pages per request) and provides
//    a clean hook point for future SaaS monthly page quotas.
//
// DEPLOYMENT:
//   supabase secrets set GEMINI_API_KEY=your_google_ai_studio_key
//   supabase functions deploy extract-recipes
// ============================================================================

// Minimal Deno runtime ambient declaration so local Vite/Node TypeScript editors
// do not flag `Deno.serve` or `Deno.env` inside this Supabase Edge Function.
declare const Deno: {
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
  env: {
    get: (key: string) => string | undefined;
  };
};

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_PAGES_PER_BATCH = 3;
const MAX_BASE64_CHARS_PER_PAGE = 3_500_000; // ~2.5 MB image safety ceiling

const VALID_CATEGORIES = [
  'cakes',
  'pies_tarts',
  'creams_fillings',
  'cookies',
  'chilled_desserts',
  'base_doughs',
  'frostings_glazes',
  'bakery',
  'other',
] as const;

interface IncomingPage {
  pageNumber: number;
  mimeType: string;
  base64Data: string;
}

interface ExtractRequestBody {
  pages?: IncomingPage[];
  language?: 'es' | 'en';
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    recipes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          sourcePage: { type: 'INTEGER' },
          category: {
            type: 'STRING',
            enum: [...VALID_CATEGORIES, 'none'],
          },
          tempHornoC: { type: 'NUMBER', nullable: true },
          steps: { type: 'STRING' },
          ingredients: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                rawLine: { type: 'STRING' },
                cleanName: { type: 'STRING' },
                cantidadG: { type: 'NUMBER' },
                originalMeasureNote: { type: 'STRING', nullable: true },
                needsGramReview: { type: 'BOOLEAN' },
              },
              required: [
                'rawLine',
                'cleanName',
                'cantidadG',
                'needsGramReview',
              ],
            },
          },
        },
        required: ['title', 'sourcePage', 'category', 'steps', 'ingredients'],
      },
    },
  },
  required: ['recipes'],
};

function buildExtractionPrompt(pageNumbers: number[], language: 'es' | 'en'): string {
  const pageList = pageNumbers.join(', ');
  const langInstruction =
    language === 'en'
      ? 'Keep recipe titles, ingredient names, and steps in their original language (do not translate unless unclear).'
      : 'Mantén los títulos, nombres de ingredientes y pasos en su idioma original (español si el documento está en español).';

  return `You are a precision pastry recipe extractor for Chokoretto Hub.
You are given ${pageNumbers.length} page image(s) from a recipe book or photo, corresponding to page numbers: [${pageList}].

TASK:
Extract ONLY actual recipes visible on these pages into the requested JSON schema.

STRICT RULES:
1. IGNORE non-recipe content completely: cover pages, table of contents, school logos/addresses, slide footers ("CLASE 1...", "MASAS QUEBRADAS 1"), page numbers, and decorative trivia/history callouts (e.g. "¿Sabías que...", history blurbs).
2. If a page contains NO recipe ingredients (for example, a cover, index, or pure theory slide), return an empty "recipes" array or omit that page.
3. Read multi-column layouts accurately (e.g., Ingredients column on left, Procedure column on right). Combine sub-components of the same recipe (e.g. "Crema de Queso", "Almíbar de café", "Para decorar") into that single recipe's ingredients list and clean numbered "steps" string.
4. For each ingredient:
   - "rawLine": exact original ingredient text as printed (e.g., "220 gramos de queso Mascarpones" or "2 laminas de gelatina").
   - "cleanName": normalized clean ingredient name fixing obvious typos and removing prep adjectives (e.g., "queso mascarpone", "gelatina sin sabor", "harina de trigo", "azucar blanca", "yema de huevo", "crema de leche").
   - "cantidadG": numeric weight in grams.
     * If printed in grams (g/gr/gramos) -> exact number, "needsGramReview": false, "originalMeasureNote": null.
     * If printed in kg -> multiply by 1000, "needsGramReview": false, "originalMeasureNote": "<qty> kg".
     * If printed in non-gram units (ml, l, cups/tazas, tbsp/cdas, tsp/cdtas, units/huevos, laminas/sheets, pinch/pizca) -> set "needsGramReview": true, put the original measure in "originalMeasureNote" (e.g., "2 láminas", "4 huevos", "1 taza"), and estimate realistic pastry grams in "cantidadG" (1 whole egg = 50, 1 yolk = 18, 1 white = 32, 1 gelatin sheet = 2, 1 ml = 1, 1 tsp = 5, 1 tbsp = 15, or 0 if impossible to estimate).
5. "tempHornoC": baking or cooking temperature in canonical Celsius (number between -40 and 350). If printed in Fahrenheit, convert to Celsius. Use null if no temperature is mentioned.
6. "category": pick the closest pastry category from: ${VALID_CATEGORIES.join(', ')}, or "none" if unsure.
7. "steps": clean numbered preparation instructions only (exclude trivia boxes).
8. NEVER invent or output nutritional values.
9. ${langInstruction}
10. Set "sourcePage" to the corresponding page number from [${pageList}].`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' }, 405);
  }

  // 1. Verify authenticated Supabase user JWT
  const authHeader = req.headers.get('Authorization');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Missing authorization token', code: 'UNAUTHORIZED' }, 401);
  }

  if (supabaseUrl && supabaseAnonKey) {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        Authorization: authHeader,
        apikey: supabaseAnonKey,
      },
    });
    if (!userRes.ok) {
      return jsonResponse({ error: 'Invalid or expired session', code: 'UNAUTHORIZED' }, 401);
    }
  }

  // 2. Check Gemini API key secret
  const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
  if (!geminiApiKey) {
    return jsonResponse(
      {
        error: 'GEMINI_API_KEY secret is not configured in Supabase Edge Functions.',
        code: 'AI_NOT_CONFIGURED',
      },
      503
    );
  }

  // 3. Parse and validate batch payload
  let body: ExtractRequestBody;
  try {
    body = (await req.json()) as ExtractRequestBody;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body', code: 'BAD_REQUEST' }, 400);
  }

  const pages = Array.isArray(body.pages) ? body.pages : [];
  if (pages.length === 0 || pages.length > MAX_PAGES_PER_BATCH) {
    return jsonResponse(
      {
        error: `Provide between 1 and ${MAX_PAGES_PER_BATCH} page images per batch.`,
        code: 'INVALID_BATCH_SIZE',
      },
      400
    );
  }

  for (const p of pages) {
    if (
      typeof p.base64Data !== 'string' ||
      p.base64Data.length === 0 ||
      p.base64Data.length > MAX_BASE64_CHARS_PER_PAGE
    ) {
      return jsonResponse(
        { error: 'Invalid or oversized page image payload.', code: 'PAYLOAD_TOO_LARGE' },
        400
      );
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(p.mimeType)) {
      return jsonResponse(
        { error: 'Unsupported image MIME type.', code: 'UNSUPPORTED_MEDIA_TYPE' },
        400
      );
    }
  }

  // Future SaaS quota hook: call atomic Postgres RPC `consume_ai_pages(userId, pages.length)` here
  // before invoking Gemini, and refund automatically if Gemini returns an error.

  const language: 'es' | 'en' = body.language === 'en' ? 'en' : 'es';
  const model = (Deno.env.get('GEMINI_MODEL') || '').trim() || 'gemini-3.5-flash-lite';
  const pageNumbers = pages.map((p) => Number(p.pageNumber) || 1);

  const parts: Array<Record<string, unknown>> = [
    { text: buildExtractionPrompt(pageNumbers, language) },
  ];

  for (const page of pages) {
    parts.push({ text: `--- PAGE ${page.pageNumber} ---` });
    parts.push({
      inline_data: {
        mime_type: page.mimeType,
        data: page.base64Data,
      },
    });
  }

  // 4. Call Gemini API with bounded per-request timeout + concise fallback chain
  // Keep total attempts bounded so Supabase Edge Function never hits a 504 Gateway Timeout.
  const fallbackModel =
    model === 'gemini-3.5-flash-lite'
      ? 'gemini-3.5-flash'
      : 'gemini-3.5-flash-lite';

  const attemptPlan: Array<{ targetModel: string; delayMs: number }> = [
    { targetModel: model, delayMs: 0 },
    { targetModel: fallbackModel, delayMs: 500 },
    { targetModel: model, delayMs: 1200 },
  ];

  const requestPayload = JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  });

  try {
    let lastStatus = 502;
    let lastErrText = '';
    let resolvedModel = model;
    let geminiRes: Response | null = null;
    const attemptLog: string[] = [];

    for (const attempt of attemptPlan) {
      if (attempt.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
      }

      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        attempt.targetModel
      )}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;

      let res: Response;
      try {
        res = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestPayload,
          signal: AbortSignal.timeout(18_000),
        });
      } catch (fetchErr) {
        lastStatus = 504;
        lastErrText = fetchErr instanceof Error ? fetchErr.message : 'Timeout';
        attemptLog.push(`${attempt.targetModel}: timeout`);
        continue;
      }

      if (res.ok) {
        geminiRes = res;
        resolvedModel = attempt.targetModel;
        break;
      }

      lastStatus = res.status;
      lastErrText = await res.text();
      attemptLog.push(`${attempt.targetModel}: ${res.status}`);

      // Immediately return on rate limits (429)
      if (res.status === 429) {
        return jsonResponse(
          {
            error: 'Gemini API rate limit reached (429). Please wait a moment and try again.',
            code: 'AI_RATE_LIMITED',
          },
          429
        );
      }

      // Retry or try fallback model only on temporary overload (503/500) or deprecated model (404)
      if (res.status !== 503 && res.status !== 500 && res.status !== 404) {
        break;
      }
    }

    if (!geminiRes) {
      const summary = attemptLog.join(' | ');
      if (lastStatus === 503 || lastStatus === 504) {
        const busyMsg =
          language === 'en'
            ? `Gemini servers are temporarily busy (${summary}). Please retry in a few seconds or switch to Local Mode.`
            : `Los servidores de Gemini están temporalmente ocupados (${summary}). Reintenta en unos segundos o usa Modo Local.`;
        return jsonResponse(
          {
            error: busyMsg,
            code: 'AI_OVERLOADED',
          },
          503
        );
      }
      return jsonResponse(
        {
          error: `Gemini API error (${summary}): ${lastErrText.slice(0, 260)}`,
          code: 'AI_UPSTREAM_ERROR',
        },
        502
      );
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const rawText = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text ?? '{"recipes":[]}';
    const parsed = JSON.parse(rawText) as { recipes?: unknown[] };

    return jsonResponse({
      recipes: Array.isArray(parsed.recipes) ? parsed.recipes : [],
      pagesProcessed: pages.length,
      model: resolvedModel,
    });
  } catch (err) {
    return jsonResponse(
      {
        error: err instanceof Error ? err.message : 'Unexpected extraction error',
        code: 'INTERNAL_ERROR',
      },
      500
    );
  }
});
