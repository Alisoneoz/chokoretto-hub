import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  ChefHat,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  LogOut,
  Menu,
  Package,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { LanguageToggle } from './LanguageToggle';
import { TemperatureConverterPopover } from './TemperatureConverterPopover';

export type ActiveModule = 'recipes' | 'lab' | 'pantry' | 'catalog';

export interface TopBarBreadcrumb {
  parentLabel: string;
  currentLabel: string;
  onBack: () => void;
}

interface AppLayoutProps {
  activeModule: ActiveModule;
  onSelectModule: (module: ActiveModule) => void;
  userEmail: string;
  onSignOut: () => void;
  /** Count of recipes currently in Kitchen Lab (to_try / testing) for subtle sidebar badge */
  labCount?: number;
  /** Optional contextual breadcrumb displayed on the left of the persistent top navbar */
  breadcrumb?: TopBarBreadcrumb | null;
  children: ReactNode;
}

const SidebarSlotContext = createContext<HTMLDivElement | null>(null);

/**
 * Portals contextual sub-navigation (e.g., Recipe Editor 3-step stepper or
 * Recipe Detail 3-tab rail) directly inside the permanent Forest Green desktop sidebar.
 */
export function SidebarContextPortal({ children }: { children: ReactNode }) {
  const slotEl = useContext(SidebarSlotContext);
  if (!slotEl) return null;
  return createPortal(children, slotEl);
}

function getUserInitials(email: string): string {
  const local = email.split('@')[0]?.trim() ?? '';
  if (!local) return 'CH';
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return local.slice(0, 2).toUpperCase();
}

/**
 * Unified application shell combining:
 * - Permanent full-height Deep Forest Green (#1B4332) left sidebar across all desktop views
 *   (active modules only + contextual sub-view slot for Editor / Detail View; slide-over drawer on mobile).
 * - Always-visible top utility navbar with section breadcrumb on the left and
 *   °C/°F converter (downward-opening), ES|EN toggle, and user account dropdown on the right.
 * - Soft ambient botanical gradient canvas behind crisp white rounded-2xl cards.
 */
