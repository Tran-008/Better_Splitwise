import type { TabId } from '../types.ts';
import {
  HistoryIcon,
  HomeIcon,
  PlusIcon,
  SquadIcon,
  StatsIcon,
} from './Icons.tsx';

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onOpenAdd: () => void;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  onOpenAdd,
}: BottomNavProps) {
  const navBtn = (id: TabId, label: string, icon: React.ReactNode) => {
    const active = activeTab === id;
    return (
      <button
        type="button"
        onClick={() => onSelectTab(id)}
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium transition-colors ${
          active
            ? 'text-[var(--accent)]'
            : 'text-[var(--text-secondary)] active:bg-[var(--bg-elevated)]'
        }`}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Primary navigation"
      className="safe-bottom-nav fixed right-0 bottom-0 left-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]"
    >
      <div className="mx-auto flex max-w-lg items-center justify-between gap-1 px-2 pt-1.5">
        {navBtn('home', 'Home', <HomeIcon size={20} />)}
        {navBtn('history', 'History', <HistoryIcon size={20} />)}

        {/* Prominent Thumb-Zone Add Bill Button */}
        <button
          type="button"
          onClick={onOpenAdd}
          aria-label="Add expense"
          className="mx-1 flex h-12 min-w-[60px] items-center justify-center gap-1 rounded-2xl bg-[var(--accent)] px-3.5 text-sm font-semibold text-[var(--accent-fg)] shadow-sm transition-transform active:scale-95"
        >
          <PlusIcon size={20} />
          <span className="hidden xs:inline">Bill</span>
        </button>

        {navBtn('stats', 'Stats', <StatsIcon size={20} />)}
        {navBtn('squad', 'Squad', <SquadIcon size={20} />)}
      </div>
    </nav>
  );
}
