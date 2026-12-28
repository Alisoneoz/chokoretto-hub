import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, ChefHat, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { supabase } from '../lib/supabase';
import { LanguageToggle } from './LanguageToggle';

type AuthMode = 'signin' | 'signup';

/**
 * Clean Login & Sign Up screen powered by Supabase Auth (email + password)
 * with Chokoretto Hub branding and instant ES | EN language switcher.
 */
export function LoginScreen() {
  const { t } = useLanguage();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;

    setErrorMessage(null);
    setSuccessMessage(null);
    setLoading(true);

    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setErrorMessage(
            error.message.toLowerCase().includes('invalid')
              ? t.auth.invalidCredentials
              : error.message
          );
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (error) {
          setErrorMessage(error.message);
        } else if (!data.session) {
          setSuccessMessage(t.auth.signUpSuccess);
          setMode('signin');
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t.auth.invalidCredentials);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-botanical-canvas min-h-screen flex flex-col">
      {/* Top header with branding and ES | EN toggle */}
      <header className="w-full border-b border-[#E3E8E2]/80 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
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

      {/* Main centered authentication card */}
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-[#DCE5DF] bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1B4332] text-white shadow-sm">
              <ChefHat className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#1F2933]">
              {t.auth.welcomeTitle}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#52606D]">
              {t.auth.welcomeSubtitle}
            </p>
          </div>

          {/* Mode tabs */}
          <div className="mt-6 grid grid-cols-2 rounded-xl bg-[#F7F9F7] p-1 border border-[#E2EAE5]">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMessage(null);
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer ${
                mode === 'signin'
                  ? 'bg-white text-[#1B4332] shadow-xs'
                  : 'text-[#52606D] hover:text-[#1F2933]'
              }`}
            >
              {t.auth.signInTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition-all cursor-pointer ${
                mode === 'signup'
                  ? 'bg-white text-[#1B4332] shadow-xs'
                  : 'text-[#52606D] hover:text-[#1F2933]'
              }`}
            >
              {t.auth.signUpTab}
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#B7E4C7] bg-[#E9F2ED] px-3.5 py-3 text-sm text-[#1B4332]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2D6A4F]" />
              <span>{successMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-[#1F2933]"
              >
                {t.auth.emailLabel}
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8794]" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.auth.emailPlaceholder}
                  className="w-full rounded-xl border border-[#D4DFD8] bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-[#1F2933]"
              >
                {t.auth.passwordLabel}
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8794]" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.auth.passwordPlaceholder}
                  className="w-full rounded-xl border border-[#D4DFD8] bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#1F2933] placeholder:text-[#9AA5B1] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]/20"
                />
              </div>
              {mode === 'signup' && (
                <p className="mt-1 text-xs text-[#616E7C]">{t.auth.passwordHint}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full rounded-xl bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#143326] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {loading
                ? mode === 'signin'
                  ? t.auth.signingIn
                  : t.auth.signingUp
                : mode === 'signin'
                  ? t.auth.signInButton
                  : t.auth.signUpButton}
            </button>
          </form>

          <div className="mt-6 rounded-xl border border-[#E4ECE7] bg-[#F7F9F7] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#2D6A4F]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{t.auth.trustBadge}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#52606D]">
              {t.auth.trustDescription}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
