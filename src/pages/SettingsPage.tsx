import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Shield,
  Bell,
  KeyRound,
  Moon,
  Sun,
  UserX,
  Wrench,
  LogOut,
  Loader2,
  Check,
  Lock,
  Globe,
  Sparkles,
  BadgeCheck,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useSocial } from '../context/SocialContext';
import { useToast } from '../context/ToastContext';
import {
  EXPLORE_CATEGORIES,
  type NotificationSettings,
  type PrivacySettings,
} from '../types/vibook';
import { Avatar } from '../components/Avatar';
import { SetupGuideModal } from '../components/SetupGuideModal';
import { VerifiedBadge } from '../components/VerifiedBadge';

export function SettingsPage() {
  const { currentUser, privateProfile, isDemoMode, sendPasswordReset, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const {
    blocks,
    unblockUser,
    updateUserSettings,
    toggleAccountPrivacy,
    updateInterests,
    resetRecommendationHistory,
  } = useSocial();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [privacy, setPrivacy] = useState<PrivacySettings>({
    profileVisibility: 'public',
    messagePrivacy: 'everyone',
    showOnlineStatus: true,
  });
  const [notifs, setNotifs] = useState<NotificationSettings>({
    friendRequests: true,
    likes: true,
    comments: true,
    messages: true,
    follows: true,
    followRequests: true,
  });
  const [saving, setSaving] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [interestsBusy, setInterestsBusy] = useState(false);
  const [selectedInterests, setSelectedInterests] = useState<string[]>(currentUser?.interests || []);
  const [setupOpen, setSetupOpen] = useState(false);

  useEffect(() => {
    setSelectedInterests(currentUser?.interests || []);
  }, [currentUser?.interests]);

  useEffect(() => {
    if (privateProfile) {
      setPrivacy(privateProfile.privacy);
      setNotifs({
        friendRequests: privateProfile.notifications.friendRequests,
        likes: privateProfile.notifications.likes,
        comments: privateProfile.notifications.comments,
        messages: privateProfile.notifications.messages,
        follows: privateProfile.notifications.follows ?? true,
        followRequests: privateProfile.notifications.followRequests ?? true,
      });
    }
  }, [privateProfile]);

  if (!currentUser) return null;

  const isPrivateAccount = Boolean(currentUser.isPrivate);

  const handleTogglePrivate = async (nextPrivate: boolean) => {
    if (nextPrivate === isPrivateAccount) return;
    setPrivacyBusy(true);
    try {
      await toggleAccountPrivacy(nextPrivate);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to update account privacy.');
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateUserSettings(privacy, notifs);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    if (isDemoMode) {
      showToast('info', 'Password reset emails are sent in Live Firebase mode.');
      return;
    }
    if (!privateProfile?.email) return;
    try {
      await sendPasswordReset(privateProfile.email);
      showToast('success', `Password reset link sent to ${privateProfile.email}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not send reset email.');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Settings
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Account privacy, follow approvals, notifications, and security.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Save Settings
        </button>
      </div>

      {/* Account Overview */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar src={currentUser.avatarUrl} name={currentUser.name} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-display font-bold text-slate-900 dark:text-white truncate">
                  {currentUser.name}
                </h2>
                <VerifiedBadge verified={currentUser.isVerified} size="md" />
              </div>
              <p className="text-xs text-slate-500 truncate">
                @{currentUser.username} · {privateProfile?.email || 'Demo Session'} ·{' '}
                {isPrivateAccount ? 'Private account' : 'Public account'}
              </p>
            </div>
          </div>

          <Link
            to="/creator?tab=verification"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-950/50 transition-colors"
          >
            <BadgeCheck className="h-4 w-4" />
            {currentUser.isVerified ? 'Verified & Creator Studio' : 'Apply for Blue Badge'}
          </Link>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-blue-600" />
              Password & Account Recovery
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Send a password reset email to your verified address.
            </p>
          </div>
          <button
            type="button"
            onClick={handlePasswordReset}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Send Reset Email
          </button>
        </div>
      </section>

      {/* Account Privacy (Public vs Private) */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-violet-600" />
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              Account Privacy
            </h2>
          </div>
          {privacyBusy && (
            <span className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Updating...
            </span>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={privacyBusy}
            onClick={() => handleTogglePrivate(false)}
            className={`flex items-start gap-3 p-4 rounded-xl border text-left transition-colors ${
              !isPrivateAccount
                ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
            }`}
          >
            <Globe className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Public Account
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                Anyone on VIBOOK can follow you immediately and view your public posts and stories.
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={privacyBusy}
            onClick={() => handleTogglePrivate(true)}
            className={`flex items-start gap-3 p-4 rounded-xl border text-left transition-colors ${
              isPrivateAccount
                ? 'border-violet-600 bg-violet-50/70 dark:bg-violet-950/30'
                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
            }`}
          >
            <Lock className="h-5 w-5 text-violet-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Private Account
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                New followers require your approval. Only approved followers can view your posts, photos, videos, and stories.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Appearance */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-3">
          Appearance
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-semibold transition-colors ${
              theme === 'light'
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sun className="h-4 w-4" />
            Light Mode
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`flex items-center justify-center gap-2 py-3 rounded-xl border text-sm font-semibold transition-colors ${
              theme === 'dark'
                ? 'border-blue-500 bg-blue-950/40 text-blue-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Moon className="h-4 w-4" />
            Dark Mode
          </button>
        </div>
      </section>

      {/* AI Discovery & Interests */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-600" />
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                AI Discovery & Topic Interests
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Personalize VIBOOK Explore recommendations and reset your hidden recommendation list.
            </p>
          </div>
          <button
            type="button"
            onClick={() => resetRecommendationHistory()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset History
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {EXPLORE_CATEGORIES.filter((c) => c !== 'All').map((cat) => {
            const active = selectedInterests.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() =>
                  setSelectedInterests((prev) =>
                    prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
                  )
                }
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={interestsBusy}
            onClick={async () => {
              setInterestsBusy(true);
              try {
                await updateInterests(selectedInterests);
              } finally {
                setInterestsBusy(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-50"
          >
            {interestsBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            Save Interests
          </button>
        </div>
      </section>

      {/* Privacy Controls */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-violet-600" />
          <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Privacy Controls
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Profile visibility</p>
            <p className="text-xs text-slate-500">Choose who can view your full profile details</p>
          </div>
          <select
            value={privacy.profileVisibility}
            onChange={(e) =>
              setPrivacy((p) => ({
                ...p,
                profileVisibility: e.target.value as 'public' | 'friends',
              }))
            }
            className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 text-xs font-semibold"
          >
            <option value="public">Public</option>
            <option value="friends">Friends Only</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Direct messages</p>
            <p className="text-xs text-slate-500">Control who can initiate 1-to-1 chats with you</p>
          </div>
          <select
            value={privacy.messagePrivacy}
            onChange={(e) =>
              setPrivacy((p) => ({
                ...p,
                messagePrivacy: e.target.value as 'everyone' | 'friends',
              }))
            }
            className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 text-xs font-semibold"
          >
            <option value="everyone">Everyone</option>
            <option value="friends">Friends Only</option>
          </select>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Active status</p>
            <p className="text-xs text-slate-500">Show when you are active in VIBOOK Messenger</p>
          </div>
          <input
            type="checkbox"
            checked={privacy.showOnlineStatus}
            onChange={(e) =>
              setPrivacy((p) => ({ ...p, showOnlineStatus: e.target.checked }))
            }
            className="h-5 w-5 accent-blue-600 rounded"
          />
        </label>
      </section>

      {/* Notification Preferences */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-blue-600" />
          <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Notifications
          </h2>
        </div>

        {(
          [
            { key: 'follows', label: 'New followers' },
            { key: 'followRequests', label: 'Follow requests & approvals' },
            { key: 'friendRequests', label: 'Friend requests and acceptances' },
            { key: 'likes', label: 'Likes on your posts' },
            { key: 'comments', label: 'Comments on your posts' },
            { key: 'messages', label: 'New direct messages' },
          ] as const
        ).map((item) => (
          <label key={item.key} className="flex items-center justify-between gap-4 cursor-pointer py-1">
            <span className="text-sm text-slate-700 dark:text-slate-300">{item.label}</span>
            <input
              type="checkbox"
              checked={Boolean(notifs[item.key])}
              onChange={(e) =>
                setNotifs((n) => ({ ...n, [item.key]: e.target.checked }))
              }
              className="h-5 w-5 accent-blue-600 rounded"
            />
          </label>
        ))}
      </section>

      {/* Blocked Users */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex items-center gap-2 mb-3">
          <UserX className="h-4 w-4 text-rose-600" />
          <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Blocked Accounts ({blocks.length})
          </h2>
        </div>

        {blocks.length === 0 ? (
          <p className="text-xs text-slate-500">You have not blocked anyone.</p>
        ) : (
          <div className="space-y-2.5">
            {blocks.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 dark:border-slate-800"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={b.blockedAvatar} name={b.blockedName} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {b.blockedName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">@{b.blockedUsername}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => unblockUser(b.blockedUid)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Setup Guide & Logout */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={() => setSetupOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Wrench className="h-4 w-4 text-blue-600" />
          Firebase Setup & Deployment Guide
        </button>

        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/');
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
        >
          <LogOut className="h-4 w-4" />
          {isDemoMode ? 'Exit Demo Mode' : 'Log Out'}
        </button>
      </div>

      <SetupGuideModal open={setupOpen} onClose={() => setSetupOpen(false)} />
    </div>
  );
}
