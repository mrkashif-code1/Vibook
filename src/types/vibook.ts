export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type PostAudience = 'public' | 'friends' | 'followers' | 'close_friends' | 'only_me';
export type PostMediaType = 'none' | 'image' | 'video';
export type NotificationType =
  | 'follow'
  | 'follow_request'
  | 'follow_accept'
  | 'friend_request'
  | 'friend_accept'
  | 'like'
  | 'comment'
  | 'message'
  | 'incoming_call'
  | 'missed_call'
  | 'verification'
  | 'monetization'
  | 'poll'
  | 'event_invite'
  | 'event_reminder'
  | 'collab_invite'
  | 'support'
  | 'badge'
  | 'ad_review'
  | 'system';

export type ReportReason =
  | 'spam'
  | 'harassment'
  | 'misinformation'
  | 'inappropriate'
  | 'fraud'
  | 'other';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';

// Validation constants synchronized with firebase-blueprint.json
export const VALIDATION_LIMITS = {
  NAME_MAX: 80,
  USERNAME_MIN: 3,
  USERNAME_MAX: 30,
  USERNAME_REGEX: /^[a-zA-Z0-9_.]+$/,
  BIO_MAX: 300,
  LOCATION_MAX: 80,
  POST_TEXT_MAX: 3000,
  COMMENT_TEXT_MAX: 1000,
  STORY_CAPTION_MAX: 220,
  MESSAGE_TEXT_MAX: 2000,
  REPORT_DETAILS_MAX: 500,
  POLL_QUESTION_MAX: 200,
  POLL_OPTION_MAX: 80,
  POLL_OPTIONS_MIN: 2,
  POLL_OPTIONS_MAX: 6,
  HIGHLIGHT_TITLE_MAX: 40,
  HIGHLIGHT_ITEMS_MAX: 25,
  VAULT_MAX_BYTES: 100 * 1024 * 1024, // 100 MB private vault quota per account
  IMAGE_MAX_BYTES: 5 * 1024 * 1024, // 5MB
  VIDEO_MAX_BYTES: 25 * 1024 * 1024, // 25MB
  AUDIO_MAX_BYTES: 10 * 1024 * 1024, // 10MB
  VERIFICATION_DOC_MAX_BYTES: 8 * 1024 * 1024, // 8MB
  ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  ALLOWED_VIDEO_TYPES: ['video/mp4', 'video/webm', 'video/quicktime'],
  ALLOWED_AUDIO_TYPES: [
    'audio/webm',
    'audio/ogg',
    'audio/mp4',
    'audio/mpeg',
    'audio/wav',
    'audio/aac',
    'audio/x-m4a',
  ],
  ALLOWED_VERIFICATION_DOC_TYPES: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
  ],
} as const;

export const EXPLORE_CATEGORIES = [
  'All',
  'Design',
  'Photography',
  'Tech',
  'Reels & Video',
  'Audio & Music',
  'Travel',
  'Gaming',
  'Creators',
] as const;

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ur', label: 'Urdu (اردو)' },
  { code: 'ar', label: 'Arabic (العربية)' },
  { code: 'tr', label: 'Turkish (Türkçe)' },
  { code: 'ru', label: 'Russian (Русский)' },
  { code: 'vi', label: 'Vietnamese (Tiếng Việt)' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'de', label: 'German (Deutsch)' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
] as const;

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

export interface CreatorPlan {
  enabled: boolean;
  monthlyPriceUsd: number;
  perks: string[];
  subscribersCount: number;
}

export type ProfileThemePreset = 'classic' | 'aurora' | 'midnight' | 'emerald' | 'sunset';

export interface ProfileThemeConfig {
  preset: ProfileThemePreset;
  accentHex: string;
  coverLayout: 'banner' | 'compact' | 'split';
  showFeaturedSection: boolean;
  showBadgesSection: boolean;
}

export interface GamerProfile {
  handle: string;
  favoriteGames: string[];
  platformIds: {
    steam?: string;
    psn?: string;
    xbox?: string;
    riot?: string;
    discord?: string;
  };
  bio: string;
}

