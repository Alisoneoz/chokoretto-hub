import type { RecipeEditorItem } from '../types/database';

export interface Step1ValidationResult {
  isValid: boolean;
  nameMissing: boolean;
  noIngredients: boolean;
  invalidQuantityIds: string[];
  firstInvalidField: 'name' | 'ingredients' | 'quantity' | null;
  firstInvalidQuantityId: string | null;
}

export interface Step2ValidationResult {
  isValid: boolean;
  servingWeightInvalid: boolean;
  bakedWeightInvalid: boolean;
  temperatureInvalid: boolean;
  firstInvalidField: 'servingWeight' | 'bakedWeight' | 'temperature' | null;
}

export interface RecipeFormValidationResult {
  step1: Step1ValidationResult;
  step2: Step2ValidationResult;
  hasValidIngredients: boolean;
  isReadyToSave: boolean;
  firstFailingStep: 1 | 2 | null;
}

/**
 * Validates Step 1 (Recipe Name + Ingredients with positive gram weights).
 * Never fakes completion: requires a non-empty name, at least 1 ingredient,
 * and every added ingredient to have a finite gram quantity strictly > 0.
 */
export function validateStep1(params: {
  name: string;
  items: RecipeEditorItem[];
}): Step1ValidationResult {
  const nameMissing = params.name.trim().length === 0;
  const noIngredients = params.items.length === 0;

  const invalidQuantityIds: string[] = [];
  for (const item of params.items) {
    if (!Number.isFinite(item.cantidad_g) || item.cantidad_g <= 0) {
      invalidQuantityIds.push(item.localId);
    }
  }

  let firstInvalidField: Step1ValidationResult['firstInvalidField'] = null;
  if (nameMissing) {
    firstInvalidField = 'name';
  } else if (noIngredients) {
    firstInvalidField = 'ingredients';
  } else if (invalidQuantityIds.length > 0) {
    firstInvalidField = 'quantity';
  }

  return {
    isValid: !nameMissing && !noIngredients && invalidQuantityIds.length === 0,
    nameMissing,
    noIngredients,
    invalidQuantityIds,
    firstInvalidField,
    firstInvalidQuantityId: invalidQuantityIds[0] ?? null,
  };
}

/**
 * Validates Step 2 (Serving size > 0, optional baked weight > 0 when entered,
 * and optional oven temperature within safe bounds when entered).
 */
export function validateStep2(params: {
  parsedServingWeight: number;
  bakedWeightInput: string;
  parsedBakedWeight: number | null;
  isTempValid: boolean;
}): Step2ValidationResult {
  const servingWeightInvalid =
    !Number.isFinite(params.parsedServingWeight) || params.parsedServingWeight <= 0;

  const bakedWeightInvalid =
    params.bakedWeightInput.trim() !== '' &&
    (params.parsedBakedWeight === null ||
      Number.isNaN(params.parsedBakedWeight) ||
      params.parsedBakedWeight <= 0);

  const temperatureInvalid = !params.isTempValid;

  let firstInvalidField: Step2ValidationResult['firstInvalidField'] = null;
  if (servingWeightInvalid) {
    firstInvalidField = 'servingWeight';
  } else if (bakedWeightInvalid) {
    firstInvalidField = 'bakedWeight';
  } else if (temperatureInvalid) {
    firstInvalidField = 'temperature';
  }

  return {
    isValid: !servingWeightInvalid && !bakedWeightInvalid && !temperatureInvalid,
    servingWeightInvalid,
    bakedWeightInvalid,
    temperatureInvalid,
    firstInvalidField,
  };
}

/**
 * Computes full validation state across all Recipe Editor steps.
 */
export function validateRecipeForm(params: {
  name: string;
  items: RecipeEditorItem[];
  parsedServingWeight: number;
  bakedWeightInput: string;
  parsedBakedWeight: number | null;
  isTempValid: boolean;
}): RecipeFormValidationResult {
  const step1 = validateStep1({ name: params.name, items: params.items });
  const step2 = validateStep2({
    parsedServingWeight: params.parsedServingWeight,
    bakedWeightInput: params.bakedWeightInput,
    parsedBakedWeight: params.parsedBakedWeight,
    isTempValid: params.isTempValid,
  });

  const hasValidIngredients = params.items.some(
    (item) => Number.isFinite(item.cantidad_g) && item.cantidad_g > 0
  );

  const firstFailingStep: 1 | 2 | null = !step1.isValid
    ? 1
    : !step2.isValid
      ? 2
      : null;

  return {
    step1,
    step2,
    hasValidIngredients,
    isReadyToSave: step1.isValid && step2.isValid,
    firstFailingStep,
  };
}
