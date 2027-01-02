import { normalizeSearchText } from './ingredients';
import {
  fahrenheitToCelsius,
  isValidCelsius,
  roundCanonicalCelsius,
} from './temperature';
import type { RecipeCategory, UnifiedIngredient } from '../types/database';

export type IngredientMatchConfidence = 'high' | 'medium' | 'none';

export interface ParsedIngredientDraft {
  localId: string;
  /** Original raw line extracted from the PDF or pasted text */
  rawLine: string;
  /** Cleaned ingredient phrase used for catalog lookup */
  extractedName: string;
  /** Parsed or suggested gram amount (must be confirmed if needsGramReview is true) */
  cantidad_g: number;
  /** Original quantity + unit note when converted or estimated (e.g. "2 tazas", "2 láminas") */
  originalMeasureNote: string | null;
  /** True when the source used household measures (cups/tbsp/units/ml) or had no quantity */
  needsGramReview: boolean;
  /** Best matched ingredient from TCA or Pantry (nullable if unmatched) */
  matchedIngredient: UnifiedIngredient | null;
  confidence: IngredientMatchConfidence;
}

export interface ParsedRecipeDraft {
  localId: string;
  selected: boolean;
  title: string;
  description: string;
  categoria: RecipeCategory | null;
  tempHornoC: number | null;
  /** Estimated source page number when extracted from a PDF */
  sourcePage: number | null;
  ingredients: ParsedIngredientDraft[];
}

const UNICODE_FRACTIONS: Record<string, string> = {
  '½': '0.5',
  '¼': '0.25',
  '¾': '0.75',
  '⅓': '0.333',
  '⅔': '0.667',
  '⅛': '0.125',
  '⅜': '0.375',
  '⅝': '0.625',
  '⅞': '0.875',
};

const STOP_WORDS = new Set([
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'en',
  'con',
  'sin',
  'para',
  'al',
  'o',
  'y',
  'a',
  'of',
  'the',
  'for',
  'with',
  'and',
  'or',
  'to',
  'tamizada',
  'tamizado',
  'cernida',
  'cernido',
  'derretida',
  'derretido',
  'fundida',
  'fundido',
  'fria',
  'frio',
  'tibia',
  'tibio',
  'caliente',
  'temperatura',
  'ambiente',
  'pomada',
  'suavizada',
  'batido',
  'batidos',
  'batida',
  'semimontada',
  'medio',
  'punto',
  'ligeramente',
  'picado',
  'picada',
  'picados',
  'rallado',
  'rallada',
  'fresco',
  'fresca',
  'grande',
  'grandes',
  'mediano',
  'medianos',
  'pequeno',
  'pequenos',
  'opcional',
  'optional',
  'melted',
  'softened',
  'chopped',
  'sifted',
  'cold',
  'warm',
  'fresh',
  'room',
  'temp',
  'polvo',
]);

/**
 * Specific ingredient qualifier tokens that MUST also appear in the catalog candidate;
 * prevents false matches like "queso mascarpone" -> "Queso Cheddar" or
 * "esencia de vainilla" -> random unrelated foods.
 */
const REQUIRED_QUALIFIER_GROUPS: Array<{ queryRegex: RegExp; candidateRegex: RegExp }> = [
  { queryRegex: /\bmascarpon\w*\b/, candidateRegex: /\bmascarpon\w*\b/ },
  { queryRegex: /\bricotta\b|\bricota\b/, candidateRegex: /\bricott?a\b/ },
  { queryRegex: /\bvainilla\b/, candidateRegex: /\bvainilla\b/ },
  { queryRegex: /\bgelatina\b/, candidateRegex: /\bgelatina\b/ },
  { queryRegex: /\blicor\b|\bron\b|\bamaretto\b|\bbrandy\b|\bkahlua\b|\bvino\b/, candidateRegex: /\b(licor|ron|vino|brandy|amaretto)\b/ },
  { queryRegex: /\bcafe\b/, candidateRegex: /\bcafe\b/ },
  { queryRegex: /\balmendra\w*\b/, candidateRegex: /\balmendra\w*\b/ },
  { queryRegex: /\bpistacho\w*\b/, candidateRegex: /\bpistacho\w*\b/ },
  { queryRegex: /\bavellana\w*\b/, candidateRegex: /\bavellana\w*\b/ },
  { queryRegex: /\bcoco\b/, candidateRegex: /\bcoco\b/ },
  { queryRegex: /\bparchita\b|\bmaracuya\b/, candidateRegex: /\b(parchita|maracuya|passion)\b/ },
  { queryRegex: /\bframbuesa\w*\b/, candidateRegex: /\bframbuesa\w*\b/ },
  { queryRegex: /\barandano\w*\b/, candidateRegex: /\barandano\w*\b/ },
  { queryRegex: /\bfresa\w*\b|\bfrutilla\w*\b/, candidateRegex: /\b(fresa|frutilla)\w*\b/ },
  { queryRegex: /\blimon\w*\b/, candidateRegex: /\blimon\w*\b/ },
  { queryRegex: /\bnaranja\w*\b/, candidateRegex: /\bnaranja\w*\b/ },
  { queryRegex: /\bcanela\b/, candidateRegex: /\bcanela\b/ },
  { queryRegex: /\bjengibre\b/, candidateRegex: /\bjengibre\b/ },
  { queryRegex: /\bnuez\b|\bnueces\b/, candidateRegex: /\b(nuez|nueces)\b/ },
  { queryRegex: /\bmani\b|\bcacahuete\b/, candidateRegex: /\b(mani|cacahuete)\b/ },
  { queryRegex: /\bpolvo\s+de\s+hornear\b|\blevadura\b/, candidateRegex: /\b(hornear|levadura)\b/ },
  { queryRegex: /\bbicarbonato\b/, candidateRegex: /\bbicarbonato\b/ },
  { queryRegex: /\bchocolate\s+blanco\b/, candidateRegex: /\bblanco\b/ },
  { queryRegex: /\bleche\s+evaporada\b/, candidateRegex: /\bevaporada\b/ },
  { queryRegex: /\bleche\s+en\s+polvo\b/, candidateRegex: /\bpolvo\b/ },
  { queryRegex: /\bleche\s+condensada\b/, candidateRegex: /\bcondensada\b/ },
];

