import React, { useEffect, useMemo, useState } from 'react';
import { X, Download, CheckCircle2, Copy, Settings, Loader2, AlertCircle } from 'lucide-react';
import {
  AiShortClip,
  ConnectedChannel,
  ExportResolution,
  VideoAdjustments,
  VisibilityOption,
} from '../types';
import { formatTimecode, renderEnhancedVideoBlob } from '../utils/videoEngine';

interface ExportModalProps {
  isOpen: boolean;
  videoUrl: string | null;
  projectId: string;
  projectTitle: string;
  durationSec: number;
  baseAdjustments: VideoAdjustments;
  clipTarget: AiShortClip | null;
  channels: ConnectedChannel[];
  defaultResolution: ExportResolution;
  isSignedIn: boolean;
  onClose: () => void;
  onGoToSettings: () => void;
  onSignIn: () => void;
  onRecordExport: (input: {
    projectId: string;
    channel: ConnectedChannel;
    exportTitle: string;
    caption: string;
    visibility: VisibilityOption;
    resolution: ExportResolution;
    aspectRatio: VideoAdjustments['aspectRatio'];
    clipTitle: string;
    durationSec: number;
    status: 'packaged' | 'downloaded';
  }) => Promise<string | null>;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  videoUrl,
  projectId,
  projectTitle,
  durationSec,
  baseAdjustments,
  clipTarget,
  channels,
  defaultResolution,
  isSignedIn,
  onClose,
  onGoToSettings,
  onSignIn,
  onRecordExport,
}) => {
  const activeChannels = useMemo(
    () => channels.filter((c) => c.status === 'connected'),
    [channels]
  );

  const [selectedChannelId, setSelectedChannelId] = useState<string>('');
  const [exportTitle, setExportTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<VisibilityOption>('Public');
  const [resolution, setResolution] = useState<ExportResolution>(defaultResolution);

  const [rendering, setRendering] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [completedBlobUrl, setCompletedBlobUrl] = useState<string | null>(null);
  const [completedFileName, setCompletedFileName] = useState('');
  const [copiedCaption, setCopiedCaption] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCompletedBlobUrl(null);
    setRenderError(null);
    setProgressPct(0);

    const preferred =
      (clipTarget &&
        activeChannels.find((c) =>
          c.platform.toLowerCase().includes(clipTarget.suggestedPlatform.toLowerCase())
        )) ||
      activeChannels.find((c) => c.isDefault) ||
      activeChannels[0];

    setSelectedChannelId(preferred?.id || '');
    setVisibility(preferred?.defaultVisibility || 'Public');
    setResolution(defaultResolution);

    if (clipTarget) {
      setExportTitle(clipTarget.title);
      setCaption(
        [clipTarget.hookText, clipTarget.hashtags, preferred?.defaultHashtags]
          .filter(Boolean)
          .join(' ')
          .trim()
      );
    } else {
      setExportTitle(projectTitle || 'Enhanced Video');
      setCaption(
        [baseAdjustments.captionText, preferred?.defaultHashtags].filter(Boolean).join(' ').trim()
      );
    }
  }, [isOpen, clipTarget, projectTitle, baseAdjustments.captionText, activeChannels, defaultResolution]);

  useEffect(() => {
    return () => {
      if (completedBlobUrl) URL.revokeObjectURL(completedBlobUrl);
    };
  }, [completedBlobUrl]);

  if (!isOpen) return null;

  const selectedChannel = activeChannels.find((c) => c.id === selectedChannelId) || null;

  const effectiveAdjustments: VideoAdjustments = clipTarget
    ? {
        ...baseAdjustments,
        aspectRatio: clipTarget.aspectRatio,
        trimStart: clipTarget.startTime,
        trimEnd: clipTarget.endTime,
        captionText: clipTarget.hookText || baseAdjustments.captionText,
      }
    : {
        ...baseAdjustments,
        trimEnd: baseAdjustments.trimEnd || durationSec,
      };

  const segmentLength = Math.max(
    0.5,
    (effectiveAdjustments.trimEnd || durationSec) - effectiveAdjustments.trimStart
  );

  const handleChannelChange = (id: string) => {
    setSelectedChannelId(id);
    const ch = activeChannels.find((c) => c.id === id);
    if (ch) {
      setVisibility(ch.defaultVisibility);
    }
  };

  const triggerDownload = (url: string, name: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleRenderAndExport = async () => {
    if (!videoUrl || !selectedChannel) return;
    setRendering(true);
    setRenderError(null);
    setProgressPct(0);

    try {
      const blob = await renderEnhancedVideoBlob(
        videoUrl,
        effectiveAdjustments,
        resolution,
        (pct) => setProgressPct(pct)
      );
      const url = URL.createObjectURL(blob);
      const safeTitle = (exportTitle || 'v-enhance-export')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const safePlatform = selectedChannel.platform.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const fileName = `${safeTitle || 'export'}_${safePlatform}.webm`;

      setCompletedBlobUrl(url);
      setCompletedFileName(fileName);
      triggerDownload(url, fileName);

      if (isSignedIn) {
        await onRecordExport({
          projectId: projectId || 'unsaved_project',
          channel: selectedChannel,
          exportTitle: exportTitle || 'Untitled Export',
          caption,
          visibility,
          resolution,
          aspectRatio: effectiveAdjustments.aspectRatio,
          clipTitle: clipTarget ? clipTarget.title : 'Full Video Edit',
          durationSec: segmentLength,
          status: 'downloaded',
        });
      }
    } catch (err) {
      setRenderError(err instanceof Error ? err.message : 'Export rendering failed.');
    } finally {
      setRendering(false);
    }
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(`${exportTitle}\n\n${caption}`.trim());
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#121721] border border-slate-800 rounded-xl w-full max-w-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              {clipTarget ? 'Export AI Short Clip' : 'Export Edited Video'}
            </h2>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              {effectiveAdjustments.aspectRatio} · {formatTimecode(segmentLength)} · {resolution}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!isSignedIn ? (
            <div className="p-4 rounded-lg bg-[#0B0E14] border border-slate-800 space-y-3 text-center">
              <p className="text-xs text-slate-300">
                Sign in with Google to select your linked social media channels from Account Settings and save export packages.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
              >
                Sign in with Google
              </button>
            </div>
          ) : activeChannels.length === 0 ? (
            <div className="p-4 rounded-lg bg-[#0B0E14] border border-slate-800 space-y-3 text-center">
              <p className="text-xs font-medium text-white">
                No active social media channels found in Account Settings
              </p>
              <p className="text-xs text-slate-400">
                Link your YouTube, TikTok, Instagram Reels, or X channel in Account Settings first so you can target it for exports.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToSettings();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Open Account Settings
              </button>
            </div>
          ) : completedBlobUrl && selectedChannel ? (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-white">
                    Rendered & Packaged for {selectedChannel.channelName}
                  </p>
                  <p className="text-xs text-slate-300">
                    Video saved for {selectedChannel.platform} ({selectedChannel.accountHandle}) and logged in your Exports Hub.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleCopyCaption}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#19202D] hover:bg-[#232C3D] border border-slate-700 rounded-lg cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedCaption ? 'Copied Title & Caption' : 'Copy Title & Caption'}
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownload(completedBlobUrl, completedFileName)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Again
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="export-channel" className="text-xs font-medium text-slate-300">
                    Destination Channel (from Account Settings)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToSettings();
                    }}
                    className="text-[11px] text-blue-400 hover:text-blue-300 cursor-pointer"
                  >
                    Manage Channels
                  </button>
                </div>
                <select
                  id="export-channel"
                  value={selectedChannelId}
                  onChange={(e) => handleChannelChange(e.target.value)}
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                >
                  {activeChannels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.platform} — {ch.channelName} ({ch.accountHandle})
                    </option>
                  ))}
                </select>
                {selectedChannel && (
                  <p className="text-[11px] text-slate-400 font-mono">
                    Account: {selectedChannel.accountHandle}
                    {selectedChannel.accountEmail ? ` · ${selectedChannel.accountEmail}` : ''}
                  </p>
                )}
              </div>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-slate-300 block">Export Title</span>
                <input
                  type="text"
                  maxLength={140}
                  value={exportTitle}
                  onChange={(e) => setExportTitle(e.target.value)}
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                />
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-slate-300 block">
                  Post Caption & Hashtags
                </span>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500 resize-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-300 block">Visibility</span>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as VisibilityOption)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                  >
                    <option value="Public">Public</option>
                    <option value="Unlisted">Unlisted</option>
                    <option value="Draft">Draft</option>
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-300 block">Render Resolution</span>
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value as ExportResolution)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                  >
                    <option value="720p">720p HD</option>
                    <option value="1080p">1080p Full HD</option>
                    <option value="4K">4K Ultra HD</option>
                  </select>
                </label>
              </div>

              {renderError && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{renderError}</span>
                </div>
              )}

              {rendering && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-300 font-mono">
                    <span>Rendering enhanced frames...</span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="h-1.5 bg-[#0B0E14] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 transition-all duration-150"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-800">
                <button
                  type="button"
                  disabled={rendering}
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={rendering || !selectedChannel}
                  onClick={handleRenderAndExport}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                >
                  {rendering ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Rendering {progressPct}%
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      Render & Export to {selectedChannel?.channelName}
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
