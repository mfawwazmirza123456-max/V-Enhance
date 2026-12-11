import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Upload,
  Wand2,
  SlidersHorizontal,
  RotateCcw,
  Scissors,
  Save,
  Film,
  SplitSquareHorizontal,
  AlertCircle,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  AiShortClip,
  AspectRatio,
  DEFAULT_ADJUSTMENTS,
  VideoAdjustments,
  VideoProject,
} from '../types';
import { buildFilterString, extractVideoKeyframes, formatTimecode } from '../utils/videoEngine';

interface StudioEditorProps {
  videoUrl: string | null;
  fileName: string;
  projectTitle: string;
  durationSec: number;
  videoWidth: number;
  videoHeight: number;
  adjustments: VideoAdjustments;
  aiSummary: string;
  clips: AiShortClip[];
  savedProjects: VideoProject[];
  isSignedIn: boolean;
  isGeneratingSample: boolean;
  onTitleChange: (title: string) => void;
  onUploadFile: (file: File) => void;
  onGenerateSample: () => void;
  onChangeAdjustments: (next: VideoAdjustments) => void;
  onAiSummaryChange: (summary: string) => void;
  onSaveProject: () => Promise<void>;
  onLoadProjectMeta: (proj: VideoProject) => void;
  onGoToClips: () => void;
  onOpenExport: () => void;
}

const ASPECT_RATIOS: Array<{ value: AspectRatio; label: string }> = [
  { value: '16:9', label: '16:9 Wide' },
  { value: '9:16', label: '9:16 Vertical' },
  { value: '1:1', label: '1:1 Square' },
  { value: '4:5', label: '4:5 Portrait' },
];

const AI_PRESET_PROMPTS = [
  {
    label: 'Auto Color & Clarity',
    prompt: 'Analyze lighting and color balance, enhance clarity, contrast, and vibrancy naturally, and add a crisp opener title.',
  },
  {
    label: 'Cinematic Film Grade',
    prompt: 'Apply a rich warm cinematic film color grade with deeper contrast, soft vignette, and slightly warmer highlights.',
  },
  {
    label: 'Vibrant Social Feed',
    prompt: 'Optimize for social feeds: crop or keep punchy framing, boost saturation and sharpness, and craft a short scroll-stopping hook caption.',
  },
  {
    label: 'Crisp Studio Clean',
    prompt: 'Brighten shadows slightly, normalize white balance, sharpen details cleanly, and keep framing neutral.',
  },
];

