import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  createId,
  db,
  deterministicPairId,
  handleFirestoreError,
  OperationType,
  toMillis,
  uploadMediaFile,
  validateAudioFile,
  validateMediaFile,
  validateVerificationDocFile,
} from '../lib/firebase';
import {
  DEMO_AUDIT_LOGS,
  DEMO_BLOCKS,
  DEMO_COMMENTS,
  DEMO_CONVERSATIONS,
  DEMO_CREATOR_SUBSCRIPTIONS,
  DEMO_CREATOR_TRANSACTIONS,
  DEMO_FOLLOW_REQUESTS,
  DEMO_FOLLOWS,
  DEMO_FRIEND_REQUESTS,
  DEMO_FRIENDSHIPS,
  DEMO_MESSAGES,
  DEMO_NOTIFICATIONS,
  DEMO_POLL_VOTES,
  DEMO_POSTS,
  DEMO_REPORTS,
  DEMO_STORIES,
  DEMO_STORY_HIGHLIGHTS,
  DEMO_USER_DISCOVERY,
  DEMO_USERS,
  DEMO_VERIFICATION_REQUESTS,
  DEMO_WITHDRAWAL_REQUESTS,
} from '../data/demoSeed';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import type {
  AuditLogEntry,
  BlockRecord,
  ChatMessage,
  Conversation,
  CreatorPlan,
  CreatorSubscription,
  CreatorTransaction,
  Follow,
  FollowRequest,
  FriendRequest,
  Friendship,
  ModerationReport,
  NotificationItem,
  NotificationSettings,
  PollVote,
  Post,
  PostAudience,
  PostComment,
  PostPoll,
  PrivacySettings,
  ReportReason,
  ReportStatus,
  Story,
  StoryHighlight,
  StoryHighlightItem,
  UserDiscoveryState,
  UserPublic,
  UserStatus,
  VerificationRequest,
  WithdrawalRequest,
} from '../types/vibook';
import { VALIDATION_LIMITS } from '../types/vibook';

interface CreatePostPollInput {
  question: string;
  options: string[];
  allowMultiple: boolean;
  expiresAt?: number | null;
}

interface CreatePostInput {
  text: string;
  audience: PostAudience;
  mediaFile?: File | null;
  category?: string;
  isReel?: boolean;
  poll?: CreatePostPollInput | null;
  onProgress?: (pct: number) => void;
}

interface CreateStoryInput {
  caption: string;
  gradient: string;
  mediaFile?: File | null;
}

interface UpdateProfileInput {
  name: string;
  username: string;
  bio: string;
  location: string;
  avatarFile?: File | null;
  coverFile?: File | null;
}

export interface ProfileUserLite {
  uid: string;
  name: string;
  username: string;
  avatarUrl: string;
}

export interface PaymentProviderConfig {
  paymentProviderConfigured: boolean;
  providerName: string | null;
  payoutsMinimumUsd: number;
}

export interface AiRecommendationResult {
  source: 'gemini' | 'algorithmic';
  posts: Array<{ id: string; reason: string }>;
  creators: Array<{ uid: string; reason: string }>;
  fetchedAt: number;
}

export interface SubmitVerificationInput {
  category: string;
  documentType: VerificationRequest['documentType'];
  documentFile: File;
  supportingLink: string;
  note: string;
}

function extractHashtags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]{2,32}/g) || [];
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const tag of matches) {
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(tag);
    }
    if (unique.length >= 12) break;
  }
  return unique;
}

