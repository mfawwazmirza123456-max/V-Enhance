import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Edit3,
  ExternalLink,
  KeyRound,
  LogOut,
  PauseCircle,
  PlayCircle,
  Plus,
  Star,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  ConnectedChannel,
  ExportResolution,
  SOCIAL_PLATFORMS,
  SocialPlatform,
  UserAccount,
  VisibilityOption,
} from '../types';
import { ChannelInput } from '../hooks/useStudioData';

interface AccountSettingsViewProps {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  account: UserAccount | null;
  channels: ConnectedChannel[];
  onSignIn: () => void;
  onSwitchAccount: () => void;
  onSignOut: () => void;
  onSaveAccount: (updates: {
    displayName: string;
    studioName: string;
    defaultExportResolution: ExportResolution;
    defaultExportFormat: 'webm' | 'mp4-ready';
  }) => Promise<void>;
  onAddChannel: (input: ChannelInput) => Promise<void>;
  onUpdateChannel: (
    channelId: string,
    input: ChannelInput & { status: 'connected' | 'paused' }
  ) => Promise<void>;
  onSetDefaultChannel: (channelId: string) => Promise<void>;
  onToggleChannelStatus: (channelId: string, nextStatus: 'connected' | 'paused') => Promise<void>;
  onDeleteChannel: (channelId: string) => Promise<void>;
}

const EMPTY_CHANNEL_FORM: ChannelInput = {
  platform: 'YouTube',
  channelName: '',
  accountHandle: '',
  accountEmail: '',
  channelUrl: '',
  credentialLabel: '',
  defaultVisibility: 'Public',
  defaultHashtags: '',
  isDefault: false,
};

function maskCredentialInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('••••')) return trimmed.slice(0, 120);
  if (trimmed.length <= 4) return '••••';
  return `•••• ${trimmed.slice(-4)}`;
}

