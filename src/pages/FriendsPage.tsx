import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UserPlus,
  UserCheck,
  UserMinus,
  X,
  Check,
  MessageSquare,
  Clock,
  Lock,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function FriendsPage() {
  const { currentUser } = useAuth();
  const {
    users,
    followRequests,
    friendRequests,
    friendships,
    friendUidSet,
    followingUidSet,
    blockedUidSet,
    followUser,
    unfollowUser,
    acceptFollowRequest,
    rejectFollowRequest,
    cancelFollowRequest,
    sendFriendRequest,
    acceptFriendRequest,
    rejectFriendRequest,
    cancelFriendRequest,
    removeFriend,
    fetchMutualFriends,
    openOrCreateConversation,
  } = useSocial();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'requests' | 'friends' | 'discover'>('requests');
  const [mutualCounts, setMutualCounts] = useState<Record<string, number>>({});
  const [unfollowTarget, setUnfollowTarget] = useState<{
    uid: string;
    name: string;
    username: string;
  } | null>(null);
  const [unfriendTarget, setUnfriendTarget] = useState<{
    uid: string;
    name: string;
  } | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);

  const myFriends = currentUser
    ? friendships.map((f) =>
        f.userA === currentUser.uid
          ? { uid: f.userB, name: f.userBName, username: f.userBUsername, avatarUrl: f.userBAvatar }
          : { uid: f.userA, name: f.userAName, username: f.userAUsername, avatarUrl: f.userAAvatar }
      )
    : [];

  useEffect(() => {
    let cancelled = false;
    if (!currentUser || tab !== 'friends' || myFriends.length === 0) return;
    Promise.all(
      myFriends.slice(0, 24).map(async (fr) => {
        const list = await fetchMutualFriends(fr.uid);
        return [fr.uid, list.length] as const;
      })
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<string, number> = {};
      entries.forEach(([uid, count]) => {
        next[uid] = count;
      });
      setMutualCounts(next);
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid, tab, friendships.length, fetchMutualFriends]);

  if (!currentUser) return null;

  const incomingFollowReqs = followRequests.filter(
    (r) => r.toUid === currentUser.uid && r.status === 'pending'
  );
  const outgoingFollowReqs = followRequests.filter(
    (r) => r.fromUid === currentUser.uid && r.status === 'pending'
  );
  const outgoingFollowMap = new Map(outgoingFollowReqs.map((r) => [r.toUid, r]));

  const incomingFriendReqs = friendRequests.filter(
    (r) => r.toUid === currentUser.uid && r.status === 'pending'
  );
  const outgoingFriendReqs = friendRequests.filter(
    (r) => r.fromUid === currentUser.uid && r.status === 'pending'
  );
  const outgoingFriendMap = new Map(outgoingFriendReqs.map((r) => [r.toUid, r]));
  const incomingFriendMap = new Map(incomingFriendReqs.map((r) => [r.fromUid, r]));

  const totalPendingRequests =
    incomingFollowReqs.length +
    outgoingFollowReqs.length +
    incomingFriendReqs.length +
    outgoingFriendReqs.length;

  const discoverList = users.filter(
    (u) =>
      u.uid !== currentUser.uid &&
      u.status === 'active' &&
      !blockedUidSet.has(u.uid)
  );

  const handleChat = async (friendUid: string) => {
    const targetUser = users.find((u) => u.uid === friendUid);
    if (!targetUser) return;
    const convId = await openOrCreateConversation(targetUser);
    navigate(`/messages?conv=${encodeURIComponent(convId)}`);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Friends & Requests
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage follow requests, friend connections, and discover people.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap font-mono tabular-nums ${
              tab === 'requests'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Requests ({totalPendingRequests})
          </button>
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap font-mono tabular-nums ${
              tab === 'friends'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Friends ({myFriends.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('discover')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === 'discover'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            People
          </button>
        </div>
      </div>

      {tab === 'requests' && (
        <div className="space-y-5">
          {/* Incoming Follow Requests */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Follow Requests ({incomingFollowReqs.length})
              </h2>
              <span className="text-xs text-slate-500">
                Approving lets them view your followers-only & private posts
              </span>
            </div>
            {incomingFollowReqs.length === 0 ? (
              <p className="text-sm text-slate-500">No pending follow requests.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {incomingFollowReqs.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800"
                  >
                    <Link to={`/profile/${req.fromUid}`} className="flex items-center gap-3 min-w-0">
                      <Avatar src={req.fromAvatar} name={req.fromName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {req.fromName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">@{req.fromUsername}</p>
                      </div>
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => acceptFollowRequest(req)}
                        aria-label={`Approve follow request from ${req.fromName}`}
                        className="min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => rejectFollowRequest(req)}
                        aria-label={`Decline follow request from ${req.fromName}`}
                        className="min-h-[38px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 text-slate-600 dark:text-slate-300 text-xs font-semibold"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Outgoing Follow Requests */}
          {outgoingFollowReqs.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-4">
                Sent Follow Requests ({outgoingFollowReqs.length})
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {outgoingFollowReqs.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800"
                  >
                    <Link to={`/profile/${req.toUid}`} className="flex items-center gap-3 min-w-0">
                      <Avatar src={req.toAvatar} name={req.toName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {req.toName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">@{req.toUsername}</p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => cancelFollowRequest(req)}
                      className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Incoming Friend Requests */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-4">
              Incoming Friend Requests ({incomingFriendReqs.length})
            </h2>
            {incomingFriendReqs.length === 0 ? (
              <p className="text-sm text-slate-500">No pending incoming friend requests.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {incomingFriendReqs.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800"
                  >
                    <Link to={`/profile/${req.fromUid}`} className="flex items-center gap-3 min-w-0">
                      <Avatar src={req.fromAvatar} name={req.fromName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {req.fromName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">@{req.fromUsername}</p>
                      </div>
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => acceptFriendRequest(req)}
                        aria-label={`Accept friend request from ${req.fromName}`}
                        className="min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => rejectFriendRequest(req)}
                        aria-label={`Decline friend request from ${req.fromName}`}
                        className="min-h-[38px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 text-slate-600 dark:text-slate-300 text-xs font-semibold"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Outgoing Friend Requests */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-4">
              Sent Friend Requests ({outgoingFriendReqs.length})
            </h2>
            {outgoingFriendReqs.length === 0 ? (
              <p className="text-sm text-slate-500">No outgoing friend requests.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {outgoingFriendReqs.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800"
                  >
                    <Link to={`/profile/${req.toUid}`} className="flex items-center gap-3 min-w-0">
                      <Avatar src={req.toAvatar} name={req.toName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {req.toName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">@{req.toUsername}</p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => cancelFriendRequest(req)}
                      className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'friends' && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          {myFriends.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-sm text-slate-500">You have not added any friends yet.</p>
              <button
                type="button"
                onClick={() => setTab('discover')}
                className="mt-3 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                Browse People
              </button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {myFriends.map((fr) => {
                const mutuals = mutualCounts[fr.uid];
                return (
                  <div
                    key={fr.uid}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800"
                  >
                    <Link to={`/profile/${fr.uid}`} className="flex items-center gap-3 min-w-0">
                      <Avatar src={fr.avatarUrl} name={fr.name} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {fr.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          @{fr.username}
                          {typeof mutuals === 'number' && mutuals > 0 && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono tabular-nums">{mutuals}</span> mutual
                            </>
                          )}
                        </p>
                      </div>
                    </Link>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleChat(fr.uid)}
                        aria-label={`Message ${fr.name}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100"
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setUnfriendTarget({ uid: fr.uid, name: fr.name })}
                        aria-label={`Remove ${fr.name}`}
                        className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'discover' && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          {discoverList.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-6">
              No additional people to suggest right now.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {discoverList.map((person) => {
                const isFriend = friendUidSet.has(person.uid);
                const outFriend = outgoingFriendMap.get(person.uid);
                const incFriend = incomingFriendMap.get(person.uid);
                const isFollowing = followingUidSet.has(person.uid);
                const outFollow = outgoingFollowMap.get(person.uid);

                return (
                  <div
                    key={person.uid}
                    className="flex flex-col justify-between gap-3 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800"
                  >
                    <Link to={`/profile/${person.uid}`} className="flex items-center gap-3 min-w-0">
                      <Avatar src={person.avatarUrl} name={person.name} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {person.name}
                          </p>
                          {person.isPrivate && (
                            <Lock className="h-3 w-3 text-slate-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          @{person.username}
                          <span aria-hidden="true"> · </span>
                          <span className="font-mono tabular-nums">
                            {person.followersCount ?? 0}
                          </span>{' '}
                          followers
                        </p>
                      </div>
                    </Link>

                    <div className="flex items-center gap-2 pt-1">
                      {/* Independent Follow action */}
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
                          className="flex-1 min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Following
                        </button>
                      ) : outFollow ? (
                        <button
                          type="button"
                          onClick={() => cancelFollowRequest(outFollow)}
                          className="flex-1 min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <Clock className="h-3.5 w-3.5" />
                          Requested
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => followUser(person)}
                          className="flex-1 min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Follow
                        </button>
                      )}

                      {/* Independent Friend action */}
                      {isFriend ? (
                        <span className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center justify-center gap-1">
                          <Users className="h-3.5 w-3.5 text-emerald-600" />
                          Friends
                        </span>
                      ) : incFriend ? (
                        <button
                          type="button"
                          onClick={() => acceptFriendRequest(incFriend)}
                          className="flex-1 min-h-[38px] px-3 rounded-xl bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Accept Friend
                        </button>
                      ) : outFriend ? (
                        <button
                          type="button"
                          onClick={() => cancelFriendRequest(outFriend)}
                          className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <Clock className="h-3.5 w-3.5" />
                          Pending
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => sendFriendRequest(person)}
                          className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <UserPlus className="h-3.5 w-3.5 text-blue-600" />
                          Add Friend
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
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
        loading={dialogBusy}
        onConfirm={async () => {
          if (!unfollowTarget) return;
          setDialogBusy(true);
          try {
            await unfollowUser(unfollowTarget.uid);
            setUnfollowTarget(null);
          } finally {
            setDialogBusy(false);
          }
        }}
        onCancel={() => setUnfollowTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(unfriendTarget)}
        title={`Remove ${unfriendTarget?.name || ''} as a friend?`}
        description="Removing a friend ends your mutual friendship connection. Your follow status stays independent."
        confirmLabel="Remove Friend"
        loading={dialogBusy}
        onConfirm={async () => {
          if (!unfriendTarget) return;
          setDialogBusy(true);
          try {
            await removeFriend(unfriendTarget.uid);
            setUnfriendTarget(null);
          } finally {
            setDialogBusy(false);
          }
        }}
        onCancel={() => setUnfriendTarget(null)}
      />
    </div>
  );
}
