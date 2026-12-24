import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AlertCircle, ChefHat } from 'lucide-react';
import { AppLayout, type ActiveModule } from './components/AppLayout';
import { IngredientPantry } from './components/IngredientPantry';
import { LoginScreen } from './components/LoginScreen';
import { RecipeEditor } from './components/RecipeEditor';
import { RecipesDashboard } from './components/RecipesDashboard';
import { SetupScreen } from './components/SetupScreen';
import { TcaCatalog } from './components/TcaCatalog';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { mapCustomToUnified, mapTcaToUnified } from './lib/ingredients';
import { parseNullableNumber } from './lib/nutrition';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type {
  CustomIngredient,
  Recipe,
  TcaIngredient,
  UnifiedIngredient,
} from './types/database';

function AuthenticatedWorkspace({ session }: { session: Session }) {
  const { syncFromProfile, t } = useLanguage();
  const userId = session.user.id;
  const userEmail = session.user.email ?? '';

  const [activeModule, setActiveModule] = useState<ActiveModule>('recipes');
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);

  const [tcaRows, setTcaRows] = useState<UnifiedIngredient[]>([]);
  const [customRows, setCustomRows] = useState<CustomIngredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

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
      // user's private commercial ingredients, and user's saved recipes in parallel.
      const [tcaRes, customRes, recipesRes] = await Promise.all([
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
      ]);

      if (tcaRes.error) throw tcaRes.error;
      if (customRes.error) throw customRes.error;
      if (recipesRes.error) throw recipesRes.error;

      setTcaRows(((tcaRes.data ?? []) as TcaIngredient[]).map(mapTcaToUnified));
      setCustomRows((customRes.data ?? []) as CustomIngredient[]);
      const normalizedRecipes: Recipe[] = ((recipesRes.data ?? []) as Array<Partial<Recipe>>).map(
        (row) => ({
          ...(row as Recipe),
          temp_horno_c: parseNullableNumber(row.temp_horno_c),
        })
      );
      setRecipes(normalizedRecipes);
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
    setIsEditorOpen(false);
    setEditingRecipe(null);
  }

  function handleRecipeSaved(savedRecipe: Recipe) {
    setEditingRecipe(savedRecipe);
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
  }

  async function handleDeleteRecipe(recipe: Recipe) {
    if (!supabase) return;
    const { error } = await supabase
      .from('recipes')
      .delete()
      .eq('id', recipe.id)
      .eq('user_id', userId);

    if (error) {
      setDataError(error.message);
      return;
    }

    setRecipes((prev) => prev.filter((r) => r.id !== recipe.id));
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

  return (
    <AppLayout
      activeModule={activeModule}
      onSelectModule={handleSelectModule}
      userEmail={userEmail}
      onSignOut={handleSignOut}
    >
      {dataError && (
        <div
          role="alert"
          className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{dataError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadWorkspaceData()}
            className="shrink-0 rounded-lg bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-900 hover:bg-red-200 cursor-pointer"
          >
            {t.common.loading.replace('...', '')}
          </button>
        </div>
      )}

      {activeModule === 'recipes' && isEditorOpen ? (
        <RecipeEditor
          userId={userId}
          recipe={editingRecipe}
          allIngredients={allIngredients}
          onBack={() => {
            setIsEditorOpen(false);
            setEditingRecipe(null);
          }}
          onSaved={handleRecipeSaved}
          onCustomIngredientCreated={(saved) => handleCustomIngredientSaved(saved)}
        />
      ) : activeModule === 'recipes' ? (
        <RecipesDashboard
          recipes={recipes}
          loading={loadingData}
          onCreateNew={() => {
            setEditingRecipe(null);
            setIsEditorOpen(true);
          }}
          onEditRecipe={(recipe) => {
            setEditingRecipe(recipe);
            setIsEditorOpen(true);
          }}
          onDeleteRecipe={handleDeleteRecipe}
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
        <div className="flex min-h-screen items-center justify-center bg-[#F7F9F7]">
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
