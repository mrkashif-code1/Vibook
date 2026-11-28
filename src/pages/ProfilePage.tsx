import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  MapPin,
  Calendar,
  Pencil,
  UserPlus,
  UserCheck,
  UserX,
  MessageSquare,
  Clock,
  ShieldBan,
  Flag,
  X,
  Upload,
  Loader2,
  Lock,
  Image as ImageIcon,
  Video as VideoIcon,
  Users,
  Check,
  Sparkles,
  Coins,
} from 'lucide-react';
import { format } from 'date-fns';
import { useAuth } from '../context/AuthContext';
import { useSocial, type ProfileUserLite } from '../context/SocialContext';
import { useToast } from '../context/ToastContext';
import { ASSET_IMAGES } from '../data/demoSeed';
import { validateMediaFile } from '../lib/firebase';
import { VALIDATION_LIMITS, type Follow, type StoryHighlight } from '../types/vibook';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';
import { FollowListPanel } from '../components/FollowListPanel';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { HighlightsSection } from '../components/HighlightsSection';
import { CreatorSupportModal } from '../components/CreatorSupportModal';

type ProfileTab = 'posts' | 'photos' | 'videos' | 'friends' | 'followers' | 'following';

export function ProfilePage() {
  const { uid } = useParams<{ uid: string }>();
  const { currentUser, isAdmin } = useAuth();
  const {
    users,
    posts,
    storyHighlights,
    follows,
    followRequests,
    friendships,
    friendRequests,
    friendUidSet,
    followingUidSet,
    followerUidSet,
    blockedUidSet,
    followUser,
    unfollowUser,
    acceptFollowRequest,
    rejectFollowRequest,
    cancelFollowRequest,
    fetchProfileFollows,
    fetchMutualFriends,
    fetchUserHighlights,
    sendFriendRequest,
    acceptFriendRequest,
    cancelFriendRequest,
    removeFriend,
    openOrCreateConversation,
    updateUserProfile,
    blockUser,
    unblockUser,
    submitReport,
  } = useSocial();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const targetUid = uid || currentUser?.uid || '';
  const profileUser =
    targetUid === currentUser?.uid
      ? currentUser
      : users.find((u) => u.uid === targetUid) || null;

  const isOwnProfile = Boolean(currentUser && profileUser && currentUser.uid === profileUser.uid);

  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [editOpen, setEditOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const [followBusy, setFollowBusy] = useState(false);
  const [friendBusy, setFriendBusy] = useState(false);
  const [unfollowConfirmOpen, setUnfollowConfirmOpen] = useState(false);
  const [unfriendConfirmOpen, setUnfriendConfirmOpen] = useState(false);

  const [remoteFollowers, setRemoteFollowers] = useState<Follow[]>([]);
  const [remoteFollowing, setRemoteFollowing] = useState<Follow[]>([]);
  const [loadingFollows, setLoadingFollows] = useState(false);
  const [profileHighlights, setProfileHighlights] = useState<StoryHighlight[]>([]);

  const [mutualFriends, setMutualFriends] = useState<ProfileUserLite[]>([]);
  const [loadingMutuals, setLoadingMutuals] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const isFollowing = Boolean(profileUser && followingUidSet.has(profileUser.uid));
  const isFollowedByProfile = Boolean(profileUser && followerUidSet.has(profileUser.uid));
  const canViewPrivateContent = Boolean(
    profileUser && (isOwnProfile || !profileUser.isPrivate || isFollowing || isAdmin)
  );

  // Reset active tab when navigating between profiles
  useEffect(() => {
    setActiveTab('posts');
  }, [targetUid]);

  const loadRemoteFollows = useCallback(async () => {
    if (!profileUser || isOwnProfile || !canViewPrivateContent) {
      setRemoteFollowers([]);
      setRemoteFollowing([]);
      return;
    }
    setLoadingFollows(true);
    try {
      const res = await fetchProfileFollows(profileUser.uid);
      setRemoteFollowers(res.followers);
      setRemoteFollowing(res.following);
    } finally {
      setLoadingFollows(false);
    }
  }, [profileUser?.uid, isOwnProfile, canViewPrivateContent, fetchProfileFollows]);

  useEffect(() => {
    if (activeTab === 'followers' || activeTab === 'following') {
      loadRemoteFollows();
    }
  }, [activeTab, isFollowing, loadRemoteFollows]);

  useEffect(() => {
    let cancelled = false;
    if (!profileUser || isOwnProfile) {
      setMutualFriends([]);
      return;
    }
    setLoadingMutuals(true);
    fetchMutualFriends(profileUser.uid)
      .then((list) => {
        if (!cancelled) setMutualFriends(list);
      })
      .finally(() => {
        if (!cancelled) setLoadingMutuals(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profileUser?.uid, isOwnProfile, fetchMutualFriends]);

  useEffect(() => {
    let cancelled = false;
    if (!profileUser) {
      setProfileHighlights([]);
      return;
    }
    fetchUserHighlights(profileUser.uid).then((list) => {
      if (!cancelled) setProfileHighlights(list);
    });
    return () => {
      cancelled = true;
    };
  }, [profileUser?.uid, storyHighlights, fetchUserHighlights]);

  const userPosts = useMemo(
    () => (canViewPrivateContent ? posts.filter((p) => p.authorId === targetUid) : []),
    [posts, targetUid, canViewPrivateContent]
  );

  const photoPosts = useMemo(
    () => userPosts.filter((p) => p.mediaType === 'image' && p.mediaUrl),
    [userPosts]
  );

  const videoPosts = useMemo(
    () => userPosts.filter((p) => p.mediaType === 'video' && p.mediaUrl),
    [userPosts]
  );

  const displayedFollowers = useMemo(() => {
    if (!profileUser) return [];
    if (isOwnProfile) {
      return follows.filter((f) => f.followingId === profileUser.uid);
    }
    return remoteFollowers;
  }, [profileUser, isOwnProfile, follows, remoteFollowers]);

  const displayedFollowing = useMemo(() => {
    if (!profileUser) return [];
    if (isOwnProfile) {
      return follows.filter((f) => f.followerId === profileUser.uid);
    }
    return remoteFollowing;
  }, [profileUser, isOwnProfile, follows, remoteFollowing]);

  const profileFriends = useMemo(() => {
    if (!profileUser) return [];
    if (isOwnProfile) {
      return friendships.map((f) =>
        f.userA === profileUser.uid
          ? { uid: f.userB, name: f.userBName, username: f.userBUsername, avatarUrl: f.userBAvatar }
          : { uid: f.userA, name: f.userAName, username: f.userAUsername, avatarUrl: f.userAAvatar }
      );
    }
    return [];
  }, [profileUser, isOwnProfile, friendships]);

  if (!profileUser) {
    return (
      <div className="max-w-3xl mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center">
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
          Profile not found
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          This account may have been removed or is unavailable.
        </p>
        <Link
          to="/feed"
          className="inline-block mt-4 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium"
        >
          Back to Feed
        </Link>
      </div>
    );
  }

  const isFriend = friendUidSet.has(profileUser.uid);
  const isBlocked = blockedUidSet.has(profileUser.uid);

  const outgoingFollowReq = followRequests.find(
    (r) => r.fromUid === currentUser?.uid && r.toUid === profileUser.uid && r.status === 'pending'
  );
  const incomingFollowReq = followRequests.find(
    (r) => r.fromUid === profileUser.uid && r.toUid === currentUser?.uid && r.status === 'pending'
  );

  const incomingFriendReq = friendRequests.find(
    (r) => r.fromUid === profileUser.uid && r.toUid === currentUser?.uid && r.status === 'pending'
  );
  const outgoingFriendReq = friendRequests.find(
    (r) => r.fromUid === currentUser?.uid && r.toUid === profileUser.uid && r.status === 'pending'
  );

  const followersCount = isOwnProfile
    ? follows.filter((f) => f.followingId === profileUser.uid).length
    : Number(profileUser.followersCount ?? 0);
  const followingCount = isOwnProfile
    ? follows.filter((f) => f.followerId === profileUser.uid).length
    : Number(profileUser.followingCount ?? 0);
  const displayedPostsCount = canViewPrivateContent
    ? userPosts.length
    : Number(profileUser.postsCount ?? 0);

  const openEditModal = () => {
    setEditName(profileUser.name);
    setEditUsername(profileUser.username);
    setEditBio(profileUser.bio);
    setEditLocation(profileUser.location || '');
    setAvatarFile(null);
    setCoverFile(null);
    setEditOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateUserProfile({
        name: editName,
        username: editUsername,
        bio: editBio,
        location: editLocation,
        avatarFile,
        coverFile,
      });
      setEditOpen(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleFollowToggle = async () => {
    if (isFollowing) {
      setUnfollowConfirmOpen(true);
      return;
    }
    setFollowBusy(true);
    try {
      if (outgoingFollowReq) {
        await cancelFollowRequest(outgoingFollowReq);
      } else {
        await followUser(profileUser);
      }
      if (activeTab === 'followers' || activeTab === 'following') {
        await loadRemoteFollows();
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setFollowBusy(false);
    }
  };

  const handleConfirmUnfollow = async () => {
    setFollowBusy(true);
    try {
      await unfollowUser(profileUser.uid);
      setUnfollowConfirmOpen(false);
      if (activeTab === 'followers' || activeTab === 'following') {
        await loadRemoteFollows();
      }
    } finally {
      setFollowBusy(false);
    }
  };

  const handleConfirmUnfriend = async () => {
    setFriendBusy(true);
    try {
      await removeFriend(profileUser.uid);
      setUnfriendConfirmOpen(false);
    } finally {
      setFriendBusy(false);
    }
  };

  const handleMessageClick = async () => {
    try {
      const convId = await openOrCreateConversation(profileUser);
      navigate(`/messages?conv=${encodeURIComponent(convId)}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to open chat.');
    }
  };

  const PrivateGateCard = () => (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
      <div className="h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
        <Lock className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
          This account is private
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Follow @{profileUser.username} to request access to their posts, photos, videos, stories, and follower network.
        </p>
      </div>
      {!outgoingFollowReq ? (
        <button
          type="button"
          disabled={followBusy}
          onClick={handleFollowToggle}
          className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
        >
          {followBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
          Request to Follow
        </button>
      ) : (
        <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
          Follow request pending approval
        </p>
      )}
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Cover + Identity Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="h-44 sm:h-56 bg-slate-200 dark:bg-slate-800 relative">
          <img
            src={profileUser.coverUrl || ASSET_IMAGES.coverAurora}
            alt={`${profileUser.name} cover`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent" />
        </div>

        <div className="px-5 sm:px-7 pb-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 -mt-12 sm:-mt-14 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4">
              <div className="p-1 rounded-full bg-white dark:bg-slate-900 w-fit">
                <Avatar src={profileUser.avatarUrl} name={profileUser.name} size="xl" />
              </div>
              <div className="pb-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
                    {profileUser.name}
                  </h1>
                  <VerifiedBadge verified={profileUser.isVerified} size="lg" />
                  {profileUser.isPrivate && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <Lock className="h-3.5 w-3.5" />
                      Private
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  @{profileUser.username}
                  {!isOwnProfile && isFollowedByProfile && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="text-blue-600 dark:text-blue-400 font-medium">
                        Follows you
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {isOwnProfile ? (
                <>
                  <button
                    type="button"
                    onClick={openEditModal}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
                  >
                    <Pencil className="h-4 w-4" />
                    Edit Profile
                  </button>
                  <Link
                    to="/creator"
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-colors"
                  >
                    <Sparkles className="h-4 w-4 text-violet-600" />
                    Creator Studio
                  </Link>
                </>
              ) : (
                <>
                  {/* Follow / Requested / Following */}
                  <button
                    type="button"
                    disabled={followBusy}
                    onClick={handleFollowToggle}
                    className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-all active:scale-[0.98] ${
                      isFollowing
                        ? 'bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 text-slate-800 dark:text-slate-100'
                        : outgoingFollowReq
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                        : 'bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white shadow-sm shadow-blue-600/20'
                    }`}
                  >
                    {followBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : isFollowing ? (
                      <UserCheck className="h-4 w-4" />
                    ) : outgoingFollowReq ? (
                      <Clock className="h-4 w-4" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    <span>
                      {isFollowing
                        ? 'Following'
                        : outgoingFollowReq
                        ? 'Requested'
                        : isFollowedByProfile
                        ? 'Follow Back'
                        : 'Follow'}
                    </span>
                  </button>

                  {/* Separate Friend Button */}
                  {isFriend ? (
                    <button
                      type="button"
                      disabled={friendBusy}
                      onClick={() => setUnfriendConfirmOpen(true)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 text-sm font-semibold transition-colors"
                    >
                      <UserCheck className="h-4 w-4 text-emerald-600" />
                      Friends
                    </button>
                  ) : incomingFriendReq ? (
                    <button
                      type="button"
                      disabled={friendBusy}
                      onClick={() => acceptFriendRequest(incomingFriendReq)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
                    >
                      <Check className="h-4 w-4" />
                      Accept Friend
                    </button>
                  ) : outgoingFriendReq ? (
                    <button
                      type="button"
                      disabled={friendBusy}
                      onClick={() => cancelFriendRequest(outgoingFriendReq)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-colors"
                    >
                      <Clock className="h-4 w-4" />
                      Friend Requested
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={friendBusy}
                      onClick={() => sendFriendRequest(profileUser)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors"
                    >
                      <UserPlus className="h-4 w-4 text-blue-600" />
                      Add Friend
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleMessageClick}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-colors"
                  >
                    <MessageSquare className="h-4 w-4 text-violet-600" />
                    Message
                  </button>

                  {(profileUser.creatorPlan?.enabled ||
                    profileUser.monetizationApproved ||
                    profileUser.isVerified) && (
                    <button
                      type="button"
                      onClick={() => setSupportOpen(true)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-100 dark:hover:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-sm font-semibold transition-colors"
                    >
                      <Coins className="h-4 w-4" />
                      Support
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      isBlocked ? unblockUser(profileUser.uid) : blockUser(profileUser)
                    }
                    title={isBlocked ? 'Unblock user' : 'Block user'}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-slate-600 dark:text-slate-300 hover:text-rose-600 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    {isBlocked ? <UserX className="h-4 w-4" /> : <ShieldBan className="h-4 w-4" />}
                    {isBlocked ? 'Unblock' : 'Block'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      submitReport(
                        'user',
                        profileUser.uid,
                        profileUser.uid,
                        'other',
                        'Reported from user profile'
                      )
                    }
                    title="Report user"
                    className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Flag className="h-4 w-4" />
                    Report
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Pending incoming follow request banner from this user */}
          {!isOwnProfile && incomingFollowReq && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 px-4 py-3">
              <p className="text-xs sm:text-sm font-medium text-blue-900 dark:text-blue-200">
                {profileUser.name} requested to follow you.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => acceptFollowRequest(incomingFollowReq)}
                  className="min-h-[36px] px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => rejectFollowRequest(incomingFollowReq)}
                  className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Decline
                </button>
              </div>
            </div>
          )}

          {/* Bio */}
          {profileUser.bio && (
            <p className="mt-4 text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 max-w-2xl leading-relaxed">
              {profileUser.bio}
            </p>
          )}

          {/* Location & Join Date */}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
            {profileUser.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                {profileUser.location}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              Joined {format(profileUser.createdAt, 'MMM yyyy')}
            </span>
            {!isOwnProfile && !loadingMutuals && mutualFriends.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('friends')}
                  className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span className="font-mono tabular-nums">{mutualFriends.length}</span> mutual{' '}
                  {mutualFriends.length === 1 ? 'friend' : 'friends'}
                </button>
              </>
            )}
          </div>

          {/* Profile Statistics Row */}
          <div className="mt-5 grid grid-cols-4 gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('posts')}
              className={`rounded-xl border p-3 text-left transition-colors ${
                activeTab === 'posts'
                  ? 'border-blue-500/60 bg-blue-50/50 dark:bg-blue-950/20'
                  : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <p className="text-lg sm:text-xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {displayedPostsCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Posts</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('followers')}
              className={`rounded-xl border p-3 text-left transition-colors ${
                activeTab === 'followers'
                  ? 'border-blue-500/60 bg-blue-50/50 dark:bg-blue-950/20'
                  : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <p className="text-lg sm:text-xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {followersCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Followers</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('following')}
              className={`rounded-xl border p-3 text-left transition-colors ${
                activeTab === 'following'
                  ? 'border-blue-500/60 bg-blue-50/50 dark:bg-blue-950/20'
                  : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <p className="text-lg sm:text-xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {followingCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Following</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('friends')}
              className={`rounded-xl border p-3 text-left transition-colors ${
                activeTab === 'friends'
                  ? 'border-blue-500/60 bg-blue-50/50 dark:bg-blue-950/20'
                  : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <p className="text-lg sm:text-xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {profileUser.friendsCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Friends</p>
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'posts', label: 'Posts' },
                { id: 'photos', label: 'Photos' },
                { id: 'videos', label: 'Videos' },
                { id: 'followers', label: 'Followers' },
                { id: 'following', label: 'Following' },
                { id: 'friends', label: 'Friends' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
                  activeTab === t.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Permanent Story Highlights Row */}
      {canViewPrivateContent && (
        <HighlightsSection
          owner={profileUser}
          isOwnProfile={isOwnProfile}
          highlights={profileHighlights}
        />
      )}

      {/* Tab Content */}
      {activeTab === 'posts' &&
        (!canViewPrivateContent ? (
          <PrivateGateCard />
        ) : userPosts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
            No posts shared yet.
          </div>
        ) : (
          <div className="space-y-4">
            {userPosts.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        ))}

      {activeTab === 'photos' &&
        (!canViewPrivateContent ? (
          <PrivateGateCard />
        ) : photoPosts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
            <ImageIcon className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto" />
            <p className="text-sm font-medium text-slate-900 dark:text-white">No photos yet</p>
            <p className="text-xs text-slate-500">Shared photos will appear in this gallery.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {photoPosts.map((p) => (
              <div
                key={p.id}
                className="group relative aspect-square rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950"
              >
                <img
                  src={p.mediaUrl}
                  alt={p.text || `Photo by ${p.authorName}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                {p.text && (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 to-transparent p-3 opacity-0 group-hover:opacity-100 transition-opacity">
                    <p className="text-xs text-white line-clamp-2">{p.text}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}

      {activeTab === 'videos' &&
        (!canViewPrivateContent ? (
          <PrivateGateCard />
        ) : videoPosts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
            <VideoIcon className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto" />
            <p className="text-sm font-medium text-slate-900 dark:text-white">No videos yet</p>
            <p className="text-xs text-slate-500">Uploaded video posts will appear here.</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {videoPosts.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                <video src={p.mediaUrl} controls className="w-full max-h-72 bg-slate-950" />
                {p.text && (
                  <p className="p-3.5 text-sm text-slate-700 dark:text-slate-300 line-clamp-2">
                    {p.text}
                  </p>
                )}
              </div>
            ))}
          </div>
        ))}

      {activeTab === 'followers' &&
        (!canViewPrivateContent ? (
          <PrivateGateCard />
        ) : (
          <FollowListPanel
            mode="followers"
            items={displayedFollowers}
            isOwnProfile={isOwnProfile}
            loading={!isOwnProfile && loadingFollows}
            onRefresh={loadRemoteFollows}
          />
        ))}

      {activeTab === 'following' &&
        (!canViewPrivateContent ? (
          <PrivateGateCard />
        ) : (
          <FollowListPanel
            mode="following"
            items={displayedFollowing}
            isOwnProfile={isOwnProfile}
            loading={!isOwnProfile && loadingFollows}
            onRefresh={loadRemoteFollows}
          />
        ))}

      {activeTab === 'friends' && (
        <div className="space-y-4">
          {!isOwnProfile && (
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-3">
                Mutual Friends{' '}
                <span className="font-mono tabular-nums text-slate-500">
                  ({mutualFriends.length})
                </span>
              </h2>
              {loadingMutuals ? (
                <div className="flex items-center gap-2 text-xs text-slate-500 py-3">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  Checking mutual connections...
                </div>
              ) : mutualFriends.length === 0 ? (
                <p className="text-xs text-slate-500">No mutual friends yet.</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {mutualFriends.map((mf) => (
                    <Link
                      key={mf.uid}
                      to={`/profile/${mf.uid}`}
                      className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <Avatar src={mf.avatarUrl} name={mf.name} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {mf.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">@{mf.username}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}

          {isOwnProfile && (
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-3">
                Your Friends{' '}
                <span className="font-mono tabular-nums text-slate-500">
                  ({profileFriends.length})
                </span>
              </h2>
              {profileFriends.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  No friends added yet.
                </p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {profileFriends.map((fr) => (
                    <Link
                      key={fr.uid}
                      to={`/profile/${fr.uid}`}
                      className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <Avatar src={fr.avatarUrl} name={fr.name} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {fr.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">@{fr.username}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Unfollow Confirmation Modal */}
      <ConfirmDialog
        open={unfollowConfirmOpen}
        title={`Unfollow @${profileUser.username}?`}
        description={
          profileUser.isPrivate
            ? `${profileUser.name}'s account is private. If you unfollow, you will need to send a new follow request to view their posts and stories.`
            : `You will stop seeing ${profileUser.name}'s updates in your following feed.`
        }
        confirmLabel="Unfollow"
        loading={followBusy}
        onConfirm={handleConfirmUnfollow}
        onCancel={() => setUnfollowConfirmOpen(false)}
      />

      {/* Remove Friend Confirmation Modal */}
      <ConfirmDialog
        open={unfriendConfirmOpen}
        title={`Remove ${profileUser.name} as a friend?`}
        description="Removing a friend ends your mutual friendship connection. Your follow relationship remains separate."
        confirmLabel="Remove Friend"
        loading={friendBusy}
        onConfirm={handleConfirmUnfriend}
        onCancel={() => setUnfriendConfirmOpen(false)}
      />

      {/* Edit Profile Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
        >
          <form
            onSubmit={handleSaveProfile}
            className="max-w-lg w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                Edit Profile
              </h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const c = validateMediaFile(f, 'image');
                    if (!c.valid) showToast('error', c.error || 'Invalid avatar.');
                    else setAvatarFile(f);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Upload className="h-4 w-4 text-blue-600" />
                  {avatarFile ? avatarFile.name : 'Change Avatar'}
                </button>
              </div>
              <div>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const c = validateMediaFile(f, 'image');
                    if (!c.valid) showToast('error', c.error || 'Invalid cover image.');
                    else setCoverFile(f);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Upload className="h-4 w-4 text-violet-600" />
                  {coverFile ? coverFile.name : 'Change Cover Photo'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                maxLength={VALIDATION_LIMITS.NAME_MAX}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full h-11 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Username
              </label>
              <input
                type="text"
                required
                maxLength={VALIDATION_LIMITS.USERNAME_MAX}
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                className="w-full h-11 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Location
              </label>
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.LOCATION_MAX}
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                placeholder="City, Country"
                className="w-full h-11 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Bio ({editBio.length}/{VALIDATION_LIMITS.BIO_MAX})
              </label>
              <textarea
                rows={3}
                maxLength={VALIDATION_LIMITS.BIO_MAX}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {supportOpen && !isOwnProfile && (
        <CreatorSupportModal creator={profileUser} onClose={() => setSupportOpen(false)} />
      )}
    </div>
  );
}
