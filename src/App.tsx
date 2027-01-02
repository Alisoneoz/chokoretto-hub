import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AlertCircle, CheckCircle2, ChefHat } from 'lucide-react';
import { AppLayout, type ActiveModule, type TopBarBreadcrumb } from './components/AppLayout';
import { BulkPdfImporter } from './components/BulkPdfImporter';
import { IngredientPantry } from './components/IngredientPantry';
import { LoginScreen } from './components/LoginScreen';
import { RecipeDetailView } from './components/RecipeDetailView';
import { RecipeEditor, type VariationSeed } from './components/RecipeEditor';
import { RecipesDashboard } from './components/RecipesDashboard';
import { SetupScreen } from './components/SetupScreen';
import { TcaCatalog } from './components/TcaCatalog';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { mapCustomToUnified, mapTcaToUnified } from './lib/ingredients';
import {
  isLabRecipe,
  isMissingOrganizationColumnError,
  normalizeRecipeRow,
  persistRecipeWithFallback,
} from './lib/recipeOrganization';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type {
  CustomIngredient,
  Recipe,
  RecipeEditorItem,
  RecipeIngredientRow,
  RecipeInsert,
  RecipeStatus,
  TcaIngredient,
  UnifiedIngredient,
} from './types/database';

type RecipesSubView = 'vault' | 'detail' | 'editor' | 'import';