/**
 * Common Venezuelan pastry synonym expansions to improve TCA matching accuracy.
 */
const CULINARY_SYNONYMS: Array<{ pattern: RegExp; boostTokens: string[] }> = [
  { pattern: /\bharina\b(?!.*\b(arroz|maiz|soya|yuca|platano|garbanzo|avena|almendra|centeno)\b)/, boostTokens: ['harina', 'trigo', 'todo', 'uso'] },
  { pattern: /\bazucar\b.*\b(impalpable|glass|pulverizada|nevazucar)\b/, boostTokens: ['azucar', 'blanca', 'refinada'] },
  { pattern: /\bazucar\b.*\b(morena|mascabo|rubia)\b/, boostTokens: ['azucar', 'morena', 'papelon'] },
  { pattern: /^azucar(\s+blanca|\s+comun|\s+granulada|\s+refinada)?$/, boostTokens: ['azucar', 'blanca', 'refinada'] },
  { pattern: /\bmaicena\b|\bfecula\b|\balmidon de maiz\b/, boostTokens: ['almidon', 'maiz', 'maicena'] },
  { pattern: /\bmantequilla\b/, boostTokens: ['mantequilla'] },
  { pattern: /\bmargarina\b/, boostTokens: ['margarina'] },
  { pattern: /\b(huevo|huevos)\b(?!.*(yema|clara))/, boostTokens: ['huevo', 'gallina', 'entero', 'crudo'] },
  { pattern: /\b(yema|yemas)\b/, boostTokens: ['yema', 'huevo'] },
  { pattern: /\b(clara|claras)\b/, boostTokens: ['clara', 'huevo'] },
  { pattern: /\bleche condensada\b/, boostTokens: ['leche', 'condensada'] },
  { pattern: /\bcrema\s+(de\s+leche|para\s+montar|para\s+batir|de\s+batir)\b|\bnata\b|\bheavy cream\b/, boostTokens: ['crema', 'leche', 'nata'] },
  { pattern: /\bqueso crema\b|\bcream cheese\b/, boostTokens: ['queso', 'crema'] },
  { pattern: /\bleche\b(?!.*(condensada|evaporada|polvo|coco|almendra))/, boostTokens: ['leche', 'liquida', 'completa', 'entera'] },
  { pattern: /\bcacao\b/, boostTokens: ['cacao'] },
  { pattern: /\bchocolate\b.*\b(oscuro|negro|bitter|amargo|semiamargo)\b/, boostTokens: ['chocolate', 'oscuro'] },
  { pattern: /\baceite\b/, boostTokens: ['aceite', 'vegetal'] },
  { pattern: /\b(cambur|banana|banano)\b/, boostTokens: ['cambur', 'banana'] },
  { pattern: /\b(parchita|maracuya|passion\s*fruit)\b/, boostTokens: ['parchita', 'maracuya'] },
  { pattern: /\bpapelon\b|\bpanela\b/, boostTokens: ['papelon', 'panela'] },
];

/**
 * Normalizes unicode fractions and mixed numbers like "1 ½" or "1/2" into a finite number.
 */
export function parseQuantityToken(raw: string): number | null {
  let cleaned = raw.trim();
  if (!cleaned) return null;

  for (const [symbol, decimal] of Object.entries(UNICODE_FRACTIONS)) {
    cleaned = cleaned.replace(new RegExp(`(\\d+)\\s*${symbol}`, 'g'), `$1 ${decimal}`);
    cleaned = cleaned.replace(new RegExp(symbol, 'g'), decimal);
  }

  cleaned = cleaned.replace(',', '.');

  const mixedFraction = cleaned.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixedFraction) {
    const whole = Number(mixedFraction[1]);
    const num = Number(mixedFraction[2]);
    const den = Number(mixedFraction[3]);
    if (den > 0) return whole + num / den;
  }

  const mixedDecimal = cleaned.match(/^(\d+)\s+(0\.\d+)$/);
  if (mixedDecimal) {
    return Number(mixedDecimal[1]) + Number(mixedDecimal[2]);
  }

  const fraction = cleaned.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (fraction) {
    const num = Number(fraction[1]);
    const den = Number(fraction[2]);
    if (den > 0) return num / den;
  }

  const range = cleaned.match(/^(\d+(?:\.\d+)?)\s*[-–a]\s*(\d+(?:\.\d+)?)$/);
  if (range) {
    const first = Number(range[1]);
    return Number.isFinite(first) ? first : null;
  }

  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/**
 * Infers a pastry category slug from a recipe title.
 */
