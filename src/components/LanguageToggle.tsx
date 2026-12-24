import { useLanguage } from '../contexts/LanguageContext';

interface LanguageToggleProps {
  variant?: 'light' | 'dark';
}

/**
 * Instant ES | EN language switcher pill.
 */
export function LanguageToggle({ variant = 'light' }: LanguageToggleProps) {
  const { language, setLanguage } = useLanguage();

  const containerClass =
    variant === 'dark'
      ? 'bg-white/10 border-white/15'
      : 'bg-[#F7F9F7] border-[#DCE5DF]';

  const activeClass =
    variant === 'dark'
      ? 'bg-white text-[#1B4332] shadow-xs'
      : 'bg-[#1B4332] text-white shadow-xs';

  const inactiveClass =
    variant === 'dark'
      ? 'text-white/80 hover:text-white'
      : 'text-[#1F2933]/70 hover:text-[#1B4332]';

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className={`inline-flex items-center rounded-full border p-0.5 text-xs font-semibold tracking-wide transition-colors ${containerClass}`}
    >
      <button
        type="button"
        onClick={() => setLanguage('es')}
        aria-pressed={language === 'es'}
        className={`rounded-full px-2.5 py-1 transition-all cursor-pointer ${
          language === 'es' ? activeClass : inactiveClass
        }`}
      >
        ES
      </button>
      <button
        type="button"
        onClick={() => setLanguage('en')}
        aria-pressed={language === 'en'}
        className={`rounded-full px-2.5 py-1 transition-all cursor-pointer ${
          language === 'en' ? activeClass : inactiveClass
        }`}
      >
        EN
      </button>
    </div>
  );
}
