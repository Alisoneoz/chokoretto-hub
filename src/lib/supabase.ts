import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
// Prefer Supabase's modern Publishable Key (sb_publishable_...), falling back to legacy anon key
const supabaseKey = (
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)
)?.trim();

/**
 * Checks whether the required Vite environment variables for Supabase are configured.
 * Avoids crashing when placeholders or empty strings are present.
 */
export const isSupabaseConfigured: boolean = Boolean(
  supabaseUrl &&
    supabaseKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseKey.includes('your-supabase-publishable-key') &&
    !supabaseKey.includes('your-key-here') &&
    !supabaseKey.includes('your-supabase-anon-key')
);

/**
 * Singleton Supabase client. Null when environment variables are not yet configured,
 * allowing the app to render a friendly setup screen.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