export const AccountSettingsView: React.FC<AccountSettingsViewProps> = ({
  user,
  authReady,
  authError,
  account,
  channels,
  onSignIn,
  onSwitchAccount,
  onSignOut,
  onSaveAccount,
  onAddChannel,
  onUpdateChannel,
  onSetDefaultChannel,
  onToggleChannelStatus,
  onDeleteChannel,
}) => {
  // Profile state
  const [displayName, setDisplayName] = useState('');
  const [studioName, setStudioName] = useState('');
  const [defaultResolution, setDefaultResolution] = useState<ExportResolution>('1080p');
  const [defaultFormat, setDefaultFormat] = useState<'webm' | 'mp4-ready'>('webm');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  // Channel form state
  const [showChannelForm, setShowChannelForm] = useState(false);
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<'connected' | 'paused'>('connected');
  const [channelForm, setChannelForm] = useState<ChannelInput>(EMPTY_CHANNEL_FORM);
  const [rawCredential, setRawCredential] = useState('');
  const [channelError, setChannelError] = useState<string | null>(null);
  const [savingChannel, setSavingChannel] = useState(false);
  const [channelFilter, setChannelFilter] = useState<string>('all');

  useEffect(() => {
    if (account) {
      setDisplayName(account.displayName || user?.displayName || '');
      setStudioName(account.studioName || 'V-Enhance Studio');
      setDefaultResolution(account.defaultExportResolution || '1080p');
      setDefaultFormat(account.defaultExportFormat || 'webm');
    }
  }, [account, user]);

  if (!authReady) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-12">
        <div className="h-40 bg-[#121721] border border-slate-800 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-16 text-center space-y-5">
        <div className="mx-auto w-12 h-12 rounded-lg bg-[#121721] border border-slate-800 flex items-center justify-center text-blue-400">
          <UserCheck className="w-5 h-5" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-white">Account Settings & Channel Hub</h1>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Sign in with your Google account to configure your creator profile, link social media channels, and manage all export destinations in one place.
          </p>
        </div>
        {authError && (
          <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2 max-w-md mx-auto">
            {authError}
          </p>
        )}
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
        >
          Continue with Google Account
        </button>
      </div>
    );
  }

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSaved(false);
    try {
      await onSaveAccount({
        displayName,
        studioName,
        defaultExportResolution: defaultResolution,
        defaultExportFormat: defaultFormat,
      });
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2500);
    } finally {
      setSavingProfile(false);
    }
  };

  const openAddChannel = () => {
    setEditingChannelId(null);
    setEditingStatus('connected');
    setChannelForm({
      ...EMPTY_CHANNEL_FORM,
      accountEmail: user.email || '',
      isDefault: channels.length === 0,
    });
    setRawCredential('');
    setChannelError(null);
    setShowChannelForm(true);
  };

  const openEditChannel = (ch: ConnectedChannel) => {
    setEditingChannelId(ch.id);
    setEditingStatus(ch.status);
    setChannelForm({
      platform: ch.platform,
      channelName: ch.channelName,
      accountHandle: ch.accountHandle,
      accountEmail: ch.accountEmail,
      channelUrl: ch.channelUrl,
      credentialLabel: ch.credentialLabel,
      defaultVisibility: ch.defaultVisibility,
      defaultHashtags: ch.defaultHashtags,
      isDefault: ch.isDefault,
    });
    setRawCredential(ch.credentialLabel);
    setChannelError(null);
    setShowChannelForm(true);
  };

  const handleChannelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChannelError(null);
    if (!channelForm.channelName.trim() || !channelForm.accountHandle.trim()) {
      setChannelError('Please enter both the Channel Name and Account Handle / Username.');
      return;
    }

    setSavingChannel(true);
    try {
      const payload: ChannelInput = {
        ...channelForm,
        credentialLabel: maskCredentialInput(rawCredential || channelForm.credentialLabel),
      };
      if (editingChannelId) {
        await onUpdateChannel(editingChannelId, { ...payload, status: editingStatus });
      } else {
        await onAddChannel(payload);
      }
      setShowChannelForm(false);
      setEditingChannelId(null);
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : 'Failed to save channel.');
    } finally {
      setSavingChannel(false);
    }
  };

  const filteredChannels =
    channelFilter === 'all'
      ? channels
      : channels.filter((c) => c.platform === channelFilter);

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Account Settings
          </h1>
          <p className="text-sm text-slate-400">
            Manage your creator account defaults and link all social media export channels in one place.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right hidden sm:block mr-1">
            <p className="text-xs font-medium text-white">{user.displayName || 'Creator'}</p>
            <p className="text-xs text-slate-400 font-mono">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onSwitchAccount}
            className="px-3.5 py-2 text-xs font-medium text-slate-300 bg-[#121721] hover:bg-[#19202D] border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Switch Account
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-300 bg-[#121721] hover:bg-[#19202D] border border-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Section 1: Creator Profile & Export Defaults */}
      <section className="bg-[#121721] border border-slate-800/90 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Creator Profile & Export Defaults
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Signed in with Google ({user.email}). These defaults apply whenever you export from the Studio.
          </p>
        </div>

        <form onSubmit={handleProfileSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300 block">Display Name</span>
            <input
              type="text"
              required
              maxLength={120}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300 block">Studio / Workspace Name</span>
            <input
              type="text"
              maxLength={120}
              value={studioName}
              onChange={(e) => setStudioName(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300 block">Default Resolution</span>
            <select
              value={defaultResolution}
              onChange={(e) => setDefaultResolution(e.target.value as ExportResolution)}
              className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
            >
              <option value="720p">720p HD</option>
              <option value="1080p">1080p Full HD</option>
              <option value="4K">4K Ultra HD</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300 block">Default Container</span>
            <select
              value={defaultFormat}
              onChange={(e) => setDefaultFormat(e.target.value as 'webm' | 'mp4-ready')}
              className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
            >
              <option value="webm">WebM VP9 (Browser Native)</option>
              <option value="mp4-ready">Social-Ready Package</option>
            </select>
          </label>

          <div className="md:col-span-2 lg:col-span-4 flex items-center justify-end gap-3 pt-1">
            {profileSaved && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <Check className="w-3.5 h-3.5" />
                Account preferences saved
              </span>
            )}
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Account Settings'}
            </button>
          </div>
        </form>
      </section>

      {/* Section 2: Connected Social Media Channels Hub */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Connected Social Media Channels
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Enter your channel details and account credentials below. Every linked channel appears as an export target across Studio and AI Clips.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              aria-label="Filter connected channels by platform"
              className="bg-[#121721] border border-slate-800 text-xs text-slate-200 rounded-lg px-3 py-2 outline-none focus:border-blue-500"
            >
              <option value="all">All Platforms ({channels.length})</option>
              {SOCIAL_PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={openAddChannel}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Link Channel
            </button>
          </div>
        </div>

        {/* Add / Edit Channel Panel */}
        {showChannelForm && (
          <form
            onSubmit={handleChannelSubmit}
            className="bg-[#121721] border border-blue-500/40 rounded-xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-sm font-semibold text-white">
                {editingChannelId ? 'Edit Linked Channel' : 'Link a Social Media Channel'}
              </h3>
              <button
                type="button"
                onClick={() => setShowChannelForm(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>

            {channelError && (
              <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                {channelError}
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300 block">Social Platform</span>
                <select
                  value={channelForm.platform}
                  onChange={(e) =>
                    setChannelForm((f) => ({ ...f, platform: e.target.value as SocialPlatform }))
                  }
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                >
                  {SOCIAL_PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300 block">Channel Name *</span>
                <input
                  type="text"
                  required
                  maxLength={100}
                  placeholder="e.g., V-Enhance Daily Shorts"
                  value={channelForm.channelName}
                  onChange={(e) =>
                    setChannelForm((f) => ({ ...f, channelName: e.target.value }))
                  }
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-500"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300 block">Account Handle / ID *</span>
                <input
                  type="text"
                  required
                  maxLength={100}
                  placeholder="e.g., @venhancestudio"
                  value={channelForm.accountHandle}
                  onChange={(e) =>
                    setChannelForm((f) => ({ ...f, accountHandle: e.target.value }))
                  }
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-500"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300 block">Account Email / Login</span>
                <input
                  type="email"
                  maxLength={160}
                  placeholder="account@example.com"
                  value={channelForm.accountEmail}
                  onChange={(e) =>
                    setChannelForm((f) => ({ ...f, accountEmail: e.target.value }))
                  }
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-500"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300 block">
                  Account Credential / Channel Key
                </span>
                <div className="relative">
                  <KeyRound className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    maxLength={120}
                    placeholder="Channel token or account credential (stored masked)"
                    value={rawCredential}
                    onChange={(e) => setRawCredential(e.target.value)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-500"
                  />
                </div>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300 block">Channel URL</span>
                <input
                  type="url"
                  maxLength={300}
                  placeholder="https://youtube.com/@..."
                  value={channelForm.channelUrl}
                  onChange={(e) =>
                    setChannelForm((f) => ({ ...f, channelUrl: e.target.value }))
                  }
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-500"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-300 block">Default Visibility</span>
                <select
                  value={channelForm.defaultVisibility}
                  onChange={(e) =>
                    setChannelForm((f) => ({
                      ...f,
                      defaultVisibility: e.target.value as VisibilityOption,
                    }))
                  }
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-blue-500"
                >
                  <option value="Public">Public</option>
                  <option value="Unlisted">Unlisted</option>
                  <option value="Draft">Draft</option>
                </select>
              </label>

              <label className="space-y-1.5 md:col-span-2">
                <span className="text-xs font-medium text-slate-300 block">Default Hashtags / Signature</span>
                <input
                  type="text"
                  maxLength={200}
                  placeholder="#creator #video #shorts"
                  value={channelForm.defaultHashtags}
                  onChange={(e) =>
                    setChannelForm((f) => ({ ...f, defaultHashtags: e.target.value }))
                  }
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono placeholder:text-slate-500 outline-none focus:border-blue-500"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-800">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={channelForm.isDefault}
                  onChange={(e) =>
                    setChannelForm((f) => ({ ...f, isDefault: e.target.checked }))
                  }
                  className="rounded border-slate-700 bg-[#0B0E14] text-blue-600 focus:ring-blue-500"
                />
                Set as default export destination
              </label>

              <button
                type="submit"
                disabled={savingChannel}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingChannel
                  ? 'Saving Channel...'
                  : editingChannelId
                  ? 'Update Channel'
                  : 'Save & Connect Channel'}
              </button>
            </div>
          </form>
        )}

        {/* Channels Table */}
        {filteredChannels.length === 0 ? (
          <div className="bg-[#121721] border border-slate-800/90 rounded-xl py-14 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-white">No connected social media channels yet</p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Add your YouTube, TikTok, Instagram Reels, X, or LinkedIn channel details so you can export enhanced videos and AI clips directly to them.
            </p>
            <button
              type="button"
              onClick={openAddChannel}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Link First Channel
            </button>
          </div>
        ) : (
          <div className="bg-[#121721] border border-slate-800/90 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400">
                  <th className="py-3 px-4">Channel & Platform</th>
                  <th className="py-3 px-4">Account & Credentials</th>
                  <th className="py-3 px-4">Visibility</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {filteredChannels.map((ch) => (
                  <tr key={ch.id} className="hover:bg-[#161C28] transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{ch.channelName}</span>
                        {ch.isDefault && (
                          <span className="text-[11px] text-amber-400 font-medium">· Default</span>
                        )}
                      </div>
                      <div className="text-slate-400 mt-0.5 flex items-center gap-1.5">
                        <span>{ch.platform}</span>
                        {ch.channelUrl && (
                          <>
                            <span aria-hidden="true">·</span>
                            <a
                              href={ch.channelUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
                            >
                              Link
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-mono text-slate-200">{ch.accountHandle}</div>
                      <div className="text-slate-400 mt-0.5 font-mono">
                        {ch.accountEmail || 'No email'}
                        {ch.credentialLabel ? ` · Key ${ch.credentialLabel}` : ''}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-slate-300">{ch.defaultVisibility}</td>

                    <td className="py-3.5 px-4">
                      {ch.status === 'connected' ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                          <Check className="w-3.5 h-3.5" />
                          Connected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-amber-400 font-medium">
                          <PauseCircle className="w-3.5 h-3.5" />
                          Paused
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {!ch.isDefault && (
                          <button
                            type="button"
                            onClick={() => onSetDefaultChannel(ch.id)}
                            title="Set as default export channel"
                            className="p-1.5 text-slate-400 hover:text-amber-400 rounded hover:bg-slate-800 cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditChannel(ch)}
                          title="Edit channel"
                          className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onToggleChannelStatus(
                              ch.id,
                              ch.status === 'connected' ? 'paused' : 'connected'
                            )
                          }
                          title={ch.status === 'connected' ? 'Pause channel' : 'Resume channel'}
                          className="p-1.5 text-slate-400 hover:text-blue-400 rounded hover:bg-slate-800 cursor-pointer"
                        >
                          {ch.status === 'connected' ? (
                            <PauseCircle className="w-3.5 h-3.5" />
                          ) : (
                            <PlayCircle className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteChannel(ch.id)}
                          title="Remove channel"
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
      </section>
    </div>
  );
};
