import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { translations, type TranslationDictionary } from '../i18n/translations';
import { supabase } from '../lib/supabase';
import type { Language } from '../types/database';

const STORAGE_KEY = 'chokoretto_language';

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslationDictionary;
  syncFromProfile: (userId: string) => Promise<void>;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function getInitialLanguage(): Language {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'es' || stored === 'en') {
      return stored;
    }
  } catch {
    // Ignore localStorage access errors
  }
  return 'es';
}

export function LanguageProvider({
  children,
  userId,
}: {
  children: ReactNode;
  userId: string | null;
}) {
  const [language, setLanguageState] = useState<Language>(getInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Persist language choice to localStorage and brand_profiles when signed in
  const setLanguage = useCallback(
    (nextLang: Language) => {
      setLanguageState(nextLang);
      try {
        window.localStorage.setItem(STORAGE_KEY, nextLang);
      } catch {
        // Ignore storage quota / privacy errors
      }

      if (supabase && userId) {
        void supabase
          .from('brand_profiles')
          .upsert(
            {
              user_id: userId,
              preferred_language: nextLang,
            },
            { onConflict: 'user_id' }
          )
          .then(({ error }) => {
            if (error) {
              console.warn('Could not persist preferred_language to brand_profiles:', error.message);
            }
          });
      }
    },
    [userId]
  );

  // Sync preferred language from brand_profiles after authentication
  const syncFromProfile = useCallback(async (activeUserId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('brand_profiles')
      .select('preferred_language')
      .eq('user_id', activeUserId)
      .maybeSingle();

    if (error) {
      return;
    }

    if (data?.preferred_language === 'es' || data?.preferred_language === 'en') {
      setLanguageState(data.preferred_language);
      try {
        window.localStorage.setItem(STORAGE_KEY, data.preferred_language);
      } catch {
        // Ignore
      }
    } else {
      // Seed brand_profiles row with current local preference on first login
      const current = getInitialLanguage();
      await supabase.from('brand_profiles').upsert(
        {
          user_id: activeUserId,
          preferred_language: current,
        },
        { onConflict: 'user_id' }
      );
    }
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t: translations[language],
      syncFromProfile,
    }),
    [language, setLanguage, syncFromProfile]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