export function suggestCategoryFromTitle(title: string): RecipeCategory | null {
  const norm = normalizeSearchText(title);
  if (!norm) return null;

  if (/\b(pie|pay|tarta|tartaleta|galette|quiche|strudel)\b/.test(norm)) {
    return 'pies_tarts';
  }
  if (
    /\b(crema|curd|relleno|ganache|pastelera|diplomatica|mousseline|coulis|compota|mermelada|caramelo|salsa|almibar)\b/.test(
      norm
    )
  ) {
    return 'creams_fillings';
  }
  if (/\b(galleta|cookie|alfajor|polvorosa|macaron|biscotti|shortbread|palmerita)\b/.test(norm)) {
    return 'cookies';
  }
  if (
    /\b(mousse|cheesecake|quesillo|flan|marquesa|tiramisu|panna cotta|tres leches|carlota|bavarois|helado|parfait|gelatina|verrine)\b/.test(
      norm
    )
  ) {
    return 'chilled_desserts';
  }
  if (/\b(masa|hojaldre|pate|sablee|brisee|sucree|choux|pasta flora|base de|quebrada)\b/.test(norm)) {
    return 'base_doughs';
  }
  if (
    /\b(merengue|buttercream|glaseado|cobertura|frosting|chantilly|icing|fondant|betun)\b/.test(
      norm
    )
  ) {
    return 'frostings_glazes';
  }
  if (
    /\b(pan|brioche|focaccia|rol|roles|golfeado|cachito|croissant|panettone|donas|dona|berlinesa|bollo|masa madre)\b/.test(
      norm
    )
  ) {
    return 'bakery';
  }
  if (
    /\b(torta|ponque|bizcocho|bizcochuelo|cake|cupcake|muffin|brownie|blondie|magdalena|budin|brazo gitano|genovesa|red velvet|chiffon|biscuit)\b/.test(
      norm
    )
  ) {
    return 'cakes';
  }

  return null;
}

/**
 * Extracts canonical baking temperature in Celsius from free recipe text if mentioned.
 */
export function extractBakingTemperatureC(text: string): number | null {
  const cMatch = text.match(/\b(\d{2,3}(?:[.,]\d)?)\s*(?:°\s*c\b|º\s*c\b|grados\s*c)/i);
  if (cMatch) {
    const val = Number(cMatch[1].replace(',', '.'));
    if (isValidCelsius(val) && val >= 50) {
      return roundCanonicalCelsius(val);
    }
  }

  const fMatch = text.match(/\b(\d{2,3}(?:[.,]\d)?)\s*(?:°\s*f\b|º\s*f\b)/i);
  if (fMatch) {
    const fVal = Number(fMatch[1].replace(',', '.'));
    const cVal = roundCanonicalCelsius(fahrenheitToCelsius(fVal));
    if (isValidCelsius(cVal) && cVal >= 50) {
      return cVal;
    }
  }

  return null;
}

/**
 * Scores and matches an extracted ingredient name against `custom_ingredients` + `tca_venezuela`.
 * Enforces pastry-safe domain guards so missing specialty items (e.g. mascarpone, vanilla extract)
 * stay honestly unmatched (`null`) rather than producing nonsensical matches like Cheddar cheese.
 */
