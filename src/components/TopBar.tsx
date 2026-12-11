import React from 'react';

export type ActiveTab = 'studio' | 'clips' | 'exports' | 'settings';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  hasVideo: boolean;
  isSignedIn: boolean;
  onExportClick: () => void;
  onSignInClick: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'clips', label: 'AI Clips' },
  { id: 'exports', label: 'Exports' },
  { id: 'settings', label: 'Account Settings' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  hasVideo,
  isSignedIn,
  onExportClick,
  onSignInClick,
}) => {
  return (
    <header className="sticky top-0 z-30 h-14 bg-[#0B0E14]/95 backdrop-blur border-b border-slate-800/80 px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single-element Brand Wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('studio')}
        className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
      >
        V-Enhance
      </button>

      {/* Zone 2: Concise single-line nav links */}
      <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`py-4 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isActive
                  ? 'text-white border-blue-500'
                  : 'text-slate-400 border-transparent hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="flex items-center shrink-0">
        {hasVideo ? (
          <button
            type="button"
            onClick={onExportClick}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            Export Video
          </button>
        ) : isSignedIn ? (
          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            Manage Channels
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignInClick}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            Sign In
          </button>
        )}
      </div>
    </header>
  );
};
