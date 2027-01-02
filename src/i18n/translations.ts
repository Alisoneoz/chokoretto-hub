import type {
  Language,
  NutrientKey,
  RecipeCategory,
  RecipeStatus,
} from '../types/database';

export interface TranslationDictionary {
  common: {
    appName: string;
    appTagline: string;
    loading: string;
    save: string;
    saving: string;
    saved: string;
    cancel: string;
    delete: string;
    edit: string;
    add: string;
    close: string;
    search: string;
    comingSoon: string;
    signOut: string;
    grams: string;
    per100g: string;
    perServing: string;
    noData: string;
    tcaSource: string;
    customSource: string;
    optional: string;
    required: string;
    back: string;
    confirmDelete: string;
  };
  setup: {
    title: string;
    subtitle: string;
    badge: string;
    step1Title: string;
    step1Body: string;
    step2Title: string;
    step2Body: string;
    step3Title: string;
    step3Body: string;
    envPreviewTitle: string;
    footerNote: string;
  };
  auth: {
    welcomeTitle: string;
    welcomeSubtitle: string;
    signInTab: string;
    signUpTab: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    signInButton: string;
    signUpButton: string;
    signingIn: string;
    signingUp: string;
    signUpSuccess: string;
    invalidCredentials: string;
    passwordHint: string;
    trustBadge: string;
    trustDescription: string;
  };
  nav: {
    activeSection: string;
    roadmapSection: string;
    myRecipes: string;
    kitchenLab: string;
    ingredientPantry: string;
    pantryShort: string;
    tcaCatalog: string;
    yieldWaste: string;
    recipeScaling: string;
    recipeScalingBadge: string;
    recipeScalingTooltip: string;
    inventoryOrders: string;
    whatsappCenter: string;
    tcaFooterNote: string;
    accountMenuLabel: string;
    roadmapMenuTitle: string;
    roadmapMenuNote: string;
  };
  recipes: {
    title: string;
    subtitle: string;
    newRecipe: string;
    searchPlaceholder: string;
    emptyTitle: string;
    emptySubtitle: string;
    emptyAction: string;
    emptySearchTitle: string;
    emptySearchSubtitle: string;
    rawWeight: string;
    bakedWeight: string;
    servingInfo: string;
    updatedAt: string;
    deleteConfirm: string;
    openEditor: string;
    openAndScale: string;
    duplicate: string;
    duplicating: string;
    duplicateSuffix: string;
    duplicateSuccess: string;
    ingredientSingular: string;
    ingredientPlural: string;
    countLabel: string;
  };
  scaling: {
    previewBadge: string;
    nonDestructiveNote: string;
    saveAsNewCopy: string;
    baseWeightChip: string;
    scaledWeightChip: string;
    bakedWeightChip: string;
    tempUnchangedNote: string;
    controlsTitle: string;
    anchorLabel: string;
    anchorBaseLabel: string;
    targetWeightLabel: string;
    targetWeightPlaceholder: string;
    quickMultipliersLabel: string;
    scaleFactorLabel: string;
    resetToOneX: string;
    validationTargetPositive: string;
    ingredientsHeading: string;
    bakersPercentToggle: string;
    checklistToggle: string;
    checklistProgress: string;
    clearChecks: string;
    anchorBadge: string;
    colIngredient: string;
    colBase: string;
    colScaled: string;
    colDiff: string;
    colBakersPercent: string;
    eggTipTitle: string;
    eggTipBody: string;
    noIngredientsTitle: string;
    noIngredientsSubtitle: string;
    editToAddIngredients: string;
    nutritionInvariantNote: string;
    saveCopyModalTitle: string;
    saveCopyModalSubtitle: string;
    saveCopyNameLabel: string;
    saveCopySummaryWeight: string;
    saveCopySummaryBaked: string;
    saveCopySummaryTemp: string;
    saveCopySubmit: string;
    saveCopySaving: string;
    saveCopySuccess: string;
    openNewCopy: string;
    validationCopyNameRequired: string;
    tabRecipe: string;
    tabScale: string;
    tabNutrition: string;
    activeScaleChip: string;
    showingScaledBanner: string;
    scaledNutritionBanner: string;
    returnToOneX: string;
    controlsHelperConcise: string;
    targetWeightShortLabel: string;
    colBaseWeight: string;
  };
  editor: {
    newRecipeTitle: string;
    editRecipeTitle: string;
    backToRecipes: string;
    saveRecipe: string;
    savingRecipe: string;
    savedSuccess: string;
    unsavedChanges: string;
    recipeDetailsTitle: string;
    recipeNameLabel: string;
    recipeNamePlaceholder: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    yieldAndServingTitle: string;
    rawWeightLabel: string;
    rawWeightHelper: string;
    bakedWeightLabel: string;
    bakedWeightPlaceholder: string;
    bakedWeightTooltip: string;
    moistureLossBadge: string;
    weightGainBadge: string;
    servingNameLabel: string;
    servingNamePlaceholder: string;
    servingWeightLabel: string;
    servingWeightTooltip: string;
    servingsYieldSummary: string;
    ingredientsSectionTitle: string;
    searchIngredientsPlaceholder: string;
    searchNoResults: string;
    quickAddCustomButton: string;
    emptyIngredientsTitle: string;
    emptyIngredientsSubtitle: string;
    quantityColumn: string;
    ingredientColumn: string;
    sourceColumn: string;
    removeIngredient: string;
    viewLabelMobile: string;
    validationNameRequired: string;
    validationServingWeight: string;
    validationBakedWeight: string;
    duplicateIngredientNotice: string;
    addedIngredientToast: string;
    step1Pill: string;
    step2Pill: string;
    step3Pill: string;
    stepOfTotal: string;
    step1Heading: string;
    step1Subtitle: string;
    step2Heading: string;
    step2Subtitle: string;
    step3Heading: string;
    continueToBaking: string;
    backToIngredients: string;
    viewNutritionSummary: string;
    backToBaking: string;
    addNotesToggle: string;
    hideNotesToggle: string;
    showTechnicalCodes: string;
    hideTechnicalCodes: string;
    divideCardTitle: string;
    yieldApproxPrefix: string;
    servingSizeFieldLabel: string;
    servingSizeDefaultHelper: string;
    servingNameFieldLabel: string;
    servingNameHelper: string;
    ovenCardTitle: string;
    rawWeightShortLabel: string;
    rawWeightCalculatedFrom: string;
    bakedWeightFieldLabel: string;
    bakedWeightShortHelper: string;
    ovenTempFieldLabel: string;
    untitledRecipe: string;
    incompleteFieldsHint: string;
    validationIngredientRequired: string;
    validationQuantityPositive: string;
    step3EmptyHeading: string;
    goToIngredientsCta: string;
  };
  preview: {
    title: string;
    subtitle: string;
    lockedBadge: string;
    lockedTooltip: string;
    servingModeLabel: string;
    modeByWeight: string;
    modeByFraction: string;
    fractionCustomLabel: string;
    fractionCustomInvalid: string;
    fractionOfBatch: string;
    fractionServingSingular: string;
    fractionServingPlural: string;
    fractionEstBakedLabel: string;
    fractionEstRawLabel: string;
    fractionRawMacrosNote: string;
    applyFractionButton: string;
    applyFractionApplied: string;
    servingSizeHeader: string;
    servingsPerContainer: string;
    weightBasisRaw: string;
    weightBasisBaked: string;
    basisBadgeRaw: string;
    basisBadgeBaked: string;
    rawBasisWaterLossNote: string;
    nutrientColumn: string;
    per100gColumn: string;
    perServingColumn: string;
    coreSectionHeader: string;
    optionalSectionHeader: string;
    emptyStateTitle: string;
    emptyStateSubtitle: string;
    nullWarningTitle: string;
    nullWarningSummary: string;
    nullWarningSupplierClarification: string;
    nullWarningPartialTag: string;
    nullWarningAllMissingTag: string;
    nullWarningMissingList: string;
    integrityFooter: string;
    coveninReferenceNote: string;
    detailCardTitle: string;
    caloriesHeroLabel: string;
    proteinHeroLabel: string;
    fatHeroLabel: string;
    carbsHeroLabel: string;
    yieldsLabel: string;
    basisShortLabel: string;
    mathInfoToggle: string;
    nullBarSingular: string;
    nullBarPlural: string;
    nullBarOptionalSingular: string;
    nullBarOptionalPlural: string;
    nullBarViewDetail: string;
    nullBarHideDetail: string;
    sourceFooter: string;
  };
  pantry: {
    title: string;
    subtitle: string;
    addIngredient: string;
    editIngredient: string;
    searchPlaceholder: string;
    emptyTitle: string;
    emptySubtitle: string;
    emptyAction: string;
    deleteConfirm: string;
    nameLabel: string;
    namePlaceholder: string;
    brandLabel: string;
    brandPlaceholder: string;
    inputModeLabel: string;
    modePer100g: string;
    modePerServing: string;
    supplierServingLabel: string;
    supplierServingPlaceholder: string;
    converterHint: string;
    convertedPreviewLabel: string;
    coreNutrientsHeading: string;
    optionalNutrientsHeading: string;
    optionalNutrientsHint: string;
    validationNameRequired: string;
    validationServingSizeRequired: string;
    validationAtLeastOneCore: string;
    savedSuccess: string;
    saveAndAddToRecipe: string;
  };
  catalog: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    totalCount: string;
    readOnlyBadge: string;
    innCodeColumn: string;
    nameColumn: string;
    emptySearchTitle: string;
    emptySearchSubtitle: string;
    emptyTableTitle: string;
    emptyTableSubtitle: string;
  };
  temperature: {
    triggerLabel: string;
    triggerTooltip: string;
    popoverTitle: string;
    popoverSubtitle: string;
    celsiusLabel: string;
    fahrenheitLabel: string;
    preferredUnitLabel: string;
    presetsHeading: string;
    clearButton: string;
    rangeValidationError: string;
    recipeFieldLabel: string;
    recipeFieldPlaceholderC: string;
    recipeFieldPlaceholderF: string;
    recipeFieldTooltip: string;
    liveEquivalentLabel: string;
    storedInCelsiusHint: string;
    cardBadgeTooltip: string;
    toggleUnitHint: string;
    migrationPendingNotice: string;
  };
  organization: {
    labTitle: string;
    labSubtitle: string;
    newLabRecipe: string;
    labEmptyTitle: string;
    labEmptySubtitle: string;
    labEmptyAction: string;
    filterAll: string;
    filterApproved: string;
    filterLab: string;
    filterAllLab: string;
    allCategories: string;
    categoryLabel: string;
    noCategory: string;
    statusLabel: string;
    promoteToApproved: string;
    promotedSuccess: string;
    parentRecipeLabel: string;
    noParentRecipe: string;
    versionLabelField: string;
    versionLabelPlaceholder: string;
    variationNotesLabel: string;
    variationNotesPlaceholder: string;
    createVariation: string;
    creatingVariationBanner: string;
    familySectionTitle: string;
    familyParentLabel: string;
    familySiblingsLabel: string;
    familyChildrenLabel: string;
    variationSingular: string;
    variationPlural: string;
    basedOnPrefix: string;
    migrationPendingNotice: string;
    categories: Record<RecipeCategory, string>;
    statuses: Record<RecipeStatus, string>;
  };
  pdfImport: {
    triggerButton: string;
    title: string;
    subtitle: string;
    privacyBadge: string;
    tabUploadPdf: string;
    tabUploadPhotos: string;
    tabPasteText: string;
    engineLocalTitle: string;
    engineLocalDesc: string;
    engineAiTitle: string;
    engineAiDesc: string;
    pageCountBadge: string;
    pageRangeLabel: string;
    pageRangePlaceholder: string;
    pageRangeHelper: string;
    pageRangeInvalid: string;
    selectedPagesSummary: string;
    startExtractionButton: string;
    changeFileButton: string;
    photosDropzoneTitle: string;
    photosDropzoneSubtitle: string;
    selectPhotosButton: string;
    renderingProgress: string;
    aiExtractingProgress: string;
    switchToAiButton: string;
    switchToLocalButton: string;
    aiNotConfiguredError: string;
    aiFunctionMissingError: string;
    aiRateLimitedError: string;
    dropzoneTitle: string;
    dropzoneSubtitle: string;
    selectFileButton: string;
    extractingProgress: string;
    cancelExtractionButton: string;
    cancelImportButton: string;
    cancelledNotice: string;
    scannedWarningTitle: string;
    scannedWarningBody: string;
    switchToPasteButton: string;
    pasteLabel: string;
    pastePlaceholder: string;
    analyzeTextButton: string;
    noRecipesDetected: string;
    batchSettingsTitle: string;
    defaultStatusLabel: string;
    originTagLabel: string;
    originTagPlaceholder: string;
    detectedSummary: string;
    selectedSummary: string;
    selectAll: string;
    deselectAll: string;
    pageBadge: string;
    matchedCount: string;
    needsReviewCount: string;
    readyBadge: string;
    originalLineLabel: string;
    confirmGramsTag: string;
    unmatchedPlaceholder: string;
    changeIngredient: string;
    searchCatalogPlaceholder: string;
    removeLine: string;
    addExtraIngredient: string;
    methodNotesLabel: string;
    unmatchedSkipNote: string;
    uploadAnotherButton: string;
    importSelectedButton: string;
    importingProgress: string;
    doneTitle: string;
    doneSubtitle: string;
    goToLabButton: string;
    goToRecipesButton: string;
    importMoreButton: string;
  };
  nutrients: Record<NutrientKey, string>;
  nutrientsShort: Record<NutrientKey, string>;
}