export function matchIngredientToCatalog(
  extractedName: string,
  catalog: UnifiedIngredient[]
): {
  matchedIngredient: UnifiedIngredient | null;
  confidence: IngredientMatchConfidence;
} {
  const normalizedQuery = normalizeSearchText(extractedName);
  if (!normalizedQuery || catalog.length === 0) {
    return { matchedIngredient: null, confidence: 'none' };
  }

  // Strip parenthetical clarifications for cleaner token comparison while keeping core meaning
  const coreQuery = normalizedQuery.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();

  const rawTokens = coreQuery
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));

  const queryTokens = new Set<string>(rawTokens);

  for (const synonym of CULINARY_SYNONYMS) {
    if (synonym.pattern.test(normalizedQuery)) {
      for (const token of synonym.boostTokens) {
        queryTokens.add(token);
      }
    }
  }

  if (queryTokens.size === 0) {
    return { matchedIngredient: null, confidence: 'none' };
  }

  const isBareFlour =
    /\bharina\b/.test(normalizedQuery) &&
    !/\b(arroz|maiz|soya|yuca|platano|garbanzo|avena|almendra|centeno|integral|cebada)\b/.test(
      normalizedQuery
    );
  const isBareCacao =
    /\bcacao\b/.test(normalizedQuery) &&
    !/\b(azucar|leche|bebida|achocolatad\w*)\b/.test(normalizedQuery);
  const isBareButter =
    /\bmantequilla\b/.test(normalizedQuery) &&
    !/\b(mani|cacahuete|almendra)\b/.test(normalizedQuery);
  const isBareCheese =
    /\bqueso\b/.test(normalizedQuery) &&
    !/\b(crema|cheddar|amarillo|parmesano|holandes|azul|blanco|duro|fresco|mozzarella|ricotta|mascarpon\w*)\b/.test(
      normalizedQuery
    );
  const isWhippingCream =
    /\bcrema\s+(para\s+montar|para\s+batir|de\s+batir|de\s+leche)\b|\bnata\b/.test(
      normalizedQuery
    );

  // If the query is just bare "queso" without a variety, don't guess Cheddar in pastry
  if (isBareCheese) {
    return { matchedIngredient: null, confidence: 'none' };
  }

  let bestItem: UnifiedIngredient | null = null;
  let bestScore = 0;

  for (const item of catalog) {
    const esNorm = normalizeSearchText(item.nombre_es);
    const enNorm = item.nombre_en ? normalizeSearchText(item.nombre_en) : '';
    const combined = `${esNorm} ${enNorm}`.trim();

    // 1. Specific-qualifier guard: if query requests a named specialty item (mascarpone, vainilla, etc.)
    //    reject any catalog candidate that doesn't actually contain that qualifier.
    let failedQualifier = false;
    for (const guard of REQUIRED_QUALIFIER_GROUPS) {
      if (guard.queryRegex.test(normalizedQuery) && !guard.candidateRegex.test(combined)) {
        failedQualifier = true;
        break;
      }
    }
    if (failedQualifier) continue;

    // 2. Pastry staple domain guards
    if (
      isBareFlour &&
      /\b(arroz|maiz|soya|yuca|platano|garbanzo|avena|almendra|centeno|cebada)\b/.test(esNorm)
    ) {
      continue;
    }
    if (isBareButter && /\b(mani|cacahuete|almendra)\b/.test(esNorm)) {
      continue;
    }
    if (
      isBareCacao &&
      /\b(productos?|base\s+de\s+azucar|bebida|achocolatad\w*)\b/.test(esNorm)
    ) {
      continue;
    }
    if (
      isWhippingCream &&
      !/\b(crema|nata|cream)\b/.test(combined)
    ) {
      continue;
    }
    // Never match savory/aged cheeses when query didn't explicitly ask for them
    if (
      /\b(cheddar|amarillo|azul|holandes|parmesano|pecorino|roquefort)\b/.test(esNorm) &&
      !/\b(cheddar|amarillo|azul|holandes|parmesano|pecorino|roquefort)\b/.test(normalizedQuery)
    ) {
      continue;
    }

    const candidateTokens = new Set(
      combined
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length >= 2 && !STOP_WORDS.has(token))
    );
    const primaryTokens = esNorm
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));

    let score = 0;

    if (esNorm === coreQuery || (enNorm && enNorm === coreQuery)) {
      score += 130;
    } else if (esNorm.startsWith(coreQuery) || (enNorm && enNorm.startsWith(coreQuery))) {
      score += 75;
    } else if (combined.includes(coreQuery)) {
      score += 48;
    }

    let matchedTokenCount = 0;
    for (const qToken of queryTokens) {
      if (candidateTokens.has(qToken)) {
        matchedTokenCount += 1;
        score += 24;
      } else {
        for (const cToken of candidateTokens) {
          if (
            qToken.length >= 4 &&
            cToken.length >= 4 &&
            (cToken.startsWith(qToken) || qToken.startsWith(cToken))
          ) {
            matchedTokenCount += 0.75;
            score += 14;
            break;
          }
        }
      }
    }

    if (matchedTokenCount === 0) continue;

    // Recall (how much of query matched) + Precision (how focused the candidate name is)
    const queryCoverage = matchedTokenCount / queryTokens.size;
    const candidatePrecision =
      primaryTokens.length > 0
        ? Math.min(1, matchedTokenCount / primaryTokens.length)
        : 0;

    score += queryCoverage * 38;
    score += candidatePrecision * 28;

    // Strong pastry boost for exact wheat flour when query is bare "harina"
    if (isBareFlour && /\bharina\b/.test(esNorm) && /\btrigo\b/.test(esNorm)) {
      score += 35;
    }

    // Penalize generic multi-ingredient mixes when a simpler pure ingredient exists
    if (/\b(productos?|preparado|mezcla|instantane\w*\s+a\s+base)\b/.test(esNorm)) {
      score -= 30;
    }

    if (item.source_type === 'custom' && queryCoverage >= 0.75) {
      score += 8;
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  if (!bestItem || bestScore < 42) {
    return { matchedIngredient: null, confidence: 'none' };
  }

  const confidence: IngredientMatchConfidence = bestScore >= 78 ? 'high' : 'medium';
  return { matchedIngredient: bestItem, confidence };
}

/**
 * Estimates grams for common non-gram units while ALWAYS flagging needsGramReview = true
 * so the baker verifies or adjusts before saving.
 */