function formatDurationLabel(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

interface SocialContextValue {
  users: UserPublic[];
  posts: Post[];
  stories: Story[];
  storyHighlights: StoryHighlight[];
  follows: Follow[];
  followRequests: FollowRequest[];
  friendRequests: FriendRequest[];
  friendships: Friendship[];
  conversations: Conversation[];
  notifications: NotificationItem[];
  blocks: BlockRecord[];
  reports: ModerationReport[];
  verificationRequests: VerificationRequest[];
  creatorTransactions: CreatorTransaction[];
  creatorSubscriptions: CreatorSubscription[];
  withdrawalRequests: WithdrawalRequest[];
  auditLogs: AuditLogEntry[];
  discoveryState: UserDiscoveryState;
  paymentConfig: PaymentProviderConfig;
  aiRecommendations: AiRecommendationResult | null;
  loadingAiRecommendations: boolean;
  likedPostIds: Set<string>;
  myPollVotes: Record<string, string[]>;
  commentsByPost: Record<string, PostComment[]>;
  messagesByConv: Record<string, ChatMessage[]>;
  loadingFeed: boolean;
  feedError: string | null;
  hasMorePosts: boolean;
  loadMorePosts: () => void;
  unreadNotificationsCount: number;
  unreadMessagesCount: number;
  pendingFollowRequestsCount: number;
  pendingFriendRequestsCount: number;
  blockedUidSet: Set<string>;
  friendUidSet: Set<string>;
  followingUidSet: Set<string>;
  followerUidSet: Set<string>;

  createPost: (input: CreatePostInput) => Promise<void>;
  editPost: (
    postId: string,
    text: string,
    audience: PostAudience,
    pollUpdate?: PostPoll | null,
    category?: string
  ) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;
  toggleLike: (post: Post) => Promise<void>;
  voteOnPoll: (post: Post, optionIds: string[]) => Promise<void>;
  subscribeComments: (postId: string) => () => void;
  addComment: (post: Post, text: string) => Promise<void>;
  deleteComment: (postId: string, commentId: string) => Promise<void>;
  sharePost: (post: Post) => Promise<void>;
  createStory: (input: CreateStoryInput) => Promise<void>;
  deleteStory: (storyId: string) => Promise<void>;

  fetchUserHighlights: (targetUid: string) => Promise<StoryHighlight[]>;
  createHighlight: (
    title: string,
    visibility: StoryHighlight['visibility'],
    coverFile?: File | null,
    initialStory?: Story | null
  ) => Promise<StoryHighlight | null>;
  updateHighlight: (
    highlightId: string,
    updates: Partial<Pick<StoryHighlight, 'title' | 'visibility' | 'order' | 'items'>>,
    coverFile?: File | null
  ) => Promise<void>;
  addStoryToHighlight: (highlightId: string, story: Story) => Promise<void>;
  removeStoryFromHighlight: (highlightId: string, storyId: string) => Promise<void>;
  reorderHighlights: (orderedIds: string[]) => Promise<void>;
  deleteHighlight: (highlightId: string) => Promise<void>;

  updateUserProfile: (input: UpdateProfileInput) => Promise<void>;
  updateUserSettings: (privacy: PrivacySettings, notifications: NotificationSettings) => Promise<void>;
  toggleAccountPrivacy: (isPrivate: boolean) => Promise<void>;
  updateInterests: (tags: string[]) => Promise<void>;

  followUser: (target: UserPublic) => Promise<void>;
  unfollowUser: (targetUid: string) => Promise<void>;
  removeFollower: (followerUid: string) => Promise<void>;
  acceptFollowRequest: (req: FollowRequest) => Promise<void>;
  rejectFollowRequest: (req: FollowRequest) => Promise<void>;
  cancelFollowRequest: (req: FollowRequest) => Promise<void>;
  fetchProfileFollows: (targetUid: string) => Promise<{ followers: Follow[]; following: Follow[] }>;
  fetchMutualFriends: (targetUid: string) => Promise<ProfileUserLite[]>;

  sendFriendRequest: (target: UserPublic) => Promise<void>;
  acceptFriendRequest: (req: FriendRequest) => Promise<void>;
  rejectFriendRequest: (req: FriendRequest) => Promise<void>;
  cancelFriendRequest: (req: FriendRequest) => Promise<void>;
  removeFriend: (friendUid: string) => Promise<void>;

  openOrCreateConversation: (target: UserPublic) => Promise<string>;
  subscribeMessages: (conversationId: string) => () => void;
  sendMessage: (conversationId: string, recipient: UserPublic, text: string) => Promise<void>;
  sendVoiceMessage: (
    conversationId: string,
    recipient: UserPublic,
    audioBlob: Blob,
    durationSec: number,
    waveform: number[]
  ) => Promise<void>;
  deleteMessage: (conversationId: string, messageId: string) => Promise<void>;
  markConversationRead: (conversationId: string) => Promise<void>;

  markNotificationRead: (notifId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  toggleSavePost: (post: Post) => Promise<void>;
  recordPostView: (post: Post) => Promise<void>;
  hideRecommendation: (postId: string) => Promise<void>;
  resetRecommendationHistory: () => Promise<void>;
  fetchAiRecommendations: (force?: boolean) => Promise<AiRecommendationResult | null>;

  submitVerificationRequest: (input: SubmitVerificationInput) => Promise<void>;
  adminReviewVerification: (
    req: VerificationRequest,
    decision: 'approved' | 'rejected',
    reviewNote?: string
  ) => Promise<void>;
  adminSetUserVerified: (uid: string, verified: boolean) => Promise<void>;

  updateCreatorPlan: (plan: CreatorPlan) => Promise<void>;
  subscribeToCreator: (creator: UserPublic) => Promise<void>;
  cancelCreatorSubscription: (creatorUid: string) => Promise<void>;
  sendCreatorTip: (creator: UserPublic, amountUsd: number, note: string) => Promise<void>;
  requestWithdrawal: (amountUsd: number, payoutMethod: string, accountLabel: string) => Promise<void>;
  adminReviewWithdrawal: (
    req: WithdrawalRequest,
    status: WithdrawalRequest['status'],
    reviewNote?: string
  ) => Promise<void>;
  adminSetMonetizationApproved: (uid: string, approved: boolean) => Promise<void>;

  submitReport: (
    targetType: ModerationReport['targetType'],
    targetId: string,
    targetOwnerUid: string,
    reason: ReportReason,
    details: string
  ) => Promise<void>;
  blockUser: (target: UserPublic) => Promise<void>;
  unblockUser: (blockedUid: string) => Promise<void>;

  adminSetUserStatus: (uid: string, status: UserStatus) => Promise<void>;
  adminToggleHidePost: (post: Post) => Promise<void>;
  adminDeletePost: (post: Post) => Promise<void>;
  adminResolveReport: (reportId: string, status: ReportStatus) => Promise<void>;
}

const SocialContext = createContext<SocialContextValue | null>(null);

function mapPostDoc(id: string, x: Record<string, any>): Post {
  return {
    id: x.id || id,
    authorId: x.authorId,
    authorName: x.authorName,
    authorUsername: x.authorUsername,
    authorAvatar: x.authorAvatar || '',
    authorIsPrivate: Boolean(x.authorIsPrivate),
    text: x.text || '',
    mediaUrl: x.mediaUrl || '',
    mediaType: x.mediaType || 'none',
    audience: x.audience || 'public',
    category: x.category || undefined,
    hashtags: Array.isArray(x.hashtags) ? x.hashtags : undefined,
    isReel: Boolean(x.isReel),
    poll: x.poll && typeof x.poll === 'object' ? (x.poll as PostPoll) : undefined,
    likesCount: Number(x.likesCount || 0),
    commentsCount: Number(x.commentsCount || 0),
    sharesCount: Number(x.sharesCount || 0),
    viewsCount: Number(x.viewsCount || 0),
    savesCount: Number(x.savesCount || 0),
    isHidden: Boolean(x.isHidden),
    createdAt: toMillis(x.createdAt),
    updatedAt: toMillis(x.updatedAt),
  };
}

function mapStoryDoc(id: string, x: Record<string, any>): Story {
  return {
    id: x.id || id,
    authorId: x.authorId,
    authorName: x.authorName,
    authorUsername: x.authorUsername,
    authorAvatar: x.authorAvatar || '',
    authorIsPrivate: Boolean(x.authorIsPrivate),
    mediaUrl: x.mediaUrl || '',
    mediaType: x.mediaType,
    caption: x.caption || '',
    gradient: x.gradient || 'from-blue-600 to-violet-700',
    createdAt: toMillis(x.createdAt),
  };
}

function mapFollowDoc(id: string, x: Record<string, any>): Follow {
  return {
    id: x.id || id,
    followerId: x.followerId,
    followerName: x.followerName,
    followerUsername: x.followerUsername,
    followerAvatar: x.followerAvatar || '',
    followingId: x.followingId,
    followingName: x.followingName,
    followingUsername: x.followingUsername,
    followingAvatar: x.followingAvatar || '',
    followingIsPrivate: Boolean(x.followingIsPrivate),
    createdAt: toMillis(x.createdAt),
  };
}

function mapHighlightDoc(id: string, x: Record<string, any>): StoryHighlight {
  return {
    id: x.id || id,
    ownerId: x.ownerId,
    title: x.title || 'Highlight',
    coverUrl: x.coverUrl || '',
    visibility: x.visibility || 'public',
    order: Number(x.order || 0),
    items: Array.isArray(x.items) ? (x.items as StoryHighlightItem[]) : [],
    createdAt: toMillis(x.createdAt),
    updatedAt: toMillis(x.updatedAt),
  };
}

export function SocialProvider({ children }: { children: React.ReactNode }) {
  const {
    currentUser,
    isAuthenticated,
    isDemoMode,
    isAdmin,
    updateCurrentDemoUser,
    updateCurrentDemoPrivate,
  } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState<UserPublic[]>([]);
  const [publicPosts, setPublicPosts] = useState<Post[]>([]);
  const [ownPosts, setOwnPosts] = useState<Post[]>([]);
  const [followedPrivatePosts, setFollowedPrivatePosts] = useState<Post[]>([]);
  const [publicStories, setPublicStories] = useState<Story[]>([]);
  const [ownStories, setOwnStories] = useState<Story[]>([]);
  const [followedPrivateStories, setFollowedPrivateStories] = useState<Story[]>([]);
  const [ownHighlights, setOwnHighlights] = useState<StoryHighlight[]>([]);
  const [publicHighlights, setPublicHighlights] = useState<StoryHighlight[]>([]);

  const [myFollowingEdges, setMyFollowingEdges] = useState<Follow[]>([]);
  const [myFollowerEdges, setMyFollowerEdges] = useState<Follow[]>([]);
  const [demoFollows, setDemoFollows] = useState<Follow[]>([]);
  const [incomingFollowReqs, setIncomingFollowReqs] = useState<FollowRequest[]>([]);
  const [outgoingFollowReqs, setOutgoingFollowReqs] = useState<FollowRequest[]>([]);
  const [incomingReqs, setIncomingReqs] = useState<FriendRequest[]>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<FriendRequest[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [blocks, setBlocks] = useState<BlockRecord[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [verificationRequests, setVerificationRequests] = useState<VerificationRequest[]>([]);
  const [creatorTransactions, setCreatorTransactions] = useState<CreatorTransaction[]>([]);
  const [creatorSubscriptions, setCreatorSubscriptions] = useState<CreatorSubscription[]>([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState<WithdrawalRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [discoveryState, setDiscoveryState] = useState<UserDiscoveryState>({
    uid: '',
    savedPostIds: [],
    viewedPostIds: [],
    hiddenPostIds: [],
    interestTags: [],
    updatedAt: Date.now(),
  });
  const [paymentConfig, setPaymentConfig] = useState<PaymentProviderConfig>({
    paymentProviderConfigured: false,
    providerName: null,
    payoutsMinimumUsd: 10,
  });
  const [aiRecommendations, setAiRecommendations] = useState<AiRecommendationResult | null>(null);
  const [loadingAiRecommendations, setLoadingAiRecommendations] = useState(false);

  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [myPollVotes, setMyPollVotes] = useState<Record<string, string[]>>({});
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostComment[]>>({});
  const [messagesByConv, setMessagesByConv] = useState<Record<string, ChatMessage[]>>({});
  const [postLimit, setPostLimit] = useState<number>(20);
  const [loadingFeed, setLoadingFeed] = useState<boolean>(true);
  const [feedError, setFeedError] = useState<string | null>(null);

  const recordedViewsRef = useRef<Set<string>>(new Set());

  // Fetch monetization config cleanly from backend
  useEffect(() => {
    let cancelled = false;
    fetch('/api/monetization/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setPaymentConfig({
          paymentProviderConfigured: Boolean(data.paymentProviderConfigured),
          providerName: data.providerName || null,
          payoutsMinimumUsd: Number(data.payoutsMinimumUsd || 10),
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Initialize Demo Mode state cleanly
  useEffect(() => {
    if (!isDemoMode || !currentUser) return;
    setUsers(DEMO_USERS);
    setPublicPosts(DEMO_POSTS);
    setOwnPosts([]);
    setFollowedPrivatePosts([]);
    setPublicStories(DEMO_STORIES);
    setOwnStories([]);
    setFollowedPrivateStories([]);
    setOwnHighlights(DEMO_STORY_HIGHLIGHTS.filter((h) => h.ownerId === currentUser.uid));
    setPublicHighlights(DEMO_STORY_HIGHLIGHTS.filter((h) => h.visibility === 'public'));
    setDemoFollows(DEMO_FOLLOWS);
    setMyFollowingEdges(DEMO_FOLLOWS.filter((f) => f.followerId === currentUser.uid));
    setMyFollowerEdges(DEMO_FOLLOWS.filter((f) => f.followingId === currentUser.uid));
    setIncomingFollowReqs(DEMO_FOLLOW_REQUESTS.filter((r) => r.toUid === currentUser.uid));
    setOutgoingFollowReqs(DEMO_FOLLOW_REQUESTS.filter((r) => r.fromUid === currentUser.uid));
    setIncomingReqs(DEMO_FRIEND_REQUESTS);
    setOutgoingReqs([]);
    setFriendships(DEMO_FRIENDSHIPS);
    setConversations(DEMO_CONVERSATIONS);
    setNotifications(DEMO_NOTIFICATIONS);
    setBlocks(DEMO_BLOCKS);
    setReports(DEMO_REPORTS);
    setVerificationRequests(DEMO_VERIFICATION_REQUESTS);
    setCreatorTransactions(DEMO_CREATOR_TRANSACTIONS);
    setCreatorSubscriptions(DEMO_CREATOR_SUBSCRIPTIONS);
    setWithdrawalRequests(DEMO_WITHDRAWAL_REQUESTS);
    setAuditLogs(DEMO_AUDIT_LOGS);
    setDiscoveryState({
      ...DEMO_USER_DISCOVERY,
      uid: currentUser.uid,
      interestTags: currentUser.interests || DEMO_USER_DISCOVERY.interestTags,
    });
    const initialVotes: Record<string, string[]> = {};
    Object.values(DEMO_POLL_VOTES).forEach((v: PollVote) => {
      if (v.voterId === currentUser.uid) initialVotes[v.postId] = v.optionIds;
    });
    setMyPollVotes(initialVotes);
    setCommentsByPost(DEMO_COMMENTS);
    setMessagesByConv(DEMO_MESSAGES);
    setLikedPostIds(new Set(['post_demo_2']));
    setLoadingFeed(false);
    setFeedError(null);
  }, [isDemoMode, currentUser?.uid]);

  // Attach Live Firestore Listeners when authenticated in Live mode
  useEffect(() => {
    if (isDemoMode || !isAuthenticated || !currentUser || !db) {
      if (!isDemoMode) {
        setLoadingFeed(false);
      }
      return;
    }

    setLoadingFeed(true);
    setFeedError(null);
    const uid = currentUser.uid;
    const unsubs: (() => void)[] = [];

    // 1. Users directory
    const usersQuery = isAdmin
      ? query(collection(db, 'users'), limit(100))
      : query(collection(db, 'users'), where('status', '==', 'active'), limit(100));
    unsubs.push(
      onSnapshot(
        usersQuery,
        (snap) => {
          const list: UserPublic[] = snap.docs.map((d) => {
            const x = d.data();
            return {
              uid: x.uid,
              name: x.name,
              nameLower: x.nameLower,
              username: x.username,
              usernameLower: x.usernameLower,
              bio: x.bio || '',
              avatarUrl: x.avatarUrl || '',
              coverUrl: x.coverUrl || '',
              location: x.location || '',
              role: x.role || 'user',
              status: x.status || 'active',
              isPrivate: Boolean(x.isPrivate),
              isVerified: Boolean(x.isVerified),
              verifiedAt: x.verifiedAt ? toMillis(x.verifiedAt) : undefined,
              monetizationApproved: Boolean(x.monetizationApproved),
              interests: Array.isArray(x.interests) ? x.interests : [],
              creatorPlan: x.creatorPlan || undefined,
              friendsCount: Number(x.friendsCount || 0),
              followersCount: Number(x.followersCount || 0),
              followingCount: Number(x.followingCount || 0),
              postsCount: Number(x.postsCount || 0),
              createdAt: toMillis(x.createdAt),
              updatedAt: toMillis(x.updatedAt),
            };
          });
          setUsers(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'users')
      )
    );

    // 2. Public posts
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('audience', '==', 'public'), limit(postLimit)),
        (snap) => {
          setPublicPosts(snap.docs.map((d) => mapPostDoc(d.id, d.data())));
          setLoadingFeed(false);
        },
        (err) => {
          setLoadingFeed(false);
          setFeedError('Unable to load feed right now.');
          handleFirestoreError(err, OperationType.LIST, 'posts');
        }
      )
    );

    // 3. Own posts
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('authorId', '==', uid), limit(60)),
        (snap) => {
          setOwnPosts(snap.docs.map((d) => mapPostDoc(d.id, d.data())));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
      )
    );

    // 4. Stories & Highlights
    unsubs.push(
      onSnapshot(
        query(collection(db, 'stories'), where('authorIsPrivate', '==', false), limit(40)),
        (snap) => {
          setPublicStories(snap.docs.map((d) => mapStoryDoc(d.id, d.data())));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'stories')
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'stories'), where('authorId', '==', uid), limit(25)),
        (snap) => {
          setOwnStories(snap.docs.map((d) => mapStoryDoc(d.id, d.data())));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'stories')
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'storyHighlights'), where('ownerId', '==', uid), limit(30)),
        (snap) => {
          setOwnHighlights(
            snap.docs.map((d) => mapHighlightDoc(d.id, d.data())).sort((a, b) => a.order - b.order)
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'storyHighlights')
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'storyHighlights'), where('visibility', '==', 'public'), limit(40)),
        (snap) => {
          setPublicHighlights(
            snap.docs.map((d) => mapHighlightDoc(d.id, d.data())).sort((a, b) => a.order - b.order)
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'storyHighlights')
      )
    );

    // 5. Follows
    unsubs.push(
      onSnapshot(
        query(collection(db, 'follows'), where('followerId', '==', uid), limit(200)),
        (snap) => setMyFollowingEdges(snap.docs.map((d) => mapFollowDoc(d.id, d.data()))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'follows')
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'follows'), where('followingId', '==', uid), limit(200)),
        (snap) => setMyFollowerEdges(snap.docs.map((d) => mapFollowDoc(d.id, d.data()))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'follows')
      )
    );

    // 6. Follow requests
    unsubs.push(
      onSnapshot(
        query(collection(db, 'followRequests'), where('toUid', '==', uid), limit(100)),
        (snap) => {
          setIncomingFollowReqs(
            snap.docs.map((d) => {
              const x = d.data();
              return { ...x, id: x.id || d.id, createdAt: toMillis(x.createdAt), updatedAt: toMillis(x.updatedAt) } as FollowRequest;
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'followRequests')
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'followRequests'), where('fromUid', '==', uid), limit(100)),
        (snap) => {
          setOutgoingFollowReqs(
            snap.docs.map((d) => {
              const x = d.data();
              return { ...x, id: x.id || d.id, createdAt: toMillis(x.createdAt), updatedAt: toMillis(x.updatedAt) } as FollowRequest;
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'followRequests')
      )
    );

    // 7. Friend requests
    unsubs.push(
      onSnapshot(
        query(collection(db, 'friendRequests'), where('toUid', '==', uid), limit(50)),
        (snap) => {
          setIncomingReqs(
            snap.docs.map((d) => {
              const x = d.data();
              return { ...x, id: x.id || d.id, createdAt: toMillis(x.createdAt), updatedAt: toMillis(x.updatedAt) } as FriendRequest;
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'friendRequests'), where('fromUid', '==', uid), limit(50)),
        (snap) => {
          setOutgoingReqs(
            snap.docs.map((d) => {
              const x = d.data();
              return { ...x, id: x.id || d.id, createdAt: toMillis(x.createdAt), updatedAt: toMillis(x.updatedAt) } as FriendRequest;
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
      )
    );

    // 8. Friendships
    unsubs.push(
      onSnapshot(
        query(collection(db, 'friendships'), where('users', 'array-contains', uid), limit(100)),
        (snap) => {
          setFriendships(
            snap.docs.map((d) => {
              const x = d.data();
              return { ...x, id: x.id || d.id, createdAt: toMillis(x.createdAt) } as Friendship;
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
      )
    );

    // 9. Conversations
    unsubs.push(
      onSnapshot(
        query(collection(db, 'conversations'), where('participants', 'array-contains', uid), limit(50)),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const x = d.data();
              return {
                ...x,
                id: x.id || d.id,
                lastMessageAt: toMillis(x.lastMessageAt),
                updatedAt: toMillis(x.updatedAt),
              } as Conversation;
            })
            .sort((a, b) => b.lastMessageAt - a.lastMessageAt);
          setConversations(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
      )
    );

    // 10. Notifications
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(50)),
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const x = d.data();
              return { ...x, id: x.id || d.id, createdAt: toMillis(x.createdAt) } as NotificationItem;
            })
            .sort((a, b) => b.createdAt - a.createdAt);
          setNotifications(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    // 11. Blocks
    unsubs.push(
      onSnapshot(
        query(collection(db, 'blocks'), where('blockerUid', '==', uid), limit(100)),
        (snap) => {
          setBlocks(
            snap.docs.map((d) => {
              const x = d.data();
              return { ...x, id: x.id || d.id, createdAt: toMillis(x.createdAt) } as BlockRecord;
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'blocks')
      )
    );

    // 12. Reports
    const reportsQuery = isAdmin
      ? query(collection(db, 'reports'), limit(100))
      : query(collection(db, 'reports'), where('reporterUid', '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        reportsQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const x = d.data();
              return {
                ...x,
                id: x.id || d.id,
                createdAt: toMillis(x.createdAt),
                updatedAt: toMillis(x.updatedAt),
              } as ModerationReport;
            })
            .sort((a, b) => b.createdAt - a.createdAt);
          setReports(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
      )
    );

    // 13. Verification Requests
    const verifQuery = isAdmin
      ? query(collection(db, 'verificationRequests'), limit(100))
      : query(collection(db, 'verificationRequests'), where('uid', '==', uid), limit(20));
    unsubs.push(
      onSnapshot(
        verifQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const x = d.data();
              return {
                ...x,
                id: x.id || d.id,
                createdAt: toMillis(x.createdAt),
                updatedAt: toMillis(x.updatedAt),
              } as VerificationRequest;
            })
            .sort((a, b) => b.createdAt - a.createdAt);
          setVerificationRequests(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'verificationRequests')
      )
    );

    // 14. Creator Transactions & Subscriptions & Withdrawals
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'creatorTransactions'), limit(100)),
          (snap) => {
            setCreatorTransactions(
              snap.docs
                .map((d) => ({ ...d.data(), id: d.id, createdAt: toMillis(d.data().createdAt) } as CreatorTransaction))
                .sort((a, b) => b.createdAt - a.createdAt)
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'creatorTransactions')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'creatorSubscriptions'), limit(100)),
          (snap) => {
            setCreatorSubscriptions(
              snap.docs.map(
                (d) =>
                  ({
                    ...d.data(),
                    id: d.id,
                    createdAt: toMillis(d.data().createdAt),
                    updatedAt: toMillis(d.data().updatedAt),
                  } as CreatorSubscription)
              )
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'creatorSubscriptions')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'withdrawalRequests'), limit(100)),
          (snap) => {
            setWithdrawalRequests(
              snap.docs
                .map(
                  (d) =>
                    ({
                      ...d.data(),
                      id: d.id,
                      createdAt: toMillis(d.data().createdAt),
                      updatedAt: toMillis(d.data().updatedAt),
                    } as WithdrawalRequest)
                )
                .sort((a, b) => b.createdAt - a.createdAt)
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawalRequests')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'auditLogs'), limit(100)),
          (snap) => {
            setAuditLogs(
              snap.docs
                .map((d) => ({ ...d.data(), id: d.id, createdAt: toMillis(d.data().createdAt) } as AuditLogEntry))
                .sort((a, b) => b.createdAt - a.createdAt)
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs')
        )
      );
    } else {
      let sentTx: CreatorTransaction[] = [];
      let receivedTx: CreatorTransaction[] = [];
      const mergeTx = () => {
        const m = new Map<string, CreatorTransaction>();
        [...sentTx, ...receivedTx].forEach((t) => m.set(t.id, t));
        setCreatorTransactions(Array.from(m.values()).sort((a, b) => b.createdAt - a.createdAt));
      };
      unsubs.push(
        onSnapshot(
          query(collection(db, 'creatorTransactions'), where('fromUid', '==', uid), limit(50)),
          (snap) => {
            sentTx = snap.docs.map(
              (d) => ({ ...d.data(), id: d.id, createdAt: toMillis(d.data().createdAt) } as CreatorTransaction)
            );
            mergeTx();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'creatorTransactions')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'creatorTransactions'), where('toUid', '==', uid), limit(50)),
          (snap) => {
            receivedTx = snap.docs.map(
              (d) => ({ ...d.data(), id: d.id, createdAt: toMillis(d.data().createdAt) } as CreatorTransaction)
            );
            mergeTx();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'creatorTransactions')
        )
      );

      let mySubsOut: CreatorSubscription[] = [];
      let mySubsIn: CreatorSubscription[] = [];
      const mergeSubs = () => {
        const m = new Map<string, CreatorSubscription>();
        [...mySubsOut, ...mySubsIn].forEach((s) => m.set(s.id, s));
        setCreatorSubscriptions(Array.from(m.values()));
      };
      unsubs.push(
        onSnapshot(
          query(collection(db, 'creatorSubscriptions'), where('subscriberUid', '==', uid), limit(50)),
          (snap) => {
            mySubsOut = snap.docs.map(
              (d) =>
                ({
                  ...d.data(),
                  id: d.id,
                  createdAt: toMillis(d.data().createdAt),
                  updatedAt: toMillis(d.data().updatedAt),
                } as CreatorSubscription)
            );
            mergeSubs();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'creatorSubscriptions')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'creatorSubscriptions'), where('creatorUid', '==', uid), limit(50)),
          (snap) => {
            mySubsIn = snap.docs.map(
              (d) =>
                ({
                  ...d.data(),
                  id: d.id,
                  createdAt: toMillis(d.data().createdAt),
                  updatedAt: toMillis(d.data().updatedAt),
                } as CreatorSubscription)
            );
            mergeSubs();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'creatorSubscriptions')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'withdrawalRequests'), where('creatorUid', '==', uid), limit(30)),
          (snap) => {
            setWithdrawalRequests(
              snap.docs
                .map(
                  (d) =>
                    ({
                      ...d.data(),
                      id: d.id,
                      createdAt: toMillis(d.data().createdAt),
                      updatedAt: toMillis(d.data().updatedAt),
                    } as WithdrawalRequest)
                )
                .sort((a, b) => b.createdAt - a.createdAt)
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawalRequests')
        )
      );
    }

    // 15. Discovery State
    unsubs.push(
      onSnapshot(
        doc(db, 'userDiscovery', uid),
        (snap) => {
          if (snap.exists()) {
            const x = snap.data();
            setDiscoveryState({
              uid,
              savedPostIds: Array.isArray(x.savedPostIds) ? x.savedPostIds : [],
              viewedPostIds: Array.isArray(x.viewedPostIds) ? x.viewedPostIds : [],
              hiddenPostIds: Array.isArray(x.hiddenPostIds) ? x.hiddenPostIds : [],
              interestTags: Array.isArray(x.interestTags) ? x.interestTags : [],
              updatedAt: toMillis(x.updatedAt),
            });
          } else {
            setDiscoveryState({
              uid,
              savedPostIds: [],
              viewedPostIds: [],
              hiddenPostIds: [],
              interestTags: currentUser.interests || [],
              updatedAt: Date.now(),
            });
          }
        },
        () => {
          // Graceful fallback if discovery doc doesn't exist yet
        }
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [isDemoMode, isAuthenticated, currentUser?.uid, isAdmin, postLimit]);

  // Fetch approved private account posts & stories via userPostRefs in Live mode
  useEffect(() => {
    if (isDemoMode || !isAuthenticated || !currentUser || !db) return;
    if (myFollowingEdges.length === 0) {
      setFollowedPrivatePosts([]);
      setFollowedPrivateStories([]);
      return;
    }

    let cancelled = false;
    const firestoreDb = db;

    const loadApprovedPrivateContent = async () => {
      const nextPosts: Post[] = [];
      const nextStories: Story[] = [];

      await Promise.all(
        myFollowingEdges.slice(0, 30).map(async (edge) => {
          try {
            const refSnap = await getDoc(doc(firestoreDb, 'userPostRefs', edge.followingId));
            if (!refSnap.exists()) return;
            const refData = refSnap.data();
            const postIds = Array.isArray(refData.postIds) ? (refData.postIds as string[]).slice(0, 20) : [];
            const storyIds = Array.isArray(refData.storyIds) ? (refData.storyIds as string[]).slice(0, 10) : [];

            const [postSnaps, storySnaps] = await Promise.all([
              Promise.all(postIds.map((pid) => getDoc(doc(firestoreDb, 'posts', pid)).catch(() => null))),
              Promise.all(storyIds.map((sid) => getDoc(doc(firestoreDb, 'stories', sid)).catch(() => null))),
            ]);

            postSnaps.forEach((s) => {
              if (s && s.exists()) nextPosts.push(mapPostDoc(s.id, s.data()));
            });
            storySnaps.forEach((s) => {
              if (s && s.exists()) nextStories.push(mapStoryDoc(s.id, s.data()));
            });
          } catch {
            // Skip inaccessible refs
          }
        })
      );

      if (!cancelled) {
        setFollowedPrivatePosts(nextPosts);
        setFollowedPrivateStories(nextStories);
      }
    };

    loadApprovedPrivateContent();
    return () => {
      cancelled = true;
    };
  }, [isDemoMode, isAuthenticated, currentUser?.uid, myFollowingEdges]);

  const blockedUidSet = useMemo(() => new Set(blocks.map((b) => b.blockedUid)), [blocks]);

  const friendUidSet = useMemo(() => {
    const set = new Set<string>();
    if (!currentUser) return set;
    friendships.forEach((f) => {
      if (f.userA === currentUser.uid) set.add(f.userB);
      else if (f.userB === currentUser.uid) set.add(f.userA);
    });
    return set;
  }, [friendships, currentUser]);

  const follows = useMemo(() => {
    if (isDemoMode) return demoFollows;
    const map = new Map<string, Follow>();
    [...myFollowingEdges, ...myFollowerEdges].forEach((f) => map.set(f.id, f));
    return Array.from(map.values());
  }, [isDemoMode, demoFollows, myFollowingEdges, myFollowerEdges]);

  const followingUidSet = useMemo(() => {
    const set = new Set<string>();
    if (!currentUser) return set;
    follows.forEach((f) => {
      if (f.followerId === currentUser.uid) set.add(f.followingId);
    });
    return set;
  }, [follows, currentUser]);

  const followerUidSet = useMemo(() => {
    const set = new Set<string>();
    if (!currentUser) return set;
    follows.forEach((f) => {
      if (f.followingId === currentUser.uid) set.add(f.followerId);
    });
    return set;
  }, [follows, currentUser]);

  const followRequests = useMemo(() => {
    const map = new Map<string, FollowRequest>();
    [...incomingFollowReqs, ...outgoingFollowReqs].forEach((r) => map.set(r.id, r));
    return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
  }, [incomingFollowReqs, outgoingFollowReqs]);

  const friendRequests = useMemo(() => {
    const map = new Map<string, FriendRequest>();
    [...incomingReqs, ...outgoingReqs].forEach((r) => map.set(r.id, r));
    return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
  }, [incomingReqs, outgoingReqs]);

  const posts = useMemo(() => {
    const mergedMap = new Map<string, Post>();
    [...publicPosts, ...ownPosts, ...followedPrivatePosts].forEach((p) => {
      mergedMap.set(p.id, p);
    });
    const privateAuthors = new Set(users.filter((u) => u.isPrivate).map((u) => u.uid));

    return Array.from(mergedMap.values())
      .filter((p) => {
        if (blockedUidSet.has(p.authorId)) return false;
        if (p.isHidden && !isAdmin && p.authorId !== currentUser?.uid) return false;
        if (p.authorId === currentUser?.uid || isAdmin) return true;
        if (p.audience === 'only_me') return false;
        if (p.audience === 'friends' && !friendUidSet.has(p.authorId)) return false;
        const isAuthorPrivate = Boolean(p.authorIsPrivate || privateAuthors.has(p.authorId));
        if ((isAuthorPrivate || p.audience === 'followers') && !followingUidSet.has(p.authorId)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [
    publicPosts,
    ownPosts,
    followedPrivatePosts,
    users,
    blockedUidSet,
    isAdmin,
    currentUser?.uid,
    friendUidSet,
    followingUidSet,
  ]);

  const stories = useMemo(() => {
    const mergedMap = new Map<string, Story>();
    [...publicStories, ...ownStories, ...followedPrivateStories].forEach((s) => {
      mergedMap.set(s.id, s);
    });
    const privateAuthors = new Set(users.filter((u) => u.isPrivate).map((u) => u.uid));
    return Array.from(mergedMap.values())
      .filter((s) => {
        if (blockedUidSet.has(s.authorId)) return false;
        if (s.authorId === currentUser?.uid || isAdmin) return true;
        const isAuthorPrivate = Boolean(s.authorIsPrivate || privateAuthors.has(s.authorId));
        if (isAuthorPrivate && !followingUidSet.has(s.authorId)) return false;
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [
    publicStories,
    ownStories,
    followedPrivateStories,
    users,
    blockedUidSet,
    currentUser?.uid,
    isAdmin,
    followingUidSet,
  ]);

  const storyHighlights = useMemo(() => {
    const map = new Map<string, StoryHighlight>();
    [...publicHighlights, ...ownHighlights].forEach((h) => map.set(h.id, h));
    return Array.from(map.values())
      .filter((h) => !blockedUidSet.has(h.ownerId))
      .sort((a, b) => a.order - b.order);
  }, [publicHighlights, ownHighlights, blockedUidSet]);

  // Check like states & poll votes for loaded posts in Live mode
  useEffect(() => {
    if (isDemoMode || !isAuthenticated || !currentUser || !db || posts.length === 0) return;
    let cancelled = false;
    const firestoreDb = db;
    const pollPosts = posts.filter((p) => Boolean(p.poll)).slice(0, 20);

    Promise.all([
      Promise.all(
        posts.slice(0, 25).map(async (p) => {
          try {
            const likeSnap = await getDoc(doc(firestoreDb, 'posts', p.id, 'likes', currentUser.uid));
            return likeSnap.exists() ? p.id : null;
          } catch {
            return null;
          }
        })
      ),
      Promise.all(
        pollPosts.map(async (p) => {
          try {
            const voteSnap = await getDoc(doc(firestoreDb, 'posts', p.id, 'votes', currentUser.uid));
            return voteSnap.exists() ? { postId: p.id, optionIds: voteSnap.data().optionIds as string[] } : null;
          } catch {
            return null;
          }
        })
      ),
    ]).then(([likeIds, voteRows]) => {
      if (cancelled) return;
      const nextLikes = new Set<string>();
      likeIds.forEach((id) => {
        if (id) nextLikes.add(id);
      });
      setLikedPostIds(nextLikes);

      const nextVotes: Record<string, string[]> = {};
      voteRows.forEach((row) => {
        if (row && Array.isArray(row.optionIds)) nextVotes[row.postId] = row.optionIds;
      });
      setMyPollVotes((prev) => ({ ...prev, ...nextVotes }));
    });

    return () => {
      cancelled = true;
    };
  }, [isDemoMode, isAuthenticated, currentUser?.uid, posts.length]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const unreadMessagesCount = useMemo(() => {
    if (!currentUser) return 0;
    return conversations.reduce((acc, c) => acc + Number(c.unreadCounts?.[currentUser.uid] || 0), 0);
  }, [conversations, currentUser]);

  const pendingFollowRequestsCount = useMemo(
    () =>
      currentUser
        ? followRequests.filter((r) => r.toUid === currentUser.uid && r.status === 'pending').length
        : 0,
    [followRequests, currentUser]
  );

  const pendingFriendRequestsCount = useMemo(
    () =>
      currentUser
        ? friendRequests.filter((r) => r.toUid === currentUser.uid && r.status === 'pending').length
        : 0,
    [friendRequests, currentUser]
  );

  const loadMorePosts = () => setPostLimit((prev) => prev + 12);

  const writeAuditLog = useCallback(
    async (action: string, targetType: string, targetId: string, summary: string) => {
      if (!currentUser || !isAdmin) return;
      const logId = createId('audit');
      const now = Date.now();
      if (isDemoMode) {
        setAuditLogs((prev) => [
          {
            id: logId,
            actorUid: currentUser.uid,
            actorUsername: currentUser.username,
            action,
            targetType,
            targetId,
            summary: summary.slice(0, 300),
            createdAt: now,
          },
          ...prev,
        ]);
        return;
      }
      if (!db) return;
      try {
        await setDoc(doc(db, 'auditLogs', logId), {
          id: logId,
          actorUid: currentUser.uid,
          actorUsername: currentUser.username,
          action: action.slice(0, 80),
          targetType: targetType.slice(0, 40),
          targetId: targetId.slice(0, 260),
          summary: summary.slice(0, 300),
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking audit write
      }
    },
    [currentUser, isAdmin, isDemoMode]
  );

  const sendNotification = useCallback(
    async (
      recipientUid: string,
      type: NotificationItem['type'],
      entityId: string,
      message: string
    ) => {
      if (!currentUser || recipientUid === currentUser.uid) return;
      const notifId = createId('ntf');
      if (isDemoMode) return;
      if (!db) return;
      try {
        await setDoc(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientUid,
          actorUid: currentUser.uid,
          actorName: currentUser.name,
          actorUsername: currentUser.username,
          actorAvatar: currentUser.avatarUrl || '',
          type,
          entityId,
          message: message.slice(0, 280),
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `notifications/${notifId}`);
      }
    },
    [currentUser, isDemoMode]
  );

  const syncUserPostRefs = useCallback(
    async (targetUid: string, nextPostIds: string[], nextStoryIds: string[]) => {
      if (!db || isDemoMode) return;
      try {
        await setDoc(doc(db, 'userPostRefs', targetUid), {
          uid: targetUid,
          postIds: nextPostIds.slice(0, 100),
          storyIds: nextStoryIds.slice(0, 50),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `userPostRefs/${targetUid}`);
      }
    },
    [isDemoMode]
  );

  const persistDiscoveryState = useCallback(
    async (next: UserDiscoveryState) => {
      if (!currentUser) return;
      setDiscoveryState(next);
      if (isDemoMode || !db) return;
      try {
        await setDoc(doc(db, 'userDiscovery', currentUser.uid), {
          uid: currentUser.uid,
          savedPostIds: next.savedPostIds.slice(0, 100),
          viewedPostIds: next.viewedPostIds.slice(0, 200),
          hiddenPostIds: next.hiddenPostIds.slice(0, 100),
          interestTags: next.interestTags.slice(0, 20),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking discovery sync
      }
    },
    [currentUser, isDemoMode]
  );

  // --- POSTS & POLLS ---
  const createPost = async ({
    text,
    audience,
    mediaFile,
    category,
    isReel,
    poll,
    onProgress,
  }: CreatePostInput) => {
    if (!currentUser) throw new Error('Please sign in first.');
    const cleanText = text.trim();
    if (!cleanText && !mediaFile && !poll) {
      throw new Error('Write something, attach media, or add a poll before posting.');
    }
    if (cleanText.length > VALIDATION_LIMITS.POST_TEXT_MAX) {
      throw new Error(`Post text must be under ${VALIDATION_LIMITS.POST_TEXT_MAX} characters.`);
    }

    let builtPoll: PostPoll | null = null;
    if (poll) {
      const q = poll.question.trim().slice(0, VALIDATION_LIMITS.POLL_QUESTION_MAX);
      const cleanOpts = poll.options
        .map((o) => o.trim().slice(0, VALIDATION_LIMITS.POLL_OPTION_MAX))
        .filter(Boolean);
      if (!q) throw new Error('Poll question is required.');
      if (cleanOpts.length < VALIDATION_LIMITS.POLL_OPTIONS_MIN || cleanOpts.length > VALIDATION_LIMITS.POLL_OPTIONS_MAX) {
        throw new Error(`Polls require ${VALIDATION_LIMITS.POLL_OPTIONS_MIN} to ${VALIDATION_LIMITS.POLL_OPTIONS_MAX} options.`);
      }
      builtPoll = {
        question: q,
        options: cleanOpts.map((optText, idx) => ({
          id: `opt_${idx + 1}`,
          text: optText,
          votesCount: 0,
        })),
        allowMultiple: Boolean(poll.allowMultiple),
        totalVotes: 0,
        expiresAt: poll.expiresAt ?? null,
      };
    }

    let mediaUrl = '';
    let mediaType: Post['mediaType'] = 'none';

    if (mediaFile) {
      const check = validateMediaFile(mediaFile, 'any');
      if (!check.valid) throw new Error(check.error);
      mediaType = check.mediaType;
      mediaUrl = isDemoMode
        ? URL.createObjectURL(mediaFile)
        : await uploadMediaFile(mediaFile, `posts/${currentUser.uid}`, onProgress);
    }

    const postId = createId('post');
    const now = Date.now();
    const isAccountPrivate = Boolean(currentUser.isPrivate);
    const effectiveAudience: PostAudience =
      isAccountPrivate && audience === 'public' ? 'followers' : audience;
    const hashtags = extractHashtags(cleanText);
    const cleanCategory = category && category !== 'All' ? category.slice(0, 40) : 'Creators';
    const reelFlag = Boolean(isReel && mediaType === 'video');

    if (isDemoMode) {
      const newPost: Post = {
        id: postId,
        authorId: currentUser.uid,
        authorName: currentUser.name,
        authorUsername: currentUser.username,
        authorAvatar: currentUser.avatarUrl,
        authorIsPrivate: isAccountPrivate,
        text: cleanText,
        mediaUrl,
        mediaType,
        audience: effectiveAudience,
        category: cleanCategory,
        hashtags,
        isReel: reelFlag,
        poll: builtPoll || undefined,
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        viewsCount: 0,
        savesCount: 0,
        isHidden: false,
        createdAt: now,
        updatedAt: now,
      };
      setPublicPosts((prev) => [newPost, ...prev]);
      updateCurrentDemoUser({ postsCount: currentUser.postsCount + 1 });
      showToast('success', 'Post published.');
      return;
    }

    if (!db) throw new Error('Firestore not available.');
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'posts', postId), {
        id: postId,
        authorId: currentUser.uid,
        authorName: currentUser.name,
        authorUsername: currentUser.username,
        authorAvatar: currentUser.avatarUrl || '',
        authorIsPrivate: isAccountPrivate,
        text: cleanText,
        mediaUrl,
        mediaType,
        audience: effectiveAudience,
        category: cleanCategory,
        hashtags,
        isReel: reelFlag,
        poll: builtPoll,
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        viewsCount: 0,
        savesCount: 0,
        isHidden: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', currentUser.uid), {
        postsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      if (effectiveAudience !== 'only_me') {
        const nextPostIds = [postId, ...ownPosts.filter((p) => p.audience !== 'only_me').map((p) => p.id)];
        const nextStoryIds = ownStories.map((s) => s.id);
        await syncUserPostRefs(currentUser.uid, nextPostIds, nextStoryIds);
      }

      showToast('success', 'Post published.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `posts/${postId}`);
    }
  };

  const editPost = async (
    postId: string,
    text: string,
    audience: PostAudience,
    pollUpdate?: PostPoll | null,
    category?: string
  ) => {
    if (!currentUser) return;
    const cleanText = text.trim();
    if (cleanText.length > VALIDATION_LIMITS.POST_TEXT_MAX) {
      throw new Error(`Post text must be under ${VALIDATION_LIMITS.POST_TEXT_MAX} characters.`);
    }

    const isAccountPrivate = Boolean(currentUser.isPrivate);
    const effectiveAudience: PostAudience =
      isAccountPrivate && audience === 'public' ? 'followers' : audience;
    const hashtags = extractHashtags(cleanText);

    if (isDemoMode) {
      setPublicPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          const canUpdatePoll = !p.poll || p.poll.totalVotes === 0;
          return {
            ...p,
            text: cleanText,
            audience: effectiveAudience,
            authorIsPrivate: isAccountPrivate,
            hashtags,
            category: category || p.category,
            poll: pollUpdate !== undefined && canUpdatePoll ? pollUpdate || undefined : p.poll,
            updatedAt: Date.now(),
          };
        })
      );
      showToast('success', 'Post updated.');
      return;
    }

    if (!db) return;
    try {
      const targetPost = [...publicPosts, ...ownPosts].find((p) => p.id === postId);
      const payload: Record<string, any> = {
        text: cleanText,
        audience: effectiveAudience,
        hashtags,
        updatedAt: serverTimestamp(),
      };
      if (category) {
        payload.category = category.slice(0, 40);
      }
      if (pollUpdate !== undefined && (!targetPost?.poll || targetPost.poll.totalVotes === 0)) {
        payload.poll = pollUpdate
          ? {
              ...pollUpdate,
              expiresAt: pollUpdate.expiresAt ?? null,
            }
          : null;
      } else {
        payload.authorIsPrivate = isAccountPrivate;
      }

      await updateDoc(doc(db, 'posts', postId), payload);
      showToast('success', 'Post updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
    }
  };

  const deletePost = async (postId: string) => {
    if (!currentUser) return;
    if (isDemoMode) {
      setPublicPosts((prev) => prev.filter((p) => p.id !== postId));
      setOwnPosts((prev) => prev.filter((p) => p.id !== postId));
      showToast('info', 'Post deleted.');
      return;
    }
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'posts', postId));
      const nextPostIds = ownPosts
        .filter((p) => p.id !== postId && p.audience !== 'only_me')
        .map((p) => p.id);
      await syncUserPostRefs(
        currentUser.uid,
        nextPostIds,
        ownStories.map((s) => s.id)
      );
      showToast('info', 'Post deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
    }
  };

  const voteOnPoll = async (post: Post, optionIds: string[]) => {
    if (!currentUser) throw new Error('Please sign in to vote.');
    if (!post.poll) throw new Error('Poll not found.');
    if (post.poll.expiresAt && post.poll.expiresAt <= Date.now()) {
      throw new Error('This poll has closed.');
    }
    const cleanSelections = Array.from(new Set(optionIds)).filter((oid) =>
      post.poll?.options.some((o) => o.id === oid)
    );
    if (cleanSelections.length === 0) {
      throw new Error('Select at least one option.');
    }
    if (!post.poll.allowMultiple && cleanSelections.length > 1) {
      throw new Error('This poll allows only one choice.');
    }

    const existingSelection = myPollVotes[post.id] || [];
    if (!post.poll.allowMultiple && existingSelection.length > 0) {
      throw new Error('You have already voted on this poll.');
    }

    if (isDemoMode) {
      const prevSet = new Set(existingSelection);
      const nextSet = new Set(cleanSelections);
      setMyPollVotes((prev) => ({ ...prev, [post.id]: cleanSelections }));
      setPublicPosts((prev) =>
        prev.map((p) => {
          if (p.id !== post.id || !p.poll) return p;
          const nextOptions = p.poll.options.map((opt) => {
            let delta = 0;
            if (prevSet.has(opt.id) && !nextSet.has(opt.id)) delta -= 1;
            if (!prevSet.has(opt.id) && nextSet.has(opt.id)) delta += 1;
            return { ...opt, votesCount: Math.max(0, opt.votesCount + delta) };
          });
          const addedVotes = cleanSelections.filter((id) => !prevSet.has(id)).length;
          return {
            ...p,
            poll: {
              ...p.poll,
              options: nextOptions,
              totalVotes: Math.max(p.poll.totalVotes, p.poll.totalVotes + addedVotes),
            },
          };
        })
      );
      showToast('success', 'Vote recorded.');
      return;
    }

    if (!db) return;
    const firestoreDb = db;
    try {
      await runTransaction(firestoreDb, async (tx) => {
        const postRef = doc(firestoreDb, 'posts', post.id);
        const voteRef = doc(firestoreDb, 'posts', post.id, 'votes', currentUser.uid);
        const [postSnap, voteSnap] = await Promise.all([tx.get(postRef), tx.get(voteRef)]);
        if (!postSnap.exists()) throw new Error('Post no longer exists.');
        const currPoll = postSnap.data().poll as PostPoll | undefined;
        if (!currPoll) throw new Error('Poll is no longer available.');
        if (currPoll.expiresAt && currPoll.expiresAt <= Date.now()) {
          throw new Error('This poll has closed.');
        }

        if (!currPoll.allowMultiple && voteSnap.exists()) {
          throw new Error('You have already voted on this poll.');
        }

        const prevOptionIds: string[] = voteSnap.exists()
          ? (voteSnap.data().optionIds as string[]) || []
          : [];
        const prevSet = new Set(prevOptionIds);
        const nextSet = new Set(cleanSelections);

        const nextOptions = currPoll.options.map((opt) => {
          let delta = 0;
          if (prevSet.has(opt.id) && !nextSet.has(opt.id)) delta -= 1;
          if (!prevSet.has(opt.id) && nextSet.has(opt.id)) delta += 1;
          return {
            id: opt.id,
            text: opt.text,
            votesCount: Math.max(0, Number(opt.votesCount || 0) + delta),
          };
        });

        const addedVotes = cleanSelections.filter((id) => !prevSet.has(id)).length;
        const nextTotalVotes = Math.max(currPoll.totalVotes, currPoll.totalVotes + addedVotes);

        if (voteSnap.exists()) {
          tx.update(voteRef, {
            optionIds: cleanSelections,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(voteRef, {
            id: currentUser.uid,
            postId: post.id,
            voterId: currentUser.uid,
            optionIds: cleanSelections,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        tx.update(postRef, {
          poll: {
            question: currPoll.question,
            options: nextOptions,
            allowMultiple: Boolean(currPoll.allowMultiple),
            totalVotes: nextTotalVotes,
            expiresAt: currPoll.expiresAt ?? null,
          },
          updatedAt: serverTimestamp(),
        });
      });

      setMyPollVotes((prev) => ({ ...prev, [post.id]: cleanSelections }));
      showToast('success', 'Vote recorded.');
    } catch (err) {
      if (err instanceof Error && err.message.includes('already voted')) {
        showToast('error', err.message);
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}/votes/${currentUser.uid}`);
    }
  };

  const toggleLike = async (post: Post) => {
    if (!currentUser) return;
    const alreadyLiked = likedPostIds.has(post.id);

    setLikedPostIds((prev) => {
      const next = new Set(prev);
      if (alreadyLiked) next.delete(post.id);
      else next.add(post.id);
      return next;
    });

    if (isDemoMode) {
      const delta = alreadyLiked ? -1 : 1;
      setPublicPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, likesCount: Math.max(0, p.likesCount + delta) } : p))
      );
      return;
    }

    if (!db) return;
    const likeRef = doc(db, 'posts', post.id, 'likes', currentUser.uid);
    const postRef = doc(db, 'posts', post.id);

    try {
      const batch = writeBatch(db);
      if (alreadyLiked) {
        batch.delete(likeRef);
        batch.update(postRef, {
          likesCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(likeRef, {
          userId: currentUser.uid,
          createdAt: serverTimestamp(),
        });
        batch.update(postRef, {
          likesCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      if (!alreadyLiked) {
        await sendNotification(post.authorId, 'like', post.id, `${currentUser.name} liked your post.`);
      }
    } catch (err) {
      setLikedPostIds((prev) => {
        const next = new Set(prev);
        if (alreadyLiked) next.add(post.id);
        else next.delete(post.id);
        return next;
      });
      handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}/likes/${currentUser.uid}`);
    }
  };

  const subscribeComments = useCallback(
    (postId: string) => {
      if (isDemoMode || !db) return () => {};
      const q = query(collection(db, 'posts', postId, 'comments'), where('postId', '==', postId), limit(50));
      return onSnapshot(
        q,
        (snap) => {
          const list = snap.docs
            .map((d) => {
              const x = d.data();
              return {
                ...x,
                id: x.id || d.id,
                createdAt: toMillis(x.createdAt),
                updatedAt: toMillis(x.updatedAt),
              } as PostComment;
            })
            .sort((a, b) => a.createdAt - b.createdAt);
          setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `posts/${postId}/comments`)
      );
    },
    [isDemoMode]
  );

  const addComment = async (post: Post, text: string) => {
    if (!currentUser) return;
    const clean = text.trim();
    if (!clean) throw new Error('Comment cannot be empty.');
    if (clean.length > VALIDATION_LIMITS.COMMENT_TEXT_MAX) {
      throw new Error(`Comment must be under ${VALIDATION_LIMITS.COMMENT_TEXT_MAX} characters.`);
    }

    const commentId = createId('cmt');
    const now = Date.now();

    if (isDemoMode) {
      const cmt: PostComment = {
        id: commentId,
        postId: post.id,
        authorId: currentUser.uid,
        authorName: currentUser.name,
        authorUsername: currentUser.username,
        authorAvatar: currentUser.avatarUrl,
        text: clean,
        createdAt: now,
        updatedAt: now,
      };
      setCommentsByPost((prev) => ({ ...prev, [post.id]: [...(prev[post.id] || []), cmt] }));
      setPublicPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, commentsCount: p.commentsCount + 1 } : p))
      );
      return;
    }

    if (!db) return;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'posts', post.id, 'comments', commentId), {
        id: commentId,
        postId: post.id,
        authorId: currentUser.uid,
        authorName: currentUser.name,
        authorUsername: currentUser.username,
        authorAvatar: currentUser.avatarUrl || '',
        text: clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'posts', post.id), {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await sendNotification(post.authorId, 'comment', post.id, `${currentUser.name} commented on your post.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `posts/${post.id}/comments/${commentId}`);
    }
  };

  const deleteComment = async (postId: string, commentId: string) => {
    if (isDemoMode) {
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: (prev[postId] || []).filter((c) => c.id !== commentId),
      }));
      setPublicPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, commentsCount: Math.max(0, p.commentsCount - 1) } : p))
      );
      return;
    }
    if (!db) return;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'posts', postId, 'comments', commentId));
      batch.update(doc(db, 'posts', postId), {
        commentsCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${postId}/comments/${commentId}`);
    }
  };

  const sharePost = async (post: Post) => {
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(`${window.location.origin}/feed?post=${post.id}`);
      } catch {
        // ignore
      }
    }
    if (isDemoMode) {
      setPublicPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, sharesCount: p.sharesCount + 1 } : p))
      );
      showToast('success', 'Post link copied & shared.');
      return;
    }
    if (!db) return;
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        sharesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'Post link copied & shared.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${post.id}`);
    }
  };

  // --- STORIES & STORY HIGHLIGHTS ---
  const createStory = async ({ caption, gradient, mediaFile }: CreateStoryInput) => {
    if (!currentUser) return;
    const cleanCaption = caption.trim().slice(0, VALIDATION_LIMITS.STORY_CAPTION_MAX);
    if (!cleanCaption && !mediaFile) {
      throw new Error('Add a caption or select a photo for your story.');
    }

    let mediaUrl = '';
    let mediaType: 'image' | 'text' = 'text';
    if (mediaFile) {
      const check = validateMediaFile(mediaFile, 'image');
      if (!check.valid) throw new Error(check.error);
      mediaType = 'image';
      mediaUrl = isDemoMode
        ? URL.createObjectURL(mediaFile)
        : await uploadMediaFile(mediaFile, `stories/${currentUser.uid}`);
    }

    const storyId = createId('sty');
    const isAccountPrivate = Boolean(currentUser.isPrivate);

    if (isDemoMode) {
      setPublicStories((prev) => [
        {
          id: storyId,
          authorId: currentUser.uid,
          authorName: currentUser.name,
          authorUsername: currentUser.username,
          authorAvatar: currentUser.avatarUrl,
          authorIsPrivate: isAccountPrivate,
          mediaUrl,
          mediaType,
          caption: cleanCaption,
          gradient,
          createdAt: Date.now(),
        },
        ...prev,
      ]);
      showToast('success', 'Story added.');
      return;
    }

    if (!db) return;
    try {
      await setDoc(doc(db, 'stories', storyId), {
        id: storyId,
        authorId: currentUser.uid,
        authorName: currentUser.name,
        authorUsername: currentUser.username,
        authorAvatar: currentUser.avatarUrl || '',
        authorIsPrivate: isAccountPrivate,
        mediaUrl,
        mediaType,
        caption: cleanCaption,
        gradient,
        createdAt: serverTimestamp(),
      });
      const nextPostIds = ownPosts.filter((p) => p.audience !== 'only_me').map((p) => p.id);
      const nextStoryIds = [storyId, ...ownStories.map((s) => s.id)];
      await syncUserPostRefs(currentUser.uid, nextPostIds, nextStoryIds);
      showToast('success', 'Story added.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stories/${storyId}`);
    }
  };

  const deleteStory = async (storyId: string) => {
    if (isDemoMode) {
      setPublicStories((prev) => prev.filter((s) => s.id !== storyId));
      setOwnStories((prev) => prev.filter((s) => s.id !== storyId));
      return;
    }
    if (!db || !currentUser) return;
    try {
      await deleteDoc(doc(db, 'stories', storyId));
      await syncUserPostRefs(
        currentUser.uid,
        ownPosts.filter((p) => p.audience !== 'only_me').map((p) => p.id),
        ownStories.filter((s) => s.id !== storyId).map((s) => s.id)
      );
      showToast('info', 'Story removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `stories/${storyId}`);
    }
  };

  const fetchUserHighlights = useCallback(
    async (targetUid: string): Promise<StoryHighlight[]> => {
      const canSeePrivate =
        currentUser?.uid === targetUid ||
        isAdmin ||
        followingUidSet.has(targetUid) ||
        friendUidSet.has(targetUid);

      if (isDemoMode) {
        return storyHighlights
          .filter((h) => {
            if (h.ownerId !== targetUid) return false;
            if (h.ownerId === currentUser?.uid || isAdmin) return true;
            if (h.visibility === 'public') return canSeePrivate || !users.find((u) => u.uid === targetUid)?.isPrivate;
            if (h.visibility === 'followers') return followingUidSet.has(targetUid);
            if (h.visibility === 'friends') return friendUidSet.has(targetUid);
            return false;
          })
          .sort((a, b) => a.order - b.order);
      }

      if (!db) return [];
      try {
        if (currentUser?.uid === targetUid || isAdmin) {
          const snap = await getDocs(
            query(collection(db, 'storyHighlights'), where('ownerId', '==', targetUid), limit(30))
          );
          return snap.docs.map((d) => mapHighlightDoc(d.id, d.data())).sort((a, b) => a.order - b.order);
        }
        const snap = await getDocs(
          query(
            collection(db, 'storyHighlights'),
            where('ownerId', '==', targetUid),
            where('visibility', '==', 'public'),
            limit(30)
          )
        );
        return snap.docs.map((d) => mapHighlightDoc(d.id, d.data())).sort((a, b) => a.order - b.order);
      } catch {
        return storyHighlights.filter((h) => h.ownerId === targetUid);
      }
    },
    [currentUser?.uid, isAdmin, isDemoMode, storyHighlights, followingUidSet, friendUidSet, users]
  );

  const createHighlight = async (
    title: string,
    visibility: StoryHighlight['visibility'],
    coverFile?: File | null,
    initialStory?: Story | null
  ): Promise<StoryHighlight | null> => {
    if (!currentUser) return null;
    const cleanTitle = title.trim().slice(0, VALIDATION_LIMITS.HIGHLIGHT_TITLE_MAX);
    if (!cleanTitle) throw new Error('Highlight title is required.');

    let coverUrl = initialStory?.mediaUrl || '';
    if (coverFile) {
      const check = validateMediaFile(coverFile, 'image');
      if (!check.valid) throw new Error(check.error);
      coverUrl = isDemoMode
        ? URL.createObjectURL(coverFile)
        : await uploadMediaFile(coverFile, `highlights/${currentUser.uid}`);
    }

    const highlightId = createId('hl');
    const items: StoryHighlightItem[] = initialStory
      ? [
          {
            storyId: initialStory.id,
            mediaUrl: initialStory.mediaUrl,
            mediaType: initialStory.mediaType,
            caption: initialStory.caption,
            gradient: initialStory.gradient,
            createdAt: initialStory.createdAt,
          },
        ]
      : [];
    const order = ownHighlights.length;
    const now = Date.now();
    const created: StoryHighlight = {
      id: highlightId,
      ownerId: currentUser.uid,
      title: cleanTitle,
      coverUrl,
      visibility,
      order,
      items,
      createdAt: now,
      updatedAt: now,
    };

    if (isDemoMode) {
      setOwnHighlights((prev) => [...prev, created]);
      if (visibility === 'public') setPublicHighlights((prev) => [...prev, created]);
      showToast('success', 'Story highlight created.');
      return created;
    }

    if (!db) return null;
    try {
      await setDoc(doc(db, 'storyHighlights', highlightId), {
        id: highlightId,
        ownerId: currentUser.uid,
        title: cleanTitle,
        coverUrl,
        visibility,
        order,
        items,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'Story highlight created.');
      return created;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `storyHighlights/${highlightId}`);
    }
  };

  const updateHighlight = async (
    highlightId: string,
    updates: Partial<Pick<StoryHighlight, 'title' | 'visibility' | 'order' | 'items'>>,
    coverFile?: File | null
  ) => {
    if (!currentUser) return;
    let nextCoverUrl: string | undefined;
    if (coverFile) {
      const check = validateMediaFile(coverFile, 'image');
      if (!check.valid) throw new Error(check.error);
      nextCoverUrl = isDemoMode
        ? URL.createObjectURL(coverFile)
        : await uploadMediaFile(coverFile, `highlights/${currentUser.uid}`);
    }

    const cleanUpdates: Record<string, any> = {};
    if (updates.title !== undefined) {
      const t = updates.title.trim().slice(0, VALIDATION_LIMITS.HIGHLIGHT_TITLE_MAX);
      if (!t) throw new Error('Highlight title cannot be empty.');
      cleanUpdates.title = t;
    }
    if (updates.visibility !== undefined) cleanUpdates.visibility = updates.visibility;
    if (updates.order !== undefined) cleanUpdates.order = updates.order;
    if (updates.items !== undefined) {
      cleanUpdates.items = updates.items.slice(0, VALIDATION_LIMITS.HIGHLIGHT_ITEMS_MAX);
    }
    if (nextCoverUrl !== undefined) cleanUpdates.coverUrl = nextCoverUrl;

    if (isDemoMode) {
      const apply = (list: StoryHighlight[]) =>
        list.map((h) => (h.id === highlightId ? { ...h, ...cleanUpdates, updatedAt: Date.now() } : h));
      setOwnHighlights(apply);
      setPublicHighlights(apply);
      showToast('success', 'Highlight updated.');
      return;
    }

    if (!db) return;
    try {
      await updateDoc(doc(db, 'storyHighlights', highlightId), {
        ...cleanUpdates,
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'Highlight updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `storyHighlights/${highlightId}`);
    }
  };

  const addStoryToHighlight = async (highlightId: string, story: Story) => {
    const hl = storyHighlights.find((h) => h.id === highlightId);
    if (!hl) return;
    if (hl.items.some((i) => i.storyId === story.id)) {
      showToast('info', 'This story is already saved in that highlight.');
      return;
    }
    if (hl.items.length >= VALIDATION_LIMITS.HIGHLIGHT_ITEMS_MAX) {
      throw new Error(`Highlights can hold up to ${VALIDATION_LIMITS.HIGHLIGHT_ITEMS_MAX} stories.`);
    }
    const nextItems: StoryHighlightItem[] = [
      ...hl.items,
      {
        storyId: story.id,
        mediaUrl: story.mediaUrl,
        mediaType: story.mediaType,
        caption: story.caption,
        gradient: story.gradient,
        createdAt: story.createdAt,
      },
    ];
    await updateHighlight(highlightId, { items: nextItems });
  };

  const removeStoryFromHighlight = async (highlightId: string, storyId: string) => {
    const hl = storyHighlights.find((h) => h.id === highlightId);
    if (!hl) return;
    await updateHighlight(highlightId, {
      items: hl.items.filter((i) => i.storyId !== storyId),
    });
  };

  const reorderHighlights = async (orderedIds: string[]) => {
    if (!currentUser) return;
    if (isDemoMode) {
      const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
      setOwnHighlights((prev) =>
        prev
          .map((h) => (orderMap.has(h.id) ? { ...h, order: orderMap.get(h.id)! } : h))
          .sort((a, b) => a.order - b.order)
      );
      setPublicHighlights((prev) =>
        prev
          .map((h) => (orderMap.has(h.id) ? { ...h, order: orderMap.get(h.id)! } : h))
          .sort((a, b) => a.order - b.order)
      );
      return;
    }
    if (!db) return;
    const firestoreDb = db;
    try {
      const batch = writeBatch(firestoreDb);
      orderedIds.forEach((id, idx) => {
        batch.update(doc(firestoreDb, 'storyHighlights', id), {
          order: idx,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'storyHighlights');
    }
  };

  const deleteHighlight = async (highlightId: string) => {
    if (isDemoMode) {
      setOwnHighlights((prev) => prev.filter((h) => h.id !== highlightId));
      setPublicHighlights((prev) => prev.filter((h) => h.id !== highlightId));
      showToast('info', 'Highlight deleted.');
      return;
    }
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'storyHighlights', highlightId));
      showToast('info', 'Highlight deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `storyHighlights/${highlightId}`);
    }
  };

  // --- PROFILE, PRIVACY & INTERESTS ---
  const updateUserProfile = async (input: UpdateProfileInput) => {
    if (!currentUser) return;
    const cleanName = input.name.trim().slice(0, VALIDATION_LIMITS.NAME_MAX);
    const cleanUsername = input.username.trim();
    const cleanBio = input.bio.trim().slice(0, VALIDATION_LIMITS.BIO_MAX);
    const cleanLocation = input.location.trim().slice(0, VALIDATION_LIMITS.LOCATION_MAX);

    if (!cleanName) throw new Error('Name is required.');
    if (
      cleanUsername.length < VALIDATION_LIMITS.USERNAME_MIN ||
      !VALIDATION_LIMITS.USERNAME_REGEX.test(cleanUsername)
    ) {
      throw new Error('Username must be 3–30 characters using letters, numbers, underscores, or periods.');
    }

    let avatarUrl = currentUser.avatarUrl;
    let coverUrl = currentUser.coverUrl;

    if (input.avatarFile) {
      const check = validateMediaFile(input.avatarFile, 'image');
      if (!check.valid) throw new Error(check.error);
      avatarUrl = isDemoMode
        ? URL.createObjectURL(input.avatarFile)
        : await uploadMediaFile(input.avatarFile, `users/${currentUser.uid}`);
    }
    if (input.coverFile) {
      const check = validateMediaFile(input.coverFile, 'image');
      if (!check.valid) throw new Error(check.error);
      coverUrl = isDemoMode
        ? URL.createObjectURL(input.coverFile)
        : await uploadMediaFile(input.coverFile, `users/${currentUser.uid}`);
    }

    if (isDemoMode) {
      const updates: Partial<UserPublic> = {
        name: cleanName,
        nameLower: cleanName.toLowerCase(),
        username: cleanUsername,
        usernameLower: cleanUsername.toLowerCase(),
        bio: cleanBio,
        location: cleanLocation,
        avatarUrl,
        coverUrl,
      };
      updateCurrentDemoUser(updates);
      setUsers((prev) => prev.map((u) => (u.uid === currentUser.uid ? { ...u, ...updates } : u)));
      showToast('success', 'Profile saved.');
      return;
    }

    if (!db) return;
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        name: cleanName,
        nameLower: cleanName.toLowerCase(),
        username: cleanUsername,
        usernameLower: cleanUsername.toLowerCase(),
        bio: cleanBio,
        location: cleanLocation,
        avatarUrl,
        coverUrl,
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'Profile saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
    }
  };

  const updateUserSettings = async (privacy: PrivacySettings, notifSettings: NotificationSettings) => {
    if (!currentUser) return;
    if (isDemoMode) {
      updateCurrentDemoPrivate({ privacy, notifications: notifSettings });
      showToast('success', 'Settings updated.');
      return;
    }
    if (!db) return;
    try {
      await updateDoc(doc(db, 'userPrivate', currentUser.uid), {
        privacy,
        notifications: {
          friendRequests: notifSettings.friendRequests,
          likes: notifSettings.likes,
          comments: notifSettings.comments,
          messages: notifSettings.messages,
          follows: notifSettings.follows ?? true,
          followRequests: notifSettings.followRequests ?? true,
        },
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'Settings updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `userPrivate/${currentUser.uid}`);
    }
  };

  const toggleAccountPrivacy = async (isPrivate: boolean) => {
    if (!currentUser) return;

    if (isDemoMode) {
      updateCurrentDemoUser({ isPrivate });
      setUsers((prev) => prev.map((u) => (u.uid === currentUser.uid ? { ...u, isPrivate } : u)));
      setPublicPosts((prev) =>
        prev.map((p) => {
          if (p.authorId !== currentUser.uid) return p;
          const nextAud =
            p.audience === 'only_me' || p.audience === 'friends'
              ? p.audience
              : isPrivate
              ? 'followers'
              : 'public';
          return { ...p, authorIsPrivate: isPrivate, audience: nextAud };
        })
      );
      setPublicStories((prev) =>
        prev.map((s) => (s.authorId === currentUser.uid ? { ...s, authorIsPrivate: isPrivate } : s))
      );
      setDemoFollows((prev) =>
        prev.map((f) =>
          f.followingId === currentUser.uid ? { ...f, followingIsPrivate: isPrivate } : f
        )
      );
      showToast(
        'success',
        isPrivate
          ? 'Your account is now private. Only approved followers can see your posts and stories.'
          : 'Your account is now public.'
      );
      return;
    }

    if (!db) return;
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        isPrivate,
        updatedAt: serverTimestamp(),
      });

      const batch = writeBatch(db);
      ownPosts.forEach((p) => {
        const nextAudience: PostAudience =
          p.audience === 'only_me' || p.audience === 'friends'
            ? p.audience
            : isPrivate
            ? 'followers'
            : 'public';
        batch.update(doc(db!, 'posts', p.id), {
          authorIsPrivate: isPrivate,
          audience: nextAudience,
          updatedAt: serverTimestamp(),
        });
      });
      ownStories.forEach((s) => {
        batch.update(doc(db!, 'stories', s.id), {
          authorIsPrivate: isPrivate,
        });
      });
      batch.set(doc(db, 'userPostRefs', currentUser.uid), {
        uid: currentUser.uid,
        postIds: ownPosts.filter((p) => p.audience !== 'only_me').map((p) => p.id).slice(0, 100),
        storyIds: ownStories.map((s) => s.id).slice(0, 50),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      showToast(
        'success',
        isPrivate
          ? 'Your account is now private. Only approved followers can see your posts and stories.'
          : 'Your account is now public.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
    }
  };

  const updateInterests = async (tags: string[]) => {
    if (!currentUser) return;
    const cleanTags = Array.from(new Set(tags)).slice(0, 15);
    await persistDiscoveryState({
      ...discoveryState,
      uid: currentUser.uid,
      interestTags: cleanTags,
      updatedAt: Date.now(),
    });
    if (isDemoMode) {
      updateCurrentDemoUser({ interests: cleanTags });
      setUsers((prev) => prev.map((u) => (u.uid === currentUser.uid ? { ...u, interests: cleanTags } : u)));
      showToast('success', 'Discovery interests updated.');
      return;
    }
    if (!db) return;
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        interests: cleanTags,
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'Discovery interests updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
    }
  };

  // --- FOLLOWERS & FOLLOWING ---
  const followUser = async (target: UserPublic) => {
    if (!currentUser) return;
    if (target.uid === currentUser.uid) {
      showToast('error', 'You cannot follow yourself.');
      return;
    }
    if (followingUidSet.has(target.uid)) return;

    const followId = `${currentUser.uid}_${target.uid}`;
    const now = Date.now();

    if (target.isPrivate) {
      const existingPending = followRequests.find(
        (r) => r.fromUid === currentUser.uid && r.toUid === target.uid && r.status === 'pending'
      );
      if (existingPending) return;

      if (isDemoMode) {
        const req: FollowRequest = {
          id: followId,
          fromUid: currentUser.uid,
          fromName: currentUser.name,
          fromUsername: currentUser.username,
          fromAvatar: currentUser.avatarUrl,
          toUid: target.uid,
          toName: target.name,
          toUsername: target.username,
          toAvatar: target.avatarUrl,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        };
        setOutgoingFollowReqs((prev) => [...prev.filter((r) => r.id !== followId), req]);
        showToast('success', `Follow request sent to ${target.name}.`);
        return;
      }

      if (!db) return;
      try {
        await setDoc(doc(db, 'followRequests', followId), {
          id: followId,
          fromUid: currentUser.uid,
          fromName: currentUser.name,
          fromUsername: currentUser.username,
          fromAvatar: currentUser.avatarUrl || '',
          toUid: target.uid,
          toName: target.name,
          toUsername: target.username,
          toAvatar: target.avatarUrl || '',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await sendNotification(
          target.uid,
          'follow_request',
          followId,
          `${currentUser.name} requested to follow you.`
        );
        showToast('success', `Follow request sent to ${target.name}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `followRequests/${followId}`);
      }
      return;
    }

    if (isDemoMode) {
      const edge: Follow = {
        id: followId,
        followerId: currentUser.uid,
        followerName: currentUser.name,
        followerUsername: currentUser.username,
        followerAvatar: currentUser.avatarUrl,
        followingId: target.uid,
        followingName: target.name,
        followingUsername: target.username,
        followingAvatar: target.avatarUrl,
        followingIsPrivate: false,
        createdAt: now,
      };
      setDemoFollows((prev) => [...prev.filter((f) => f.id !== followId), edge]);
      setMyFollowingEdges((prev) => [...prev.filter((f) => f.id !== followId), edge]);
      updateCurrentDemoUser({ followingCount: (currentUser.followingCount || 0) + 1 });
      setUsers((prev) =>
        prev.map((u) => {
          if (u.uid === currentUser.uid) return { ...u, followingCount: (u.followingCount || 0) + 1 };
          if (u.uid === target.uid) return { ...u, followersCount: (u.followersCount || 0) + 1 };
          return u;
        })
      );
      showToast('success', `You are now following ${target.name}.`);
      return;
    }

    if (!db) return;
    const firestoreDb = db;
    try {
      let created = false;
      await runTransaction(firestoreDb, async (tx) => {
        const followRef = doc(firestoreDb, 'follows', followId);
        const targetRef = doc(firestoreDb, 'users', target.uid);
        const meRef = doc(firestoreDb, 'users', currentUser.uid);

        const [followSnap, targetSnap, meSnap] = await Promise.all([
          tx.get(followRef),
          tx.get(targetRef),
          tx.get(meRef),
        ]);
        if (followSnap.exists()) return;
        if (targetSnap.data()?.isPrivate) {
          throw new Error('This account switched to private. Refresh to send a follow request.');
        }

        const currTargetFollowers = Number(targetSnap.data()?.followersCount || 0);
        const currMyFollowing = Number(meSnap.data()?.followingCount || 0);

        tx.set(followRef, {
          id: followId,
          followerId: currentUser.uid,
          followerName: currentUser.name,
          followerUsername: currentUser.username,
          followerAvatar: currentUser.avatarUrl || '',
          followingId: target.uid,
          followingName: target.name,
          followingUsername: target.username,
          followingAvatar: target.avatarUrl || '',
          followingIsPrivate: false,
          createdAt: serverTimestamp(),
        });
        tx.update(targetRef, {
          followersCount: currTargetFollowers + 1,
          updatedAt: serverTimestamp(),
        });
        tx.update(meRef, {
          followingCount: currMyFollowing + 1,
          updatedAt: serverTimestamp(),
        });
        created = true;
      });

      if (created) {
        await sendNotification(
          target.uid,
          'follow',
          followId,
          `${currentUser.name} started following you.`
        );
        showToast('success', `You are now following ${target.name}.`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `follows/${followId}`);
    }
  };

  const unfollowUser = async (targetUid: string) => {
    if (!currentUser) return;
    const followId = `${currentUser.uid}_${targetUid}`;

    if (isDemoMode) {
      if (!followingUidSet.has(targetUid)) return;
      setDemoFollows((prev) => prev.filter((f) => f.id !== followId));
      setMyFollowingEdges((prev) => prev.filter((f) => f.id !== followId));
      updateCurrentDemoUser({ followingCount: Math.max(0, (currentUser.followingCount || 0) - 1) });
      setUsers((prev) =>
        prev.map((u) => {
          if (u.uid === currentUser.uid) {
            return { ...u, followingCount: Math.max(0, (u.followingCount || 0) - 1) };
          }
          if (u.uid === targetUid) {
            return { ...u, followersCount: Math.max(0, (u.followersCount || 0) - 1) };
          }
          return u;
        })
      );
      showToast('info', 'Unfollowed.');
      return;
    }

    if (!db) return;
    const firestoreDb = db;
    try {
      await runTransaction(firestoreDb, async (tx) => {
        const followRef = doc(firestoreDb, 'follows', followId);
        const targetRef = doc(firestoreDb, 'users', targetUid);
        const meRef = doc(firestoreDb, 'users', currentUser.uid);

        const [followSnap, targetSnap, meSnap] = await Promise.all([
          tx.get(followRef),
          tx.get(targetRef),
          tx.get(meRef),
        ]);
        if (!followSnap.exists()) return;

        tx.delete(followRef);
        const currTargetFollowers = Number(targetSnap.data()?.followersCount || 0);
        if (currTargetFollowers > 0) {
          tx.update(targetRef, {
            followersCount: currTargetFollowers - 1,
            updatedAt: serverTimestamp(),
          });
        }
        const currMyFollowing = Number(meSnap.data()?.followingCount || 0);
        if (currMyFollowing > 0) {
          tx.update(meRef, {
            followingCount: currMyFollowing - 1,
            updatedAt: serverTimestamp(),
          });
        }
      });
      showToast('info', 'Unfollowed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `follows/${followId}`);
    }
  };

  const removeFollower = async (followerUid: string) => {
    if (!currentUser) return;
    const followId = `${followerUid}_${currentUser.uid}`;

    if (isDemoMode) {
      if (!followerUidSet.has(followerUid)) return;
      setDemoFollows((prev) => prev.filter((f) => f.id !== followId));
      setMyFollowerEdges((prev) => prev.filter((f) => f.id !== followId));
      updateCurrentDemoUser({ followersCount: Math.max(0, (currentUser.followersCount || 0) - 1) });
      setUsers((prev) =>
        prev.map((u) => {
          if (u.uid === currentUser.uid) {
            return { ...u, followersCount: Math.max(0, (u.followersCount || 0) - 1) };
          }
          if (u.uid === followerUid) {
            return { ...u, followingCount: Math.max(0, (u.followingCount || 0) - 1) };
          }
          return u;
        })
      );
      showToast('info', 'Follower removed.');
      return;
    }

    if (!db) return;
    const firestoreDb = db;
    try {
      await runTransaction(firestoreDb, async (tx) => {
        const followRef = doc(firestoreDb, 'follows', followId);
        const followerRef = doc(firestoreDb, 'users', followerUid);
        const meRef = doc(firestoreDb, 'users', currentUser.uid);

        const [followSnap, followerSnap, meSnap] = await Promise.all([
          tx.get(followRef),
          tx.get(followerRef),
          tx.get(meRef),
        ]);
        if (!followSnap.exists()) return;

        tx.delete(followRef);
        const currMyFollowers = Number(meSnap.data()?.followersCount || 0);
        if (currMyFollowers > 0) {
          tx.update(meRef, {
            followersCount: currMyFollowers - 1,
            updatedAt: serverTimestamp(),
          });
        }
        const currFollowerFollowing = Number(followerSnap.data()?.followingCount || 0);
        if (currFollowerFollowing > 0) {
          tx.update(followerRef, {
            followingCount: currFollowerFollowing - 1,
            updatedAt: serverTimestamp(),
          });
        }
      });
      await sendNotification(
        followerUid,
        'system',
        followId,
        `${currentUser.name} removed you from their followers.`
      );
      showToast('info', 'Follower removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `follows/${followId}`);
    }
  };

  const acceptFollowRequest = async (req: FollowRequest) => {
    if (!currentUser) return;
    const followId = `${req.fromUid}_${currentUser.uid}`;
    const now = Date.now();

    if (isDemoMode) {
      setIncomingFollowReqs((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: 'accepted', updatedAt: now } : r))
      );
      const edge: Follow = {
        id: followId,
        followerId: req.fromUid,
        followerName: req.fromName,
        followerUsername: req.fromUsername,
        followerAvatar: req.fromAvatar,
        followingId: currentUser.uid,
        followingName: currentUser.name,
        followingUsername: currentUser.username,
        followingAvatar: currentUser.avatarUrl,
        followingIsPrivate: Boolean(currentUser.isPrivate),
        createdAt: now,
      };
      setDemoFollows((prev) => [...prev.filter((f) => f.id !== followId), edge]);
      setMyFollowerEdges((prev) => [...prev.filter((f) => f.id !== followId), edge]);
      updateCurrentDemoUser({ followersCount: (currentUser.followersCount || 0) + 1 });
      setUsers((prev) =>
        prev.map((u) => {
          if (u.uid === currentUser.uid) return { ...u, followersCount: (u.followersCount || 0) + 1 };
          if (u.uid === req.fromUid) return { ...u, followingCount: (u.followingCount || 0) + 1 };
          return u;
        })
      );
      showToast('success', `${req.fromName} is now following you.`);
      return;
    }

    if (!db) return;
    try {
      const [meSnap, fromSnap] = await Promise.all([
        getDoc(doc(db, 'users', currentUser.uid)),
        getDoc(doc(db, 'users', req.fromUid)),
      ]);
      const currMyFollowers = Number(meSnap.data()?.followersCount || 0);
      const currFromFollowing = Number(fromSnap.data()?.followingCount || 0);

      const batch = writeBatch(db);
      batch.update(doc(db, 'followRequests', req.id), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'follows', followId), {
        id: followId,
        followerId: req.fromUid,
        followerName: req.fromName,
        followerUsername: req.fromUsername,
        followerAvatar: req.fromAvatar || '',
        followingId: currentUser.uid,
        followingName: currentUser.name,
        followingUsername: currentUser.username,
        followingAvatar: currentUser.avatarUrl || '',
        followingIsPrivate: Boolean(currentUser.isPrivate),
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', currentUser.uid), {
        followersCount: currMyFollowers + 1,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', req.fromUid), {
        followingCount: currFromFollowing + 1,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      await sendNotification(
        req.fromUid,
        'follow_accept',
        followId,
        `${currentUser.name} accepted your follow request.`
      );
      showToast('success', `${req.fromName} is now following you.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `follows/${followId}`);
    }
  };

  const rejectFollowRequest = async (req: FollowRequest) => {
    if (isDemoMode) {
      setIncomingFollowReqs((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: 'rejected' } : r))
      );
      showToast('info', 'Follow request declined.');
      return;
    }
    if (!db) return;
    try {
      await updateDoc(doc(db, 'followRequests', req.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      showToast('info', 'Follow request declined.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `followRequests/${req.id}`);
    }
  };

  const cancelFollowRequest = async (req: FollowRequest) => {
    if (isDemoMode) {
      setOutgoingFollowReqs((prev) => prev.filter((r) => r.id !== req.id));
      setIncomingFollowReqs((prev) => prev.filter((r) => r.id !== req.id));
      showToast('info', 'Follow request canceled.');
      return;
    }
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'followRequests', req.id));
      showToast('info', 'Follow request canceled.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `followRequests/${req.id}`);
    }
  };

  const fetchProfileFollows = useCallback(
    async (targetUid: string): Promise<{ followers: Follow[]; following: Follow[] }> => {
      if (isDemoMode) {
        return {
          followers: demoFollows.filter((f) => f.followingId === targetUid),
          following: demoFollows.filter((f) => f.followerId === targetUid),
        };
      }
      if (!db) return { followers: [], following: [] };
      try {
        const [followersSnap, followingSnap] = await Promise.all([
          getDocs(query(collection(db, 'follows'), where('followingId', '==', targetUid), limit(200))),
          getDocs(query(collection(db, 'follows'), where('followerId', '==', targetUid), limit(200))),
        ]);
        return {
          followers: followersSnap.docs.map((d) => mapFollowDoc(d.id, d.data())),
          following: followingSnap.docs.map((d) => mapFollowDoc(d.id, d.data())),
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'follows');
      }
    },
    [isDemoMode, demoFollows]
  );

  const fetchMutualFriends = useCallback(
    async (targetUid: string): Promise<ProfileUserLite[]> => {
      if (!currentUser || targetUid === currentUser.uid) return [];
      const myFriendIds = Array.from(friendUidSet).filter((id) => id !== targetUid);
      if (myFriendIds.length === 0) return [];

      if (isDemoMode) {
        const targetFriendSet = new Set<string>();
        friendships.forEach((f) => {
          if (f.userA === targetUid) targetFriendSet.add(f.userB);
          else if (f.userB === targetUid) targetFriendSet.add(f.userA);
        });
        return myFriendIds
          .filter((id) => targetFriendSet.has(id))
          .map((id) => {
            const u = users.find((x) => x.uid === id);
            return u
              ? { uid: u.uid, name: u.name, username: u.username, avatarUrl: u.avatarUrl }
              : null;
          })
          .filter((x): x is ProfileUserLite => Boolean(x));
      }

      if (!db) return [];
      const firestoreDb = db;
      const checks = await Promise.all(
        myFriendIds.slice(0, 50).map(async (fUid) => {
          try {
            const snap = await getDoc(
              doc(firestoreDb, 'friendships', deterministicPairId(fUid, targetUid))
            );
            if (!snap.exists()) return null;
            const u = users.find((x) => x.uid === fUid);
            if (u) {
              return { uid: u.uid, name: u.name, username: u.username, avatarUrl: u.avatarUrl };
            }
            const d = snap.data();
            const isA = d.userA === fUid;
            return {
              uid: fUid,
              name: isA ? d.userAName : d.userBName,
              username: isA ? d.userAUsername : d.userBUsername,
              avatarUrl: isA ? d.userAAvatar : d.userBAvatar,
            };
          } catch {
            return null;
          }
        })
      );
      return checks.filter((x): x is ProfileUserLite => Boolean(x));
    },
    [currentUser, friendUidSet, isDemoMode, friendships, users]
  );

  // --- FRIENDS ---
  const sendFriendRequest = async (target: UserPublic) => {
    if (!currentUser || target.uid === currentUser.uid) return;
    if (friendUidSet.has(target.uid)) return;
    const reqId = `${currentUser.uid}_${target.uid}`;
    const now = Date.now();

    if (isDemoMode) {
      const req: FriendRequest = {
        id: reqId,
        fromUid: currentUser.uid,
        fromName: currentUser.name,
        fromUsername: currentUser.username,
        fromAvatar: currentUser.avatarUrl,
        toUid: target.uid,
        toName: target.name,
        toUsername: target.username,
        toAvatar: target.avatarUrl,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      setOutgoingReqs((prev) => [...prev.filter((r) => r.id !== reqId), req]);
      showToast('success', `Friend request sent to ${target.name}.`);
      return;
    }

    if (!db) return;
    try {
      await setDoc(doc(db, 'friendRequests', reqId), {
        id: reqId,
        fromUid: currentUser.uid,
        fromName: currentUser.name,
        fromUsername: currentUser.username,
        fromAvatar: currentUser.avatarUrl || '',
        toUid: target.uid,
        toName: target.name,
        toUsername: target.username,
        toAvatar: target.avatarUrl || '',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await sendNotification(
        target.uid,
        'friend_request',
        reqId,
        `${currentUser.name} sent you a friend request.`
      );
      showToast('success', `Friend request sent to ${target.name}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `friendRequests/${reqId}`);
    }
  };

  const acceptFriendRequest = async (req: FriendRequest) => {
    if (!currentUser) return;
    const pairId = deterministicPairId(req.fromUid, req.toUid);
    const isCurrentA = currentUser.uid < req.fromUid;

    if (isDemoMode) {
      setIncomingReqs((prev) => prev.map((r) => (r.id === req.id ? { ...r, status: 'accepted' } : r)));
      const newFriendship: Friendship = {
        id: pairId,
        users: isCurrentA ? [currentUser.uid, req.fromUid] : [req.fromUid, currentUser.uid],
        userA: isCurrentA ? currentUser.uid : req.fromUid,
        userB: isCurrentA ? req.fromUid : currentUser.uid,
        userAName: isCurrentA ? currentUser.name : req.fromName,
        userAUsername: isCurrentA ? currentUser.username : req.fromUsername,
        userAAvatar: isCurrentA ? currentUser.avatarUrl : req.fromAvatar,
        userBName: isCurrentA ? req.fromName : currentUser.name,
        userBUsername: isCurrentA ? req.fromUsername : currentUser.username,
        userBAvatar: isCurrentA ? req.fromAvatar : currentUser.avatarUrl,
        createdAt: Date.now(),
      };
      setFriendships((prev) => [...prev.filter((f) => f.id !== pairId), newFriendship]);
      updateCurrentDemoUser({ friendsCount: currentUser.friendsCount + 1 });
      setUsers((prev) =>
        prev.map((u) => {
          if (u.uid === currentUser.uid || u.uid === req.fromUid) {
            return { ...u, friendsCount: u.friendsCount + 1 };
          }
          return u;
        })
      );
      showToast('success', `You and ${req.fromName} are now friends.`);
      return;
    }

    if (!db) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'friendRequests', req.id), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'friendships', pairId), {
        id: pairId,
        users: isCurrentA ? [currentUser.uid, req.fromUid] : [req.fromUid, currentUser.uid],
        userA: isCurrentA ? currentUser.uid : req.fromUid,
        userB: isCurrentA ? req.fromUid : currentUser.uid,
        userAName: isCurrentA ? currentUser.name : req.fromName,
        userAUsername: isCurrentA ? currentUser.username : req.fromUsername,
        userAAvatar: (isCurrentA ? currentUser.avatarUrl : req.fromAvatar) || '',
        userBName: isCurrentA ? req.fromName : currentUser.name,
        userBUsername: isCurrentA ? req.fromUsername : currentUser.username,
        userBAvatar: (isCurrentA ? req.fromAvatar : currentUser.avatarUrl) || '',
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', currentUser.uid), {
        friendsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', req.fromUid), {
        friendsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await sendNotification(
        req.fromUid,
        'friend_accept',
        pairId,
        `${currentUser.name} accepted your friend request.`
      );
      showToast('success', `You and ${req.fromName} are now friends.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `friendships/${pairId}`);
    }
  };

  const rejectFriendRequest = async (req: FriendRequest) => {
    if (isDemoMode) {
      setIncomingReqs((prev) => prev.map((r) => (r.id === req.id ? { ...r, status: 'rejected' } : r)));
      showToast('info', 'Friend request declined.');
      return;
    }
    if (!db) return;
    try {
      await updateDoc(doc(db, 'friendRequests', req.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      showToast('info', 'Friend request declined.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `friendRequests/${req.id}`);
    }
  };

  const cancelFriendRequest = async (req: FriendRequest) => {
    if (isDemoMode) {
      setOutgoingReqs((prev) => prev.filter((r) => r.id !== req.id));
      setIncomingReqs((prev) => prev.filter((r) => r.id !== req.id));
      showToast('info', 'Friend request canceled.');
      return;
    }
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'friendRequests', req.id));
      showToast('info', 'Friend request canceled.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `friendRequests/${req.id}`);
    }
  };

  const removeFriend = async (friendUid: string) => {
    if (!currentUser) return;
    const pairId = deterministicPairId(currentUser.uid, friendUid);

    if (isDemoMode) {
      setFriendships((prev) => prev.filter((f) => f.id !== pairId));
      updateCurrentDemoUser({ friendsCount: Math.max(0, currentUser.friendsCount - 1) });
      setUsers((prev) =>
        prev.map((u) => {
          if (u.uid === currentUser.uid || u.uid === friendUid) {
            return { ...u, friendsCount: Math.max(0, u.friendsCount - 1) };
          }
          return u;
        })
      );
      showToast('info', 'Friend removed.');
      return;
    }

    if (!db) return;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'friendships', pairId));
      batch.update(doc(db, 'users', currentUser.uid), {
        friendsCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', friendUid), {
        friendsCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast('info', 'Friend removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `friendships/${pairId}`);
    }
  };

  // --- REAL-TIME MESSAGING & VOICE MESSAGES ---
  const openOrCreateConversation = async (target: UserPublic): Promise<string> => {
    if (!currentUser) throw new Error('Sign in required.');
    const convId = deterministicPairId(currentUser.uid, target.uid);
    const existingConv = conversations.find((c) => c.id === convId);
    if (existingConv) return convId;

    const pA = currentUser.uid < target.uid ? currentUser.uid : target.uid;
    const pB = currentUser.uid < target.uid ? target.uid : currentUser.uid;
    const participantInfo = {
      [currentUser.uid]: {
        name: currentUser.name,
        username: currentUser.username,
        avatarUrl: currentUser.avatarUrl || '',
      },
      [target.uid]: {
        name: target.name,
        username: target.username,
        avatarUrl: target.avatarUrl || '',
      },
    };

    if (isDemoMode) {
      const conv: Conversation = {
        id: convId,
        participants: [pA, pB],
        participantA: pA,
        participantB: pB,
        participantInfo,
        lastMessageText: '',
        lastMessageSenderId: currentUser.uid,
        unreadCounts: { [pA]: 0, [pB]: 0 },
        lastMessageAt: Date.now(),
        updatedAt: Date.now(),
      };
      setConversations((prev) => [conv, ...prev]);
      return convId;
    }

    if (!db) throw new Error('Firestore unavailable.');
    try {
      const snap = await getDoc(doc(db, 'conversations', convId));
      if (!snap.exists()) {
        await setDoc(doc(db, 'conversations', convId), {
          id: convId,
          participants: [pA, pB],
          participantA: pA,
          participantB: pB,
          participantInfo,
          lastMessageText: '',
          lastMessageSenderId: currentUser.uid,
          unreadCounts: { [pA]: 0, [pB]: 0 },
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return convId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
    }
  };

  const subscribeMessages = useCallback(
    (conversationId: string) => {
      if (isDemoMode || !db || !currentUser) return () => {};
      const uid = currentUser.uid;
      let sentList: ChatMessage[] = [];
      let receivedList: ChatMessage[] = [];

      const syncMerged = () => {
        const merged = new Map<string, ChatMessage>();
        [...sentList, ...receivedList].forEach((m) => merged.set(m.id, m));
        const sorted = Array.from(merged.values()).sort((a, b) => a.createdAt - b.createdAt);
        setMessagesByConv((prev) => ({ ...prev, [conversationId]: sorted }));
      };

      const msgCol = collection(db, 'conversations', conversationId, 'messages');
      const u1 = onSnapshot(
        query(msgCol, where('senderId', '==', uid), limit(100)),
        (snap) => {
          sentList = snap.docs.map((d) => {
            const x = d.data();
            return { ...x, id: x.id || d.id, createdAt: toMillis(x.createdAt) } as ChatMessage;
          });
          syncMerged();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${conversationId}/messages`)
      );

      const u2 = onSnapshot(
        query(msgCol, where('recipientId', '==', uid), limit(100)),
        (snap) => {
          receivedList = snap.docs.map((d) => {
            const x = d.data();
            return { ...x, id: x.id || d.id, createdAt: toMillis(x.createdAt) } as ChatMessage;
          });
          syncMerged();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${conversationId}/messages`)
      );

      return () => {
        u1();
        u2();
      };
    },
    [isDemoMode, currentUser?.uid]
  );

  const sendMessage = async (conversationId: string, recipient: UserPublic, text: string) => {
    if (!currentUser) return;
    const clean = text.trim();
    if (!clean) return;
    if (clean.length > VALIDATION_LIMITS.MESSAGE_TEXT_MAX) {
      throw new Error(`Message must be under ${VALIDATION_LIMITS.MESSAGE_TEXT_MAX} characters.`);
    }

    const msgId = createId('msg');
    const now = Date.now();

    if (isDemoMode) {
      const msg: ChatMessage = {
        id: msgId,
        conversationId,
        senderId: currentUser.uid,
        recipientId: recipient.uid,
        text: clean,
        messageType: 'text',
        read: false,
        createdAt: now,
      };
      setMessagesByConv((prev) => ({
        ...prev,
        [conversationId]: [...(prev[conversationId] || []), msg],
      }));
      setConversations((prev) =>
        prev
          .map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  lastMessageText: clean.slice(0, 500),
                  lastMessageSenderId: currentUser.uid,
                  lastMessageAt: now,
                  updatedAt: now,
                }
              : c
          )
          .sort((a, b) => b.lastMessageAt - a.lastMessageAt)
      );
      return;
    }

    if (!db) return;
    try {
      const convRef = doc(db, 'conversations', conversationId);
      const convSnap = await getDoc(convRef);
      const currentUnread = Number(convSnap.data()?.unreadCounts?.[recipient.uid] || 0);

      const batch = writeBatch(db);
      batch.set(doc(db, 'conversations', conversationId, 'messages', msgId), {
        id: msgId,
        conversationId,
        senderId: currentUser.uid,
        recipientId: recipient.uid,
        text: clean,
        messageType: 'text',
        read: false,
        createdAt: serverTimestamp(),
      });
      batch.update(convRef, {
        lastMessageText: clean.slice(0, 500),
        lastMessageSenderId: currentUser.uid,
        [`unreadCounts.${recipient.uid}`]: currentUnread + 1,
        [`unreadCounts.${currentUser.uid}`]: 0,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await sendNotification(
        recipient.uid,
        'message',
        conversationId,
        `${currentUser.name}: ${clean.slice(0, 80)}`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `conversations/${conversationId}/messages/${msgId}`);
    }
  };

  const sendVoiceMessage = async (
    conversationId: string,
    recipient: UserPublic,
    audioBlob: Blob,
    durationSec: number,
    waveform: number[]
  ) => {
    if (!currentUser) return;
    const ext = audioBlob.type.includes('ogg')
      ? 'ogg'
      : audioBlob.type.includes('mp4')
      ? 'm4a'
      : audioBlob.type.includes('wav')
      ? 'wav'
      : 'webm';
    const file = new File([audioBlob], `voice_${Date.now()}.${ext}`, {
      type: audioBlob.type || 'audio/webm',
    });
    const check = validateAudioFile(file);
    if (!check.valid) throw new Error(check.error);

    const audioUrl = isDemoMode
      ? URL.createObjectURL(audioBlob)
      : await uploadMediaFile(file, `voiceMessages/${conversationId}/${currentUser.uid}`);

    const msgId = createId('msg');
    const cleanDuration = Math.max(1, Math.min(600, Math.round(durationSec)));
    const label = `Voice message (${formatDurationLabel(cleanDuration)})`;
    const cleanWave = waveform.slice(0, 48).map((v) => Math.max(10, Math.min(100, Math.round(v))));
    const now = Date.now();

    if (isDemoMode) {
      const msg: ChatMessage = {
        id: msgId,
        conversationId,
        senderId: currentUser.uid,
        recipientId: recipient.uid,
        text: label,
        messageType: 'audio',
        audioUrl,
        audioDurationSec: cleanDuration,
        waveform: cleanWave,
        read: false,
        createdAt: now,
      };
      setMessagesByConv((prev) => ({
        ...prev,
        [conversationId]: [...(prev[conversationId] || []), msg],
      }));
      setConversations((prev) =>
        prev
          .map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  lastMessageText: label,
                  lastMessageSenderId: currentUser.uid,
                  lastMessageAt: now,
                  updatedAt: now,
                }
              : c
          )
          .sort((a, b) => b.lastMessageAt - a.lastMessageAt)
      );
      return;
    }

    if (!db) return;
    try {
      const convRef = doc(db, 'conversations', conversationId);
      const convSnap = await getDoc(convRef);
      const currentUnread = Number(convSnap.data()?.unreadCounts?.[recipient.uid] || 0);

      const batch = writeBatch(db);
      batch.set(doc(db, 'conversations', conversationId, 'messages', msgId), {
        id: msgId,
        conversationId,
        senderId: currentUser.uid,
        recipientId: recipient.uid,
        text: label,
        messageType: 'audio',
        audioUrl,
        audioDurationSec: cleanDuration,
        waveform: cleanWave,
        read: false,
        createdAt: serverTimestamp(),
      });
      batch.update(convRef, {
        lastMessageText: label,
        lastMessageSenderId: currentUser.uid,
        [`unreadCounts.${recipient.uid}`]: currentUnread + 1,
        [`unreadCounts.${currentUser.uid}`]: 0,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await sendNotification(
        recipient.uid,
        'message',
        conversationId,
        `${currentUser.name} sent a ${label.toLowerCase()}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `conversations/${conversationId}/messages/${msgId}`);
    }
  };

  const deleteMessage = async (conversationId: string, messageId: string) => {
    if (!currentUser) return;
    if (isDemoMode) {
      setMessagesByConv((prev) => ({
        ...prev,
        [conversationId]: (prev[conversationId] || []).filter((m) => m.id !== messageId),
      }));
      showToast('info', 'Message deleted.');
      return;
    }
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'conversations', conversationId, 'messages', messageId));
      showToast('info', 'Message deleted.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `conversations/${conversationId}/messages/${messageId}`);
    }
  };

  const markConversationRead = async (conversationId: string) => {
    if (!currentUser) return;
    const conv = conversations.find((c) => c.id === conversationId);
    if (!conv || !conv.unreadCounts?.[currentUser.uid]) return;

    if (isDemoMode) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, unreadCounts: { ...c.unreadCounts, [currentUser.uid]: 0 } }
            : c
        )
      );
      return;
    }

    if (!db) return;
    try {
      await updateDoc(doc(db, 'conversations', conversationId), {
        [`unreadCounts.${currentUser.uid}`]: 0,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}`);
    }
  };

  // --- NOTIFICATIONS ---
  const markNotificationRead = async (notifId: string) => {
    if (isDemoMode) {
      setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, read: true } : n)));
      return;
    }
    if (!db) return;
    try {
      await updateDoc(doc(db, 'notifications', notifId), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
    }
  };

  const markAllNotificationsRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;

    if (isDemoMode) {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      return;
    }
    if (!db) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        batch.update(doc(db!, 'notifications', n.id), { read: true });
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  };

  // --- DISCOVERY, SAVES, VIEWS & AI RECOMMENDATIONS ---
  const toggleSavePost = async (post: Post) => {
    if (!currentUser) return;
    const savedSet = new Set(discoveryState.savedPostIds);
    const alreadySaved = savedSet.has(post.id);
    if (alreadySaved) savedSet.delete(post.id);
    else savedSet.add(post.id);

    const nextSavedIds = Array.from(savedSet);
    await persistDiscoveryState({
      ...discoveryState,
      uid: currentUser.uid,
      savedPostIds: nextSavedIds,
      updatedAt: Date.now(),
    });

    const delta = alreadySaved ? -1 : 1;
    if (isDemoMode) {
      setPublicPosts((prev) =>
        prev.map((p) =>
          p.id === post.id ? { ...p, savesCount: Math.max(0, Number(p.savesCount || 0) + delta) } : p
        )
      );
      showToast('info', alreadySaved ? 'Removed from saved posts.' : 'Saved to your collection.');
      return;
    }

    if (!db) return;
    try {
      const nextCount = Math.max(0, Number(post.savesCount || 0) + delta);
      await updateDoc(doc(db, 'posts', post.id), {
        savesCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      showToast('info', alreadySaved ? 'Removed from saved posts.' : 'Saved to your collection.');
    } catch {
      // ignore counter mismatch if concurrent
    }
  };

  const recordPostView = useCallback(
    async (post: Post) => {
      if (!currentUser || recordedViewsRef.current.has(post.id)) return;
      recordedViewsRef.current.add(post.id);

      const viewedSet = new Set(discoveryState.viewedPostIds);
      viewedSet.add(post.id);
      const nextViewed = Array.from(viewedSet).slice(-180);

      if (isDemoMode) {
        setDiscoveryState((prev) => ({
          ...prev,
          uid: currentUser.uid,
          viewedPostIds: nextViewed,
          updatedAt: Date.now(),
        }));
        setPublicPosts((prev) =>
          prev.map((p) => (p.id === post.id ? { ...p, viewsCount: Number(p.viewsCount || 0) + 1 } : p))
        );
        return;
      }

      await persistDiscoveryState({
        ...discoveryState,
        uid: currentUser.uid,
        viewedPostIds: nextViewed,
        updatedAt: Date.now(),
      });

      if (!db) return;
      try {
        await updateDoc(doc(db, 'posts', post.id), {
          viewsCount: Number(post.viewsCount || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-critical view counter skip
      }
    },
    [currentUser, discoveryState, isDemoMode, persistDiscoveryState]
  );

  const hideRecommendation = async (postId: string) => {
    if (!currentUser) return;
    const hiddenSet = new Set(discoveryState.hiddenPostIds);
    hiddenSet.add(postId);
    await persistDiscoveryState({
      ...discoveryState,
      uid: currentUser.uid,
      hiddenPostIds: Array.from(hiddenSet).slice(-100),
      updatedAt: Date.now(),
    });
    showToast('info', 'Hidden from recommendations.');
  };

  const resetRecommendationHistory = async () => {
    if (!currentUser) return;
    recordedViewsRef.current.clear();
    await persistDiscoveryState({
      ...discoveryState,
      uid: currentUser.uid,
      viewedPostIds: [],
      hiddenPostIds: [],
      updatedAt: Date.now(),
    });
    showToast('success', 'Recommendation history reset.');
  };

  const fetchAiRecommendations = useCallback(
    async (force = false): Promise<AiRecommendationResult | null> => {
      if (!currentUser) return null;
      if (aiRecommendations && !force && Date.now() - aiRecommendations.fetchedAt < 60_000) {
        return aiRecommendations;
      }

      setLoadingAiRecommendations(true);
      try {
        const likedCategories = Array.from(
          new Set(
            posts
              .filter((p) => likedPostIds.has(p.id) || discoveryState.savedPostIds.includes(p.id))
              .map((p) => p.category)
              .filter((c): c is string => Boolean(c))
          )
        );

        const candidatePosts = posts
          .filter((p) => p.authorId !== currentUser.uid && !discoveryState.hiddenPostIds.includes(p.id))
          .slice(0, 35)
          .map((p) => ({
            id: p.id,
            text: p.text,
            category: p.category,
            hashtags: p.hashtags,
            likesCount: p.likesCount,
            commentsCount: p.commentsCount,
            viewsCount: Number(p.viewsCount || 0),
            authorId: p.authorId,
            isReel: Boolean(p.isReel),
          }));

        const candidateCreators = users
          .filter(
            (u) =>
              u.uid !== currentUser.uid &&
              u.status === 'active' &&
              !blockedUidSet.has(u.uid) &&
              (!u.isPrivate || followingUidSet.has(u.uid))
          )
          .slice(0, 20)
          .map((u) => ({
            uid: u.uid,
            name: u.name,
            username: u.username,
            bio: u.bio,
            followersCount: Number(u.followersCount || 0),
            isVerified: Boolean(u.isVerified),
          }));

        const res = await fetch('/api/ai/recommendations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userInterests: discoveryState.interestTags.length
              ? discoveryState.interestTags
              : currentUser.interests || [],
            likedCategories,
            followedAuthorIds: Array.from(followingUidSet),
            viewedPostIds: discoveryState.viewedPostIds,
            hiddenPostIds: discoveryState.hiddenPostIds,
            candidatePosts,
            candidateCreators,
          }),
        });

        if (!res.ok) throw new Error('Recommendation request failed.');
        const data = await res.json();
        const result: AiRecommendationResult = {
          source: data.source === 'gemini' ? 'gemini' : 'algorithmic',
          posts: Array.isArray(data.posts) ? data.posts : [],
          creators: Array.isArray(data.creators) ? data.creators : [],
          fetchedAt: Date.now(),
        };
        setAiRecommendations(result);
        return result;
      } catch {
        return null;
      } finally {
        setLoadingAiRecommendations(false);
      }
    },
    [
      currentUser,
      aiRecommendations,
      posts,
      likedPostIds,
      discoveryState,
      users,
      blockedUidSet,
      followingUidSet,
    ]
  );

  // --- BLUE VERIFIED BADGE ---
  const submitVerificationRequest = async (input: SubmitVerificationInput) => {
    if (!currentUser) throw new Error('Please sign in first.');
    const existingPending = verificationRequests.find(
      (r) => r.uid === currentUser.uid && r.status === 'pending'
    );
    if (existingPending) {
      throw new Error('You already have a verification application under review.');
    }

    const docCheck = validateVerificationDocFile(input.documentFile);
    if (!docCheck.valid) throw new Error(docCheck.error);

    const documentUrl = isDemoMode
      ? URL.createObjectURL(input.documentFile)
      : await uploadMediaFile(input.documentFile, `verificationDocs/${currentUser.uid}`);

    const reqId = createId('ver');
    const now = Date.now();
    const record: VerificationRequest = {
      id: reqId,
      uid: currentUser.uid,
      name: currentUser.name,
      username: currentUser.username,
      category: input.category.trim().slice(0, 60) || 'Creator',
      documentType: input.documentType,
      documentUrl,
      supportingLink: input.supportingLink.trim().slice(0, 500),
      note: input.note.trim().slice(0, 500),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    if (isDemoMode) {
      setVerificationRequests((prev) => [record, ...prev]);
      showToast('success', 'Verification application submitted for admin review.');
      return;
    }

    if (!db) return;
    try {
      await setDoc(doc(db, 'verificationRequests', reqId), {
        id: reqId,
        uid: currentUser.uid,
        name: currentUser.name,
        username: currentUser.username,
        category: record.category,
        documentType: record.documentType,
        documentUrl: record.documentUrl,
        supportingLink: record.supportingLink,
        note: record.note,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'Verification application submitted for admin review.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `verificationRequests/${reqId}`);
    }
  };

  const adminReviewVerification = async (
    req: VerificationRequest,
    decision: 'approved' | 'rejected',
    reviewNote = ''
  ) => {
    if (!isAdmin || !currentUser) throw new Error('Admin access required.');
    const cleanNote = reviewNote.trim().slice(0, 300);
    const now = Date.now();

    if (isDemoMode) {
      setVerificationRequests((prev) =>
        prev.map((r) =>
          r.id === req.id
            ? { ...r, status: decision, reviewNote: cleanNote, reviewedBy: currentUser.uid, updatedAt: now }
            : r
        )
      );
      if (decision === 'approved') {
        setUsers((prev) =>
          prev.map((u) => (u.uid === req.uid ? { ...u, isVerified: true, verifiedAt: now } : u))
        );
        if (req.uid === currentUser.uid) {
          updateCurrentDemoUser({ isVerified: true, verifiedAt: now });
        }
      }
      await writeAuditLog(
        `VERIFICATION_${decision.toUpperCase()}`,
        'user',
        req.uid,
        `${decision === 'approved' ? 'Approved' : 'Rejected'} blue badge for @${req.username}.`
      );
      showToast('success', `Verification request ${decision}.`);
      return;
    }

    if (!db) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'verificationRequests', req.id), {
        status: decision,
        reviewNote: cleanNote,
        reviewedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      if (decision === 'approved') {
        batch.update(doc(db, 'users', req.uid), {
          isVerified: true,
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      await sendNotification(
        req.uid,
        'verification',
        req.id,
        decision === 'approved'
          ? 'Your VIBOOK blue verified badge has been approved.'
          : `Your verification application was not approved.${cleanNote ? ` Note: ${cleanNote}` : ''}`
      );
      await writeAuditLog(
        `VERIFICATION_${decision.toUpperCase()}`,
        'user',
        req.uid,
        `${decision === 'approved' ? 'Approved' : 'Rejected'} blue badge for @${req.username}.`
      );
      showToast('success', `Verification request ${decision}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `verificationRequests/${req.id}`);
    }
  };

  const adminSetUserVerified = async (uid: string, verified: boolean) => {
    if (!isAdmin || !currentUser) throw new Error('Admin access required.');
    const targetUser = users.find((u) => u.uid === uid);

    if (isDemoMode) {
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === uid ? { ...u, isVerified: verified, verifiedAt: verified ? Date.now() : undefined } : u
        )
      );
      if (uid === currentUser.uid) {
        updateCurrentDemoUser({ isVerified: verified });
      }
      await writeAuditLog(
        verified ? 'BADGE_GRANTED' : 'BADGE_REVOKED',
        'user',
        uid,
        `${verified ? 'Granted' : 'Revoked'} blue verified badge for @${targetUser?.username || uid}.`
      );
      showToast('success', verified ? 'Blue badge granted.' : 'Blue badge revoked.');
      return;
    }

    if (!db) return;
    try {
      await updateDoc(doc(db, 'users', uid), {
        isVerified: verified,
        verifiedAt: verified ? serverTimestamp() : 0,
        updatedAt: serverTimestamp(),
      });
      await sendNotification(
        uid,
        'verification',
        uid,
        verified
          ? 'Your account now carries the VIBOOK blue verified badge.'
          : 'Your VIBOOK verification badge status was updated.'
      );
      await writeAuditLog(
        verified ? 'BADGE_GRANTED' : 'BADGE_REVOKED',
        'user',
        uid,
        `${verified ? 'Granted' : 'Revoked'} blue verified badge for @${targetUser?.username || uid}.`
      );
      showToast('success', verified ? 'Blue badge granted.' : 'Blue badge revoked.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  // --- CREATOR MONETIZATION ---
  const updateCreatorPlan = async (plan: CreatorPlan) => {
    if (!currentUser) return;
    const cleanPlan: CreatorPlan = {
      enabled: Boolean(plan.enabled),
      monthlyPriceUsd: Math.max(1, Math.min(199, Math.round(Number(plan.monthlyPriceUsd) || 5))),
      perks: plan.perks.map((p) => p.trim()).filter(Boolean).slice(0, 6),
      subscribersCount: currentUser.creatorPlan?.subscribersCount || 0,
    };

    if (isDemoMode) {
      updateCurrentDemoUser({ creatorPlan: cleanPlan });
      setUsers((prev) => prev.map((u) => (u.uid === currentUser.uid ? { ...u, creatorPlan: cleanPlan } : u)));
      showToast('success', 'Creator membership plan updated.');
      return;
    }

    if (!db) return;
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        creatorPlan: cleanPlan,
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'Creator membership plan updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${currentUser.uid}`);
    }
  };

  const subscribeToCreator = async (creator: UserPublic) => {
    if (!currentUser) throw new Error('Sign in required.');
    if (creator.uid === currentUser.uid) throw new Error('Cannot subscribe to yourself.');
    if (!creator.creatorPlan?.enabled) {
      throw new Error('This creator has not enabled monthly memberships.');
    }

    const subId = `${currentUser.uid}_${creator.uid}`;
    const txId = createId('tx');
    const amountUsd = creator.creatorPlan.monthlyPriceUsd;
    const providerMode: CreatorTransaction['providerMode'] = paymentConfig.paymentProviderConfigured
      ? 'configured_live'
      : 'demo_ledger';
    const now = Date.now();

    if (isDemoMode) {
      const sub: CreatorSubscription = {
        id: subId,
        subscriberUid: currentUser.uid,
        subscriberName: currentUser.name,
        subscriberUsername: currentUser.username,
        creatorUid: creator.uid,
        creatorName: creator.name,
        creatorUsername: creator.username,
        monthlyPriceUsd: amountUsd,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };
      const tx: CreatorTransaction = {
        id: txId,
        type: 'subscription',
        fromUid: currentUser.uid,
        fromName: currentUser.name,
        fromUsername: currentUser.username,
        toUid: creator.uid,
        toName: creator.name,
        toUsername: creator.username,
        amountUsd,
        note: 'Monthly creator membership',
        providerMode,
        status: 'completed',
        createdAt: now,
      };
      setCreatorSubscriptions((prev) => [...prev.filter((s) => s.id !== subId), sub]);
      setCreatorTransactions((prev) => [tx, ...prev]);
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === creator.uid && u.creatorPlan
            ? {
                ...u,
                creatorPlan: {
                  ...u.creatorPlan,
                  subscribersCount: u.creatorPlan.subscribersCount + 1,
                },
              }
            : u
        )
      );
      showToast('success', `Subscribed to ${creator.name}.`);
      return;
    }

    if (!db) return;
    const firestoreDb = db;
    try {
      await runTransaction(firestoreDb, async (tx) => {
        const subRef = doc(firestoreDb, 'creatorSubscriptions', subId);
        const creatorRef = doc(firestoreDb, 'users', creator.uid);
        const txRef = doc(firestoreDb, 'creatorTransactions', txId);

        const [subSnap, creatorSnap] = await Promise.all([tx.get(subRef), tx.get(creatorRef)]);
        const plan = creatorSnap.data()?.creatorPlan as CreatorPlan | undefined;
        if (!plan || !plan.enabled) throw new Error('Creator membership is unavailable.');

        const wasActive = subSnap.exists() && subSnap.data().status === 'active';
        if (subSnap.exists()) {
          tx.update(subRef, {
            status: 'active',
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(subRef, {
            id: subId,
            subscriberUid: currentUser.uid,
            subscriberName: currentUser.name,
            subscriberUsername: currentUser.username,
            creatorUid: creator.uid,
            creatorName: creator.name,
            creatorUsername: creator.username,
            monthlyPriceUsd: plan.monthlyPriceUsd,
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (!wasActive) {
          tx.update(creatorRef, {
            creatorPlan: {
              ...plan,
              subscribersCount: Number(plan.subscribersCount || 0) + 1,
            },
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(txRef, {
          id: txId,
          type: 'subscription',
          fromUid: currentUser.uid,
          fromName: currentUser.name,
          fromUsername: currentUser.username,
          toUid: creator.uid,
          toName: creator.name,
          toUsername: creator.username,
          amountUsd: plan.monthlyPriceUsd,
          note: 'Monthly creator membership',
          providerMode,
          status: providerMode === 'configured_live' ? 'completed' : 'pending',
          createdAt: serverTimestamp(),
        });
      });

      await sendNotification(
        creator.uid,
        'monetization',
        subId,
        `${currentUser.name} subscribed to your creator membership.`
      );
      showToast('success', `Subscribed to ${creator.name}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `creatorSubscriptions/${subId}`);
    }
  };

  const cancelCreatorSubscription = async (creatorUid: string) => {
    if (!currentUser) return;
    const subId = `${currentUser.uid}_${creatorUid}`;

    if (isDemoMode) {
      setCreatorSubscriptions((prev) =>
        prev.map((s) => (s.id === subId ? { ...s, status: 'canceled', updatedAt: Date.now() } : s))
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === creatorUid && u.creatorPlan
            ? {
                ...u,
                creatorPlan: {
                  ...u.creatorPlan,
                  subscribersCount: Math.max(0, u.creatorPlan.subscribersCount - 1),
                },
              }
            : u
        )
      );
      showToast('info', 'Membership canceled.');
      return;
    }

    if (!db) return;
    const firestoreDb = db;
    try {
      await runTransaction(firestoreDb, async (tx) => {
        const subRef = doc(firestoreDb, 'creatorSubscriptions', subId);
        const creatorRef = doc(firestoreDb, 'users', creatorUid);
        const [subSnap, creatorSnap] = await Promise.all([tx.get(subRef), tx.get(creatorRef)]);
        if (!subSnap.exists() || subSnap.data().status !== 'active') return;
        tx.update(subRef, { status: 'canceled', updatedAt: serverTimestamp() });
        const plan = creatorSnap.data()?.creatorPlan as CreatorPlan | undefined;
        if (plan && plan.subscribersCount > 0) {
          tx.update(creatorRef, {
            creatorPlan: {
              ...plan,
              subscribersCount: plan.subscribersCount - 1,
            },
            updatedAt: serverTimestamp(),
          });
        }
      });
      showToast('info', 'Membership canceled.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `creatorSubscriptions/${subId}`);
    }
  };

  const sendCreatorTip = async (creator: UserPublic, amountUsd: number, note: string) => {
    if (!currentUser) throw new Error('Sign in required.');
    if (creator.uid === currentUser.uid) throw new Error('Cannot tip yourself.');
    const cleanAmount = Math.round(Number(amountUsd) * 100) / 100;
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0 || cleanAmount > 500) {
      throw new Error('Tip amount must be between $1 and $500.');
    }

    const txId = createId('tx');
    const cleanNote = note.trim().slice(0, 240);
    const providerMode: CreatorTransaction['providerMode'] = paymentConfig.paymentProviderConfigured
      ? 'configured_live'
      : 'demo_ledger';
    const status: CreatorTransaction['status'] =
      providerMode === 'configured_live' || isDemoMode ? 'completed' : 'pending';

    if (isDemoMode) {
      setCreatorTransactions((prev) => [
        {
          id: txId,
          type: 'tip',
          fromUid: currentUser.uid,
          fromName: currentUser.name,
          fromUsername: currentUser.username,
          toUid: creator.uid,
          toName: creator.name,
          toUsername: creator.username,
          amountUsd: cleanAmount,
          note: cleanNote,
          providerMode,
          status,
          createdAt: Date.now(),
        },
        ...prev,
      ]);
      showToast('success', `Recorded $${cleanAmount} virtual gift for ${creator.name}.`);
      return;
    }

    if (!db) return;
    try {
      await setDoc(doc(db, 'creatorTransactions', txId), {
        id: txId,
        type: 'tip',
        fromUid: currentUser.uid,
        fromName: currentUser.name,
        fromUsername: currentUser.username,
        toUid: creator.uid,
        toName: creator.name,
        toUsername: creator.username,
        amountUsd: cleanAmount,
        note: cleanNote,
        providerMode,
        status,
        createdAt: serverTimestamp(),
      });
      await sendNotification(
        creator.uid,
        'monetization',
        txId,
        `${currentUser.name} sent you a $${cleanAmount} creator gift.`
      );
      showToast('success', `Sent $${cleanAmount} virtual gift to ${creator.name}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `creatorTransactions/${txId}`);
    }
  };

  const requestWithdrawal = async (amountUsd: number, payoutMethod: string, accountLabel: string) => {
    if (!currentUser) throw new Error('Sign in required.');
    const cleanAmount = Math.round(Number(amountUsd) * 100) / 100;
    if (!Number.isFinite(cleanAmount) || cleanAmount < 10 || cleanAmount > 10000) {
      throw new Error('Withdrawal amount must be between $10 and $10,000.');
    }
    const cleanMethod = payoutMethod.trim().slice(0, 60);
    const cleanLabel = accountLabel.trim().slice(0, 120);
    if (!cleanMethod || !cleanLabel) {
      throw new Error('Provide payout method and destination details.');
    }

    const reqId = createId('wd');
    const now = Date.now();
    if (isDemoMode) {
      setWithdrawalRequests((prev) => [
        {
          id: reqId,
          creatorUid: currentUser.uid,
          creatorName: currentUser.name,
          creatorUsername: currentUser.username,
          amountUsd: cleanAmount,
          payoutMethod: cleanMethod,
          accountLabel: cleanLabel,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        },
        ...prev,
      ]);
      showToast('success', 'Withdrawal request submitted for admin review.');
      return;
    }

    if (!db) return;
    try {
      await setDoc(doc(db, 'withdrawalRequests', reqId), {
        id: reqId,
        creatorUid: currentUser.uid,
        creatorName: currentUser.name,
        creatorUsername: currentUser.username,
        amountUsd: cleanAmount,
        payoutMethod: cleanMethod,
        accountLabel: cleanLabel,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'Withdrawal request submitted for admin review.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `withdrawalRequests/${reqId}`);
    }
  };

  const adminReviewWithdrawal = async (
    req: WithdrawalRequest,
    status: WithdrawalRequest['status'],
    reviewNote = ''
  ) => {
    if (!isAdmin || !currentUser) throw new Error('Admin access required.');
    const cleanNote = reviewNote.trim().slice(0, 300);

    if (isDemoMode) {
      setWithdrawalRequests((prev) =>
        prev.map((w) => (w.id === req.id ? { ...w, status, reviewNote: cleanNote, updatedAt: Date.now() } : w))
      );
      await writeAuditLog(
        `WITHDRAWAL_${status.toUpperCase()}`,
        'withdrawal',
        req.id,
        `Updated $${req.amountUsd} payout request for @${req.creatorUsername} to ${status}.`
      );
      showToast('success', `Withdrawal marked as ${status}.`);
      return;
    }

    if (!db) return;
    try {
      await updateDoc(doc(db, 'withdrawalRequests', req.id), {
        status,
        reviewNote: cleanNote,
        updatedAt: serverTimestamp(),
      });
      await sendNotification(
        req.creatorUid,
        'monetization',
        req.id,
        `Your $${req.amountUsd} payout request status is now ${status}.`
      );
      await writeAuditLog(
        `WITHDRAWAL_${status.toUpperCase()}`,
        'withdrawal',
        req.id,
        `Updated $${req.amountUsd} payout request for @${req.creatorUsername} to ${status}.`
      );
      showToast('success', `Withdrawal marked as ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `withdrawalRequests/${req.id}`);
    }
  };

  const adminSetMonetizationApproved = async (uid: string, approved: boolean) => {
    if (!isAdmin || !currentUser) throw new Error('Admin access required.');
    const targetUser = users.find((u) => u.uid === uid);

    if (isDemoMode) {
      setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, monetizationApproved: approved } : u)));
      if (uid === currentUser.uid) updateCurrentDemoUser({ monetizationApproved: approved });
      await writeAuditLog(
        approved ? 'MONETIZATION_APPROVED' : 'MONETIZATION_PAUSED',
        'user',
        uid,
        `${approved ? 'Approved' : 'Paused'} creator monetization for @${targetUser?.username || uid}.`
      );
      showToast('success', approved ? 'Creator monetization approved.' : 'Creator monetization paused.');
      return;
    }

    if (!db) return;
    try {
      await updateDoc(doc(db, 'users', uid), {
        monetizationApproved: approved,
        updatedAt: serverTimestamp(),
      });
      await sendNotification(
        uid,
        'monetization',
        uid,
        approved
          ? 'Your account has been approved for VIBOOK Creator Monetization.'
          : 'Your VIBOOK Creator Monetization status was paused by moderation.'
      );
      await writeAuditLog(
        approved ? 'MONETIZATION_APPROVED' : 'MONETIZATION_PAUSED',
        'user',
        uid,
        `${approved ? 'Approved' : 'Paused'} creator monetization for @${targetUser?.username || uid}.`
      );
      showToast('success', approved ? 'Creator monetization approved.' : 'Creator monetization paused.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  // --- REPORT & BLOCK ---
  const submitReport = async (
    targetType: ModerationReport['targetType'],
    targetId: string,
    targetOwnerUid: string,
    reason: ReportReason,
    details: string
  ) => {
    if (!currentUser) return;
    const reportId = createId('rep');
    const cleanDetails = details.trim().slice(0, VALIDATION_LIMITS.REPORT_DETAILS_MAX);

    if (isDemoMode) {
      const rep: ModerationReport = {
        id: reportId,
        reporterUid: currentUser.uid,
        reporterUsername: currentUser.username,
        targetType,
        targetId,
        targetOwnerUid,
        reason,
        details: cleanDetails,
        status: 'open',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setReports((prev) => [rep, ...prev]);
      showToast('success', 'Report submitted for moderation review.');
      return;
    }

    if (!db) return;
    try {
      await setDoc(doc(db, 'reports', reportId), {
        id: reportId,
        reporterUid: currentUser.uid,
        reporterUsername: currentUser.username,
        targetType,
        targetId,
        targetOwnerUid,
        reason,
        details: cleanDetails,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('success', 'Report submitted for moderation review.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
    }
  };

  const blockUser = async (target: UserPublic) => {
    if (!currentUser || target.uid === currentUser.uid) return;
    const blockId = `${currentUser.uid}_${target.uid}`;

    if (isDemoMode) {
      const b: BlockRecord = {
        id: blockId,
        blockerUid: currentUser.uid,
        blockedUid: target.uid,
        blockedName: target.name,
        blockedUsername: target.username,
        blockedAvatar: target.avatarUrl,
        createdAt: Date.now(),
      };
      setBlocks((prev) => [...prev.filter((x) => x.id !== blockId), b]);
      showToast('info', `${target.name} has been blocked.`);
      return;
    }

    if (!db) return;
    try {
      await setDoc(doc(db, 'blocks', blockId), {
        id: blockId,
        blockerUid: currentUser.uid,
        blockedUid: target.uid,
        blockedName: target.name,
        blockedUsername: target.username,
        blockedAvatar: target.avatarUrl || '',
        createdAt: serverTimestamp(),
      });
      showToast('info', `${target.name} has been blocked.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `blocks/${blockId}`);
    }
  };

  const unblockUser = async (blockedUid: string) => {
    if (!currentUser) return;
    const blockId = `${currentUser.uid}_${blockedUid}`;
    if (isDemoMode) {
      setBlocks((prev) => prev.filter((b) => b.id !== blockId));
      showToast('info', 'User unblocked.');
      return;
    }
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'blocks', blockId));
      showToast('info', 'User unblocked.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `blocks/${blockId}`);
    }
  };

  // --- ADMIN MODERATION ---
  const adminSetUserStatus = async (uid: string, status: UserStatus) => {
    if (!isAdmin) throw new Error('Admin access required.');
    if (isDemoMode) {
      setUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, status } : u)));
      await writeAuditLog('USER_STATUS_CHANGED', 'user', uid, `Set account status to ${status}.`);
      showToast('success', `Account ${status === 'suspended' ? 'suspended' : 'reactivated'}.`);
      return;
    }
    if (!db) return;
    try {
      await updateDoc(doc(db, 'users', uid), {
        status,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('USER_STATUS_CHANGED', 'user', uid, `Set account status to ${status}.`);
      showToast('success', `Account ${status === 'suspended' ? 'suspended' : 'reactivated'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const adminToggleHidePost = async (post: Post) => {
    if (!isAdmin) throw new Error('Admin access required.');
    const nextHidden = !post.isHidden;
    if (isDemoMode) {
      setPublicPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, isHidden: nextHidden } : p)));
      await writeAuditLog(
        nextHidden ? 'POST_HIDDEN' : 'POST_RESTORED',
        'post',
        post.id,
        `${nextHidden ? 'Hid' : 'Restored'} post by @${post.authorUsername}.`
      );
      showToast('info', nextHidden ? 'Post hidden from feed.' : 'Post restored to feed.');
      return;
    }
    if (!db) return;
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        isHidden: nextHidden,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        nextHidden ? 'POST_HIDDEN' : 'POST_RESTORED',
        'post',
        post.id,
        `${nextHidden ? 'Hid' : 'Restored'} post by @${post.authorUsername}.`
      );
      showToast('info', nextHidden ? 'Post hidden from feed.' : 'Post restored to feed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${post.id}`);
    }
  };

  const adminDeletePost = async (post: Post) => {
    if (!isAdmin) throw new Error('Admin access required.');
    await deletePost(post.id);
    await writeAuditLog('POST_DELETED', 'post', post.id, `Deleted post by @${post.authorUsername}.`);
  };

  const adminResolveReport = async (reportId: string, status: ReportStatus) => {
    if (!isAdmin) throw new Error('Admin access required.');
    if (isDemoMode) {
      setReports((prev) =>
        prev.map((r) => (r.id === reportId ? { ...r, status, updatedAt: Date.now() } : r))
      );
      await writeAuditLog('REPORT_UPDATED', 'report', reportId, `Marked report ${reportId} as ${status}.`);
      showToast('success', `Report marked as ${status}.`);
      return;
    }
    if (!db) return;
    try {
      await updateDoc(doc(db, 'reports', reportId), {
        status,
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog('REPORT_UPDATED', 'report', reportId, `Marked report ${reportId} as ${status}.`);
      showToast('success', `Report marked as ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
    }
  };

  return (
    <SocialContext.Provider
      value={{
        users,
        posts,
        stories,
        storyHighlights,
        follows,
        followRequests,
        friendRequests,
        friendships,
        conversations,
        notifications,
        blocks,
        reports,
        verificationRequests,
        creatorTransactions,
        creatorSubscriptions,
        withdrawalRequests,
        auditLogs,
        discoveryState,
        paymentConfig,
        aiRecommendations,
        loadingAiRecommendations,
        likedPostIds,
        myPollVotes,
        commentsByPost,
        messagesByConv,
        loadingFeed,
        feedError,
        hasMorePosts: publicPosts.length >= postLimit,
        loadMorePosts,
        unreadNotificationsCount,
        unreadMessagesCount,
        pendingFollowRequestsCount,
        pendingFriendRequestsCount,
        blockedUidSet,
        friendUidSet,
        followingUidSet,
        followerUidSet,
        createPost,
        editPost,
        deletePost,
        toggleLike,
        voteOnPoll,
        subscribeComments,
        addComment,
        deleteComment,
        sharePost,
        createStory,
        deleteStory,
        fetchUserHighlights,
        createHighlight,
        updateHighlight,
        addStoryToHighlight,
        removeStoryFromHighlight,
        reorderHighlights,
        deleteHighlight,
        updateUserProfile,
        updateUserSettings,
        toggleAccountPrivacy,
        updateInterests,
        followUser,
        unfollowUser,
        removeFollower,
        acceptFollowRequest,
        rejectFollowRequest,
        cancelFollowRequest,
        fetchProfileFollows,
        fetchMutualFriends,
        sendFriendRequest,
        acceptFriendRequest,
        rejectFriendRequest,
        cancelFriendRequest,
        removeFriend,
        openOrCreateConversation,
        subscribeMessages,
        sendMessage,
        sendVoiceMessage,
        deleteMessage,
        markConversationRead,
        markNotificationRead,
        markAllNotificationsRead,
        toggleSavePost,
        recordPostView,
        hideRecommendation,
        resetRecommendationHistory,
        fetchAiRecommendations,
        submitVerificationRequest,
        adminReviewVerification,
        adminSetUserVerified,
        updateCreatorPlan,
        subscribeToCreator,
        cancelCreatorSubscription,
        sendCreatorTip,
        requestWithdrawal,
        adminReviewWithdrawal,
        adminSetMonetizationApproved,
        submitReport,
        blockUser,
        unblockUser,
        adminSetUserStatus,
        adminToggleHidePost,
        adminDeletePost,
        adminResolveReport,
      }}
    >
      {children}
    </SocialContext.Provider>
  );
}

export function useSocial() {
  const ctx = useContext(SocialContext);
  if (!ctx) throw new Error('useSocial must be used within SocialProvider');
  return ctx;
}
