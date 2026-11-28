import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  UserPlus,
  UserCheck,
  Check,
  MessageSquare,
  Clock,
  Lock,
  Compass,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { VerifiedBadge } from '../components/VerifiedBadge';

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [queryText, setQueryText] = useState(searchParams.get('q') || '');
  const [tab, setTab] = useState<'people' | 'posts'>('people');
  const [unfollowTarget, setUnfollowTarget] = useState<{
    uid: string;
    name: string;
    username: string;
  } | null>(null);
  const [unfollowBusy, setUnfollowBusy] = useState(false);

  const { currentUser } = useAuth();
  const {
    users,
    posts,
    friendUidSet,
    followingUidSet,
    followRequests,
    friendRequests,
    blockedUidSet,
    followUser,
    unfollowUser,
    cancelFollowRequest,
    sendFriendRequest,
    openOrCreateConversation,
  } = useSocial();
  const navigate = useNavigate();

  const normalized = queryText.trim().toLowerCase().replace(/^@/, '');

  const matchingUsers = useMemo(() => {
    return users.filter((u) => {
      if (u.uid === currentUser?.uid) return false;
      if (u.status !== 'active' || blockedUidSet.has(u.uid)) return false;
      if (!normalized) return true;
      return (
        u.nameLower.includes(normalized) ||
        u.usernameLower.includes(normalized) ||
        u.bio.toLowerCase().includes(normalized)
      );
    });
  }, [users, currentUser?.uid, blockedUidSet, normalized]);

  const matchingPosts = useMemo(() => {
    if (!normalized) return posts.slice(0, 10);
    return posts.filter(
      (p) =>
        p.text.toLowerCase().includes(normalized) ||
        p.authorName.toLowerCase().includes(normalized) ||
        p.authorUsername.toLowerCase().includes(normalized)
    );
  }, [posts, normalized]);

  const outgoingFriendUids = new Set(
    friendRequests
      .filter((r) => r.fromUid === currentUser?.uid && r.status === 'pending')
      .map((r) => r.toUid)
  );

  const outgoingFollowMap = new Map(
    followRequests
      .filter((r) => r.fromUid === currentUser?.uid && r.status === 'pending')
      .map((r) => [r.toUid, r])
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchParams(queryText.trim() ? { q: queryText.trim() } : {});
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Discover VIBOOK
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Search members by name or @username, follow creators, or explore posts.
          </p>
        </div>
        <Link
          to="/explore"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold shrink-0 w-fit"
        >
          <Compass className="h-4 w-4" />
          Open VIBOOK Explore
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="relative">
        <Search className="h-5 w-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Search by full name, @username, or topic..."
          className="w-full h-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 pl-12 pr-4 text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </form>

      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setTab('people')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            tab === 'people'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          People ({matchingUsers.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('posts')}
          className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            tab === 'posts'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Posts ({matchingPosts.length})
        </button>
      </div>

      {tab === 'people' ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {matchingUsers.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No matching people found for "{queryText}".
            </div>
          ) : (
            matchingUsers.map((person) => {
              const isFriend = friendUidSet.has(person.uid);
              const pendingFriend = outgoingFriendUids.has(person.uid);
              const isFollowing = followingUidSet.has(person.uid);
              const pendingFollow = outgoingFollowMap.get(person.uid);

              return (
                <div
                  key={person.uid}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4"
                >
                  <Link to={`/profile/${person.uid}`} className="flex items-center gap-3 min-w-0">
                    <Avatar src={person.avatarUrl} name={person.name} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {person.name}
                        </p>
                        <VerifiedBadge verified={person.isVerified} size="sm" />
                        {person.isPrivate && (
                          <Lock className="h-3 w-3 text-slate-400 shrink-0" aria-label="Private account" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        @{person.username}
                        {person.location ? ` · ${person.location}` : ''}
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{person.followersCount ?? 0}</span> followers
                      </p>
                      {person.bio && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5 max-w-md">
                          {person.bio}
                        </p>
                      )}
                    </div>
                  </Link>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* Follow / Requested / Following */}
                    {isFollowing ? (
                      <button
                        type="button"
                        onClick={() =>
                          setUnfollowTarget({
                            uid: person.uid,
                            name: person.name,
                            username: person.username,
                          })
                        }
                        className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Following
                      </button>
                    ) : pendingFollow ? (
                      <button
                        type="button"
                        onClick={() => cancelFollowRequest(pendingFollow)}
                        className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Requested
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => followUser(person)}
                        className="min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Follow
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={async () => {
                        const convId = await openOrCreateConversation(person);
                        navigate(`/messages?conv=${encodeURIComponent(convId)}`);
                      }}
                      className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-violet-600" />
                      Message
                    </button>

                    {isFriend ? (
                      <span className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1">
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Friends
                      </span>
                    ) : pendingFriend ? (
                      <span className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs font-semibold inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        Pending
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => sendFriendRequest(person)}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <UserPlus className="h-3.5 w-3.5 text-blue-600" />
                        Add Friend
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {matchingPosts.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
              No posts matched "{queryText}".
            </div>
          ) : (
            matchingPosts.map((p) => <PostCard key={p.id} post={p} />)
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(unfollowTarget)}
        title={`Unfollow @${unfollowTarget?.username || ''}?`}
        description={
          unfollowTarget
            ? `You will stop seeing ${unfollowTarget.name}'s follower-only posts and updates.`
            : ''
        }
        confirmLabel="Unfollow"
        loading={unfollowBusy}
        onConfirm={async () => {
          if (!unfollowTarget) return;
          setUnfollowBusy(true);
          try {
            await unfollowUser(unfollowTarget.uid);
            setUnfollowTarget(null);
          } finally {
            setUnfollowBusy(false);
          }
        }}
        onCancel={() => setUnfollowTarget(null)}
      />
    </div>
  );
}
