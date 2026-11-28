import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  UserPlus,
  UserCheck,
  Clock,
  UserMinus,
  Loader2,
  Users,
  Lock,
} from 'lucide-react';
import type { Follow, UserPublic } from '../types/vibook';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { Avatar } from './Avatar';
import { ConfirmDialog } from './ConfirmDialog';

interface FollowListPanelProps {
  mode: 'followers' | 'following';
  items: Follow[];
  isOwnProfile: boolean;
  loading?: boolean;
  onRefresh?: () => void;
}

const PAGE_SIZE = 12;

export function FollowListPanel({
  mode,
  items,
  isOwnProfile,
  loading = false,
  onRefresh,
}: FollowListPanelProps) {
  const { currentUser } = useAuth();
  const {
    users,
    followingUidSet,
    followRequests,
    blockedUidSet,
    followUser,
    unfollowUser,
    removeFollower,
    cancelFollowRequest,
  } = useSocial();

  const [searchText, setSearchText] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmUnfollowTarget, setConfirmUnfollowTarget] = useState<{
    uid: string;
    name: string;
    username: string;
  } | null>(null);
  const [confirmRemoveTarget, setConfirmRemoveTarget] = useState<{
    uid: string;
    name: string;
    username: string;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const normalizedQuery = searchText.trim().toLowerCase().replace(/^@/, '');

  const entries = useMemo(() => {
    const mapped = items
      .map((edge) => {
        const uid = mode === 'followers' ? edge.followerId : edge.followingId;
        const knownUser = users.find((u) => u.uid === uid);
        return {
          uid,
          name: knownUser?.name || (mode === 'followers' ? edge.followerName : edge.followingName),
          username:
            knownUser?.username ||
            (mode === 'followers' ? edge.followerUsername : edge.followingUsername),
          avatarUrl:
            knownUser?.avatarUrl ??
            (mode === 'followers' ? edge.followerAvatar : edge.followingAvatar),
          isPrivate: Boolean(knownUser?.isPrivate ?? (mode === 'following' ? edge.followingIsPrivate : false)),
          userObj: knownUser,
        };
      })
      .filter((entry) => !blockedUidSet.has(entry.uid));

    if (!normalizedQuery) return mapped;
    return mapped.filter(
      (entry) =>
        entry.name.toLowerCase().includes(normalizedQuery) ||
        entry.username.toLowerCase().includes(normalizedQuery)
    );
  }, [items, mode, users, blockedUidSet, normalizedQuery]);

  const paginatedEntries = entries.slice(0, visibleCount);
  const hasMore = visibleCount < entries.length;

  const outgoingPendingMap = useMemo(() => {
    const map = new Map<string, (typeof followRequests)[number]>();
    followRequests.forEach((r) => {
      if (r.fromUid === currentUser?.uid && r.status === 'pending') {
        map.set(r.toUid, r);
      }
    });
    return map;
  }, [followRequests, currentUser?.uid]);

  const buildFallbackUser = (entry: (typeof entries)[number]): UserPublic =>
    entry.userObj || {
      uid: entry.uid,
      name: entry.name,
      nameLower: entry.name.toLowerCase(),
      username: entry.username,
      usernameLower: entry.username.toLowerCase(),
      bio: '',
      avatarUrl: entry.avatarUrl,
      coverUrl: '',
      role: 'user',
      status: 'active',
      isPrivate: entry.isPrivate,
      friendsCount: 0,
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

  const handleFollowAction = async (entry: (typeof entries)[number]) => {
    setBusyUid(entry.uid);
    try {
      await followUser(buildFallbackUser(entry));
      onRefresh?.();
    } finally {
      setBusyUid(null);
    }
  };

  const handleCancelRequest = async (uid: string) => {
    const req = outgoingPendingMap.get(uid);
    if (!req) return;
    setBusyUid(uid);
    try {
      await cancelFollowRequest(req);
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmUnfollow = async () => {
    if (!confirmUnfollowTarget) return;
    setConfirmBusy(true);
    try {
      await unfollowUser(confirmUnfollowTarget.uid);
      setConfirmUnfollowTarget(null);
      onRefresh?.();
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleConfirmRemoveFollower = async () => {
    if (!confirmRemoveTarget) return;
    setConfirmBusy(true);
    try {
      await removeFollower(confirmRemoveTarget.uid);
      setConfirmRemoveTarget(null);
      onRefresh?.();
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            {mode === 'followers' ? 'Followers' : 'Following'}{' '}
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              ({entries.length})
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {mode === 'followers'
              ? isOwnProfile
                ? 'People following your updates. Follow back or remove followers anytime.'
                : 'People following this account.'
              : isOwnProfile
              ? 'Accounts you follow across VIBOOK.'
              : 'Accounts followed by this profile.'}
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder={`Search ${mode}...`}
            aria-label={`Search ${mode}`}
            className="w-full h-10 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 pl-9 pr-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          <span>Loading {mode}...</span>
        </div>
      ) : entries.length === 0 ? (
        <div className="py-10 text-center space-y-1.5">
          <Users className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            {normalizedQuery
              ? `No ${mode} matching "${searchText}"`
              : mode === 'followers'
              ? 'No followers yet'
              : 'Not following anyone yet'}
          </p>
          <p className="text-xs text-slate-500">
            {normalizedQuery
              ? 'Try another name or @username.'
              : mode === 'followers'
              ? 'Share posts and connect with people to grow your audience.'
              : 'Explore Discover to find creators and friends to follow.'}
          </p>
        </div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 gap-3">
            {paginatedEntries.map((entry) => {
              const isSelf = currentUser?.uid === entry.uid;
              const isFollowing = followingUidSet.has(entry.uid);
              const pendingReq = outgoingPendingMap.get(entry.uid);
              const isBusy = busyUid === entry.uid;

              return (
                <div
                  key={entry.uid}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-slate-200 dark:hover:border-slate-700 transition-colors"
                >
                  <Link
                    to={`/profile/${entry.uid}`}
                    className="flex items-center gap-3 min-w-0 flex-1"
                  >
                    <Avatar src={entry.avatarUrl} name={entry.name} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {entry.name}
                        </p>
                        {entry.isPrivate && (
                          <Lock
                            className="h-3 w-3 text-slate-400 shrink-0"
                            aria-label="Private account"
                          />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">@{entry.username}</p>
                    </div>
                  </Link>

                  {!isSelf && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isFollowing ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setConfirmUnfollowTarget({
                              uid: entry.uid,
                              name: entry.name,
                              username: entry.username,
                            })
                          }
                          className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Following</span>
                        </button>
                      ) : pendingReq ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCancelRequest(entry.uid)}
                          className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                          <span>Requested</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleFollowAction(entry)}
                          className="min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <UserPlus className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {isOwnProfile && mode === 'followers' ? 'Follow Back' : 'Follow'}
                          </span>
                        </button>
                      )}

                      {isOwnProfile && mode === 'followers' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setConfirmRemoveTarget({
                              uid: entry.uid,
                              name: entry.name,
                              username: entry.username,
                            })
                          }
                          title={`Remove @${entry.username} from followers`}
                          aria-label={`Remove @${entry.username} from followers`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                        >
                          <UserMinus className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {hasMore && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="min-h-[40px] px-5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                Show more ({entries.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirmUnfollowTarget)}
        title={`Unfollow @${confirmUnfollowTarget?.username || ''}?`}
        description={
          confirmUnfollowTarget
            ? `You will stop seeing ${confirmUnfollowTarget.name}'s follower-only posts and updates. If their account is private, you will need to request approval again.`
            : ''
        }
        confirmLabel="Unfollow"
        loading={confirmBusy}
        onConfirm={handleConfirmUnfollow}
        onCancel={() => setConfirmUnfollowTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmRemoveTarget)}
        title={`Remove @${confirmRemoveTarget?.username || ''}?`}
        description={
          confirmRemoveTarget
            ? `${confirmRemoveTarget.name} will be removed from your followers list and will no longer see your private posts or stories.`
            : ''
        }
        confirmLabel="Remove Follower"
        loading={confirmBusy}
        onConfirm={handleConfirmRemoveFollower}
        onCancel={() => setConfirmRemoveTarget(null)}
      />
    </div>
  );
}