export const translations: Record<Language, TranslationDictionary> = {
  es: {
    common: {
      appName: 'Chokoretto Hub',
      appTagline: 'Gestión de Pastelería · TCA Venezuela',
      loading: 'Cargando...',
      save: 'Guardar',
      saving: 'Guardando...',
      saved: 'Guardado',
      cancel: 'Cancelar',
      delete: 'Eliminar',
      edit: 'Editar',
      add: 'Agregar',
      close: 'Cerrar',
      search: 'Buscar',
      comingSoon: 'Próximamente',
      signOut: 'Cerrar sesión',
      grams: 'g',
      per100g: 'Por 100 g',
      perServing: 'Por porción',
      noData: 'N/D',
      tcaSource: 'TCA INN',
      customSource: 'Proveedor',
      optional: 'Opcional',
      required: 'Obligatorio',
      back: 'Volver',
      confirmDelete: '¿Confirmar eliminación?',
    },
    setup: {
      title: 'Conecta tu proyecto de Supabase',
      subtitle:
        'Chokoretto Hub necesita las credenciales de tu proyecto Supabase para autenticar usuarios y leer la Tabla de Composición de Alimentos (TCA) de Venezuela.',
      badge: 'Configuración Inicial',
      step1Title: '1. Crea tu archivo .env',
      step1Body:
        'Copia .env.example como .env en la raíz del proyecto y agrega tu VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY (Publishable key) desde Project Settings → API Keys en Supabase.',
      step2Title: '2. Ejecuta el esquema SQL',
      step2Body:
        'Abre el SQL Editor en tu panel de Supabase y ejecuta el archivo supabase/schema.sql. Creará todas las tablas, políticas RLS y 15 ingredientes venezolanos de prueba.',
      step3Title: '3. Reinicia el servidor local',
      step3Body:
        'Guarda el archivo .env y reinicia npm run dev para comenzar a crear recetas y calcular tablas nutricionales.',
      envPreviewTitle: 'Variables requeridas (.env)',
      footerNote:
        'Fuente única de verdad: Tabla de Composición de Alimentos del INN (Venezuela) e insumos privados de proveedores locales.',
    },
    auth: {
      welcomeTitle: 'Bienvenido a Chokoretto Hub',
      welcomeSubtitle:
        'Calculadora nutricional profesional para pastelería basada exclusivamente en la TCA del INN de Venezuela.',
      signInTab: 'Iniciar sesión',
      signUpTab: 'Crear cuenta',
      emailLabel: 'Correo electrónico',
      emailPlaceholder: 'chef@chokoretto.com',
      passwordLabel: 'Contraseña',
      passwordPlaceholder: '••••••••',
      signInButton: 'Ingresar a mi obrador',
      signUpButton: 'Crear cuenta de pastelería',
      signingIn: 'Ingresando...',
      signingUp: 'Creando cuenta...',
      signUpSuccess:
        'Cuenta creada. Si tu proyecto requiere confirmación de correo, revisa tu bandeja de entrada antes de iniciar sesión.',
      invalidCredentials: 'Credenciales inválidas. Verifica tu correo y contraseña.',
      passwordHint: 'Mínimo 6 caracteres.',
      trustBadge: 'Cálculo exacto · Solo TCA Venezuela',
      trustDescription:
        'Valores por 100 g de porción comestible con ajuste de rendimiento al horneado y vista previa bloqueada.',
    },
    nav: {
      activeSection: 'Módulos Activos',
      roadmapSection: 'Próximas Fases',
      myRecipes: 'Mis Recetas',
      kitchenLab: 'Laboratorio',
      ingredientPantry: 'Despensa de Insumos',
      pantryShort: 'Despensa',
      tcaCatalog: 'Catálogo TCA',
      yieldWaste: 'Mermas y Rendimiento',
      recipeScaling: 'Escalado de Recetas',
      recipeScalingBadge: 'En Mis Recetas',
      recipeScalingTooltip: 'Disponible al abrir cualquier receta en Mis Recetas',
      inventoryOrders: 'Inventario y Pedidos',
      whatsappCenter: 'Centro WhatsApp',
      tcaFooterNote: 'Base oficial INN Venezuela',
      accountMenuLabel: 'Menú de cuenta',
      roadmapMenuTitle: 'Próximamente en Chokoretto Hub',
      roadmapMenuNote: 'Costos y precios, Mermas y rendimiento, Inventario y etiquetas exportables.',
    },
    recipes: {
      title: 'Mis Recetas',
      subtitle: 'Tu bóveda de formulaciones para escalar lotes y calcular tablas nutricionales exactas.',
      newRecipe: 'Nueva receta',
      searchPlaceholder: 'Buscar receta por nombre o descripción...',
      emptyTitle: 'Aún no tienes recetas guardadas',
      emptySubtitle:
        'Crea tu primera formulación usando ingredientes de la TCA de Venezuela o de tu despensa de proveedores.',
      emptyAction: 'Crear primera receta',
      emptySearchTitle: 'No se encontraron recetas',
      emptySearchSubtitle: 'Prueba con otro término de búsqueda o crea una nueva receta.',
      rawWeight: 'Peso crudo',
      bakedWeight: 'Peso horneado',
      servingInfo: 'Porción',
      updatedAt: 'Actualizada',
      deleteConfirm: '¿Eliminar esta receta permanentemente? Esta acción no se puede deshacer.',
      openEditor: 'Editar',
      openAndScale: 'Abrir y escalar',
      duplicate: 'Duplicar',
      duplicating: 'Duplicando...',
      duplicateSuffix: 'Copia',
      duplicateSuccess: 'Copia creada correctamente en tu bóveda.',
      ingredientSingular: 'ingrediente',
      ingredientPlural: 'ingredientes',
      countLabel: 'recetas',
    },
    scaling: {
      previewBadge: 'Vista previa · No destructiva',
      nonDestructiveNote:
        'El escalado no modifica tu receta maestra en Supabase. Usa "Guardar como nueva copia" si deseas conservar el lote escalado.',
      saveAsNewCopy: 'Guardar como nueva copia',
      baseWeightChip: 'Peso base',
      scaledWeightChip: 'Lote escalado',
      bakedWeightChip: 'Peso horneado',
      tempUnchangedNote: 'La temperatura del horno no se multiplica al escalar.',
      controlsTitle: 'Escalado por ingrediente ancla',
      anchorLabel: 'Ingrediente ancla (100%)',
      anchorBaseLabel: 'Base',
      targetWeightLabel: 'Peso objetivo del ancla (g)',
      targetWeightPlaceholder: 'Ej. 500',
      quickMultipliersLabel: 'Multiplicadores rápidos',
      scaleFactorLabel: 'Factor',
      resetToOneX: 'Restablecer 1×',
      validationTargetPositive: 'Ingresa un peso objetivo mayor a 0 g para escalar.',
      ingredientsHeading: 'Ingredientes del lote',
      bakersPercentToggle: 'Porcentaje panadero (%)',
      checklistToggle: 'Checklist de producción',
      checklistProgress: 'pesados',
      clearChecks: 'Limpiar checks',
      anchorBadge: 'Ancla · 100%',
      colIngredient: 'Ingrediente',
      colBase: 'Base (g)',
      colScaled: 'Escalado (g)',
      colDiff: 'Dif. (+/- g)',
      colBakersPercent: '% Panadero',
      eggTipTitle: 'Consejo de pastelería para huevos',
      eggTipBody:
        'Al escalar ingredientes de huevo (entero, yema o clara), pesa el huevo ligeramente batido en gramos en lugar de redondear por unidad entera para mantener la hidratación exacta.',
      noIngredientsTitle: 'Esta receta aún no tiene ingredientes',
      noIngredientsSubtitle:
        'Abre el editor para agregar ingredientes de la TCA o de tu despensa antes de escalar el lote.',
      editToAddIngredients: 'Ir al editor',
      nutritionInvariantNote:
        'Los valores nutricionales por 100 g permanecen matemáticamente invariantes al escalar proporcionalmente la receta.',
      saveCopyModalTitle: 'Guardar lote escalado como nueva receta',
      saveCopyModalSubtitle:
        'Se creará una receta independiente con las cantidades escaladas sin alterar la receta original.',
      saveCopyNameLabel: 'Nombre de la nueva copia',
      saveCopySummaryWeight: 'Peso crudo escalado',
      saveCopySummaryBaked: 'Peso horneado estimado',
      saveCopySummaryTemp: 'Temperatura de horno (sin cambios)',
      saveCopySubmit: 'Crear nueva copia',
      saveCopySaving: 'Guardando copia...',
      saveCopySuccess: 'Nueva copia guardada correctamente.',
      openNewCopy: 'Abrir nueva copia',
      validationCopyNameRequired: 'Ingresa un nombre para la nueva copia.',
      tabRecipe: 'Receta',
      tabScale: 'Escalar lote',
      tabNutrition: 'Nutrición',
      activeScaleChip: 'Escala activa',
      showingScaledBanner: 'Mostrando lote escalado',
      scaledNutritionBanner: 'Cálculo del lote escalado',
      returnToOneX: 'Volver a 1×',
      controlsHelperConcise:
        'Vista previa no destructiva: tu receta maestra no cambia y la temperatura del horno se mantiene igual al escalar.',
      targetWeightShortLabel: 'Peso objetivo (g)',
      colBaseWeight: 'Peso base (g)',
    },
    editor: {
      newRecipeTitle: 'Nueva receta',
      editRecipeTitle: 'Editor de receta',
      backToRecipes: 'Mis Recetas',
      saveRecipe: 'Guardar receta',
      savingRecipe: 'Guardando...',
      savedSuccess: 'Receta guardada correctamente.',
      unsavedChanges: 'Cambios sin guardar',
      recipeDetailsTitle: 'Datos de la formulación',
      recipeNameLabel: 'Nombre de la receta',
      recipeNamePlaceholder: 'Ej. Ponqué de Chocolate Venezolano',
      descriptionLabel: 'Descripción / notas (opcional)',
      descriptionPlaceholder: 'Ej. Molde de 20 cm, horneado a 175 °C por 40 min',
      yieldAndServingTitle: 'Rendimiento al horneado y porción',
      rawWeightLabel: 'Peso crudo total (g)',
      rawWeightHelper: 'Suma automática de ingredientes',
      bakedWeightLabel: 'Peso horneado final (g)',
      bakedWeightPlaceholder: 'Opcional (ej. 860)',
      bakedWeightTooltip:
        'Ingresa el peso real del producto después de hornear para ajustar la pérdida de humedad. Si se deja vacío, se usa el peso crudo total.',
      moistureLossBadge: 'Pérdida de humedad',
      weightGainBadge: 'Ganancia de peso',
      servingNameLabel: 'Nombre de la porción casera',
      servingNamePlaceholder: 'Ej. 1 rebanada',
      servingWeightLabel: 'Tamaño de la porción (g)',
      servingWeightTooltip: 'Peso en gramos de una porción individual del producto final.',
      servingsYieldSummary: 'porciones por lote',
      ingredientsSectionTitle: 'Ingredientes de la receta',
      searchIngredientsPlaceholder: 'Buscar en TCA o Despensa...',
      searchNoResults: 'No se encontraron ingredientes con ese término.',
      quickAddCustomButton: '+ Insumo de proveedor',
      emptyIngredientsTitle: 'Agrega tu primer ingrediente',
      emptyIngredientsSubtitle:
        'Usa el buscador superior para añadir alimentos de la TCA del INN o insumos comerciales de tus proveedores.',
      quantityColumn: 'Cantidad (g)',
      ingredientColumn: 'Ingrediente',
      sourceColumn: 'Origen',
      removeIngredient: 'Quitar ingrediente',
      viewLabelMobile: 'Ver etiqueta',
      validationNameRequired: 'Ingresa un nombre para la receta antes de guardar.',
      validationServingWeight: 'El peso de la porción debe ser mayor a 0 g.',
      validationBakedWeight: 'El peso horneado final debe ser mayor a 0 g o dejarse vacío.',
      duplicateIngredientNotice: 'Este ingrediente ya está en la receta; puedes ajustar sus gramos abajo.',
      addedIngredientToast: 'Ingrediente agregado',
      step1Pill: '1. Ingredientes',
      step2Pill: '2. Horneado',
      step3Pill: '3. Nutrición',
      stepOfTotal: 'de 3',
      step1Heading: '¿Qué vas a preparar hoy?',
      step1Subtitle: 'Escribe el nombre de tu receta y agrega los ingredientes con su peso en gramos.',
      step2Heading: 'Horneado y porciones',
      step2Subtitle:
        'Indica el tamaño de cada porción y la temperatura de tu horno. Los campos opcionales pueden quedar vacíos.',
      step3Heading: 'Resumen nutricional listo',
      continueToBaking: 'Continuar a Horneado',
      backToIngredients: 'Volver a Ingredientes',
      viewNutritionSummary: 'Ver resumen nutricional',
      backToBaking: 'Volver a Horneado',
      addNotesToggle: '+ Agregar descripción o notas (opcional)',
      hideNotesToggle: 'Ocultar notas',
      showTechnicalCodes: 'Mostrar códigos técnicos',
      hideTechnicalCodes: 'Ocultar códigos técnicos',
      divideCardTitle: '¿Cómo se divide esta receta?',
      yieldApproxPrefix: 'Salen aprox.',
      servingSizeFieldLabel: 'Tamaño de cada porción',
      servingSizeDefaultHelper: 'Por defecto usamos 100 g para comparar fácil',
      servingNameFieldLabel: 'Nombre casero (opcional)',
      servingNameHelper: 'Te ayuda a identificar la porción en cocina',
      ovenCardTitle: 'Horno y rendimiento',
      rawWeightShortLabel: 'Peso crudo total',
      rawWeightCalculatedFrom: 'Calculado con tus',
      bakedWeightFieldLabel: 'Peso ya horneado (opcional)',
      bakedWeightShortHelper: 'Si lo pesas al salir del horno, ajusta las calorías',
      ovenTempFieldLabel: 'Temperatura del horno',
      untitledRecipe: 'Receta sin nombre',
      incompleteFieldsHint: 'Completa los campos obligatorios para guardar.',
      validationIngredientRequired: 'Agrega al menos 1 ingrediente con su peso en gramos.',
      validationQuantityPositive: 'Ingresa una cantidad mayor a 0 g.',
      step3EmptyHeading: 'Faltan ingredientes para calcular',
      goToIngredientsCta: '← Ir a Ingredientes',
    },
    preview: {
      title: 'Información Nutricional',
      subtitle: 'Vista previa en vivo · Solo lectura',
      lockedBadge: 'Cálculo bloqueado',
      lockedTooltip:
        'Los valores nutricionales son estrictamente de solo lectura y se calculan automáticamente a partir de los ingredientes sin redondeo intermedio.',
      servingModeLabel: 'Modo de porción',
      modeByWeight: 'Por peso (g)',
      modeByFraction: 'Por fracción (1/N)',
      fractionCustomLabel: 'Otro N',
      fractionCustomInvalid: 'Ingresa un número entero mayor o igual a 1.',
      fractionOfBatch: 'de la receta',
      fractionServingSingular: 'porción',
      fractionServingPlural: 'porciones',
      fractionEstBakedLabel: 'peso horneado estimado',
      fractionEstRawLabel: 'ref. peso crudo',
      fractionRawMacrosNote:
        'Los macros por fracción siguen siendo válidos asumiendo pérdida normal de humedad al hornear.',
      applyFractionButton: 'Usar esta fracción como porción de la receta',
      applyFractionApplied: 'Porción aplicada a la receta',
      servingSizeHeader: 'Tamaño de la porción',
      servingsPerContainer: 'Porciones por receta',
      weightBasisRaw: 'Base de cálculo: peso crudo total',
      weightBasisBaked: 'Base de cálculo: peso horneado final',
      basisBadgeRaw: 'Base cruda',
      basisBadgeBaked: 'Base horneada',
      rawBasisWaterLossNote:
        'Al hornear se evapora agua y se concentran los nutrientes por 100 g; ingresa el peso horneado final para una etiqueta regulatoria exacta por peso.',
      nutrientColumn: 'Nutriente',
      per100gColumn: 'Por 100 g',
      perServingColumn: 'Por porción',
      coreSectionHeader: 'Nutrientes principales (TCA)',
      optionalSectionHeader: 'Nutrientes opcionales (Proveedores)',
      emptyStateTitle: 'Sin datos para calcular',
      emptyStateSubtitle:
        'Agrega ingredientes con sus gramos para ver los valores nutricionales en tiempo real.',
      nullWarningTitle: 'Aviso de datos incompletos (valores NULL)',
      nullWarningSummary:
        'Los valores faltantes nunca se convierten en 0. Algunos ingredientes no declaran los siguientes nutrientes:',
      nullWarningSupplierClarification:
        'Grasas saturadas, grasas trans, azúcares añadidos y colesterol son campos opcionales de proveedores comerciales (Despensa de Insumos), por lo que N/D no significa que la importación del catálogo TCA haya fallado.',
      nullWarningPartialTag: 'Suma parcial',
      nullWarningAllMissingTag: 'Sin datos',
      nullWarningMissingList: 'Faltante en',
      integrityFooter:
        'Sumatoria exacta sin redondeo intermedio; redondeo aplicado una sola vez al valor final mostrado.',
      coveninReferenceNote: 'Fuente: TCA INN Venezuela + Etiquetas de proveedores locales.',
      detailCardTitle: 'Detalle adicional',
      caloriesHeroLabel: 'Calorías',
      proteinHeroLabel: 'Proteínas',
      fatHeroLabel: 'Grasas totales',
      carbsHeroLabel: 'Carbohidratos',
      yieldsLabel: 'Rinde',
      basisShortLabel: 'Base',
      mathInfoToggle: 'Cómo calculamos',
      nullBarSingular: 'nutriente sin datos completos',
      nullBarPlural: 'nutrientes sin datos completos',
      nullBarOptionalSingular: 'nutriente opcional sin datos',
      nullBarOptionalPlural: 'nutrientes opcionales sin datos',
      nullBarViewDetail: 'Ver detalle',
      nullBarHideDetail: 'Ocultar detalle',
      sourceFooter: 'Fuente: Base oficial TCA INN Venezuela + Etiquetas de proveedores.',
    },
    pantry: {
      title: 'Despensa de Insumos',
      subtitle:
        'Registra ingredientes comerciales de proveedores locales copiando su etiqueta nutricional.',
      addIngredient: 'Nuevo insumo',
      editIngredient: 'Editar insumo',
      searchPlaceholder: 'Buscar insumo por nombre o marca/proveedor...',
      emptyTitle: 'Tu despensa de insumos está vacía',
      emptySubtitle:
        'Agrega chocolates, coberturas, cremas o harinas comerciales de tus proveedores locales para usarlos junto a la TCA.',
      emptyAction: 'Registrar primer insumo',
      deleteConfirm: '¿Eliminar este insumo de tu despensa?',
      nameLabel: 'Nombre del insumo',
      namePlaceholder: 'Ej. Cobertura de chocolate semiamargo 55%',
      brandLabel: 'Marca / Proveedor',
      brandPlaceholder: 'Ej. Chocolates El Rey / St. Moritz',
      inputModeLabel: '¿Cómo aparecen los datos en la etiqueta del proveedor?',
      modePer100g: 'Por 100 g',
      modePerServing: 'Por porción (convertir a 100 g)',
      supplierServingLabel: 'Tamaño de porción de la etiqueta (g)',
      supplierServingPlaceholder: 'Ej. 30',
      converterHint:
        'Ingresa los valores exactos de la etiqueta por porción y Chokoretto Hub los convertirá automáticamente a base 100 g al guardar.',
      convertedPreviewLabel: 'Equivalente por 100 g',
      coreNutrientsHeading: 'Nutrientes principales',
      optionalNutrientsHeading: 'Nutrientes opcionales (dejar vacío si la etiqueta no los declara)',
      optionalNutrientsHint: 'Los campos vacíos se guardan como NULL, nunca como 0.',
      validationNameRequired: 'Ingresa el nombre del insumo.',
      validationServingSizeRequired: 'Ingresa un tamaño de porción válido mayor a 0 g.',
      validationAtLeastOneCore: 'Ingresa al menos un valor nutricional principal.',
      savedSuccess: 'Insumo guardado en tu despensa.',
      saveAndAddToRecipe: 'Guardar y agregar a receta',
    },
    catalog: {
      title: 'Catálogo TCA Venezuela',
      subtitle:
        'Tabla de Composición de Alimentos del Instituto Nacional de Nutrición (INN). Valores por 100 g de porción comestible.',
      searchPlaceholder: 'Buscar por código INN o nombre en español / inglés...',
      totalCount: 'alimentos en catálogo',
      readOnlyBadge: 'Solo lectura · Oficial INN',
      innCodeColumn: 'Código INN',
      nameColumn: 'Alimento (por 100 g)',
      emptySearchTitle: 'Sin coincidencias en el catálogo',
      emptySearchSubtitle: 'Intenta otro término de búsqueda o agrega un insumo comercial en tu Despensa.',
      emptyTableTitle: 'El catálogo TCA está vacío',
      emptyTableSubtitle:
        'Ejecuta supabase/schema.sql en el SQL Editor de Supabase para cargar los 15 alimentos iniciales o importa tu CSV de la TCA.',
    },
    temperature: {
      triggerLabel: '°C/°F',
      triggerTooltip: 'Conversor rápido de temperatura (°C ↔ °F)',
      popoverTitle: 'Conversor de horno',
      popoverSubtitle: 'Convierte al instante entre °C y °F',
      celsiusLabel: 'Celsius (°C)',
      fahrenheitLabel: 'Fahrenheit (°F)',
      preferredUnitLabel: 'Unidad preferida',
      presetsHeading: 'Temperaturas comunes de horneado',
      clearButton: 'Limpiar',
      rangeValidationError: 'Ingresa un valor válido entre -40 °C y 350 °C (-40 °F a 662 °F).',
      recipeFieldLabel: 'Temperatura de horneado',
      recipeFieldPlaceholderC: 'Opcional (ej. 180)',
      recipeFieldPlaceholderF: 'Opcional (ej. 350)',
      recipeFieldTooltip:
        'Opcional. Puedes escribirla en °C o °F; se guarda internamente en °C y nunca se multiplica al escalar la receta.',
      liveEquivalentLabel: 'Equivalente',
      storedInCelsiusHint: 'Se guarda en °C como referencia de horno.',
      cardBadgeTooltip: 'Clic para alternar visualización °C / °F',
      toggleUnitHint: 'Alternar °C / °F',
      migrationPendingNotice:
        'Receta guardada sin temperatura de horneado porque falta la columna temp_horno_c en Supabase. Ejecuta supabase/migrations/20261224_add_recipe_temp_c.sql en el SQL Editor para habilitarla.',
    },
    organization: {
      labTitle: 'Laboratorio de Pruebas',
      labSubtitle:
        'Tus recetas por probar y en desarrollo. Ajústalas vuelta tras vuelta y promuévelas a Aprobada cuando queden listas.',
      newLabRecipe: 'Nueva prueba',
      labEmptyTitle: 'Tu laboratorio está despejado',
      labEmptySubtitle:
        'Crea una receta nueva en pruebas o parte de una receta existente con "Crear variación" para experimentar sin alterar tu receta maestra.',
      labEmptyAction: 'Crear primera prueba',
      filterAll: 'Todas',
      filterApproved: 'Aprobadas',
      filterLab: 'Laboratorio',
      filterAllLab: 'Todas en laboratorio',
      allCategories: 'Todas las categorías',
      categoryLabel: 'Categoría',
      noCategory: 'Sin categoría',
      statusLabel: 'Estado',
      promoteToApproved: 'Promover a aprobada',
      promotedSuccess: 'Receta promovida a Aprobada.',
      parentRecipeLabel: 'Receta base / origen (opcional)',
      noParentRecipe: 'Ninguna (receta independiente)',
      versionLabelField: 'Etiqueta de versión (opcional)',
      versionLabelPlaceholder: 'Ej. Sin mantequilla, v2 · menos azúcar, Receta de Mami',
      variationNotesLabel: 'Notas de cambio o pruebas (opcional)',
      variationNotesPlaceholder:
        'Ej. Cambié jugo de limón por pulpa de parchita y bajé 15 g de azúcar.',
      createVariation: 'Crear variación / prueba',
      creatingVariationBanner: 'Creando nueva variación basada en',
      familySectionTitle: 'Variaciones y familia de recetas',
      familyParentLabel: 'Basada en',
      familySiblingsLabel: 'Otras variaciones de la misma base',
      familyChildrenLabel: 'Variaciones derivadas',
      variationSingular: 'variación',
      variationPlural: 'variaciones',
      basedOnPrefix: 'Basada en',
      migrationPendingNotice:
        'Receta guardada sin categoría, estado o variación porque faltan esas columnas en Supabase. Ejecuta supabase/migrations/20261227_add_recipe_organization.sql en el SQL Editor para habilitarlas.',
      categories: {
        cakes: 'Tortas y Ponqués',
        pies_tarts: 'Pies y Tartas',
        creams_fillings: 'Cremas y Rellenos',
        cookies: 'Galletas',
        chilled_desserts: 'Postres Fríos',
        base_doughs: 'Masas Base',
        frostings_glazes: 'Coberturas y Glaseados',
        bakery: 'Panadería',
        other: 'Otros',
      },
      statuses: {
        approved: 'Aprobada',
        testing: 'En pruebas',
        to_try: 'Por probar',
      },
    },
    pdfImport: {
      triggerButton: 'Importar PDF',
      title: 'Importar recetas desde PDF',
      subtitle:
        'Sube tu recetario en PDF o pega texto para detectar recetas en bloque, emparejarlas con la TCA Venezuela y revisar los gramos antes de guardar.',
      privacyBadge: '100% privado · Procesado en tu navegador',
      tabUploadPdf: 'Subir archivo PDF',
      tabUploadPhotos: 'Subir fotos / capturas',
      tabPasteText: 'Pegar texto',
      engineLocalTitle: 'Modo Local (Gratis)',
      engineLocalDesc: 'Instantáneo y 100% en tu navegador. Ideal para PDFs de texto limpio.',
      engineAiTitle: 'Modo IA · Gemini Flash',
      engineAiDesc:
        'Todo terreno: lee cualquier diseño de PDF, escaneados y fotos de recetas.',
      pageCountBadge: 'páginas detectadas',
      pageRangeLabel: 'Rango de páginas (opcional)',
      pageRangePlaceholder: 'Ej. 6-15 o 6, 49 (vacío = todas)',
      pageRangeHelper:
        'Sáltate portadas e índices eligiendo solo las páginas con recetas.',
      pageRangeInvalid: 'Rango inválido. Usa números separados por comas o guiones (ej. 6-15, 49).',
      selectedPagesSummary: 'páginas seleccionadas',
      startExtractionButton: 'Extraer recetas',
      changeFileButton: 'Cambiar archivo',
      photosDropzoneTitle: 'Arrastra fotos o capturas de recetas aquí',
      photosDropzoneSubtitle:
        'Soporta JPG, PNG o WebP (fotos de cuadernos, libros o capturas de pantalla).',
      selectPhotosButton: 'Elegir fotos',
      renderingProgress: 'Preparando imágenes · página',
      aiExtractingProgress: 'Analizando con Gemini Flash · página',
      switchToAiButton: 'Intentar con Modo IA',
      switchToLocalButton: 'Usar Modo Local gratis',
      aiNotConfiguredError:
        'Falta configurar el secreto GEMINI_API_KEY en tu proyecto de Supabase. Ejecuta "supabase secrets set GEMINI_API_KEY=..." para activar el Modo IA, o usa el Modo Local gratis.',
      aiFunctionMissingError:
        'La Edge Function "extract-recipes" aún no está desplegada en Supabase. Despliégala con "supabase functions deploy extract-recipes" para activar el Modo IA, o usa el Modo Local gratis.',
      aiRateLimitedError:
        'Se alcanzó el límite por minuto del cupo gratuito de Google AI Studio. Espera 1 minuto o selecciona un rango más pequeño de páginas (ej. 6-12).',
      dropzoneTitle: 'Arrastra tu recetario PDF aquí o haz clic para elegir',
      dropzoneSubtitle: 'Funciona con PDFs de texto seleccionable (recetarios, guías, apuntes).',
      selectFileButton: 'Elegir PDF',
      extractingProgress: 'Extrayendo texto · página',
      cancelExtractionButton: 'Cancelar lectura',
      cancelImportButton: 'Cancelar subida',
      cancelledNotice: 'Subida cancelada.',
      scannedWarningTitle: 'Este PDF parece ser una imagen escaneada',
      scannedWarningBody:
        'No se detectó texto seleccionable suficiente. Puedes copiar el texto manualmente desde otra app y usar la pestaña "Pegar texto".',
      switchToPasteButton: 'Ir a Pegar texto',
      pasteLabel: 'Pega una o varias recetas',
      pastePlaceholder:
        'Ejemplo:\nTorta Tres Cuartos\nIngredientes\n250 g harina de trigo\n250 g azúcar blanca\n250 g mantequilla\n4 huevos\nPreparación\nHornear a 170 °C por 45 minutos.',
      analyzeTextButton: 'Detectar recetas',
      noRecipesDetected:
        'No pudimos detectar listas de ingredientes con cantidades. Verifica que cada receta tenga su título y líneas como "250 g harina" o "4 huevos".',
      batchSettingsTitle: 'Configuración del lote',
      defaultStatusLabel: 'Estado inicial',
      originTagLabel: 'Etiqueta de origen / versión (opcional)',
      originTagPlaceholder: 'Ej. Diplomado de Pastelería',
      detectedSummary: 'detectadas',
      selectedSummary: 'seleccionadas',
      selectAll: 'Seleccionar todas',
      deselectAll: 'Deseleccionar',
      pageBadge: 'Pág.',
      matchedCount: 'mapeados',
      needsReviewCount: 'por revisar',
      readyBadge: 'Lista',
      originalLineLabel: 'Línea del PDF',
      confirmGramsTag: 'Confirmar g',
      unmatchedPlaceholder: 'Sin emparejar · elegir del catálogo',
      changeIngredient: 'Cambiar',
      searchCatalogPlaceholder: 'Buscar en TCA o Despensa...',
      removeLine: 'Quitar línea',
      addExtraIngredient: 'Agregar otro ingrediente',
      methodNotesLabel: 'Descripción / preparación detectada',
      unmatchedSkipNote:
        'Solo se guardarán las líneas emparejadas con cantidad mayor a 0 g. La nutrición siempre se calcula con el motor exacto TCA.',
      uploadAnotherButton: 'Cargar otro PDF',
      importSelectedButton: 'Importar recetas seleccionadas',
      importingProgress: 'Importando receta',
      doneTitle: '¡Importación completada!',
      doneSubtitle:
        'Tus recetas ya están guardadas en Supabase con su cálculo nutricional exacto listo para revisar o escalar.',
      goToLabButton: 'Ir al Laboratorio',
      goToRecipesButton: 'Ir a Mis Recetas',
      importMoreButton: 'Importar otro PDF',
    },
    nutrients: {
      calorias_kcal: 'Energía (Calorías)',
      proteinas_g: 'Proteínas',
      grasas_totales_g: 'Grasas totales',
      carbohidratos_totales_g: 'Carbohidratos totales',
      carbohidratos_disponibles_g: 'Carbohidratos disponibles',
      fibra_dietetica_g: 'Fibra dietética',
      sodio_mg: 'Sodio',
      grasas_saturadas_g: 'Grasas saturadas',
      grasas_trans_g: 'Grasas trans',
      azucares_anadidos_g: 'Azúcares añadidos',
      colesterol_mg: 'Colesterol',
    },
    nutrientsShort: {
      calorias_kcal: 'Calorías',
      proteinas_g: 'Prot.',
      grasas_totales_g: 'Grasas',
      carbohidratos_totales_g: 'Carb. tot.',
      carbohidratos_disponibles_g: 'Carb. disp.',
      fibra_dietetica_g: 'Fibra',
      sodio_mg: 'Sodio',
      grasas_saturadas_g: 'Gr. sat.',
      grasas_trans_g: 'Gr. trans',
      azucares_anadidos_g: 'Az. añad.',
      colesterol_mg: 'Colest.',
    },
  },
  en: {
    common: {
      appName: 'Chokoretto Hub',
      appTagline: 'Pastry Management · Venezuela TCA',
      loading: 'Loading...',
      save: 'Save',
      saving: 'Saving...',
      saved: 'Saved',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      add: 'Add',
      close: 'Close',
      search: 'Search',
      comingSoon: 'Coming Soon',
      signOut: 'Sign out',
      grams: 'g',
      per100g: 'Per 100 g',
      perServing: 'Per serving',
      noData: 'N/A',
      tcaSource: 'INN TCA',
      customSource: 'Supplier',
      optional: 'Optional',
      required: 'Required',
      back: 'Back',
      confirmDelete: 'Confirm deletion?',
    },
    setup: {
      title: 'Connect your Supabase project',
      subtitle:
        'Chokoretto Hub requires your Supabase project credentials to authenticate users and query Venezuela’s Food Composition Table (TCA).',
      badge: 'Initial Setup',
      step1Title: '1. Create your .env file',
      step1Body:
        'Copy .env.example to .env at the project root and fill in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (Publishable key) from Supabase Dashboard → Project Settings → API Keys.',
      step2Title: '2. Run the SQL schema',
      step2Body:
        'Open the SQL Editor in your Supabase dashboard and run supabase/schema.sql. It creates all tables, RLS policies, and 15 starter Venezuelan pastry ingredients.',
      step3Title: '3. Restart the local dev server',
      step3Body:
        'Save your .env file and restart npm run dev to start building recipes and calculating nutrition facts.',
      envPreviewTitle: 'Required variables (.env)',
      footerNote:
        'Single source of truth: Venezuela INN Food Composition Table (TCA) plus private commercial supplier ingredients.',
    },
    auth: {
      welcomeTitle: 'Welcome to Chokoretto Hub',
      welcomeSubtitle:
        'Professional pastry nutrition calculator powered exclusively by Venezuela’s INN Food Composition Table (TCA).',
      signInTab: 'Sign in',
      signUpTab: 'Create account',
      emailLabel: 'Email address',
      emailPlaceholder: 'chef@chokoretto.com',
      passwordLabel: 'Password',
      passwordPlaceholder: '••••••••',
      signInButton: 'Sign in to my kitchen',
      signUpButton: 'Create bakery account',
      signingIn: 'Signing in...',
      signingUp: 'Creating account...',
      signUpSuccess:
        'Account created. If your project requires email confirmation, please check your inbox before signing in.',
      invalidCredentials: 'Invalid credentials. Please verify your email and password.',
      passwordHint: 'Minimum 6 characters.',
      trustBadge: 'Exact math · Venezuela TCA only',
      trustDescription:
        'Values per 100 g edible portion with baking moisture yield adjustment and locked live preview.',
    },
    nav: {
      activeSection: 'Active Modules',
      roadmapSection: 'Upcoming Phases',
      myRecipes: 'My Recipes',
      kitchenLab: 'Kitchen Lab',
      ingredientPantry: 'Ingredient Pantry',
      pantryShort: 'Pantry',
      tcaCatalog: 'TCA Catalog',
      yieldWaste: 'Yield & Waste',
      recipeScaling: 'Recipe Scaling',
      recipeScalingBadge: 'In My Recipes',
      recipeScalingTooltip: 'Available when opening any recipe in My Recipes',
      inventoryOrders: 'Inventory & Orders',
      whatsappCenter: 'WhatsApp Center',
      tcaFooterNote: 'Official Venezuela INN base',
      accountMenuLabel: 'Account menu',
      roadmapMenuTitle: 'Coming soon to Chokoretto Hub',
      roadmapMenuNote: 'Costing & pricing, Yield & waste, Inventory, and exportable labels.',
    },
    recipes: {
      title: 'My Recipes',
      subtitle: 'Your pastry formulation vault for batch scaling and exact nutrition calculations.',
      newRecipe: 'New recipe',
      searchPlaceholder: 'Search recipes by name or description...',
      emptyTitle: 'No saved recipes yet',
      emptySubtitle:
        'Create your first formulation using ingredients from Venezuela’s TCA catalog or your supplier pantry.',
      emptyAction: 'Create first recipe',
      emptySearchTitle: 'No matching recipes found',
      emptySearchSubtitle: 'Try a different search term or create a new recipe.',
      rawWeight: 'Raw weight',
      bakedWeight: 'Baked weight',
      servingInfo: 'Serving',
      updatedAt: 'Updated',
      deleteConfirm: 'Permanently delete this recipe? This action cannot be undone.',
      openEditor: 'Edit',
      openAndScale: 'Open & Scale',
      duplicate: 'Duplicate',
      duplicating: 'Duplicating...',
      duplicateSuffix: 'Copy',
      duplicateSuccess: 'Recipe copy created in your vault.',
      ingredientSingular: 'ingredient',
      ingredientPlural: 'ingredients',
      countLabel: 'recipes',
    },
    scaling: {
      previewBadge: 'Non-destructive preview',
      nonDestructiveNote:
        'Scaling never overwrites your master recipe in Supabase. Use "Save as New Copy" to persist a scaled batch.',
      saveAsNewCopy: 'Save as New Copy',
      baseWeightChip: 'Base weight',
      scaledWeightChip: 'Scaled batch',
      bakedWeightChip: 'Baked weight',
      tempUnchangedNote: 'Oven temperature stays unchanged when scaling.',
      controlsTitle: 'Anchor-ingredient scaling',
      anchorLabel: 'Anchor ingredient (100%)',
      anchorBaseLabel: 'Base',
      targetWeightLabel: 'Target anchor weight (g)',
      targetWeightPlaceholder: 'e.g. 500',
      quickMultipliersLabel: 'Quick multipliers',
      scaleFactorLabel: 'Scale factor',
      resetToOneX: 'Reset to 1×',
      validationTargetPositive: 'Enter a target weight greater than 0 g to scale.',
      ingredientsHeading: 'Batch ingredients',
      bakersPercentToggle: "Baker's %",
      checklistToggle: 'Production checklist',
      checklistProgress: 'weighed',
      clearChecks: 'Clear checks',
      anchorBadge: 'Anchor · 100%',
      colIngredient: 'Ingredient',
      colBase: 'Base (g)',
      colScaled: 'Scaled (g)',
      colDiff: 'Diff (+/- g)',
      colBakersPercent: "Baker's %",
      eggTipTitle: 'Pastry weighing tip for eggs',
      eggTipBody:
        'When scaling egg-based ingredients (whole egg, yolk, or white), weigh beaten/measured eggs in grams rather than rounding whole eggs blindly to preserve exact hydration.',
      noIngredientsTitle: 'This recipe has no ingredients yet',
      noIngredientsSubtitle:
        'Open the editor to add ingredients from the TCA catalog or your pantry before scaling.',
      editToAddIngredients: 'Open editor',
      nutritionInvariantNote:
        'Nutrition values per 100 g remain mathematically invariant when scaling a recipe proportionally.',
      saveCopyModalTitle: 'Save scaled batch as new recipe copy',
      saveCopyModalSubtitle:
        'Creates an independent recipe with the scaled gram quantities without modifying the original.',
      saveCopyNameLabel: 'New recipe copy name',
      saveCopySummaryWeight: 'Scaled raw weight',
      saveCopySummaryBaked: 'Scaled baked weight',
      saveCopySummaryTemp: 'Oven temperature (unchanged)',
      saveCopySubmit: 'Save new copy',
      saveCopySaving: 'Saving copy...',
      saveCopySuccess: 'New scaled recipe copy saved.',
      openNewCopy: 'Open new copy',
      validationCopyNameRequired: 'Please enter a name for the new recipe copy.',
      tabRecipe: 'Recipe',
      tabScale: 'Scale Batch',
      tabNutrition: 'Nutrition',
      activeScaleChip: 'Active scale',
      showingScaledBanner: 'Showing scaled batch',
      scaledNutritionBanner: 'Nutrition for scaled batch',
      returnToOneX: 'Back to 1×',
      controlsHelperConcise:
        'Non-destructive preview: your master recipe stays untouched and oven temperature never scales.',
      targetWeightShortLabel: 'Target weight (g)',
      colBaseWeight: 'Base weight (g)',
    },
    editor: {
      newRecipeTitle: 'New recipe',
      editRecipeTitle: 'Recipe editor',
      backToRecipes: 'My Recipes',
      saveRecipe: 'Save recipe',
      savingRecipe: 'Saving...',
      savedSuccess: 'Recipe saved successfully.',
      unsavedChanges: 'Unsaved changes',
      recipeDetailsTitle: 'Formulation details',
      recipeNameLabel: 'Recipe name',
      recipeNamePlaceholder: 'e.g. Venezuelan Dark Chocolate Cake',
      descriptionLabel: 'Description / notes (optional)',
      descriptionPlaceholder: 'e.g. 8-inch pan, baked at 175 °C for 40 min',
      yieldAndServingTitle: 'Baking yield & serving size',
      rawWeightLabel: 'Total raw weight (g)',
      rawWeightHelper: 'Auto-summed from ingredients',
      bakedWeightLabel: 'Final baked weight (g)',
      bakedWeightPlaceholder: 'Optional (e.g. 860)',
      bakedWeightTooltip:
        'Enter the actual baked product weight to account for moisture loss/yield. When blank, total raw weight is used.',
      moistureLossBadge: 'Moisture loss',
      weightGainBadge: 'Weight gain',
      servingNameLabel: 'Household serving name',
      servingNamePlaceholder: 'e.g. 1 slice',
      servingWeightLabel: 'Serving size (g)',
      servingWeightTooltip: 'Weight in grams of a single serving of the final product.',
      servingsYieldSummary: 'servings per batch',
      ingredientsSectionTitle: 'Recipe ingredients',
      searchIngredientsPlaceholder: 'Search TCA or Pantry...',
      searchNoResults: 'No ingredients matched that search.',
      quickAddCustomButton: '+ Supplier ingredient',
      emptyIngredientsTitle: 'Add your first ingredient',
      emptyIngredientsSubtitle:
        'Use the search bar above to add foods from the INN TCA catalog or commercial items from your pantry.',
      quantityColumn: 'Amount (g)',
      ingredientColumn: 'Ingredient',
      sourceColumn: 'Source',
      removeIngredient: 'Remove ingredient',
      viewLabelMobile: 'View Label',
      validationNameRequired: 'Please enter a recipe name before saving.',
      validationServingWeight: 'Serving size must be greater than 0 g.',
      validationBakedWeight: 'Final baked weight must be greater than 0 g or left empty.',
      duplicateIngredientNotice: 'This ingredient is already in the recipe; adjust its grams below.',
      addedIngredientToast: 'Ingredient added',
      step1Pill: '1. Ingredients',
      step2Pill: '2. Baking',
      step3Pill: '3. Nutrition',
      stepOfTotal: 'of 3',
      step1Heading: 'What are you baking today?',
      step1Subtitle: 'Enter your recipe name and add ingredients with their weight in grams.',
      step2Heading: 'Baking & servings',
      step2Subtitle:
        'Set each serving size and your oven temperature. Optional fields can be left blank.',
      step3Heading: 'Nutrition summary ready',
      continueToBaking: 'Continue to Baking',
      backToIngredients: 'Back to Ingredients',
      viewNutritionSummary: 'View nutrition summary',
      backToBaking: 'Back to Baking',
      addNotesToggle: '+ Add description or notes (optional)',
      hideNotesToggle: 'Hide notes',
      showTechnicalCodes: 'Show technical codes',
      hideTechnicalCodes: 'Hide technical codes',
      divideCardTitle: 'How is this recipe portioned?',
      yieldApproxPrefix: 'Yields approx.',
      servingSizeFieldLabel: 'Serving size',
      servingSizeDefaultHelper: 'Defaults to 100 g for easy comparison',
      servingNameFieldLabel: 'Household name (optional)',
      servingNameHelper: 'Helps identify each serving in the kitchen',
      ovenCardTitle: 'Oven & yield',
      rawWeightShortLabel: 'Total raw weight',
      rawWeightCalculatedFrom: 'Calculated from your',
      bakedWeightFieldLabel: 'Final baked weight (optional)',
      bakedWeightShortHelper: 'Weighing after baking adjusts calories per 100 g',
      ovenTempFieldLabel: 'Oven temperature',
      untitledRecipe: 'Untitled recipe',
      incompleteFieldsHint: 'Complete required fields to save.',
      validationIngredientRequired: 'Add at least 1 ingredient with its weight in grams.',
      validationQuantityPositive: 'Enter an amount greater than 0 g.',
      step3EmptyHeading: 'Ingredients needed to calculate',
      goToIngredientsCta: '← Go to Ingredients',
    },
    preview: {
      title: 'Nutrition Facts',
      subtitle: 'Live preview · Read-only',
      lockedBadge: 'Locked calculation',
      lockedTooltip:
        'Nutritional values are strictly read-only and calculated directly from unrounded ingredient sums.',
      servingModeLabel: 'Serving mode',
      modeByWeight: 'By weight (g)',
      modeByFraction: 'By batch fraction (1/N)',
      fractionCustomLabel: 'Custom N',
      fractionCustomInvalid: 'Enter a whole number greater than or equal to 1.',
      fractionOfBatch: 'of batch',
      fractionServingSingular: 'serving',
      fractionServingPlural: 'servings',
      fractionEstBakedLabel: 'estimated baked weight',
      fractionEstRawLabel: 'raw weight ref.',
      fractionRawMacrosNote:
        'Macros per fraction remain valid assuming normal baking moisture loss.',
      applyFractionButton: 'Use this fraction as recipe serving',
      applyFractionApplied: 'Serving updated on recipe',
      servingSizeHeader: 'Serving size',
      servingsPerContainer: 'Servings per recipe',
      weightBasisRaw: 'Calculation basis: total raw weight',
      weightBasisBaked: 'Calculation basis: final baked weight',
      basisBadgeRaw: 'Raw weight basis',
      basisBadgeBaked: 'Baked weight basis',
      rawBasisWaterLossNote:
        'Baking evaporates water and concentrates nutrients per 100 g; enter the final baked weight for an exact regulatory label by weight.',
      nutrientColumn: 'Nutrient',
      per100gColumn: 'Per 100 g',
      perServingColumn: 'Per serving',
      coreSectionHeader: 'Core nutrients (TCA)',
      optionalSectionHeader: 'Optional nutrients (Suppliers)',
      emptyStateTitle: 'Nothing to calculate yet',
      emptyStateSubtitle:
        'Add ingredients with gram quantities to preview exact nutrition facts in real time.',
      nullWarningTitle: 'Incomplete data notice (NULL values)',
      nullWarningSummary:
        'Missing values are never converted to 0. One or more ingredients do not report the following nutrients:',
      nullWarningSupplierClarification:
        'Saturated fat, trans fat, added sugars, and cholesterol are optional commercial supplier fields (Ingredient Pantry), so N/A does not mean the TCA catalog import failed.',
      nullWarningPartialTag: 'Partial sum',
      nullWarningAllMissingTag: 'No data',
      nullWarningMissingList: 'Missing in',
      integrityFooter:
        'Exact unrounded ingredient summation; rounding applied once to final displayed values.',
      coveninReferenceNote: 'Source: Venezuela INN TCA + Local supplier labels.',
      detailCardTitle: 'Additional details',
      caloriesHeroLabel: 'Calories',
      proteinHeroLabel: 'Protein',
      fatHeroLabel: 'Total fat',
      carbsHeroLabel: 'Carbohydrates',
      yieldsLabel: 'Yields',
      basisShortLabel: 'Basis',
      mathInfoToggle: 'How we calculate',
      nullBarSingular: 'nutrient without complete data',
      nullBarPlural: 'nutrients without complete data',
      nullBarOptionalSingular: 'optional nutrient without data',
      nullBarOptionalPlural: 'optional nutrients without data',
      nullBarViewDetail: 'View detail',
      nullBarHideDetail: 'Hide detail',
      sourceFooter: 'Source: Official Venezuela INN TCA + Supplier labels.',
    },
    pantry: {
      title: 'Ingredient Pantry',
      subtitle:
        'Store commercial ingredients from local suppliers using their nutrition facts label.',
      addIngredient: 'New ingredient',
      editIngredient: 'Edit ingredient',
      searchPlaceholder: 'Search pantry by name or brand/supplier...',
      emptyTitle: 'Your ingredient pantry is empty',
      emptySubtitle:
        'Add commercial chocolates, creams, coatings, or specialty flours from local suppliers to use alongside the TCA.',
      emptyAction: 'Add first ingredient',
      deleteConfirm: 'Delete this ingredient from your pantry?',
      nameLabel: 'Ingredient name',
      namePlaceholder: 'e.g. Semi-sweet chocolate couverture 55%',
      brandLabel: 'Brand / Supplier',
      brandPlaceholder: 'e.g. Chocolates El Rey / St. Moritz',
      inputModeLabel: 'How are values listed on the supplier label?',
      modePer100g: 'Per 100 g',
      modePerServing: 'Per serving (auto-convert to 100 g)',
      supplierServingLabel: 'Supplier label serving size (g)',
      supplierServingPlaceholder: 'e.g. 30',
      converterHint:
        'Enter the exact per-serving values from the supplier label and Chokoretto Hub will automatically convert them to per-100g on save.',
      convertedPreviewLabel: 'Per 100 g equivalent',
      coreNutrientsHeading: 'Core nutrients',
      optionalNutrientsHeading: 'Optional nutrients (leave blank if not listed on label)',
      optionalNutrientsHint: 'Blank fields are stored as NULL, never as 0.',
      validationNameRequired: 'Please enter an ingredient name.',
      validationServingSizeRequired: 'Please enter a valid serving size greater than 0 g.',
      validationAtLeastOneCore: 'Please enter at least one core nutritional value.',
      savedSuccess: 'Ingredient saved to your pantry.',
      saveAndAddToRecipe: 'Save & add to recipe',
    },
    catalog: {
      title: 'Venezuela TCA Catalog',
      subtitle:
        'National Institute of Nutrition (INN) Food Composition Table. Values per 100 g edible portion.',
      searchPlaceholder: 'Search by INN code or Spanish / English food name...',
      totalCount: 'foods in catalog',
      readOnlyBadge: 'Read-only · Official INN',
      innCodeColumn: 'INN Code',
      nameColumn: 'Food (per 100 g)',
      emptySearchTitle: 'No matching foods found',
      emptySearchSubtitle: 'Try another search term or add a commercial supplier item in your Pantry.',
      emptyTableTitle: 'The TCA catalog is empty',
      emptyTableSubtitle:
        'Run supabase/schema.sql in the Supabase SQL Editor to seed the 15 starter foods or import your full TCA CSV.',
    },
    temperature: {
      triggerLabel: '°C/°F',
      triggerTooltip: 'Quick oven temperature converter (°C ↔ °F)',
      popoverTitle: 'Oven converter',
      popoverSubtitle: 'Instant bidirectional °C ↔ °F conversion',
      celsiusLabel: 'Celsius (°C)',
      fahrenheitLabel: 'Fahrenheit (°F)',
      preferredUnitLabel: 'Preferred display',
      presetsHeading: 'Common pastry oven presets',
      clearButton: 'Clear',
      rangeValidationError: 'Enter a valid temperature between -40 °C and 350 °C (-40 °F to 662 °F).',
      recipeFieldLabel: 'Baking temperature',
      recipeFieldPlaceholderC: 'Optional (e.g. 180)',
      recipeFieldPlaceholderF: 'Optional (e.g. 350)',
      recipeFieldTooltip:
        'Optional. Enter in either °C or °F; stored canonically in °C and never multiplied when scaling.',
      liveEquivalentLabel: 'Equivalent',
      storedInCelsiusHint: 'Stored canonically in °C as an oven setting.',
      cardBadgeTooltip: 'Click to toggle °C / °F display',
      toggleUnitHint: 'Toggle °C / °F',
      migrationPendingNotice:
        'Recipe saved without baking temperature because temp_horno_c is missing in Supabase. Run supabase/migrations/20261224_add_recipe_temp_c.sql in the SQL Editor to enable it.',
    },
    organization: {
      labTitle: 'Kitchen Lab',
      labSubtitle:
        'Recipes to try and formulations under testing. Iterate freely and promote them to Approved once perfected.',
      newLabRecipe: 'New lab test',
      labEmptyTitle: 'Your Kitchen Lab is clear',
      labEmptySubtitle:
        'Start a new test recipe or branch from an existing recipe using "Create variation" to experiment without altering your master recipe.',
      labEmptyAction: 'Start first test',
      filterAll: 'All',
      filterApproved: 'Approved',
      filterLab: 'Kitchen Lab',
      filterAllLab: 'All in Lab',
      allCategories: 'All categories',
      categoryLabel: 'Category',
      noCategory: 'Uncategorized',
      statusLabel: 'Status',
      promoteToApproved: 'Promote to approved',
      promotedSuccess: 'Recipe promoted to Approved.',
      parentRecipeLabel: 'Base / origin recipe (optional)',
      noParentRecipe: 'None (standalone recipe)',
      versionLabelField: 'Version label (optional)',
      versionLabelPlaceholder: 'e.g. Butter-free, v2 · less sugar, Mom’s recipe',
      variationNotesLabel: 'Variation or tasting notes (optional)',
      variationNotesPlaceholder:
        'e.g. Swapped lemon juice for passionfruit pulp and reduced sugar by 15 g.',
      createVariation: 'Create variation / test',
      creatingVariationBanner: 'Creating new variation based on',
      familySectionTitle: 'Recipe variations & family',
      familyParentLabel: 'Based on',
      familySiblingsLabel: 'Other variations from the same base',
      familyChildrenLabel: 'Derived variations',
      variationSingular: 'variation',
      variationPlural: 'variations',
      basedOnPrefix: 'Based on',
      migrationPendingNotice:
        'Recipe saved without category, status, or variation links because those columns are missing in Supabase. Run supabase/migrations/20261227_add_recipe_organization.sql in the SQL Editor to enable them.',
      categories: {
        cakes: 'Cakes & Sponges',
        pies_tarts: 'Pies & Tarts',
        creams_fillings: 'Creams & Fillings',
        cookies: 'Cookies',
        chilled_desserts: 'Chilled Desserts',
        base_doughs: 'Base Doughs',
        frostings_glazes: 'Frostings & Glazes',
        bakery: 'Bakery & Breads',
        other: 'Other',
      },
      statuses: {
        approved: 'Approved',
        testing: 'Testing',
        to_try: 'To Try',
      },
    },
    pdfImport: {
      triggerButton: 'Import PDF',
      title: 'Bulk import recipes from PDF',
      subtitle:
        'Upload your recipe book PDF or paste text to detect multiple recipes, match ingredients against Venezuela TCA, and verify gram weights before saving.',
      privacyBadge: '100% private · Processed locally in your browser',
      tabUploadPdf: 'Upload PDF file',
      tabUploadPhotos: 'Upload photos / screenshots',
      tabPasteText: 'Paste text',
      engineLocalTitle: 'Local Mode (Free)',
      engineLocalDesc: 'Instant and 100% in your browser. Best for clean text PDFs.',
      engineAiTitle: 'AI Mode · Gemini Flash',
      engineAiDesc:
        'All-terrain: reads any PDF layout, scanned PDFs, and recipe photos.',
      pageCountBadge: 'pages detected',
      pageRangeLabel: 'Page range (optional)',
      pageRangePlaceholder: 'e.g. 6-15 or 6, 49 (blank = all)',
      pageRangeHelper:
        'Skip covers and indexes by selecting only the recipe pages you want.',
      pageRangeInvalid: 'Invalid range. Use comma-separated pages or ranges (e.g. 6-15, 49).',
      selectedPagesSummary: 'pages selected',
      startExtractionButton: 'Extract recipes',
      changeFileButton: 'Change file',
      photosDropzoneTitle: 'Drop recipe photos or screenshots here',
      photosDropzoneSubtitle:
        'Supports JPG, PNG, or WebP (handwritten notebooks, books, or screenshots).',
      selectPhotosButton: 'Choose photos',
      renderingProgress: 'Preparing page images · page',
      aiExtractingProgress: 'Analyzing with Gemini Flash · page',
      switchToAiButton: 'Try AI Mode',
      switchToLocalButton: 'Use free Local Mode',
      aiNotConfiguredError:
        'GEMINI_API_KEY secret is not configured in Supabase yet. Run "supabase secrets set GEMINI_API_KEY=..." to enable AI Mode, or switch to free Local Mode.',
      aiFunctionMissingError:
        'The "extract-recipes" Edge Function is not deployed in Supabase yet. Run "supabase functions deploy extract-recipes" to enable AI Mode, or switch to free Local Mode.',
      aiRateLimitedError:
        'Google AI Studio free-tier rate limit reached. Wait 1 minute or try a smaller page range (e.g. 6-12).',
      dropzoneTitle: 'Drop your recipe PDF here or click to browse',
      dropzoneSubtitle: 'Works with text-based PDFs (culinary school guides, recipe books, notes).',
      selectFileButton: 'Choose PDF',
      extractingProgress: 'Extracting text · page',
      cancelExtractionButton: 'Cancel reading',
      cancelImportButton: 'Cancel upload',
      cancelledNotice: 'Upload cancelled.',
      scannedWarningTitle: 'This PDF appears to be scanned images',
      scannedWarningBody:
        'Not enough selectable text was detected. You can copy text from another app and use the "Paste text" tab instead.',
      switchToPasteButton: 'Switch to Paste text',
      pasteLabel: 'Paste one or more recipes',
      pastePlaceholder:
        'Example:\nPound Cake\nIngredients\n250 g wheat flour\n250 g white sugar\n250 g butter\n4 eggs\nMethod\nBake at 170 °C for 45 minutes.',
      analyzeTextButton: 'Detect recipes',
      noRecipesDetected:
        'No ingredient lists with quantities were detected. Make sure each recipe has a title and lines like "250 g flour" or "4 eggs".',
      batchSettingsTitle: 'Batch defaults',
      defaultStatusLabel: 'Initial status',
      originTagLabel: 'Origin / version tag (optional)',
      originTagPlaceholder: 'e.g. Pastry Diploma Book',
      detectedSummary: 'detected',
      selectedSummary: 'selected',
      selectAll: 'Select all',
      deselectAll: 'Deselect all',
      pageBadge: 'Page',
      matchedCount: 'matched',
      needsReviewCount: 'to review',
      readyBadge: 'Ready',
      originalLineLabel: 'PDF line',
      confirmGramsTag: 'Confirm g',
      unmatchedPlaceholder: 'Unmatched · choose from catalog',
      changeIngredient: 'Change',
      searchCatalogPlaceholder: 'Search TCA or Pantry...',
      removeLine: 'Remove line',
      addExtraIngredient: 'Add another ingredient',
      methodNotesLabel: 'Detected description / preparation notes',
      unmatchedSkipNote:
        'Only matched ingredient lines with grams > 0 will be saved. Nutrition is always calculated deterministically from TCA/Pantry.',
      uploadAnotherButton: 'Upload another PDF',
      importSelectedButton: 'Import selected recipes',
      importingProgress: 'Importing recipe',
      doneTitle: 'Import complete!',
      doneSubtitle:
        'Your recipes are saved in Supabase with exact nutrition calculations ready to review or scale.',
      goToLabButton: 'Open Kitchen Lab',
      goToRecipesButton: 'Open My Recipes',
      importMoreButton: 'Import another PDF',
    },
    nutrients: {
      calorias_kcal: 'Energy (Calories)',
      proteinas_g: 'Protein',
      grasas_totales_g: 'Total fat',
      carbohidratos_totales_g: 'Total carbohydrate',
      carbohidratos_disponibles_g: 'Available carbohydrate',
      fibra_dietetica_g: 'Dietary fiber',
      sodio_mg: 'Sodium',
      grasas_saturadas_g: 'Saturated fat',
      grasas_trans_g: 'Trans fat',
      azucares_anadidos_g: 'Added sugars',
      colesterol_mg: 'Cholesterol',
    },
    nutrientsShort: {
      calorias_kcal: 'Calories',
      proteinas_g: 'Protein',
      grasas_totales_g: 'Fat',
      carbohidratos_totales_g: 'Total carb',
      carbohidratos_disponibles_g: 'Avail. carb',
      fibra_dietetica_g: 'Fiber',
      sodio_mg: 'Sodium',
      grasas_saturadas_g: 'Sat. fat',
      grasas_trans_g: 'Trans fat',
      azucares_anadidos_g: 'Added sug.',
      colesterol_mg: 'Cholest.',
    },
  },
};
