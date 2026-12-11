import React, { useEffect, useRef, useState } from 'react';
import { Film, Loader2, Play, Pause, AlertCircle, Send, ArrowUpRight, Sparkles } from 'lucide-react';
import { AiShortClip, AspectRatio, SOCIAL_PLATFORMS, VideoAdjustments } from '../types';
import { buildFilterString, extractVideoKeyframes, formatTimecode } from '../utils/videoEngine';

interface AiClipsViewProps {
  videoUrl: string | null;
  durationSec: number;
  adjustments: VideoAdjustments;
  clips: AiShortClip[];
  onSaveGeneratedClips: (
    clips: Array<Omit<AiShortClip, 'id' | 'ownerId' | 'projectId' | 'createdAt'>>
  ) => Promise<void>;
  onUpdateClipLocal: (clipId: string, updates: Partial<AiShortClip>) => void;
  onLoadClipInStudio: (clip: AiShortClip) => void;
  onExportClip: (clip: AiShortClip) => void;
  onGoToStudio: () => void;
}

export const AiClipsView: React.FC<AiClipsViewProps> = ({
  videoUrl,
  durationSec,
  adjustments,
  clips,
  onSaveGeneratedClips,
  onUpdateClipLocal,
  onLoadClipInStudio,
  onExportClip,
  onGoToStudio,
}) => {
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [targetPlatform, setTargetPlatform] = useState<string>('YouTube Shorts');
  const [goalPrompt, setGoalPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const selectedClip = clips.find((c) => c.id === selectedClipId) || clips[0] || null;

  useEffect(() => {
    if (selectedClip && previewVideoRef.current) {
      previewVideoRef.current.currentTime = selectedClip.startTime;
      setCurrentTime(selectedClip.startTime);
    }
  }, [selectedClip?.id]);

  const handleTimeUpdate = () => {
    const vid = previewVideoRef.current;
    if (!vid || !selectedClip) return;
    setCurrentTime(vid.currentTime);
    if (vid.currentTime >= selectedClip.endTime || vid.currentTime < selectedClip.startTime) {
      vid.currentTime = selectedClip.startTime;
    }
  };

  const togglePlay = () => {
    const vid = previewVideoRef.current;
    if (!vid || !selectedClip) return;
    if (vid.paused) {
      if (vid.currentTime < selectedClip.startTime || vid.currentTime >= selectedClip.endTime) {
        vid.currentTime = selectedClip.startTime;
      }
      vid.play().catch(() => {});
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const handleGenerateClips = async () => {
    if (!videoUrl) return;
    setGenerating(true);
    setError(null);
    try {
      const frames = await extractVideoKeyframes(videoUrl, durationSec || 10, 8);
      const res = await fetch('/api/ai/clips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frames,
          durationSec: durationSec || 10,
          targetPlatform,
          goalPrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI clips.');
      }
      await onSaveGeneratedClips(data.clips || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract AI short clips.');
    } finally {
      setGenerating(false);
    }
  };

  if (!videoUrl) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-16 text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-lg bg-[#121721] border border-slate-800 flex items-center justify-center text-amber-400">
          <Film className="w-5 h-5" />
        </div>
        <h1 className="font-display text-2xl font-bold text-white">AI Short Clips</h1>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Upload a video in the Studio first so AI can analyze scenes and extract vertical short-form clips ready for export.
        </p>
        <button
          type="button"
          onClick={onGoToStudio}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
        >
          Go to Studio Upload
        </button>
      </div>
    );
  }

  const ratioStyle: Record<AspectRatio, string> = {
    '9:16': 'aspect-[9/16] h-[440px]',
    '1:1': 'aspect-square h-[400px]',
    '4:5': 'aspect-[4/5] h-[440px]',
    '16:9': 'aspect-video w-full',
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      {/* Header & Generation Controls */}
      <div className="bg-[#121721] border border-slate-800/90 rounded-xl p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-bold text-white">AI Short Clip Generator</h1>
          <p className="text-xs text-slate-400">
            Detect hook moments from your footage, preview them in vertical framing, and export directly to your linked channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={targetPlatform}
            onChange={(e) => setTargetPlatform(e.target.value)}
            aria-label="Target short-form platform"
            className="bg-[#0B0E14] border border-slate-800 text-xs text-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
          >
            {SOCIAL_PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={goalPrompt}
            onChange={(e) => setGoalPrompt(e.target.value)}
            placeholder="Optional clip focus (e.g., product reveal, fast hooks)"
            className="bg-[#0B0E14] border border-slate-800 text-xs text-white placeholder:text-slate-500 rounded-lg px-3 py-2 w-64 outline-none focus:border-blue-500"
          />

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateClips}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Extracting Clips...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Generate AI Short Clips
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {clips.length === 0 ? (
        <div className="bg-[#121721] border border-slate-800/90 rounded-xl py-16 px-6 text-center space-y-3">
          <p className="text-sm font-medium text-slate-200">No short clips generated for this video yet</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Click &ldquo;Generate AI Short Clips&rdquo; above to let AI identify the best short-form segments, hooks, and hashtags.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-6 items-start">
          {/* Left: Vertical Clip Preview */}
          {selectedClip && (
            <div className="bg-[#121721] border border-slate-800/90 rounded-xl p-4 space-y-4">
              <div className="bg-[#07090D] rounded-lg p-3 flex items-center justify-center min-h-[450px]">
                <div
                  className={`relative overflow-hidden rounded-lg bg-black ${ratioStyle[selectedClip.aspectRatio]}`}
                >
                  <video
                    ref={previewVideoRef}
                    src={videoUrl}
                    onTimeUpdate={handleTimeUpdate}
                    playsInline
                    className="w-full h-full object-cover"
                    style={{ filter: buildFilterString(adjustments) }}
                  />
                  {selectedClip.hookText && (
                    <div className="absolute bottom-6 left-3 right-3 flex justify-center pointer-events-none">
                      <span className="bg-[#0B0E14]/85 text-white font-display font-bold text-xs px-3 py-1.5 rounded border border-white/10 text-center">
                        {selectedClip.hookText}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isPlaying ? 'Pause Clip' : 'Preview Loop'}
                </button>
                <span className="font-mono text-xs text-slate-300 tabular-nums">
                  {formatTimecode(currentTime)} · {formatTimecode(selectedClip.startTime)}–{formatTimecode(selectedClip.endTime)}
                </span>
              </div>
            </div>
          )}

          {/* Right: Clips List & Editor */}
          <div className="space-y-3">
            {clips.map((clip, idx) => {
              const isSelected = selectedClip?.id === clip.id;
              const clipDuration = Math.max(0.5, clip.endTime - clip.startTime);
              return (
                <div
                  key={clip.id}
                  onClick={() => setSelectedClipId(clip.id)}
                  className={`bg-[#121721] border rounded-xl p-4 space-y-3 transition-colors cursor-pointer ${
                    isSelected ? 'border-blue-500/70' : 'border-slate-800/90 hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
                        <span className="text-amber-400 font-semibold">Clip 0{idx + 1}</span>
                        <span aria-hidden="true">·</span>
                        <span>{clip.suggestedPlatform}</span>
                        <span aria-hidden="true">·</span>
                        <span>{clip.aspectRatio}</span>
                        <span aria-hidden="true">·</span>
                        <span>{clipDuration.toFixed(1)}s</span>
                      </div>
                      <input
                        type="text"
                        value={clip.title}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => onUpdateClipLocal(clip.id, { title: e.target.value })}
                        className="w-full font-display text-base font-semibold text-white bg-transparent border-b border-transparent focus:border-blue-500 outline-none py-0.5"
                      />
                    </div>

                    <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => onLoadClipInStudio(clip)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#19202D] hover:bg-[#232C3E] border border-slate-700 rounded-lg cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        Open in Studio
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportClip(clip)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Export Clip
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{clip.viralityReason}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1" onClick={(e) => e.stopPropagation()}>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-400">Hook Overlay Text</span>
                      <input
                        type="text"
                        value={clip.hookText}
                        onChange={(e) => onUpdateClipLocal(clip.id, { hookText: e.target.value })}
                        className="w-full bg-[#0B0E14] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-white outline-none focus:border-blue-500"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-400">Hashtags</span>
                      <input
                        type="text"
                        value={clip.hashtags}
                        onChange={(e) => onUpdateClipLocal(clip.id, { hashtags: e.target.value })}
                        className="w-full bg-[#0B0E14] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200 font-mono outline-none focus:border-blue-500"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