export const StudioEditor: React.FC<StudioEditorProps> = ({
  videoUrl,
  fileName,
  projectTitle,
  durationSec,
  videoWidth,
  videoHeight,
  adjustments,
  aiSummary,
  clips,
  savedProjects,
  isSignedIn,
  isGeneratingSample,
  onTitleChange,
  onUploadFile,
  onGenerateSample,
  onChangeAdjustments,
  onAiSummaryChange,
  onSaveProject,
  onLoadProjectMeta,
  onGoToClips,
  onOpenExport,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rawCompareRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [inspectorTab, setInspectorTab] = useState<'manual' | 'ai'>('manual');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [compareMode, setCompareMode] = useState(false);
  const [splitPos, setSplitPos] = useState(50);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [savingProject, setSavingProject] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  // Sync playbackRate and volume onto <video>
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = adjustments.playbackRate;
      videoRef.current.volume = Math.min(1, adjustments.volume / 100);
    }
    if (rawCompareRef.current) {
      rawCompareRef.current.playbackRate = adjustments.playbackRate;
    }
  }, [adjustments.playbackRate, adjustments.volume]);

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const t = vid.currentTime;
    setCurrentTime(t);
    if (adjustments.trimEnd > adjustments.trimStart && t >= adjustments.trimEnd) {
      vid.currentTime = adjustments.trimStart;
      if (rawCompareRef.current) rawCompareRef.current.currentTime = adjustments.trimStart;
    }
  };

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      if (vid.currentTime < adjustments.trimStart || vid.currentTime >= adjustments.trimEnd) {
        vid.currentTime = adjustments.trimStart;
      }
      vid.play().catch(() => {});
      if (rawCompareRef.current && compareMode) {
        rawCompareRef.current.currentTime = vid.currentTime;
        rawCompareRef.current.play().catch(() => {});
      }
      setIsPlaying(true);
    } else {
      vid.pause();
      if (rawCompareRef.current) rawCompareRef.current.pause();
      setIsPlaying(false);
    }
  };

  const seekTo = (time: number) => {
    const clamped = Math.max(0, Math.min(durationSec || 0, time));
    setCurrentTime(clamped);
    if (videoRef.current) videoRef.current.currentTime = clamped;
    if (rawCompareRef.current) rawCompareRef.current.currentTime = clamped;
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('video/')) {
      onUploadFile(file);
    }
  };

  const handleRunAiEdit = async (overridePrompt?: string) => {
    if (!videoUrl) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const frames = await extractVideoKeyframes(videoUrl, durationSec || 10, 8);
      const response = await fetch('/api/ai/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frames,
          durationSec: durationSec || 10,
          width: videoWidth,
          height: videoHeight,
          prompt: overridePrompt ?? aiPrompt,
          currentSettings: adjustments,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'AI edit request failed.');
      }

      onChangeAdjustments({
        ...adjustments,
        brightness: data.brightness,
        contrast: data.contrast,
        saturation: data.saturation,
        warmth: data.warmth,
        sharpness: data.sharpness,
        vignette: data.vignette,
        playbackRate: data.playbackRate,
        aspectRatio: data.aspectRatio,
        trimStart: data.suggestedTrimStart,
        trimEnd: data.suggestedTrimEnd,
        captionText: data.captionText,
      });
      onAiSummaryChange(data.summary);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to apply AI edit.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSave = async () => {
    setSavingProject(true);
    setSaveFeedback(null);
    try {
      await onSaveProject();
      setSaveFeedback('Saved');
      setTimeout(() => setSaveFeedback(null), 2500);
    } finally {
      setSavingProject(false);
    }
  };

  const updateField = <K extends keyof VideoAdjustments>(key: K, val: VideoAdjustments[K]) => {
    onChangeAdjustments({ ...adjustments, [key]: val });
  };

  const aspectContainerStyle: Record<AspectRatio, string> = {
    '16:9': 'aspect-video w-full max-w-4xl',
    '9:16': 'aspect-[9/16] h-[440px]',
    '1:1': 'aspect-square h-[420px]',
    '4:5': 'aspect-[4/5] h-[440px]',
  };

  if (!videoUrl) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800/80 pb-6">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-white">
              Video Enhancement Studio
            </h1>
            <p className="text-sm text-slate-400">
              Upload footage to color grade, trim, edit with AI, extract short clips, and export to your linked channels.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={isGeneratingSample}
              onClick={onGenerateSample}
              className="px-4 py-2 text-xs font-medium text-slate-200 bg-[#19202D] hover:bg-[#222B3B] border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isGeneratingSample ? 'Generating Sample...' : 'Try Sample Footage'}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Upload Video
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadFile(f);
          }}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
          className={`border border-dashed rounded-xl py-16 px-6 text-center transition-colors cursor-pointer ${
            dragActive
              ? 'border-blue-500 bg-blue-500/10'
              : 'border-slate-700/80 bg-[#121721] hover:border-slate-600 hover:bg-[#151B26]'
          }`}
        >
          <div className="mx-auto w-12 h-12 rounded-lg bg-[#19202D] border border-slate-700 flex items-center justify-center text-blue-400 mb-4">
            <Upload className="w-5 h-5" />
          </div>
          <h2 className="font-display text-lg font-semibold text-white mb-1.5">
            Drop a video file here or click to browse
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Supports MP4, WebM, and MOV up to 4K. Processing and rendering run directly in your browser.
          </p>
        </div>

        {isSignedIn && savedProjects.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-200">
              Recent Saved Studio Presets
            </h2>
            <div className="bg-[#121721] border border-slate-800/90 rounded-xl divide-y divide-slate-800/70">
              {savedProjects.slice(0, 5).map((proj) => (
                <div
                  key={proj.id}
                  className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-[#161C28] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{proj.title}</p>
                    <p className="text-xs text-slate-400 font-mono truncate">
                      {proj.fileName} · {proj.aspectRatio} · {formatTimecode(proj.durationSec)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLoadProjectMeta(proj)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#19202D] hover:bg-[#232C3D] border border-slate-700 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Load Preset
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-5 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadFile(f);
        }}
      />

      {/* Left Main Stage: Video Viewport & Timeline */}
      <div className="space-y-4 min-w-0">
        {/* Project Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <input
              type="text"
              value={projectTitle}
              onChange={(e) => onTitleChange(e.target.value)}
              aria-label="Project title"
              className="font-display text-base font-semibold text-white bg-transparent border border-transparent hover:border-slate-700 focus:border-blue-500 focus:bg-[#121721] rounded-md px-2 py-1 outline-none min-w-[200px] max-w-md truncate"
            />
            <span className="text-xs text-slate-400 font-mono whitespace-nowrap hidden sm:inline">
              {fileName} · {videoWidth}×{videoHeight}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCompareMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                compareMode
                  ? 'bg-blue-600/20 text-blue-300 border-blue-500/50'
                  : 'bg-[#121721] text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              <SplitSquareHorizontal className="w-3.5 h-3.5" />
              Before / After
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-[#121721] hover:bg-[#19202D] border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Replace
            </button>
            {isSignedIn && (
              <button
                type="button"
                disabled={savingProject}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#19202D] hover:bg-[#232C3E] border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saveFeedback || (savingProject ? 'Saving...' : 'Save')}
              </button>
            )}
          </div>
        </div>

        {/* Video Preview Canvas Container */}
        <div className="bg-[#07090D] border border-slate-800/90 rounded-xl p-4 flex items-center justify-center min-h-[420px]">
          <div
            className={`relative overflow-hidden rounded-lg bg-black flex items-center justify-center ${aspectContainerStyle[adjustments.aspectRatio]}`}
          >
            <video
              ref={videoRef}
              src={videoUrl}
              onTimeUpdate={handleTimeUpdate}
              onEnded={() => setIsPlaying(false)}
              playsInline
              className="w-full h-full object-cover"
              style={{ filter: buildFilterString(adjustments) }}
            />

            {/* Optional Unfiltered Before Split Layer */}
            {compareMode && (
              <div
                className="absolute inset-0 overflow-hidden pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
              >
                <video
                  ref={rawCompareRef}
                  src={videoUrl}
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-3 left-3 text-[11px] font-mono font-medium bg-black/70 text-slate-200 px-2 py-0.5 rounded">
                  Original
                </span>
              </div>
            )}

            {compareMode && (
              <>
                <span className="absolute top-3 right-3 text-[11px] font-mono font-medium bg-blue-600/80 text-white px-2 py-0.5 rounded pointer-events-none">
                  Enhanced
                </span>
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white/90 pointer-events-none"
                  style={{ left: `${splitPos}%` }}
                />
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={splitPos}
                  onChange={(e) => setSplitPos(Number(e.target.value))}
                  aria-label="Before and after split position"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                />
              </>
            )}

            {/* Vignette Layer */}
            {adjustments.vignette > 0 && (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: `radial-gradient(circle, transparent 42%, rgba(0,0,0,${(
                    adjustments.vignette / 115
                  ).toFixed(2)}) 100%)`,
                }}
              />
            )}

            {/* Caption / Hook Overlay */}
            {adjustments.captionText.trim() && (
              <div className="absolute bottom-6 left-4 right-4 flex justify-center pointer-events-none">
                <span className="bg-[#0B0E14]/80 text-white font-display font-bold text-sm sm:text-base px-4 py-1.5 rounded-md border border-white/10 text-center max-w-[90%]">
                  {adjustments.captionText}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Transport & Timeline Scrubber */}
        <div className="bg-[#121721] border border-slate-800/90 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                className="w-9 h-9 rounded-lg bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <div className="font-mono text-xs text-slate-300 tabular-nums">
                <span className="text-white font-semibold">{formatTimecode(currentTime)}</span>
                <span className="text-slate-500 mx-1">/</span>
                <span>{formatTimecode(durationSec)}</span>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
                <span>In {formatTimecode(adjustments.trimStart)}</span>
                <span>·</span>
                <span>Out {formatTimecode(adjustments.trimEnd || durationSec)}</span>
              </div>
              <select
                value={adjustments.playbackRate}
                onChange={(e) => updateField('playbackRate', Number(e.target.value))}
                aria-label="Playback speed"
                className="bg-[#19202D] border border-slate-700 text-slate-200 text-xs font-mono rounded-md px-2 py-1 outline-none focus:border-blue-500"
              >
                <option value={0.5}>0.5x</option>
                <option value={0.75}>0.75x</option>
                <option value={1}>1.0x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2.0x</option>
              </select>
            </div>
          </div>

          {/* Interactive Timeline Bar */}
          <div className="space-y-2">
            <div className="relative h-9 bg-[#0B0E14] border border-slate-800 rounded-lg overflow-hidden">
              {/* Active Trim Span */}
              {durationSec > 0 && (
                <div
                  className="absolute top-0 bottom-0 bg-blue-500/15 border-x border-blue-500/70"
                  style={{
                    left: `${(adjustments.trimStart / durationSec) * 100}%`,
                    width: `${(((adjustments.trimEnd || durationSec) - adjustments.trimStart) / durationSec) * 100}%`,
                  }}
                />
              )}

              {/* AI Clip Highlight Spans */}
              {durationSec > 0 &&
                clips.map((clip) => (
                  <div
                    key={clip.id}
                    title={clip.title}
                    className="absolute bottom-0 h-1.5 bg-amber-400/80"
                    style={{
                      left: `${(clip.startTime / durationSec) * 100}%`,
                      width: `${Math.max(1, ((clip.endTime - clip.startTime) / durationSec) * 100)}%`,
                    }}
                  />
                ))}

              {/* Playhead */}
              {durationSec > 0 && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white pointer-events-none"
                  style={{ left: `${(currentTime / durationSec) * 100}%` }}
                />
              )}

              <input
                type="range"
                min={0}
                max={durationSec || 10}
                step={0.05}
                value={currentTime}
                onChange={(e) => seekTo(Number(e.target.value))}
                aria-label="Timeline scrubber"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateField('trimStart', Number(Math.min(currentTime, (adjustments.trimEnd || durationSec) - 0.5).toFixed(2)))}
                  className="px-2.5 py-1 bg-[#19202D] hover:bg-[#232C3D] border border-slate-700 rounded text-slate-200 cursor-pointer"
                >
                  Set In at Playhead
                </button>
                <button
                  type="button"
                  onClick={() => updateField('trimEnd', Number(Math.max(currentTime, adjustments.trimStart + 0.5).toFixed(2)))}
                  className="px-2.5 py-1 bg-[#19202D] hover:bg-[#232C3D] border border-slate-700 rounded text-slate-200 cursor-pointer"
                >
                  Set Out at Playhead
                </button>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onGoToClips}
                  className="inline-flex items-center gap-1.5 text-amber-400 hover:text-amber-300 font-medium cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5" />
                  Make Short Clips with AI
                </button>
                <button
                  type="button"
                  onClick={onOpenExport}
                  className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                >
                  Export Edited Video
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Inspector Sidebar */}
      <aside className="bg-[#121721] border border-slate-800/90 rounded-xl p-4 space-y-5">
        {/* Segmented Control */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0E14] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setInspectorTab('manual')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              inspectorTab === 'manual' ? 'bg-[#19202D] text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Manual Edit
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('ai')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              inspectorTab === 'ai' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            Edit with AI
          </button>
        </div>

        {inspectorTab === 'manual' ? (
          <div className="space-y-5">
            {/* Framing */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">Aspect Ratio</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeAdjustments({
                      ...DEFAULT_ADJUSTMENTS,
                      trimStart: 0,
                      trimEnd: durationSec,
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset All
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ASPECT_RATIOS.map((ar) => (
                  <button
                    key={ar.value}
                    type="button"
                    onClick={() => updateField('aspectRatio', ar.value)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                      adjustments.aspectRatio === ar.value
                        ? 'bg-blue-600/15 border-blue-500 text-white'
                        : 'bg-[#0B0E14] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ar.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Color & Enhancement Sliders */}
            <div className="space-y-3 border-t border-slate-800/80 pt-4">
              <span className="text-xs font-medium text-slate-300 block">Color & Enhancement</span>
              {(
                [
                  { key: 'brightness', label: 'Brightness', min: 60, max: 160, unit: '%' },
                  { key: 'contrast', label: 'Contrast', min: 70, max: 160, unit: '%' },
                  { key: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%' },
                  { key: 'warmth', label: 'Warmth', min: -50, max: 50, unit: '' },
                  { key: 'sharpness', label: 'Clarity / Sharpness', min: 0, max: 100, unit: '%' },
                  { key: 'vignette', label: 'Vignette', min: 0, max: 80, unit: '%' },
                  { key: 'volume', label: 'Audio Gain', min: 0, max: 150, unit: '%' },
                ] as const
              ).map((ctrl) => (
                <div key={ctrl.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`slider-${ctrl.key}`} className="text-slate-400">
                      {ctrl.label}
                    </label>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {adjustments[ctrl.key]}
                      {ctrl.unit}
                    </span>
                  </div>
                  <input
                    id={`slider-${ctrl.key}`}
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    value={adjustments[ctrl.key]}
                    onChange={(e) => updateField(ctrl.key, Number(e.target.value))}
                    className="studio-range w-full"
                  />
                </div>
              ))}
            </div>

            {/* Trim Exact Controls */}
            <div className="space-y-2 border-t border-slate-800/80 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <Scissors className="w-3.5 h-3.5 text-slate-400" />
                Trim Range (seconds)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Start (s)</span>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, (adjustments.trimEnd || durationSec) - 0.5)}
                    step={0.1}
                    value={adjustments.trimStart}
                    onChange={(e) => updateField('trimStart', Math.max(0, Number(e.target.value)))}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs font-mono text-white outline-none focus:border-blue-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">End (s)</span>
                  <input
                    type="number"
                    min={adjustments.trimStart + 0.5}
                    max={durationSec || 9999}
                    step={0.1}
                    value={adjustments.trimEnd || durationSec}
                    onChange={(e) =>
                      updateField('trimEnd', Math.min(durationSec || 9999, Number(e.target.value)))
                    }
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs font-mono text-white outline-none focus:border-blue-500"
                  />
                </label>
              </div>
            </div>

            {/* Title / Caption Overlay */}
            <div className="space-y-1.5 border-t border-slate-800/80 pt-4">
              <label htmlFor="overlay-caption" className="text-xs font-medium text-slate-300 block">
                On-Screen Title / Hook Overlay
              </label>
              <input
                id="overlay-caption"
                type="text"
                maxLength={120}
                placeholder="Optional title overlay..."
                value={adjustments.captionText}
                onChange={(e) => updateField('captionText', e.target.value)}
                className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-500"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="ai-edit-prompt" className="text-xs font-medium text-slate-300 block">
                Describe how AI should edit this video
              </label>
              <textarea
                id="ai-edit-prompt"
                rows={3}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g., Warm up the lighting, boost contrast, crop to 9:16 for Reels, and add a bold opening hook caption..."
                className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-500 resize-none"
              />
            </div>

            <button
              type="button"
              disabled={aiLoading}
              onClick={() => handleRunAiEdit()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {aiLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Analyzing Video Frames...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Apply AI Edit
                </>
              )}
            </button>

            <div className="space-y-2 border-t border-slate-800/80 pt-4">
              <span className="text-xs font-medium text-slate-400 block">One-Click AI Looks</span>
              <div className="grid grid-cols-1 gap-2">
                {AI_PRESET_PROMPTS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={aiLoading}
                    onClick={() => {
                      setAiPrompt(preset.prompt);
                      handleRunAiEdit(preset.prompt);
                    }}
                    className="px-3 py-2 text-xs font-medium text-slate-200 bg-[#0B0E14] hover:bg-[#19202D] border border-slate-800 rounded-lg text-left transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {aiError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{aiError}</span>
              </div>
            )}

            {aiSummary && (
              <div className="p-3 rounded-lg bg-[#0B0E14] border border-slate-800 space-y-1">
                <span className="text-[11px] font-medium text-blue-400 block">AI Edit Notes</span>
                <p className="text-xs text-slate-300 leading-relaxed">{aiSummary}</p>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