export interface UserPublic {
  uid: string;
  name: string;
  nameLower: string;
  username: string;
  usernameLower: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  location?: string;
  role: UserRole;
  status: UserStatus;
  isPrivate?: boolean;
  isVerified?: boolean;
  verifiedAt?: number;
  monetizationApproved?: boolean;
  interests?: string[];
  creatorPlan?: CreatorPlan;
  friendsCount: number;
  followersCount?: number;
  followingCount?: number;
  postsCount: number;
  createdAt: number;
  updatedAt: number;
  // Phase 4 extensions (optional for full backward compatibility)
  professionalMode?: boolean;
  professionalCategory?: string;
  contactEmail?: string;
  contactPhone?: string;
  profileTheme?: ProfileThemeConfig;
  gamerProfile?: GamerProfile;
  locationCity?: string;
  locationSharingEnabled?: boolean;
  publicBadgeIds?: string[];
  featuredPostIds?: string[];
  pinnedPostId?: string;
}

export interface PrivacySettings {
  profileVisibility: 'public' | 'friends';
  messagePrivacy: 'everyone' | 'friends';
  showOnlineStatus: boolean;
}

export interface NotificationSettings {
  friendRequests: boolean;
  likes: boolean;
  comments: boolean;
  messages: boolean;
  follows?: boolean;
  followRequests?: boolean;
}

export interface UserPrivate {
  uid: string;
  email: string;
  privacy: PrivacySettings;
  notifications: NotificationSettings;
  updatedAt: number;
}

export interface Follow {
  id: string;
  followerId: string;
  followerName: string;
  followerUsername: string;
  followerAvatar: string;
  followingId: string;
  followingName: string;
  followingUsername: string;
  followingAvatar: string;
  followingIsPrivate: boolean;
  createdAt: number;
}

export interface FollowRequest {
  id: string;
  fromUid: string;
  fromName: string;
  fromUsername: string;
  fromAvatar: string;
  toUid: string;
  toName: string;
  toUsername: string;
  toAvatar: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
  updatedAt: number;
}

export interface UserPostRef {
  uid: string;
  postIds: string[];
  storyIds: string[];
  updatedAt: number;
}

export interface AttachedMusicTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  durationSec: number;
  license: string;
  source: 'vibook_cc0_studio' | 'freesound' | 'jamendo' | 'user_upload';
  previewUrl?: string;
  synthPreset?: 'aurora' | 'pulse' | 'sunlit' | 'focus' | 'arcade';
}

export interface Story {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  authorIsPrivate?: boolean;
  mediaUrl: string;
  mediaType: 'image' | 'text';
  caption: string;
  gradient: string;
  audience?: 'followers' | 'close_friends' | 'friends';
  musicTrack?: AttachedMusicTrack;
  createdAt: number;
}

export interface StoryHighlightItem {
  storyId: string;
  mediaUrl: string;
  mediaType: 'image' | 'text';
  caption: string;
  gradient: string;
  createdAt: number;
}

export interface StoryHighlight {
  id: string;
  ownerId: string;
  title: string;
  coverUrl: string;
  visibility: 'public' | 'followers' | 'friends';
  order: number;
  items: StoryHighlightItem[];
  createdAt: number;
  updatedAt: number;
}

export interface PollOption {
  id: string;
  text: string;
  votesCount: number;
}

export interface PostPoll {
  question: string;
  options: PollOption[];
  allowMultiple: boolean;
  totalVotes: number;
  expiresAt?: number | null;
}

