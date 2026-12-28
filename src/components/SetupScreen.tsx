import { ChefHat, Database, FileCode2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { LanguageToggle } from './LanguageToggle';

/**
 * Friendly setup screen displayed when VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY
 * are missing or still set to placeholder values.
 */
export function SetupScreen() {
  const { t } = useLanguage();

  return (
    <div className="bg-botanical-canvas min-h-screen flex flex-col">
      <header className="w-full border-b border-[#E3E8E2]/80 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1B4332] text-white shadow-xs">
              <ChefHat className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-[#1B4332]">
                {t.common.appName}
              </p>
              <p className="text-xs text-[#52606D]">{t.common.appTagline}</p>
            </div>
          </div>
          <LanguageToggle variant="light" />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-[#DCE5DF] bg-white p-6 shadow-xs sm:p-8">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E9F2ED] px-3 py-1 text-xs font-semibold text-[#2D6A4F]">
            <Database className="h-3.5 w-3.5" />
            {t.setup.badge}
          </div>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#1F2933] sm:text-3xl">
            {t.setup.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#52606D] sm:text-base">
            {t.setup.subtitle}
          </p>

          <div className="mt-6 space-y-4">
            <div className="flex gap-3.5 rounded-xl border border-[#E6EEE9] bg-[#F7F9F7] p-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1B4332] text-white">
                <FileCode2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1F2933]">{t.setup.step1Title}</h2>
                <p className="mt-1 text-sm text-[#52606D]">{t.setup.step1Body}</p>
              </div>
            </div>

            <div className="flex gap-3.5 rounded-xl border border-[#E6EEE9] bg-[#F7F9F7] p-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2D6A4F] text-white">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1F2933]">{t.setup.step2Title}</h2>
                <p className="mt-1 text-sm text-[#52606D]">{t.setup.step2Body}</p>
              </div>
            </div>

            <div className="flex gap-3.5 rounded-xl border border-[#E6EEE9] bg-[#F7F9F7] p-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1B4332]/85 text-white">
                <RefreshCw className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1F2933]">{t.setup.step3Title}</h2>
                <p className="mt-1 text-sm text-[#52606D]">{t.setup.step3Body}</p>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-[#DCE5DF] bg-[#1B4332] p-4 text-white">
            <p className="text-xs font-semibold uppercase tracking-wider text-white/75">
              {t.setup.envPreviewTitle}
            </p>
            <pre className="mt-2 overflow-x-auto font-mono text-xs leading-relaxed text-[#D8F3DC]">
{`VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key-here`}
            </pre>
          </div>

          <p className="mt-5 text-xs text-[#616E7C]">{t.setup.footerNote}</p>
        </div>
      </main>
    </div>
  );
}