function AuthenticatedWorkspace({ session }: { session: Session }) {
  const { syncFromProfile, t } = useLanguage();
  const userId = session.user.id;
  const userEmail = session.user.email ?? '';

  const [activeModule, setActiveModule] = useState<ActiveModule>('recipes');
  const [recipesSubView, setRecipesSubView] = useState<RecipesSubView>('vault');
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [variationSeed, setVariationSeed] = useState<VariationSeed | null>(null);
  const [defaultEditorStatus, setDefaultEditorStatus] =
    useState<RecipeStatus>('approved');

  const [tcaRows, setTcaRows] = useState<UnifiedIngredient[]>([]);
  const [customRows, setCustomRows] = useState<CustomIngredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [ingredientCounts, setIngredientCounts] = useState<Record<string, number>>({});
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);

  // Sync preferred language from brand_profiles on sign-in
  useEffect(() => {
    void syncFromProfile(userId);
  }, [userId, syncFromProfile]);

  const loadWorkspaceData = useCallback(async () => {
    if (!supabase) return;
    setLoadingData(true);
    setDataError(null);

    try {
      // Load full TCA catalog (up to 1000 rows to support the full 652-row INN table),
      // user's private commercial ingredients, user's saved recipes, and ingredient counts in parallel.
      const [tcaRes, customRes, recipesRes, recipeIngRes] = await Promise.all([
        supabase
          .from('tca_venezuela')
          .select('*')
          .order('codigo_inn', { ascending: true })
          .range(0, 999),
        supabase
          .from('custom_ingredients')
          .select('*')
          .eq('user_id', userId)
          .order('nombre', { ascending: true }),
        supabase
          .from('recipes')
          .select('*')
          .eq('user_id', userId)
          .order('updated_at', { ascending: false }),
        supabase
          .from('recipe_ingredients')
          .select('recipe_id')
          .eq('user_id', userId),
      ]);

      if (tcaRes.error) throw tcaRes.error;
      if (customRes.error) throw customRes.error;
      if (recipesRes.error) throw recipesRes.error;
      if (recipeIngRes.error) throw recipeIngRes.error;

      setTcaRows(((tcaRes.data ?? []) as TcaIngredient[]).map(mapTcaToUnified));
      setCustomRows((customRes.data ?? []) as CustomIngredient[]);
      const normalizedRecipes: Recipe[] = (
        (recipesRes.data ?? []) as Array<Partial<Recipe>>
      ).map(normalizeRecipeRow);
      setRecipes(normalizedRecipes);

      const counts: Record<string, number> = {};
      for (const row of (recipeIngRes.data ?? []) as Array<{ recipe_id: string }>) {
        counts[row.recipe_id] = (counts[row.recipe_id] ?? 0) + 1;
      }
      setIngredientCounts(counts);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Error loading workspace data');
    } finally {
      setLoadingData(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  // Unified searchable list combining user's custom supplier items + Venezuela INN TCA
  const allIngredients = useMemo<UnifiedIngredient[]>(() => {
    const mappedCustom = customRows.map(mapCustomToUnified);
    return [...mappedCustom, ...tcaRows];
  }, [customRows, tcaRows]);

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
  }

  function handleSelectModule(nextModule: ActiveModule) {
    setActiveModule(nextModule);
    setRecipesSubView('vault');
    setSelectedRecipe(null);
    setVariationSeed(null);
    setWorkspaceNotice(null);
  }

  function upsertLocalRecipe(savedRecipe: Recipe, ingredientCount?: number) {
    setRecipes((prev) => {
      const exists = prev.some((r) => r.id === savedRecipe.id);
      if (exists) {
        return prev
          .map((r) => (r.id === savedRecipe.id ? savedRecipe : r))
          .sort(
            (a, b) =>
              new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
          );
      }
      return [savedRecipe, ...prev];
    });
    if (typeof ingredientCount === 'number') {
      setIngredientCounts((prev) => ({
        ...prev,
        [savedRecipe.id]: ingredientCount,
      }));
    }
  }

  function handleRecipeSaved(savedRecipe: Recipe, ingredientCount?: number) {
    setSelectedRecipe(savedRecipe);
    setVariationSeed(null);
    upsertLocalRecipe(savedRecipe, ingredientCount);
  }

  async function handlePromoteRecipe(recipe: Recipe) {
    if (!supabase) return;
    setDataError(null);
    setWorkspaceNotice(null);

    try {
      const { data, error } = await supabase
        .from('recipes')
        .update({ estado: 'approved' })
        .eq('id', recipe.id)
        .eq('user_id', userId)
        .select('*')
        .single();

      if (error) {
        if (isMissingOrganizationColumnError(error)) {
          setWorkspaceNotice(t.organization.migrationPendingNotice);
          return;
        }
        throw error;
      }

      const promoted = normalizeRecipeRow((data ?? {}) as Partial<Recipe>);
      upsertLocalRecipe(promoted);
      if (selectedRecipe?.id === promoted.id) {
        setSelectedRecipe(promoted);
      }
      setWorkspaceNotice(t.organization.promotedSuccess);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Error updating recipe status');
    }
  }

  async function handleDuplicateRecipe(sourceRecipe: Recipe) {
    if (!supabase) return;
    setDataError(null);
    setWorkspaceNotice(null);

    try {
      const { data: sourceItems, error: itemsErr } = await supabase
        .from('recipe_ingredients')
        .select('*')
        .eq('recipe_id', sourceRecipe.id)
        .eq('user_id', userId);

      if (itemsErr) throw itemsErr;

      const copyPayload: RecipeInsert = {
        user_id: userId,
        nombre: `${sourceRecipe.nombre} (${t.recipes.duplicateSuffix})`,
        descripcion: sourceRecipe.descripcion ?? null,
        categoria: sourceRecipe.categoria,
        estado: sourceRecipe.estado,
        parent_recipe_id: sourceRecipe.parent_recipe_id,
        etiqueta_version: sourceRecipe.etiqueta_version,
        notas_variacion: sourceRecipe.notas_variacion,
        peso_crudo_total_g: Number(sourceRecipe.peso_crudo_total_g) || 0,
        peso_horneado_final_g: sourceRecipe.peso_horneado_final_g,
        temp_horno_c: sourceRecipe.temp_horno_c,
        nombre_porcion: sourceRecipe.nombre_porcion,
        peso_porcion_g: Number(sourceRecipe.peso_porcion_g) || 100,
        formato_etiqueta: sourceRecipe.formato_etiqueta || 'covenin',
      };

      const { data, error, missingTempColumn, missingOrgColumns } =
        await persistRecipeWithFallback(copyPayload, async (payload) =>
          supabase!.from('recipes').insert(payload).select('*').single()
        );

      if (error) throw error;

      const duplicated = normalizeRecipeRow((data ?? {}) as Partial<Recipe>);

      const rows = (sourceItems ?? []) as RecipeIngredientRow[];
      if (rows.length > 0) {
        const clonedRows = rows.map((row) => ({
          recipe_id: duplicated.id,
          user_id: userId,
          source_type: row.source_type,
          ingredient_id: row.ingredient_id,
          cantidad_g: Number(row.cantidad_g) || 0,
        }));

        const { error: cloneErr } = await supabase
          .from('recipe_ingredients')
          .insert(clonedRows);

        if (cloneErr) throw cloneErr;
      }

      upsertLocalRecipe(duplicated, rows.length);
      if (missingTempColumn) {
        setWorkspaceNotice(t.temperature.migrationPendingNotice);
      } else if (missingOrgColumns) {
        setWorkspaceNotice(t.organization.migrationPendingNotice);
      } else {
        setWorkspaceNotice(t.recipes.duplicateSuccess);
      }
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Error duplicating recipe');
    }
  }

  async function handleDeleteRecipe(recipe: Recipe): Promise<boolean> {
    if (!supabase) return false;
    const { error } = await supabase
      .from('recipes')
      .delete()
      .eq('id', recipe.id)
      .eq('user_id', userId);

    if (error) {
      setDataError(error.message);
      return false;
    }

    setRecipes((prev) => prev.filter((r) => r.id !== recipe.id));
    setIngredientCounts((prev) => {
      const next = { ...prev };
      delete next[recipe.id];
      return next;
    });
    return true;
  }

  function handleCustomIngredientSaved(saved: CustomIngredient) {
    setCustomRows((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      const next = exists
        ? prev.map((c) => (c.id === saved.id ? saved : c))
        : [saved, ...prev];
      return next.sort((a, b) => a.nombre.localeCompare(b.nombre));
    });
  }

  async function handleDeleteCustomIngredient(ingredient: CustomIngredient) {
    if (!supabase) return;
    const { error } = await supabase
      .from('custom_ingredients')
      .delete()
      .eq('id', ingredient.id)
      .eq('user_id', userId);

    if (error) {
      setDataError(error.message);
      return;
    }

    setCustomRows((prev) => prev.filter((c) => c.id !== ingredient.id));
  }

  const isRecipeCollectionModule =
    activeModule === 'recipes' || activeModule === 'lab';
  const labCount = useMemo(
    () => recipes.filter(isLabRecipe).length,
    [recipes]
  );

  const parentSectionLabel =
    activeModule === 'lab' ? t.nav.kitchenLab : t.nav.myRecipes;

  const topBarBreadcrumb: TopBarBreadcrumb | null =
    isRecipeCollectionModule && recipesSubView === 'import'
      ? {
          parentLabel: parentSectionLabel,
          currentLabel: t.pdfImport.triggerButton,
          onBack: () => {
            setRecipesSubView('vault');
          },
        }
      : isRecipeCollectionModule && recipesSubView === 'editor'
      ? {
          parentLabel: parentSectionLabel,
          currentLabel:
            selectedRecipe?.nombre ||
            (variationSeed
              ? `${variationSeed.sourceRecipe.nombre} (${t.organization.statuses.testing})`
              : t.editor.newRecipeTitle),
          onBack: () => {
            setRecipesSubView('vault');
            setSelectedRecipe(null);
            setVariationSeed(null);
          },
        }
      : isRecipeCollectionModule && recipesSubView === 'detail' && selectedRecipe
        ? {
            parentLabel: parentSectionLabel,
            currentLabel: selectedRecipe.nombre,
            onBack: () => {
              setRecipesSubView('vault');
              setSelectedRecipe(null);
            },
          }
        : null;

  return (
    <AppLayout
      activeModule={activeModule}
      onSelectModule={handleSelectModule}
      userEmail={userEmail}
      onSignOut={handleSignOut}
      labCount={labCount}
      breadcrumb={topBarBreadcrumb}
    >
      {dataError && (
        <div role="alert" className="mb-6">
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{dataError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadWorkspaceData()}
              className="shrink-0 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-900 hover:bg-red-200 cursor-pointer"
            >
              {t.common.loading.replace('...', '')}
            </button>
          </div>
        </div>
      )}

      {workspaceNotice && (
        <div role="status" className="mb-6">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#B7E4C7] bg-[#E7F0EA] px-4 py-3 text-sm text-[#1B4332]">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2D6A4F]" />
              <span>{workspaceNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setWorkspaceNotice(null)}
              className="text-xs font-semibold text-[#2D6A4F] hover:text-[#1B4332] cursor-pointer"
            >
              {t.common.close}
            </button>
          </div>
        </div>
      )}

      {isRecipeCollectionModule && recipesSubView === 'import' ? (
        <BulkPdfImporter
          userId={userId}
          allIngredients={allIngredients}
          defaultStatus="to_try"
          onBack={() => setRecipesSubView('vault')}
          onImported={(importedList) => {
            for (const entry of importedList) {
              upsertLocalRecipe(entry.recipe, entry.ingredientCount);
            }
          }}
          onGoToLab={() => {
            setActiveModule('lab');
            setRecipesSubView('vault');
            setSelectedRecipe(null);
          }}
          onGoToRecipes={() => {
            setActiveModule('recipes');
            setRecipesSubView('vault');
            setSelectedRecipe(null);
          }}
          onCustomIngredientCreated={(saved) => handleCustomIngredientSaved(saved)}
        />
      ) : isRecipeCollectionModule && recipesSubView === 'editor' ? (
        <RecipeEditor
          key={selectedRecipe?.id ?? variationSeed?.sourceRecipe.id ?? `new-${defaultEditorStatus}`}
          userId={userId}
          recipe={selectedRecipe}
          allRecipes={recipes}
          allIngredients={allIngredients}
          defaultStatus={defaultEditorStatus}
          variationSeed={variationSeed}
          onBack={() => {
            setRecipesSubView('vault');
            setSelectedRecipe(null);
            setVariationSeed(null);
          }}
          onSaved={handleRecipeSaved}
          onCustomIngredientCreated={(saved) => handleCustomIngredientSaved(saved)}
        />
      ) : isRecipeCollectionModule &&
        recipesSubView === 'detail' &&
        selectedRecipe ? (
        <RecipeDetailView
          userId={userId}
          recipe={selectedRecipe}
          allRecipes={recipes}
          allIngredients={allIngredients}
          onBack={() => {
            setRecipesSubView('vault');
            setSelectedRecipe(null);
          }}
          onEditRecipe={(recipe) => {
            setVariationSeed(null);
            setSelectedRecipe(recipe);
            setRecipesSubView('editor');
          }}
          onCreateVariation={(sourceRecipe: Recipe, sourceItems: RecipeEditorItem[]) => {
            setWorkspaceNotice(null);
            setSelectedRecipe(null);
            setDefaultEditorStatus('testing');
            setVariationSeed({ sourceRecipe, sourceItems });
            setRecipesSubView('editor');
          }}
          onPromoteRecipe={handlePromoteRecipe}
          onDuplicateRecipe={handleDuplicateRecipe}
          onDeleteRecipe={async (target) => {
            const deleted = await handleDeleteRecipe(target);
            if (deleted) {
              setRecipesSubView('vault');
              setSelectedRecipe(null);
            }
            return deleted;
          }}
          onCopyCreated={(newRecipe, count) => upsertLocalRecipe(newRecipe, count)}
          onOpenRecipe={(nextRecipe) => {
            setSelectedRecipe(nextRecipe);
            setRecipesSubView('detail');
          }}
        />
      ) : isRecipeCollectionModule ? (
        <RecipesDashboard
          recipes={recipes}
          ingredientCounts={ingredientCounts}
          loading={loadingData}
          viewMode={activeModule === 'lab' ? 'lab' : 'all'}
          onCreateNew={() => {
            setWorkspaceNotice(null);
            setSelectedRecipe(null);
            setVariationSeed(null);
            setDefaultEditorStatus(activeModule === 'lab' ? 'testing' : 'approved');
            setRecipesSubView('editor');
          }}
          onOpenPdfImport={() => {
            setWorkspaceNotice(null);
            setSelectedRecipe(null);
            setVariationSeed(null);
            setRecipesSubView('import');
          }}
          onOpenRecipeDetail={(recipe) => {
            setWorkspaceNotice(null);
            setSelectedRecipe(recipe);
            setRecipesSubView('detail');
          }}
          onEditRecipe={(recipe) => {
            setWorkspaceNotice(null);
            setVariationSeed(null);
            setSelectedRecipe(recipe);
            setRecipesSubView('editor');
          }}
          onDuplicateRecipe={handleDuplicateRecipe}
          onDeleteRecipe={async (target) => {
            await handleDeleteRecipe(target);
          }}
          onPromoteRecipe={handlePromoteRecipe}
        />
      ) : activeModule === 'pantry' ? (
        <IngredientPantry
          userId={userId}
          customIngredients={customRows}
          loading={loadingData}
          onSaved={(saved) => handleCustomIngredientSaved(saved)}
          onDelete={handleDeleteCustomIngredient}
        />
      ) : (
        <TcaCatalog tcaIngredients={tcaRows} loading={loadingData} />
      )}
    </AppLayout>
  );
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);

  useEffect(() => {
    if (!supabase) return;

    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setAuthReady(true);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user.id ?? null;

  return (
    <LanguageProvider userId={userId}>
      {!isSupabaseConfigured ? (
        <SetupScreen />
      ) : !authReady ? (
        <div className="bg-botanical-canvas flex min-h-screen items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="flex h-12 w-12 animate-pulse items-center justify-center rounded-2xl bg-[#1B4332] text-white">
              <ChefHat className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-[#52606D]">Chokoretto Hub…</p>
          </div>
        </div>
      ) : !session ? (
        <LoginScreen />
      ) : (
        <AuthenticatedWorkspace session={session} />
      )}
    </LanguageProvider>
  );
}

export default App;
