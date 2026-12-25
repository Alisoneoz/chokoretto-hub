import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  Boxes,
  ChefHat,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  Scale,
  SlidersHorizontal,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { TemperatureConverterPopover } from './TemperatureConverterPopover';

export type ActiveModule = 'recipes' | 'pantry' | 'catalog';

interface AppLayoutProps {
  activeModule: ActiveModule;
  onSelectModule: (module: ActiveModule) => void;
  userEmail: string;
  onSignOut: () => void;
  children: ReactNode;
}

/**
 * Responsive mobile-first application shell with Deep Forest Green modular sidebar.
 * Active modules: My Recipes, Ingredient Pantry, TCA Catalog.
 * Disabled roadmap modules badged as "Coming Soon".
 */
export function AppLayout({
  activeModule,
  onSelectModule,
  userEmail,
  onSignOut,
  children,
}: AppLayoutProps) {
  const { t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeNavItems: Array<{
    id: ActiveModule;
    label: string;
    icon: typeof UtensilsCrossed;
  }> = [
    { id: 'recipes', label: t.nav.myRecipes, icon: UtensilsCrossed },
    { id: 'pantry', label: t.nav.ingredientPantry, icon: Package },
    { id: 'catalog', label: t.nav.tcaCatalog, icon: BookOpen },
  ];

  const roadmapItems = [
    { id: 'yield', label: t.nav.yieldWaste, icon: Scale },
    { id: 'inventory', label: t.nav.inventoryOrders, icon: Boxes },
    { id: 'whatsapp', label: t.nav.whatsappCenter, icon: MessageCircle },
  ];

  function handleNavigate(module: ActiveModule) {
    onSelectModule(module);
    setMobileMenuOpen(false);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#1B4332] text-white">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white">
            <ChefHat className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-tight text-white">
              {t.common.appName}
            </p>
            <p className="truncate text-[11px] text-[#B7E4C7]">{t.nav.tcaFooterNote}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label={t.common.close}
          className="rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation modules */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/50">
            {t.nav.activeSection}
          </p>
          <ul className="mt-2 space-y-1">
            {activeNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-white text-[#1B4332] shadow-xs'
                        : 'text-white/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-[#2D6A4F]' : 'text-[#B7E4C7]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}

            {/* Active Recipe Scaling shortcut pointing to the Saved Recipes Vault */}
            <li>
              <button
                type="button"
                onClick={() => handleNavigate('recipes')}
                title={t.nav.recipeScalingTooltip}
                className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#B7E4C7]" />
                  <span className="truncate">{t.nav.recipeScaling}</span>
                </div>
                <span className="shrink-0 rounded-full bg-[#2D6A4F] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#D8F3DC]">
                  {t.nav.recipeScalingBadge}
                </span>
              </button>
            </li>
          </ul>
        </div>

        <div>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/50">
            {t.nav.roadmapSection}
          </p>
          <ul className="mt-2 space-y-1">
            {roadmapItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <div
                    aria-disabled="true"
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm text-white/45 select-none cursor-not-allowed"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0 text-white/35" />
                      <span className="truncate">{item.label}</span>
                    </div>
                    <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#B7E4C7]/90">
                      {t.common.comingSoon}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      {/* Sidebar footer: temperature converter + language toggle + user account */}
      <div className="border-t border-white/10 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <TemperatureConverterPopover variant="dark" placement="top-left" />
          <LanguageToggle variant="dark" />
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-white/8 px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-white">{userEmail}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title={t.common.signOut}
            aria-label={t.common.signOut}
            className="shrink-0 rounded-lg p-1.5 text-white/75 transition-colors hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9F7] lg:flex">
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-72">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1F2933]/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main content column */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-72">
        {/* Mobile top header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#E2EAE5] bg-white/95 px-4 py-3 backdrop-blur-xs lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-[#DCE5DF] p-2 text-[#1B4332] hover:bg-[#F7F9F7] cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1B4332] text-white">
                <ChefHat className="h-4 w-4" />
              </div>
              <span className="text-sm font-bold tracking-tight text-[#1B4332]">
                {t.common.appName}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <TemperatureConverterPopover variant="light" placement="bottom-right" />
            <LanguageToggle variant="light" />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
