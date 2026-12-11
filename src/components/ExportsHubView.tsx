import React, { useMemo, useState } from 'react';
import { Check, Copy, Search, Settings, Trash2 } from 'lucide-react';
import { ConnectedChannel, ExportRecord } from '../types';
import { formatTimecode } from '../utils/videoEngine';

interface ExportsHubViewProps {
  isSignedIn: boolean;
  exportsList: ExportRecord[];
  channels: ConnectedChannel[];
  onSignIn: () => void;
  onGoToSettings: () => void;
  onDeleteExport: (exportId: string) => Promise<void>;
}

export const ExportsHubView: React.FC<ExportsHubViewProps> = ({
  isSignedIn,
  exportsList,
  channels,
  onSignIn,
  onGoToSettings,
  onDeleteExport,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const uniquePlatforms = useMemo(() => {
    const set = new Set<string>();
    exportsList.forEach((e) => set.add(e.platform));
    channels.forEach((c) => set.add(c.platform));
    return Array.from(set);
  }, [exportsList, channels]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exportsList.filter((item) => {
      if (platformFilter !== 'all' && item.platform !== platformFilter) return false;
      if (!q) return true;
      return (
        item.exportTitle.toLowerCase().includes(q) ||
        item.channelName.toLowerCase().includes(q) ||
        item.accountHandle.toLowerCase().includes(q) ||
        item.platform.toLowerCase().includes(q)
      );
    });
  }, [exportsList, platformFilter, searchQuery]);

  const handleCopy = async (item: ExportRecord) => {
    try {
      await navigator.clipboard.writeText(`${item.exportTitle}\n\n${item.caption}`.trim());
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  if (!isSignedIn) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-white">Channel Export History</h1>
        <p className="text-sm text-slate-400">
          Sign in with Google to view your exported videos, target social channels, and post metadata packages.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Export History
          </h1>
          <p className="text-sm text-slate-400">
            Track rendered exports and copy titles, captions, and hashtags for each connected channel.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToSettings}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-200 bg-[#121721] hover:bg-[#19202D] border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
          Manage Connected Channels ({channels.length})
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search exports by title, channel, or handle..."
            className="w-full bg-[#121721] border border-slate-800 rounded-lg pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={platformFilter}
          onChange={(e) => setPlatformFilter(e.target.value)}
          aria-label="Filter exports by platform"
          className="bg-[#121721] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-500"
        >
          <option value="all">All Platforms</option>
          {uniquePlatforms.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#121721] border border-slate-800/90 rounded-xl py-16 px-6 text-center space-y-2">
          <p className="text-sm font-medium text-white">No exports logged yet</p>
          <p className="text-xs text-slate-400">
            Render and export a full edit from the Studio or an AI Short Clip to see it recorded here.
          </p>
        </div>
      ) : (
        <div className="bg-[#121721] border border-slate-800/90 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400">
                <th className="py-3 px-4">Export Title & Specs</th>
                <th className="py-3 px-4">Connected Channel</th>
                <th className="py-3 px-4">Visibility</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-[#161C28] transition-colors">
                  <td className="py-3.5 px-4 max-w-xs">
                    <div className="font-semibold text-white truncate">{item.exportTitle}</div>
                    <div className="text-slate-400 font-mono mt-0.5 truncate">
                      {item.clipTitle} · {item.aspectRatio} · {item.resolution} · {formatTimecode(item.durationSec)}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="text-slate-200 font-medium">{item.channelName}</div>
                    <div className="text-slate-400 font-mono mt-0.5">
                      {item.platform} · {item.accountHandle}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-slate-300">{item.visibility}</td>
                  <td className="py-3.5 px-4 text-emerald-400 font-medium">
                    {item.status === 'downloaded' ? 'Rendered & Downloaded' : 'Packaged'}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#19202D] hover:bg-[#232C3D] border border-slate-700 rounded text-slate-200 cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy Caption
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteExport(item.id)}
                        title="Delete export record"
                        className="p-1.5 text-slate-400 hover:text-red-400 rounded hover:bg-slate-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
