import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar, ActiveTab } from './components/TopBar';
import { StudioEditor } from './components/StudioEditor';
import { AiClipsView } from './components/AiClipsView';
import { AccountSettingsView } from './components/AccountSettingsView';
import { ExportsHubView } from './components/ExportsHubView';
import { ExportModal } from './components/ExportModal';
import { useStudioData } from './hooks/useStudioData';
import {
  AiShortClip,
  DEFAULT_ADJUSTMENTS,
  VideoAdjustments,
  VideoProject,
} from './types';
import { generateSampleVideoFile } from './utils/videoEngine';

function StudioApp() {
  const {
    user,
    authReady,
    authError,
    account,
    channels,
    projects,
    exportsList,
    clipsByProject,
    signInWithGoogle,
    switchGoogleAccount,
    signOutUser,
    updateAccountSettings,
    addConnectedChannel,
    updateConnectedChannel,
    setDefaultChannel,
    toggleChannelStatus,
    removeConnectedChannel,
    saveProject,
    loadProjectClips,
    saveAiClips,
    createExportRecord,
    deleteExportRecord,
  } = useStudioData();

  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [projectTitle, setProjectTitle] = useState('Untitled Studio Edit');
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState(0);
  const [videoWidth, setVideoWidth] = useState(1280);
  const [videoHeight, setVideoHeight] = useState(720);
  const [adjustments, setAdjustments] = useState<VideoAdjustments>(DEFAULT_ADJUSTMENTS);
  const [aiSummary, setAiSummary] = useState('');
  const [localClips, setLocalClips] = useState<AiShortClip[]>([]);
  const [isGeneratingSample, setIsGeneratingSample] = useState(false);

  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportClipTarget, setExportClipTarget] = useState<AiShortClip | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  // Sync persisted clips when a saved project is active
  useEffect(() => {
    if (user && currentProjectId) {
      loadProjectClips(currentProjectId).then((loaded) => {
        if (loaded.length > 0) setLocalClips(loaded);
      });
    }
  }, [user, currentProjectId, loadProjectClips]);

  const loadVideoFile = (file: File) => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const nextUrl = URL.createObjectURL(file);
    const tempVideo = document.createElement('video');
    tempVideo.preload = 'metadata';
    tempVideo.src = nextUrl;

    tempVideo.onloadedmetadata = () => {
      const dur = Number.isFinite(tempVideo.duration) ? tempVideo.duration : 10;
      setVideoUrl(nextUrl);
      setFileName(file.name);
      setProjectTitle(file.name.replace(/\.[^.]+$/, ''));
      setCurrentProjectId(null);
      setDurationSec(dur);
      setVideoWidth(tempVideo.videoWidth || 1280);
      setVideoHeight(tempVideo.videoHeight || 720);
      setAdjustments({
        ...DEFAULT_ADJUSTMENTS,
        trimStart: 0,
        trimEnd: Number(dur.toFixed(2)),
      });
      setAiSummary('');
      setLocalClips([]);
    };
  };

  const handleGenerateSample = async () => {
    setIsGeneratingSample(true);
    try {
      const sampleFile = await generateSampleVideoFile();
      loadVideoFile(sampleFile);
    } finally {
      setIsGeneratingSample(false);
    }
  };

  const handleSaveProject = async () => {
    if (!user) return;
    const savedId = await saveProject(
      currentProjectId,
      projectTitle,
      fileName,
      durationSec,
      adjustments,
      aiSummary
    );
    if (savedId) {
      setCurrentProjectId(savedId);
    }
  };

  const handleLoadProjectMeta = (proj: VideoProject) => {
    setCurrentProjectId(proj.id);
    setProjectTitle(proj.title);
    setAdjustments({
      brightness: proj.brightness,
      contrast: proj.contrast,
      saturation: proj.saturation,
      warmth: proj.warmth,
      sharpness: proj.sharpness,
      vignette: proj.vignette,
      volume: proj.volume,
      playbackRate: proj.playbackRate,
      aspectRatio: proj.aspectRatio,
      trimStart: proj.trimStart,
      trimEnd: proj.trimEnd,
      captionText: proj.captionText,
    });
    setAiSummary(proj.aiSummary);
    const cached = clipsByProject[proj.id];
    if (cached) setLocalClips(cached);
  };

  const handleSaveGeneratedClips = async (
    newClips: Array<Omit<AiShortClip, 'id' | 'ownerId' | 'projectId' | 'createdAt'>>
  ) => {
    if (user) {
      let pid = currentProjectId;
      if (!pid) {
        pid = await saveProject(
          null,
          projectTitle,
          fileName || 'video.webm',
          durationSec,
          adjustments,
          aiSummary
        );
        if (pid) setCurrentProjectId(pid);
      }
      if (pid) {
        const saved = await saveAiClips(pid, newClips);
        setLocalClips(saved);
        return;
      }
    }

    // Fallback in-memory clips if user hasn't signed in yet
    const memoryClips: AiShortClip[] = newClips.map((c, idx) => ({
      ...c,
      id: `local_clip_${Date.now()}_${idx}`,
      ownerId: 'local',
      projectId: currentProjectId || 'local',
    }));
    setLocalClips(memoryClips);
  };

  const handleUpdateClipLocal = (clipId: string, updates: Partial<AiShortClip>) => {
    setLocalClips((prev) => prev.map((c) => (c.id === clipId ? { ...c, ...updates } : c)));
  };

  const handleLoadClipInStudio = (clip: AiShortClip) => {
    setAdjustments((prev) => ({
      ...prev,
      aspectRatio: clip.aspectRatio,
      trimStart: clip.startTime,
      trimEnd: clip.endTime,
      captionText: clip.hookText || prev.captionText,
    }));
    setActiveTab('studio');
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        hasVideo={Boolean(videoUrl)}
        isSignedIn={Boolean(user)}
        onExportClick={() => {
          setExportClipTarget(null);
          setExportModalOpen(true);
        }}
        onSignInClick={signInWithGoogle}
      />

      <main className="flex-1">
        {activeTab === 'studio' && (
          <StudioEditor
            videoUrl={videoUrl}
            fileName={fileName}
            projectTitle={projectTitle}
            durationSec={durationSec}
            videoWidth={videoWidth}
            videoHeight={videoHeight}
            adjustments={adjustments}
            aiSummary={aiSummary}
            clips={localClips}
            savedProjects={projects}
            isSignedIn={Boolean(user)}
            isGeneratingSample={isGeneratingSample}
            onTitleChange={setProjectTitle}
            onUploadFile={loadVideoFile}
            onGenerateSample={handleGenerateSample}
            onChangeAdjustments={setAdjustments}
            onAiSummaryChange={setAiSummary}
            onSaveProject={handleSaveProject}
            onLoadProjectMeta={handleLoadProjectMeta}
            onGoToClips={() => setActiveTab('clips')}
            onOpenExport={() => {
              setExportClipTarget(null);
              setExportModalOpen(true);
            }}
          />
        )}

        {activeTab === 'clips' && (
          <AiClipsView
            videoUrl={videoUrl}
            durationSec={durationSec}
            adjustments={adjustments}
            clips={localClips}
            onSaveGeneratedClips={handleSaveGeneratedClips}
            onUpdateClipLocal={handleUpdateClipLocal}
            onLoadClipInStudio={handleLoadClipInStudio}
            onExportClip={(clip) => {
              setExportClipTarget(clip);
              setExportModalOpen(true);
            }}
            onGoToStudio={() => setActiveTab('studio')}
          />
        )}

        {activeTab === 'exports' && (
          <ExportsHubView
            isSignedIn={Boolean(user)}
            exportsList={exportsList}
            channels={channels}
            onSignIn={signInWithGoogle}
            onGoToSettings={() => setActiveTab('settings')}
            onDeleteExport={deleteExportRecord}
          />
        )}

        {activeTab === 'settings' && (
          <AccountSettingsView
            user={user}
            authReady={authReady}
            authError={authError}
            account={account}
            channels={channels}
            onSignIn={signInWithGoogle}
            onSwitchAccount={switchGoogleAccount}
            onSignOut={signOutUser}
            onSaveAccount={updateAccountSettings}
            onAddChannel={addConnectedChannel}
            onUpdateChannel={updateConnectedChannel}
            onSetDefaultChannel={setDefaultChannel}
            onToggleChannelStatus={toggleChannelStatus}
            onDeleteChannel={removeConnectedChannel}
          />
        )}
      </main>

      <ExportModal
        isOpen={exportModalOpen}
        videoUrl={videoUrl}
        projectId={currentProjectId || 'studio_project'}
        projectTitle={projectTitle}
        durationSec={durationSec}
        baseAdjustments={adjustments}
        clipTarget={exportClipTarget}
        channels={channels}
        defaultResolution={account?.defaultExportResolution || '1080p'}
        isSignedIn={Boolean(user)}
        onClose={() => setExportModalOpen(false)}
        onGoToSettings={() => setActiveTab('settings')}
        onSignIn={signInWithGoogle}
        onRecordExport={createExportRecord}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioApp />
    </ErrorBoundary>
  );
}