function convertUnitToGrams(
  qty: number,
  rawUnit: string,
  ingredientName: string
): { grams: number; needsReview: boolean; note: string | null } {
  const unit = normalizeSearchText(rawUnit).replace(/\.$/, '');
  const ingNorm = normalizeSearchText(ingredientName);

  // Exact mass units
  if (['g', 'gr', 'grs', 'gramo', 'gramos'].includes(unit)) {
    return { grams: Math.round(qty * 100) / 100, needsReview: false, note: null };
  }
  if (['kg', 'kilo', 'kilos', 'kilogramo', 'kilogramos'].includes(unit)) {
    return { grams: Math.round(qty * 1000 * 100) / 100, needsReview: false, note: `${qty} kg` };
  }
  if (['mg'].includes(unit)) {
    return { grams: Math.round((qty / 1000) * 1000) / 1000, needsReview: false, note: `${qty} mg` };
  }
  if (['oz', 'onza', 'onzas'].includes(unit)) {
    return {
      grams: Math.round(qty * 28.35 * 10) / 10,
      needsReview: true,
      note: `${qty} ${rawUnit}`,
    };
  }
  if (['lb', 'lbs', 'libra', 'libras'].includes(unit)) {
    return {
      grams: Math.round(qty * 453.6 * 10) / 10,
      needsReview: true,
      note: `${qty} ${rawUnit}`,
    };
  }

  // Volume units (approximate 1 ml ≈ 1 g, flagged for baker confirmation)
  if (['ml', 'cc', 'mililitro', 'mililitros'].includes(unit)) {
    return {
      grams: Math.round(qty * 10) / 10,
      needsReview: true,
      note: `${qty} ${rawUnit}`,
    };
  }
  if (['l', 'lt', 'lts', 'litro', 'litros'].includes(unit)) {
    return {
      grams: Math.round(qty * 1000 * 10) / 10,
      needsReview: true,
      note: `${qty} ${rawUnit}`,
    };
  }

  // Gelatin sheets / leaves / sachets / sprigs
  if (['lamina', 'laminas', 'hoja', 'hojas'].includes(unit)) {
    const isGelatin = /\bgelatina\b/.test(ingNorm);
    return {
      grams: isGelatin ? Math.round(qty * 2 * 10) / 10 : 0,
      needsReview: true,
      note: `${qty} ${rawUnit}`,
    };
  }
  if (['sobre', 'sobres', 'rama', 'ramas', 'gota', 'gotas', 'chorrito'].includes(unit)) {
    return {
      grams: 0,
      needsReview: true,
      note: `${qty} ${rawUnit}`,
    };
  }

  // Household spoons & cups (flagged for confirmation)
  if (['cdta', 'cdtas', 'cucharadita', 'cucharaditas', 'tsp'].includes(unit)) {
    return {
      grams: Math.round(qty * 5 * 10) / 10,
      needsReview: true,
      note: `${qty} ${rawUnit}`,
    };
  }
  if (['cda', 'cdas', 'cucharada', 'cucharadas', 'tbsp'].includes(unit)) {
    return {
      grams: Math.round(qty * 15 * 10) / 10,
      needsReview: true,
      note: `${qty} ${rawUnit}`,
    };
  }
  if (['taza', 'tazas', 'tz', 'cup', 'cups'].includes(unit)) {
    let perCup = 200;
    if (/\b(harina|cacao|maicena|almidon)\b/.test(ingNorm)) perCup = 125;
    else if (/\b(leche|agua|crema|jugo|zumo|aceite)\b/.test(ingNorm)) perCup = 240;
    else if (/\bmantequilla\b/.test(ingNorm)) perCup = 225;
    return {
      grams: Math.round(qty * perCup * 10) / 10,
      needsReview: true,
      note: `${qty} ${rawUnit}`,
    };
  }

  // Discrete units (eggs, yolks, whites, generic pieces)
  if (
    unit === '' ||
    ['u', 'un', 'und', 'unds', 'unid', 'unidad', 'unidades', 'pz', 'pza', 'pieza', 'piezas'].includes(
      unit
    )
  ) {
    if (/\b(yema|yemas)\b/.test(ingNorm)) {
      return {
        grams: Math.round(qty * 18),
        needsReview: true,
        note: `${qty} ${rawUnit || 'u'}`,
      };
    }
    if (/\b(clara|claras)\b/.test(ingNorm)) {
      return {
        grams: Math.round(qty * 32),
        needsReview: true,
        note: `${qty} ${rawUnit || 'u'}`,
      };
    }
    if (/\b(huevo|huevos|egg|eggs)\b/.test(ingNorm)) {
      return {
        grams: Math.round(qty * 50),
        needsReview: true,
        note: `${qty} ${rawUnit || 'u'}`,
      };
    }
    return {
      grams: 0,
      needsReview: true,
      note: `${qty} ${rawUnit || 'u'}`.trim(),
    };
  }

  return {
    grams: 0,
    needsReview: true,
    note: `${qty} ${rawUnit}`.trim(),
  };
}

// Strict word boundary after unit tokens prevents "2 laminas" from ever matching "l" (liters)!
const UNIT_PATTERN =
  '(?:kg|kilos?|kilogramos?|grs?|gramos?|g|mg|ml|cc|mililitros?|lts?|litros?|l|oz|onzas?|lbs?|libras?|tazas?|tz|cups?|cdas?|cucharadas?|tbsp|cdtas?|cucharaditas?|tsp|l[aá]minas?|hojas?|sobres?|ramas?|gotas?|unds?|unids?|unidades?|u|pzas?|piezas?)\\.?(?=\\s|$|[.,;)])';

const QTY_PATTERN =
  '(?:\\d+\\s+\\d+\\/\\d+|\\d+\\s*[½¼¾⅓⅔⅛⅜⅝⅞]|\\d+\\/\\d+|[½¼¾⅓⅔⅛⅜⅝⅞]|\\d+(?:[.,]\\d+)?(?:\\s*[-–]\\s*\\d+(?:[.,]\\d+)?)?)';

const LEADING_QTY_REGEX = new RegExp(
  `^(?:[-•*·▪◦►‣]\\s*)?(${QTY_PATTERN})\\s*(?:(${UNIT_PATTERN})\\s+)?(?:de\\s+|of\\s+)?(.+)$`,
  'i'
);

const TRAILING_QTY_REGEX = new RegExp(
  `^(?:[-•*·▪◦►‣]\\s*)?(.+?)[\\s.:–—-]+(${QTY_PATTERN})(?:\\s*(${UNIT_PATTERN}))?$`,
  'i'
);

const PINCH_REGEX =
  /^(?:[-•*·▪◦►‣]\s*)?(?:una\s+)?(pizca|c\/n|cantidad necesaria|al gusto|a gusto|pinch|to taste)\s*(?:de\s+|of\s+)?(.+)$/i;

const TRAILING_PINCH_REGEX =
  /^(?:[-•*·▪◦►‣]\s*)?(.+?)[\s.:–—-]+(pizca|c\/n|cantidad necesaria|al gusto|a gusto|pinch|to taste)$/i;

