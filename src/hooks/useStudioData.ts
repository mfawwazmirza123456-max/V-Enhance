import { useCallback, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

function getTimestampMillis(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}
import {
  auth,
  db,
  googleProvider,
  googleSwitchProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AiShortClip,
  ConnectedChannel,
  ExportRecord,
  ExportResolution,
  SocialPlatform,
  UserAccount,
  VideoAdjustments,
  VideoProject,
  VisibilityOption,
} from '../types';

function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export interface ChannelInput {
  platform: SocialPlatform;
  channelName: string;
  accountHandle: string;
  accountEmail: string;
  channelUrl: string;
  credentialLabel: string;
  defaultVisibility: VisibilityOption;
  defaultHashtags: string;
  isDefault: boolean;
}

export function useStudioData() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [account, setAccount] = useState<UserAccount | null>(null);
  const [channels, setChannels] = useState<ConnectedChannel[]>([]);
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [exportsList, setExportsList] = useState<ExportRecord[]>([]);
  const [clipsByProject, setClipsByProject] = useState<Record<string, AiShortClip[]>>({});
  const [dataLoading, setDataLoading] = useState(false);

  // Listen to auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setAccount(null);
        setChannels([]);
        setProjects([]);
        setExportsList([]);
        setClipsByProject({});
      }
    });
    return unsub;
  }, []);

  // Ensure UserAccount profile doc exists and load live channels / exports / projects
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    let cancelled = false;
    setDataLoading(true);

    async function ensureUserDoc() {
      const userPath = `users/${uid}`;
      try {
        const userRef = doc(db, 'users', uid);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const initialAccount: UserAccount = {
            uid,
            email: (user?.email || '').slice(0, 200),
            displayName: (user?.displayName || 'Creator').slice(0, 120),
            studioName: 'V-Enhance Studio',
            defaultExportResolution: '1080p',
            defaultExportFormat: 'webm',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, initialAccount);
          if (!cancelled) setAccount(initialAccount);
        } else if (!cancelled) {
          setAccount(snap.data() as UserAccount);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, userPath);
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    }

    ensureUserDoc();

    const channelsPath = `users/${uid}/channels`;
    const channelsQuery = query(
      collection(db, 'users', uid, 'channels'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubChannels = onSnapshot(
      channelsQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as ConnectedChannel)
          .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
        setChannels(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, channelsPath)
    );

    const projectsPath = `users/${uid}/projects`;
    const projectsQuery = query(
      collection(db, 'users', uid, 'projects'),
      where('ownerId', '==', uid),
      limit(20)
    );
    const unsubProjects = onSnapshot(
      projectsQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as VideoProject)
          .sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt));
        setProjects(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, projectsPath)
    );

    const exportsPath = `users/${uid}/exports`;
    const exportsQuery = query(
      collection(db, 'users', uid, 'exports'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubExports = onSnapshot(
      exportsQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as ExportRecord)
          .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
        setExportsList(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, exportsPath)
    );

    return () => {
      cancelled = true;
      unsubChannels();
      unsubProjects();
      unsubExports();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
    }
  }, []);

  const switchGoogleAccount = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleSwitchProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Switching Google account failed.';
      setAuthError(msg);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const updateAccountSettings = useCallback(
    async (updates: {
      displayName: string;
      studioName: string;
      defaultExportResolution: ExportResolution;
      defaultExportFormat: 'webm' | 'mp4-ready';
    }) => {
      if (!user) return;
      const uid = user.uid;
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          displayName: updates.displayName.trim().slice(0, 120) || 'Creator',
          studioName: updates.studioName.trim().slice(0, 120),
          defaultExportResolution: updates.defaultExportResolution,
          defaultExportFormat: updates.defaultExportFormat,
          updatedAt: serverTimestamp(),
        });
        setAccount((prev) => (prev ? { ...prev, ...updates } : prev));
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const addConnectedChannel = useCallback(
    async (input: ChannelInput) => {
      if (!user) return;
      const uid = user.uid;
      const channelId = createId('ch');
      const path = `users/${uid}/channels/${channelId}`;

      try {
        const batch = writeBatch(db);
        if (input.isDefault) {
          for (const ch of channels) {
            if (ch.isDefault) {
              batch.update(doc(db, 'users', uid, 'channels', ch.id), {
                isDefault: false,
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
        const docRef = doc(db, 'users', uid, 'channels', channelId);
        batch.set(docRef, {
          id: channelId,
          ownerId: uid,
          platform: input.platform,
          channelName: input.channelName.trim().slice(0, 100),
          accountHandle: input.accountHandle.trim().slice(0, 100),
          accountEmail: input.accountEmail.trim().slice(0, 160),
          channelUrl: input.channelUrl.trim().slice(0, 300),
          credentialLabel: input.credentialLabel.trim().slice(0, 120),
          defaultVisibility: input.defaultVisibility,
          defaultHashtags: input.defaultHashtags.trim().slice(0, 200),
          isDefault: input.isDefault || channels.length === 0,
          status: 'connected',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, channels]
  );

  const updateConnectedChannel = useCallback(
    async (channelId: string, input: ChannelInput & { status: 'connected' | 'paused' }) => {
      if (!user) return;
      const uid = user.uid;
      const path = `users/${uid}/channels/${channelId}`;
      try {
        const batch = writeBatch(db);
        if (input.isDefault) {
          for (const ch of channels) {
            if (ch.id !== channelId && ch.isDefault) {
              batch.update(doc(db, 'users', uid, 'channels', ch.id), {
                isDefault: false,
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
        batch.update(doc(db, 'users', uid, 'channels', channelId), {
          platform: input.platform,
          channelName: input.channelName.trim().slice(0, 100),
          accountHandle: input.accountHandle.trim().slice(0, 100),
          accountEmail: input.accountEmail.trim().slice(0, 160),
          channelUrl: input.channelUrl.trim().slice(0, 300),
          credentialLabel: input.credentialLabel.trim().slice(0, 120),
          defaultVisibility: input.defaultVisibility,
          defaultHashtags: input.defaultHashtags.trim().slice(0, 200),
          isDefault: input.isDefault,
          status: input.status,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, channels]
  );

  const setDefaultChannel = useCallback(
    async (channelId: string) => {
      if (!user) return;
      const uid = user.uid;
      const path = `users/${uid}/channels/${channelId}`;
      try {
        const batch = writeBatch(db);
        for (const ch of channels) {
          if (ch.id === channelId && !ch.isDefault) {
            batch.update(doc(db, 'users', uid, 'channels', ch.id), {
              isDefault: true,
              updatedAt: serverTimestamp(),
            });
          } else if (ch.id !== channelId && ch.isDefault) {
            batch.update(doc(db, 'users', uid, 'channels', ch.id), {
              isDefault: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, channels]
  );

  const toggleChannelStatus = useCallback(
    async (channelId: string, nextStatus: 'connected' | 'paused') => {
      if (!user) return;
      const uid = user.uid;
      const path = `users/${uid}/channels/${channelId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'channels', channelId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const removeConnectedChannel = useCallback(
    async (channelId: string) => {
      if (!user) return;
      const uid = user.uid;
      const path = `users/${uid}/channels/${channelId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'channels', channelId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const saveProject = useCallback(
    async (
      existingProjectId: string | null,
      title: string,
      fileName: string,
      durationSec: number,
      adjustments: VideoAdjustments,
      aiSummary: string
    ): Promise<string | null> => {
      if (!user) return null;
      const uid = user.uid;
      const projectId = existingProjectId || createId('proj');
      const path = `users/${uid}/projects/${projectId}`;

      try {
        if (existingProjectId) {
          await updateDoc(doc(db, 'users', uid, 'projects', projectId), {
            title: title.trim().slice(0, 140) || 'Untitled Edit',
            aspectRatio: adjustments.aspectRatio,
            trimStart: adjustments.trimStart,
            trimEnd: adjustments.trimEnd,
            playbackRate: adjustments.playbackRate,
            brightness: adjustments.brightness,
            contrast: adjustments.contrast,
            saturation: adjustments.saturation,
            warmth: adjustments.warmth,
            sharpness: adjustments.sharpness,
            vignette: adjustments.vignette,
            volume: adjustments.volume,
            captionText: adjustments.captionText.slice(0, 240),
            aiSummary: aiSummary.slice(0, 600),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'projects', projectId), {
            id: projectId,
            ownerId: uid,
            title: title.trim().slice(0, 140) || 'Untitled Edit',
            fileName: fileName.slice(0, 180) || 'video.mp4',
            durationSec: Number(durationSec) || 0,
            aspectRatio: adjustments.aspectRatio,
            trimStart: adjustments.trimStart,
            trimEnd: adjustments.trimEnd,
            playbackRate: adjustments.playbackRate,
            brightness: adjustments.brightness,
            contrast: adjustments.contrast,
            saturation: adjustments.saturation,
            warmth: adjustments.warmth,
            sharpness: adjustments.sharpness,
            vignette: adjustments.vignette,
            volume: adjustments.volume,
            captionText: adjustments.captionText.slice(0, 240),
            aiSummary: aiSummary.slice(0, 600),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return projectId;
      } catch (err) {
        handleFirestoreError(err, existingProjectId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [user]
  );

  const loadProjectClips = useCallback(
    async (projectId: string): Promise<AiShortClip[]> => {
      if (!user) return [];
      const uid = user.uid;
      const path = `users/${uid}/projects/${projectId}/clips`;
      try {
        const snap = await getDocs(
          query(
            collection(db, 'users', uid, 'projects', projectId, 'clips'),
            where('ownerId', '==', uid),
            limit(20)
          )
        );
        const list = snap.docs
          .map((d) => d.data() as AiShortClip)
          .sort((a, b) => a.startTime - b.startTime);
        setClipsByProject((prev) => ({ ...prev, [projectId]: list }));
        return list;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    },
    [user]
  );

  const saveAiClips = useCallback(
    async (
      projectId: string,
      newClips: Array<Omit<AiShortClip, 'id' | 'ownerId' | 'projectId' | 'createdAt'>>
    ): Promise<AiShortClip[]> => {
      if (!user) return [];
      const uid = user.uid;
      const path = `users/${uid}/projects/${projectId}/clips`;
      try {
        const batch = writeBatch(db);
        const saved: AiShortClip[] = [];
        for (const c of newClips) {
          const clipId = createId('clip');
          const clipDoc: AiShortClip = {
            id: clipId,
            ownerId: uid,
            projectId,
            title: c.title.slice(0, 140),
            hookText: c.hookText.slice(0, 200),
            startTime: c.startTime,
            endTime: c.endTime,
            aspectRatio: c.aspectRatio,
            suggestedPlatform: c.suggestedPlatform.slice(0, 40),
            viralityReason: c.viralityReason.slice(0, 400),
            hashtags: c.hashtags.slice(0, 200),
            createdAt: serverTimestamp(),
          };
          batch.set(doc(db, 'users', uid, 'projects', projectId, 'clips', clipId), clipDoc);
          saved.push(clipDoc);
        }
        await batch.commit();
        setClipsByProject((prev) => ({
          ...prev,
          [projectId]: [...saved, ...(prev[projectId] || [])],
        }));
        return saved;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const createExportRecord = useCallback(
    async (input: {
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
    }): Promise<string | null> => {
      if (!user) return null;
      const uid = user.uid;
      const exportId = createId('exp');
      const path = `users/${uid}/exports/${exportId}`;
      try {
        await setDoc(doc(db, 'users', uid, 'exports', exportId), {
          id: exportId,
          ownerId: uid,
          projectId: input.projectId,
          channelId: input.channel.id,
          channelName: input.channel.channelName.slice(0, 100),
          accountHandle: input.channel.accountHandle.slice(0, 100),
          platform: input.channel.platform.slice(0, 40),
          exportTitle: input.exportTitle.trim().slice(0, 140) || 'Untitled Export',
          caption: input.caption.trim().slice(0, 500),
          visibility: input.visibility,
          resolution: input.resolution,
          aspectRatio: input.aspectRatio,
          clipTitle: input.clipTitle.slice(0, 140),
          durationSec: Number(input.durationSec.toFixed(2)),
          status: input.status,
          createdAt: serverTimestamp(),
        });
        return exportId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user]
  );

  const deleteExportRecord = useCallback(
    async (exportId: string) => {
      if (!user) return;
      const uid = user.uid;
      const path = `users/${uid}/exports/${exportId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'exports', exportId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  return {
    user,
    authReady,
    authError,
    dataLoading,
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
  };
}