export interface PollVote {
  id: string;
  postId: string;
  voterId: string;
  optionIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface CollaboratorRef {
  uid: string;
  name: string;
  username: string;
  avatarUrl: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  authorIsPrivate?: boolean;
  text: string;
  mediaUrl: string;
  mediaType: PostMediaType;
  audience: PostAudience;
  category?: string;
  hashtags?: string[];
  isReel?: boolean;
  poll?: PostPoll;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viewsCount?: number;
  savesCount?: number;
  isHidden: boolean;
  createdAt: number;
  updatedAt: number;
  // Phase 4 fields
  musicTrack?: AttachedMusicTrack;
  locationLabel?: string;
  collaborators?: CollaboratorRef[];
  impressionsCount?: number;
  uniqueReachCount?: number;
  isPinned?: boolean;
  resharedFromPostId?: string;
  resharedMemoryYear?: number;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  text: string;
  createdAt: number;
  updatedAt: number;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  fromName: string;
  fromUsername: string;
  fromAvatar: string;
  toUid: string;
  toName: string;
  toUsername: string;
  toAvatar: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: number;
  updatedAt: number;
}

export interface Friendship {
  id: string;
  users: [string, string];
  userA: string;
  userB: string;
  userAName: string;
  userAUsername: string;
  userAAvatar: string;
  userBName: string;
  userBUsername: string;
  userBAvatar: string;
  createdAt: number;
}

export interface ConversationParticipantInfo {
  name: string;
  username: string;
  avatarUrl: string;
}

export interface Conversation {
  id: string;
  participants: [string, string];
  participantA: string;
  participantB: string;
  participantInfo: Record<string, ConversationParticipantInfo>;
  lastMessageText: string;
  lastMessageSenderId: string;
  unreadCounts: Record<string, number>;
  lastMessageAt: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  text: string;
  messageType?: 'text' | 'audio';
  audioUrl?: string;
  audioDurationSec?: number;
  waveform?: number[];
  read: boolean;
  createdAt: number;
}

export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'accepted' | 'rejected' | 'ended' | 'missed';

export interface CallSession {
  id: string;
  participants: [string, string];
  callerId: string;
  callerName: string;
  callerUsername: string;
  callerAvatar: string;
  calleeId: string;
  calleeName: string;
  calleeUsername: string;
  calleeAvatar: string;
  callType: CallType;
  status: CallStatus;
  offer?: { type: string; sdp: string };
  answer?: { type: string; sdp: string };
  durationSec?: number;
  startedAt?: number;
  endedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface GroupCallRoomScaffold {
  id: string;
  hostUid: string;
  title: string;
  callType: CallType;
  participantUids: string[];
  maxParticipants: number;
  status: 'scheduled' | 'active' | 'ended';
}

export interface VerificationRequest {
  id: string;
  uid: string;
  name: string;
  username: string;
  category: string;
  documentType: 'government_id' | 'passport' | 'creator_press' | 'business_registration';
  documentUrl: string;
  supportingLink: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
  reviewedBy?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CreatorTransaction {
  id: string;
  type: 'tip' | 'subscription';
  fromUid: string;
  fromName: string;
  fromUsername: string;
  toUid: string;
  toName: string;
  toUsername: string;
  amountUsd: number;
  note: string;
  providerMode: 'configured_live' | 'demo_ledger';
  status: 'completed' | 'pending';
  createdAt: number;
}

export interface CreatorSubscription {
  id: string;
  subscriberUid: string;
  subscriberName: string;
  subscriberUsername: string;
  creatorUid: string;
  creatorName: string;
  creatorUsername: string;
  monthlyPriceUsd: number;
  status: 'active' | 'canceled';
  createdAt: number;
  updatedAt: number;
}

export interface WithdrawalRequest {
  id: string;
  creatorUid: string;
  creatorName: string;
  creatorUsername: string;
  amountUsd: number;
  payoutMethod: string;
  accountLabel: string;
  status: 'pending' | 'approved' | 'rejected' | 'paid';
  reviewNote?: string;
  createdAt: number;
  updatedAt: number;
}

export interface UserDiscoveryState {
  uid: string;
  savedPostIds: string[];
  viewedPostIds: string[];
  hiddenPostIds: string[];
  interestTags: string[];
  updatedAt: number;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorUsername: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: number;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  actorUid: string;
  actorName: string;
  actorUsername: string;
  actorAvatar: string;
  type: NotificationType;
  entityId: string;
  message: string;
  read: boolean;
  createdAt: number;
}

export interface ModerationReport {
  id: string;
  reporterUid: string;
  reporterUsername: string;
  targetType:
    | 'post'
    | 'user'
    | 'poll'
    | 'call'
    | 'creator'
    | 'event'
    | 'gaming'
    | 'shop'
    | 'product'
    | 'community'
    | 'ad';
  targetId: string;
  targetOwnerUid: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  createdAt: number;
  updatedAt: number;
}

export interface BlockRecord {
  id: string;
  blockerUid: string;
  blockedUid: string;
  blockedName: string;
  blockedUsername: string;
  blockedAvatar: string;
  createdAt: number;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

// ============================================================================
// PHASE 4 ADVANCED SOCIAL PLATFORM TYPES (Features 1 - 20)
// ============================================================================

// Feature 1: Memories & On This Day
export interface MemoryHideRule {
  id: string;
  uid: string;
  hideType: 'date' | 'person' | 'post';
  value: string; // MM-DD or uid or postId
  label: string;
  createdAt: number;
}

// Feature 2: Events System
export type EventRsvpStatus = 'going' | 'interested' | 'not_going';

export interface VibookEvent {
  id: string;
  organizerUid: string;
  organizerName: string;
  organizerUsername: string;
  organizerAvatar: string;
  moderatorUids: string[];
  title: string;
  description: string;
  coverUrl: string;
  category: string;
  visibility: 'public' | 'private';
  eventDate: string; // YYYY-MM-DD
  eventTime: string; // HH:mm
  locationType: 'in_person' | 'online';
  locationLabel: string;
  onlineLink: string;
  goingCount: number;
  interestedCount: number;
  invitedUids: string[];
  reminderEnabledByUids: string[];
  isHidden?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface EventRsvp {
  id: string; // eventId_uid
  eventId: string;
  uid: string;
  name: string;
  username: string;
  avatarUrl: string;
  status: EventRsvpStatus;
  updatedAt: number;
}

export interface EventComment {
  id: string;
  eventId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  text: string;
  createdAt: number;
}

// Feature 3: Gaming Hub
export interface GamingGroup {
  id: string;
  ownerUid: string;
  ownerName: string;
  name: string;
  gameTitle: string;
  description: string;
  coverUrl: string;
  memberUids: string[];
  membersCount: number;
  createdAt: number;
}

export interface GamingTournament {
  id: string;
  organizerUid: string;
  organizerName: string;
  title: string;
  gameTitle: string;
  scheduleDate: string;
  scheduleTime: string;
  maxParticipants: number;
  participantUids: string[];
  rulesSummary: string;
  status: 'upcoming' | 'live' | 'completed';
  winnerUid?: string;
  winnerName?: string;
  createdAt: number;
}

// Feature 4: Close Friends (strictly owner-only list)
export interface CloseFriendsList {
  ownerId: string;
  memberIds: string[];
  updatedAt: number;
}

// Feature 6: VIBOOK Shops
export interface ShopProfile {
  id: string; // ownerUid
  ownerUid: string;
  ownerName: string;
  ownerUsername: string;
  shopName: string;
  tagline: string;
  category: string;
  city: string;
  coverUrl: string;
  isHidden?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ShopProduct {
  id: string;
  shopId: string;
  sellerUid: string;
  sellerName: string;
  sellerUsername: string;
  sellerAvatar: string;
  title: string;
  description: string;
  priceUsd: number;
  category: string;
  city: string;
  imageUrls: string[];
  availability: 'in_stock' | 'limited' | 'sold_out';
  isHidden: boolean;
  createdAt: number;
  updatedAt: number;
}

// Feature 7: Music Sharing
export interface MusicPlaylist {
  id: string;
  ownerUid: string;
  ownerName: string;
  title: string;
  description: string;
  visibility: 'public' | 'followers' | 'private';
  tracks: AttachedMusicTrack[];
  createdAt: number;
  updatedAt: number;
}

// Feature 8: Community Forums
export interface ForumCommunity {
  id: string;
  creatorUid: string;
  name: string;
  description: string;
  category: string;
  visibility: 'public' | 'private';
  moderatorUids: string[];
  memberUids: string[];
  membersCount: number;
  isHidden?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ForumThread {
  id: string;
  communityId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  title: string;
  body: string;
  threadType: 'discussion' | 'qa' | 'poll';
  upvotedBy: string[];
  upvotesCount: number;
  repliesCount: number;
  helpfulReplyId?: string;
  poll?: PostPoll;
  isHidden?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ForumReply {
  id: string;
  threadId: string;
  communityId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar: string;
  text: string;
  upvotedBy: string[];
  upvotesCount: number;
  isHelpful?: boolean;
  createdAt: number;
}

// Feature 10: Scheduled Posts
export type ScheduledPostStatus = 'scheduled' | 'draft' | 'published' | 'failed' | 'canceled';

export interface ScheduledPostItem {
  id: string;
  authorId: string;
  text: string;
  audience: PostAudience;
  category: string;
  mediaUrl: string;
  mediaType: PostMediaType;
  isReel?: boolean;
  musicTrack?: AttachedMusicTrack;
  locationLabel?: string;
  scheduledAt: number;
  timezone: string;
  status: ScheduledPostStatus;
  publishedPostId?: string;
  errorReason?: string;
  createdAt: number;
  updatedAt: number;
}

// Feature 11: VIBOOK Memories Vault (Strictly owner-only private media)
export interface VaultAlbum {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  itemsCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface VaultMediaItem {
  id: string;
  ownerId: string;
  albumId: string;
  title: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  sizeBytes: number;
  storagePath?: string;
  createdAt: number;
}

// Feature 14: Post Insights
export interface PostInsightRecord {
  postId: string;
  authorId: string;
  impressions: number;
  uniqueViewerUids: string[];
  uniqueReach: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  dailyBuckets: Record<string, { impressions: number; engagements: number }>;
  updatedAt: number;
}

// Feature 16: Advanced Privacy Center
export interface AdvancedPrivacyConfig {
  uid: string;
  defaultPostAudience: PostAudience;
  defaultStoryAudience: 'followers' | 'close_friends' | 'friends';
  whoCanFollow: 'everyone' | 'approval_required';
  whoCanMessage: 'everyone' | 'followers' | 'friends';
  whoCanComment: 'everyone' | 'followers' | 'friends';
  whoCanTag: 'everyone' | 'friends' | 'nobody';
  whoCanMention: 'everyone' | 'friends' | 'nobody';
  restrictedUids: string[];
  mutedUids: string[];
  preferredLanguage: string;
  adPersonalizationEnabled: boolean;
  hiddenAdCategories: string[];
  updatedAt: number;
}

export interface AccountDeletionRequest {
  id: string;
  uid: string;
  username: string;
  reason: string;
  status: 'pending' | 'cancelled' | 'processed';
  createdAt: number;
  updatedAt: number;
}

// Feature 18: VIBOOK Badges & Rewards
export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  criteriaLabel: string;
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  targetValue: number;
}

export const VIBOOK_BADGE_CATALOG: BadgeDefinition[] = [
  {
    id: 'early_member',
    name: 'Early Member',
    description: 'Verified founding member of the VIBOOK community.',
    criteriaLabel: 'Active account registered',
    tier: 'silver',
    targetValue: 1,
  },
  {
    id: 'active_creator',
    name: 'Active Creator',
    description: 'Publishes engaging posts, reels, or stories regularly.',
    criteriaLabel: 'Publish 3+ posts',
    tier: 'gold',
    targetValue: 3,
  },
  {
    id: 'community_helper',
    name: 'Community Helper',
    description: 'Helps peers in Community Forums and Q&A discussions.',
    criteriaLabel: 'Earn 1+ helpful answer or 3+ forum contributions',
    tier: 'gold',
    targetValue: 1,
  },
  {
    id: 'top_contributor',
    name: 'Top Contributor',
    description: 'Drives meaningful conversations with reactions and shares.',
    criteriaLabel: 'Reach 10+ total post engagements',
    tier: 'platinum',
    targetValue: 10,
  },
  {
    id: 'event_host',
    name: 'Event Organizer',
    description: 'Brings communities together through public or private events.',
    criteriaLabel: 'Host 1+ VIBOOK event',
    tier: 'bronze',
    targetValue: 1,
  },
];

// Feature 19: VIBOOK Ad Manager
export type AdCampaignStatus = 'draft' | 'pending_review' | 'active' | 'paused' | 'rejected' | 'completed';

export interface AdCampaign {
  id: string;
  advertiserUid: string;
  advertiserName: string;
  advertiserUsername: string;
  name: string;
  objective: 'awareness' | 'traffic' | 'engagement' | 'shop_visits';
  audienceInterests: string[];
  regionLabel: string;
  dailyBudgetUsd: number;
  durationDays: number;
  headline: string;
  bodyText: string;
  ctaLabel: string;
  destinationUrl: string;
  mediaUrl: string;
  status: AdCampaignStatus;
  reviewNote?: string;
  impressions: number;
  clicks: number;
  billingMode: 'stripe_live' | 'unconfigured_preview';
  createdAt: number;
  updatedAt: number;
}

// Feature 20: Customer Support Center
export type SupportTicketStatus = 'open' | 'in_progress' | 'waiting_for_user' | 'resolved';

export interface SupportReply {
  id: string;
  senderUid: string;
  senderName: string;
  isStaff: boolean;
  message: string;
  createdAt: number;
}

export interface SupportTicket {
  id: string;
  uid: string;
  name: string;
  username: string;
  subject: string;
  category: 'account' | 'privacy_safety' | 'verification' | 'monetization' | 'shops_ads' | 'bug_report';
  description: string;
  attachmentUrl?: string;
  status: SupportTicketStatus;
  replies: SupportReply[];
  createdAt: number;
  updatedAt: number;
}