const PAGE_MARKER_REGEX = /^---\s*PAGE\s+(\d+)\s*---$/i;
const TITLE_MARKER_REGEX = /^---\s*TITLE:\s*(.+?)\s*---$/i;

const INGREDIENTS_HEADER_REGEX =
  /^(?:[-•*#]\s*)?(?:ingredientes?|ingredients?|insumos?)(?:\s*\([^)]*\))?\s*:?\s*$/i;

const METHOD_HEADER_REGEX =
  /^(?:[-•*#]\s*)?(?:preparaci[oó]n|procedimiento|elaboraci[oó]n|modo de preparaci[oó]n|instrucciones?|paso a paso|m[eé]todo|method|instructions?|directions?|steps?|armado|montaje(?:\s*\d*)?|horneado)\s*:?\s*$/i;

const TRIVIA_SECTION_REGEX =
  /^(?:[-•*#]\s*)?(?:¿?\s*sab[ií]as\s+que|dato\s+curioso|curiosidad|did\s+you\s+know)/i;

/**
 * Attempts to parse a single line as an ingredient line. Returns null if the line
 * looks like prose, a page number, a slide footer, or a non-ingredient header.
 */
export function parseIngredientLine(
  rawLine: string,
  catalog: UnifiedIngredient[],
  indexSeed: number
): ParsedIngredientDraft | null {
  const cleanedLine = rawLine.replace(/\s+/g, ' ').trim();
  if (cleanedLine.length < 3 || cleanedLine.length > 140) return null;

  if (
    PAGE_MARKER_REGEX.test(cleanedLine) ||
    TITLE_MARKER_REGEX.test(cleanedLine) ||
    INGREDIENTS_HEADER_REGEX.test(cleanedLine) ||
    METHOD_HEADER_REGEX.test(cleanedLine)
  ) {
    return null;
  }

  // Skip pure numbers, page markers, class headers, and ALL-CAPS section footers like "MASAS QUEBRADAS 1"
  if (/^(?:p[aá]gina|page|clase|m[oó]dulo|tema|montaje)?\s*\d+\s*(?:de|\/|of|:)?/i.test(cleanedLine)) {
    if (!/^(?:[-•*·▪◦►‣]\s*)?\d/.test(cleanedLine) || /^(?:clase|m[oó]dulo|tema|p[aá]gina|page|montaje)\b/i.test(cleanedLine)) {
      return null;
    }
  }

  const lettersOnly = cleanedLine.replace(/[^a-zA-ZÁÉÍÓÚÑáéíóúñ]/g, '');
  const isAllCapsFooterWithNumber =
    lettersOnly.length >= 4 &&
    lettersOnly === lettersOnly.toUpperCase() &&
    !/^[•·▪◦►‣*-]/.test(cleanedLine) &&
    /\s\d+$/.test(cleanedLine);
  if (isAllCapsFooterWithNumber) {
    return null;
  }

  // Check pinch / c/n expressions
  const pinchLeading = cleanedLine.match(PINCH_REGEX);
  const pinchTrailing = cleanedLine.match(TRAILING_PINCH_REGEX);
  if (pinchLeading || pinchTrailing) {
    const measure = (pinchLeading ? pinchLeading[1] : pinchTrailing![2]).trim();
    const name = (pinchLeading ? pinchLeading[2] : pinchTrailing![1])
      .replace(/^de\s+/i, '')
      .trim();
    if (name.length < 2) return null;
    const match = matchIngredientToCatalog(name, catalog);
    return {
      localId: `ing-${indexSeed}-${Date.now()}`,
      rawLine: cleanedLine,
      extractedName: name,
      cantidad_g: 1,
      originalMeasureNote: measure,
      needsGramReview: true,
      matchedIngredient: match.matchedIngredient,
      confidence: match.confidence,
    };
  }

  // Format A: Leading quantity ("• 250 gramos de leche líquida", "• 2 laminas de gelatina")
  const leading = cleanedLine.match(LEADING_QTY_REGEX);
  if (leading) {
    const qty = parseQuantityToken(leading[1]);
    const unit = (leading[2] ?? '').trim();
    const name = leading[3]
      .replace(/^\([^)]*\)\s*/, '')
      .replace(/^de\s+/i, '')
      .trim();

    const looksLikeStep =
      unit === '' &&
      (/^\d+[.)]\s+/.test(cleanedLine) ||
        name.split(' ').length > 10 ||
        /\b(precalentar|realizar|mezclar|batir|hornear|colocar|agregar|llevar|dejar|retirar|tamizar|unir|incorporar|disolver|preheat|mix|bake|whisk)\b/i.test(
          name
        ));

    if (!looksLikeStep && qty !== null && name.length >= 2) {
      const converted = convertUnitToGrams(qty, unit, name);
      const match = matchIngredientToCatalog(name, catalog);
      return {
        localId: `ing-${indexSeed}-${Date.now()}`,
        rawLine: cleanedLine,
        extractedName: name,
        cantidad_g: converted.grams,
        originalMeasureNote: converted.note,
        needsGramReview: converted.needsReview || converted.grams <= 0,
        matchedIngredient: match.matchedIngredient,
        confidence: match.confidence,
      };
    }
  }

  // Format B: Trailing quantity ("Harina de trigo ..... 250 g", "Azúcar: 200 gr")
  const trailing = cleanedLine.match(TRAILING_QTY_REGEX);
  if (trailing) {
    const name = trailing[1].replace(/[:.;-]+$/, '').trim();
    const qty = parseQuantityToken(trailing[2]);
    const unit = (trailing[3] ?? '').trim();

    // Require an explicit unit OR bullet prefix for trailing numbers so section titles ("Montaje 1") aren't matched
    const hasExplicitUnit = unit !== '';
    if (
      qty !== null &&
      name.length >= 2 &&
      name.split(' ').length <= 8 &&
      (hasExplicitUnit || /^[•·▪◦►‣*-]/.test(cleanedLine)) &&
      !/\b(minutos?|min|horas?|cm|pulgadas?|porciones?|personas?|grados?|clase|p[aá]gina|montaje)\b/i.test(
        cleanedLine
      )
    ) {
      const converted = convertUnitToGrams(qty, unit, name);
      const match = matchIngredientToCatalog(name, catalog);
      return {
        localId: `ing-${indexSeed}-${Date.now()}`,
        rawLine: cleanedLine,
        extractedName: name,
        cantidad_g: converted.grams,
        originalMeasureNote: converted.note,
        needsGramReview: converted.needsReview || converted.grams <= 0,
        matchedIngredient: match.matchedIngredient,
        confidence: match.confidence,
      };
    }
  }

  return null;
}

function formatCleanTitle(raw: string): string {
  const cleaned = raw
    .replace(/^(?:receta\s*#?\d*\s*[:.-]?\s*|\d+[.)]\s+)/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const lettersOnly = cleaned.replace(/[^a-zA-ZÁÉÍÓÚÑáéíóúñ]/g, '');
  if (lettersOnly.length >= 4 && lettersOnly === lettersOnly.toUpperCase()) {
    const lower = cleaned.toLocaleLowerCase('es-VE');
    return lower.charAt(0).toLocaleUpperCase('es-VE') + lower.slice(1);
  }

  return cleaned;
}

function isLikelyTitleLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 3 || trimmed.length > 90) return false;
  if (INGREDIENTS_HEADER_REGEX.test(trimmed) || METHOD_HEADER_REGEX.test(trimmed)) {
    return false;
  }
  if (PAGE_MARKER_REGEX.test(trimmed) || TITLE_MARKER_REGEX.test(trimmed)) {
    return false;
  }
  if (/^(?:p[aá]gina|page|clase\s+\d+)\b/i.test(trimmed)) return false;
  if (/^[-•*·▪]/.test(trimmed)) return false;
  if (/[.?!]$/.test(trimmed) && trimmed.split(' ').length > 8) return false;
  if (/^(?:rendimiento|rinde|porciones?|tiempo|temperatura|molde|yield|servings?)\s*:/i.test(trimmed)) {
    return false;
  }
  return true;
}

/**
 * Splits multi-page extracted PDF text or pasted recipe text into structured
 * `ParsedRecipeDraft[]` in original page order, ready for user review and batch import.
 */
export function parseRecipesFromText(
  rawText: string,
  catalog: UnifiedIngredient[]
): ParsedRecipeDraft[] {
  const rawLines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim());

  interface WorkingBlock {
    title: string;
    sourcePage: number | null;
    ingredientLines: string[];
    methodLines: string[];
    allLines: string[];
  }

  const blocks: WorkingBlock[] = [];
  let current: WorkingBlock | null = null;
  let mode: 'neutral' | 'ingredients' | 'method' | 'trivia' = 'neutral';
  let currentPage: number | null = null;
  let pendingTitle: { title: string; page: number | null } | null = null;
  let recentCandidates: Array<{ line: string; page: number | null }> = [];

  function commitCurrent() {
    if (!current) return;
    if (current.ingredientLines.length > 0) {
      blocks.push(current);
    }
    current = null;
  }

  function consumeBestTitle(): { title: string; page: number | null } {
    if (pendingTitle) {
      const picked = pendingTitle;
      pendingTitle = null;
      recentCandidates = [];
      return picked;
    }
    if (recentCandidates.length > 0) {
      const last = recentCandidates[recentCandidates.length - 1];
      recentCandidates = [];
      return { title: formatCleanTitle(last.line), page: last.page };
    }
    return { title: '', page: currentPage };
  }

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    if (!line) continue;

    const pageMatch = line.match(PAGE_MARKER_REGEX);
    if (pageMatch) {
      currentPage = Number(pageMatch[1]);
      continue;
    }

    // Explicit prominent slide/page title emitted by pdfExtractor.ts
    const titleMatch = line.match(TITLE_MARKER_REGEX);
    if (titleMatch) {
      const cleanedTitle = formatCleanTitle(titleMatch[1]);
      if (cleanedTitle.length >= 2) {
        const isSameAsCurrent =
          current !== null &&
          normalizeSearchText(current.title) === normalizeSearchText(cleanedTitle);

        if (!isSameAsCurrent) {
          if (current && current.ingredientLines.length > 0) {
            commitCurrent();
          }
          pendingTitle = { title: cleanedTitle, page: currentPage };
          recentCandidates = [];
          mode = 'neutral';
        }
      }
      continue;
    }

    // Explicit "Ingredientes:" header
    if (INGREDIENTS_HEADER_REGEX.test(line)) {
      const picked = consumeBestTitle();
      if (
        !current ||
        current.methodLines.length > 0 ||
        (current.ingredientLines.length > 0 && picked.title.length > 0)
      ) {
        commitCurrent();
        current = {
          title: picked.title,
          sourcePage: picked.page,
          ingredientLines: [],
          methodLines: [],
          allLines: picked.title ? [picked.title] : [],
        };
      } else if (!current.title && picked.title) {
        current.title = picked.title;
      }

      mode = 'ingredients';
      continue;
    }

    // Explicit "Procedimiento / Preparación / Montaje" header
    if (METHOD_HEADER_REGEX.test(line)) {
      if (!current) {
        const picked = consumeBestTitle();
        current = {
          title: picked.title,
          sourcePage: picked.page,
          ingredientLines: [],
          methodLines: [],
          allLines: picked.title ? [picked.title] : [],
        };
      }
      mode = 'method';
      continue;
    }

    // Inline "Ingredientes: ..."
    const inlineIngMatch = line.match(/^(?:ingredientes?|ingredients?)\s*:\s*(.+)$/i);
    if (inlineIngMatch) {
      const picked = consumeBestTitle();
      if (!current || current.methodLines.length > 0) {
        commitCurrent();
        current = {
          title: picked.title,
          sourcePage: picked.page,
          ingredientLines: [],
          methodLines: [],
          allLines: picked.title ? [picked.title] : [],
        };
      }
      mode = 'ingredients';
      current.ingredientLines.push(inlineIngMatch[1]);
      current.allLines.push(line);
      continue;
    }

    // Ignore decorative trivia / "¿Sabías que..." callout blocks so cooking steps stay crisp
    if (TRIVIA_SECTION_REGEX.test(line)) {
      mode = 'trivia';
      continue;
    }

    if (mode === 'trivia') {
      continue;
    }

    // Explicit "Receta X:" or standalone ALL-CAPS heading while in method mode
    const isExplicitNewHeading =
      /^receta\s*#?\d*\s*[:.-]/i.test(line) ||
      (mode === 'method' &&
        isLikelyTitleLine(line) &&
        line.length >= 5 &&
        line.replace(/[^a-zA-ZÁÉÍÓÚÑáéíóúñ]/g, '').length >= 4 &&
        line.replace(/[^a-zA-ZÁÉÍÓÚÑáéíóúñ]/g, '') ===
          line.replace(/[^a-zA-ZÁÉÍÓÚÑáéíóúñ]/g, '').toUpperCase());

    if (isExplicitNewHeading) {
      if (current && current.ingredientLines.length > 0) {
        commitCurrent();
      }
      pendingTitle = { title: formatCleanTitle(line), page: currentPage };
      recentCandidates = [];
      mode = 'neutral';
      continue;
    }

    if (mode === 'ingredients') {
      const parsedCheck = parseIngredientLine(line, catalog, i);
      if (parsedCheck) {
        current!.ingredientLines.push(line);
        current!.allLines.push(line);
      } else if (isLikelyTitleLine(line)) {
        const nextNonEmpty = rawLines
          .slice(i + 1)
          .find((l) => l.length > 0 && !PAGE_MARKER_REGEX.test(l));
        if (nextNonEmpty && INGREDIENTS_HEADER_REGEX.test(nextNonEmpty)) {
          pendingTitle = { title: formatCleanTitle(line), page: currentPage };
          mode = 'neutral';
        } else {
          // Sub-section header inside a single recipe (e.g. "Crema de Queso", "Almíbar de café", "Para decorar")
          current!.allLines.push(line);
        }
      } else {
        current!.methodLines.push(line);
        current!.allLines.push(line);
      }
      continue;
    }

    if (mode === 'method') {
      const nextNonEmpty = rawLines
        .slice(i + 1)
        .find((l) => l.length > 0 && !PAGE_MARKER_REGEX.test(l));
      if (isLikelyTitleLine(line) && nextNonEmpty && INGREDIENTS_HEADER_REGEX.test(nextNonEmpty)) {
        pendingTitle = { title: formatCleanTitle(line), page: currentPage };
        continue;
      }

      if (current) {
        current.methodLines.push(line);
        current.allLines.push(line);
      }
      continue;
    }

    // Neutral mode
    const maybeIng = parseIngredientLine(line, catalog, i);
    if (maybeIng) {
      if (!current) {
        const picked = consumeBestTitle();
        current = {
          title: picked.title,
          sourcePage: picked.page,
          ingredientLines: [],
          methodLines: [],
          allLines: picked.title ? [picked.title] : [],
        };
      }
      mode = 'ingredients';
      current.ingredientLines.push(line);
      current.allLines.push(line);
    } else if (isLikelyTitleLine(line)) {
      recentCandidates.push({ line, page: currentPage });
      if (recentCandidates.length > 3) {
        recentCandidates.shift();
      }
    }
  }

  commitCurrent();

  // Convert working blocks into reviewable ParsedRecipeDrafts preserving exact order
  const drafts: ParsedRecipeDraft[] = [];
  blocks.forEach((block, blockIdx) => {
    const parsedIngredients: ParsedIngredientDraft[] = [];
    block.ingredientLines.forEach((line, lineIdx) => {
      const parsed = parseIngredientLine(line, catalog, blockIdx * 1000 + lineIdx);
      if (parsed) {
        parsedIngredients.push(parsed);
      }
    });

    if (parsedIngredients.length === 0) return;

    const title = block.title || `Receta ${drafts.length + 1}`;
    const fullBlockText = block.allLines.join('\n');
    const description = block.methodLines.join('\n').slice(0, 1200).trim();

    drafts.push({
      localId: `draft-${blockIdx}-${Date.now()}`,
      selected: true,
      title,
      description,
      categoria: suggestCategoryFromTitle(title),
      tempHornoC: extractBakingTemperatureC(fullBlockText),
      sourcePage: block.sourcePage,
      ingredients: parsedIngredients,
    });
  });

  return drafts;
}
