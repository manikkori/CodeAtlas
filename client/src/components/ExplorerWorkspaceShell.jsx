import { useEffect, useState } from 'react';
import {
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';

function readInitialRailCollapsed() {
  try {
    if (typeof window === 'undefined') return false;
    const saved = sessionStorage.getItem('codeatlas:rail-collapsed');
    if (saved !== null) return saved === '1';
    return window.innerWidth < 1024;
  } catch {
    return false;
  }
}

/**
 * Shared uncluttered workspace layout with categorized left navigation rail (desktop/tablet)
 * and clean view selector sheet (mobile).
 */
export default function ExplorerWorkspaceShell({
  title,
  subtitle = '',
  titleBadge = null,
  leftAction = null,
  headerActions = null,
  groups = [],
  activeTab,
  onSelectTab,
  children,
}) {
  const [railCollapsed, setRailCollapsed] = useState(readInitialRailCollapsed);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem('codeatlas:rail-collapsed', railCollapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [railCollapsed]);

  const flatItems = groups.flatMap((g) => g.items || []);
  const activeItem = flatItems.find((item) => item.id === activeTab) || flatItems[0];
  const ActiveIcon = activeItem?.icon;

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-[#101213]">
      {/* Calm Uncluttered Project Header */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0D1012]/95 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {leftAction}

          {/* Desktop/Tablet rail collapse button */}
          <button
            type="button"
            onClick={() => setRailCollapsed((v) => !v)}
            aria-label={railCollapsed ? 'Expand workspace sidebar' : 'Collapse workspace sidebar'}
            title={railCollapsed ? 'Expand views sidebar' : 'Collapse views sidebar'}
            className="hidden rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-zinc-300 transition hover:border-[#67E8F9]/50 hover:text-white md:inline-flex"
          >
            {railCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <h1 className="font-display truncate text-sm font-semibold text-white sm:text-base">
              {title}
            </h1>
            {titleBadge}
            {subtitle && (
              <span className="hidden font-mono text-[11px] text-zinc-400 lg:inline">
                {subtitle}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Mobile View Picker Trigger */}
          {activeItem && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label="Switch explorer view"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-white md:hidden"
            >
              {ActiveIcon && <ActiveIcon className="h-3.5 w-3.5 text-[#67E8F9]" />}
              <span>{activeItem.label}</span>
              <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
            </button>
          )}

          {headerActions}
        </div>
      </header>

      {/* Mobile Categorized View Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-label="Select project view"
          className="border-b border-white/12 bg-[#0D1012] px-4 py-3 md:hidden"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-[#67E8F9] uppercase">
              Switch View
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close view switcher"
              className="rounded p-1 text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
            {groups.map((group) => (
              <div key={group.title}>
                <p className="mb-1.5 font-mono text-[10px] tracking-wider text-zinc-400 uppercase">
                  {group.title}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const selected = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${
                          selected
                            ? 'border-[#67E8F9]/60 bg-[#67E8F9]/14 text-white'
                            : 'border-white/8 bg-white/[0.03] text-zinc-300'
                        }`}
                      >
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${
                            selected ? 'text-[#67E8F9]' : 'text-zinc-400'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Workspace Split: Calm Left Rail + Full Content Canvas */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside
          aria-label="Explorer sections"
          className={`hidden shrink-0 flex-col overflow-y-auto border-r border-white/[0.08] bg-[#0B0D0F] transition-all duration-150 md:flex ${
            railCollapsed ? 'w-14' : 'w-56'
          }`}
        >
          <nav className="flex-1 space-y-5 p-2.5">
            {groups.map((group) => (
              <div key={group.title}>
                {!railCollapsed && (
                  <p className="mb-1.5 px-2.5 font-mono text-[10px] font-semibold tracking-[0.14em] text-zinc-400 uppercase">
                    {group.title}
                  </p>
                )}
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const selected = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectTab(item.id)}
                        title={railCollapsed ? `${item.label} — ${item.hint || ''}` : undefined}
                        aria-current={selected ? 'page' : undefined}
                        className={`group relative flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                          selected
                            ? 'bg-[#67E8F9]/12 text-white ring-1 ring-[#67E8F9]/35'
                            : 'text-zinc-300 hover:bg-white/[0.04] hover:text-white'
                        } ${railCollapsed ? 'justify-center px-0' : ''}`}
                      >
                        {selected && !railCollapsed && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-[#67E8F9]"
                          />
                        )}
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            selected
                              ? 'text-[#67E8F9]'
                              : 'text-zinc-400 group-hover:text-zinc-200'
                          }`}
                        />
                        {!railCollapsed && (
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium">{item.label}</p>
                            {item.hint && (
                              <p className="truncate text-[10px] text-zinc-400">
                                {item.hint}
                              </p>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        {/* Active View Content */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {children}
        </div>
      </div>
    </div>
  );
}