export function AppLayout({
  activeModule,
  onSelectModule,
  userEmail,
  onSignOut,
  labCount = 0,
  breadcrumb = null,
  children,
}: AppLayoutProps) {
  const { t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [desktopSidebarSlotEl, setDesktopSidebarSlotEl] =
    useState<HTMLDivElement | null>(null);

  const accountMenuRef = useRef<HTMLDivElement>(null);
  const initials = getUserInitials(userEmail);

  const activeNavItems: Array<{
    id: ActiveModule;
    label: string;
    icon: typeof UtensilsCrossed;
    badge?: number;
  }> = [
    { id: 'recipes', label: t.nav.myRecipes, icon: UtensilsCrossed },
    {
      id: 'lab',
      label: t.nav.kitchenLab,
      icon: FlaskConical,
      badge: labCount > 0 ? labCount : undefined,
    },
    { id: 'pantry', label: t.nav.ingredientPantry, icon: Package },
    { id: 'catalog', label: t.nav.tcaCatalog, icon: BookOpen },
  ];

  const activeModuleLabel =
    activeNavItems.find((item) => item.id === activeModule)?.label ?? t.nav.myRecipes;

  useEffect(() => {
    if (!accountMenuOpen) return;

    function handleMouseDown(event: MouseEvent) {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  function handleNavigate(module: ActiveModule) {
    onSelectModule(module);
    setMobileMenuOpen(false);
  }

  function renderSidebarCore(includeContextualSlot: boolean) {
    return (
      <div className="flex h-full flex-col bg-[#1B4332] text-white">
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-white/12 px-5">
          <button
            type="button"
            onClick={() => handleNavigate('recipes')}
            className="flex min-w-0 items-center gap-2.5 text-left transition-opacity hover:opacity-90 cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
              <ChefHat className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-white">
                {t.common.appName}
              </p>
              <p className="truncate text-xs text-[#B7E4C7]">{t.nav.tcaFooterNote}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label={t.common.close}
            className="rounded-lg p-1.5 text-white/75 hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Modules + Contextual Sub-View Slot */}
        <div className="flex-1 overflow-y-auto px-3.5 py-5 space-y-6">
          <nav aria-label={t.nav.activeSection}>
            <p className="px-3 text-xs font-semibold uppercase tracking-wider text-[#B7E4C7]/70">
              {t.nav.activeSection}
            </p>
            <ul className="mt-2.5 space-y-1.5">
              {activeNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm transition-all cursor-pointer ${
                        isActive
                          ? 'bg-white font-semibold text-[#1B4332] shadow-sm'
                          : 'font-medium text-white/85 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-[#2D6A4F]' : 'text-[#B7E4C7]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && (
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                            isActive
                              ? 'bg-[#E7F0EA] text-[#1B4332]'
                              : 'bg-white/15 text-[#D8F3DC]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Portal target for RecipeEditor / RecipeDetailView contextual controls */}
          {includeContextualSlot && <div ref={setDesktopSidebarSlotEl} />}
        </div>

        {/* Quiet Sidebar Footer: User Account & Sign Out */}
        <div className="border-t border-white/12 p-4">
          <div className="flex items-center justify-between gap-2.5 rounded-xl bg-white/8 px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-bold text-white">
                {initials}
              </span>
              <p className="truncate text-xs font-medium text-white/90">{userEmail}</p>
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
  }

  return (
    <SidebarSlotContext.Provider value={desktopSidebarSlotEl}>
      <div className="bg-botanical-canvas min-h-screen lg:flex">
        {/* Desktop Permanent Full-Height Forest Green Sidebar */}
        <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 lg:shadow-md">
          {renderSidebarCore(true)}
        </aside>

        {/* Mobile Slide-Over Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-[#1F2933]/50 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 flex w-72 max-w-[85vw] flex-col shadow-2xl">
              {renderSidebarCore(false)}
            </div>
          </div>
        )}

        {/* Right Column: Persistent Top Utility Navbar + Botanical Content Canvas */}
        <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
          <header className="sticky top-0 z-20 border-b border-[#E3E8E2]/80 bg-white/85 backdrop-blur-md">
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
              {/* Left: Mobile drawer button + brand OR Desktop breadcrumb / section label */}
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open menu"
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#DCE5DF] bg-white text-[#1B4332] hover:bg-[#F3F5F1] lg:hidden cursor-pointer"
                >
                  <Menu className="h-5 w-5" />
                </button>

                {/* Mobile compact logo */}
                <button
                  type="button"
                  onClick={() => handleNavigate('recipes')}
                  className="flex items-center gap-2 lg:hidden cursor-pointer"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1B4332] text-white shadow-xs">
                    <ChefHat className="h-4 w-4" />
                  </span>
                  <span className="hidden sm:inline text-sm font-bold tracking-tight text-[#1F2933]">
                    {t.common.appName}
                  </span>
                </button>

                {/* Desktop clean breadcrumb or section title */}
                <div className="hidden lg:flex min-w-0 items-center gap-2 text-sm">
                  {breadcrumb ? (
                    <>
                      <button
                        type="button"
                        onClick={breadcrumb.onBack}
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium text-[#52606D] transition-colors hover:bg-[#E7F0EA] hover:text-[#1B4332] cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5 text-[#2D6A4F]" />
                        <span>{breadcrumb.parentLabel}</span>
                      </button>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[#9AA5B1]"
                        aria-hidden="true"
                      />
                      <span className="truncate font-semibold text-[#1F2933]">
                        {breadcrumb.currentLabel}
                      </span>
                    </>
                  ) : (
                    <span className="font-semibold text-[#52606D]">
                      {activeModuleLabel}
                    </span>
                  )}
                </div>
              </div>

              {/* Right: Utility Cluster (°C/°F downward popover, ES|EN toggle, Account menu) */}
              <div className="flex shrink-0 items-center gap-2">
                <TemperatureConverterPopover variant="light" placement="bottom-right" />
                <LanguageToggle variant="light" />

                <div ref={accountMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                    aria-expanded={accountMenuOpen}
                    aria-haspopup="menu"
                    aria-label={t.nav.accountMenuLabel}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#DCE5DF] bg-white p-1 pr-2.5 text-xs font-semibold text-[#1F2933] shadow-2xs transition-colors hover:border-[#2D6A4F]/50 hover:bg-[#F7F8F5] cursor-pointer"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E7F0EA] text-xs font-bold text-[#1B4332]">
                      {initials}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-[#52606D] transition-transform ${
                        accountMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-1.5rem)] origin-top-right rounded-2xl border border-[#DCE5DF] bg-white p-4 shadow-xl"
                    >
                      <div className="flex items-center gap-3 border-b border-[#EDF1EC] pb-3.5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E7F0EA] text-sm font-bold text-[#1B4332]">
                          {initials}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#1F2933]">
                            {userEmail}
                          </p>
                          <p className="text-xs text-[#616E7C]">{t.nav.tcaFooterNote}</p>
                        </div>
                      </div>

                      <div className="mt-3.5 rounded-xl border border-[#EDF1EC] bg-[#F7F8F5] p-3">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#52606D]">
                          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
                          <span>{t.nav.roadmapMenuTitle}</span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#616E7C]">
                          {t.nav.roadmapMenuNote}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onSignOut();
                        }}
                        className="mt-3.5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E3E8E2] bg-white px-3.5 py-2 text-sm font-semibold text-[#1F2933] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>{t.common.signOut}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    </SidebarSlotContext.Provider>
  );
}
