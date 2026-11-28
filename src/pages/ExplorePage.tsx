import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Compass,
  EyeOff,
  Flame,
  Hash,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
  Clock,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { EXPLORE_CATEGORIES, type Post, type UserPublic } from '../types/vibook';
import { Avatar } from '../components/Avatar';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { PostCard } from '../components/PostCard';
import { ConfirmDialog } from '../components/ConfirmDialog';

const PAGE_SIZE = 8;

export function ExplorePage() {
  const { currentUser } = useAuth();
  const {
    users,
    posts,
    followingUidSet,
    followRequests,
    blockedUidSet,
    discoveryState,
    aiRecommendations,
    loadingAiRecommendations,
    fetchAiRecommendations,
    hideRecommendation,
    resetRecommendationHistory,
    followUser,
    unfollowUser,
    cancelFollowRequest,
  } = useSocial();

  const [searchParams, setSearchParams] = useSearchParams();
  const [queryText, setQueryText] = useState(searchParams.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedHashtag, setSelectedHashtag] = useState<string>('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [unfollowTarget, setUnfollowTarget] = useState<UserPublic | null>(null);
  const [unfollowBusy, setUnfollowBusy] = useState(false);

  useEffect(() => {
    fetchAiRecommendations(false);
  }, [fetchAiRecommendations]);

  const hiddenSet = useMemo(
    () => new Set(discoveryState.hiddenPostIds || []),
    [discoveryState.hiddenPostIds]
  );

  const normalizedQuery = queryText.trim().toLowerCase();
  const cleanUserQuery = normalizedQuery.replace(/^@/, '').replace(/^#/, '');

  const pendingFollowMap = useMemo(() => {
    const map = new Map<string, (typeof followRequests)[number]>();
    followRequests.forEach((r) => {
      if (r.fromUid === currentUser?.uid && r.status === 'pending') {
        map.set(r.toUid, r);
      }
    });
    return map;
  }, [followRequests, currentUser?.uid]);

  // Trending hashtags computed from visible, non-hidden posts
  const trendingHashtags = useMemo(() => {
    const counts = new Map<string, { tag: string; count: number }>();
    posts.forEach((p) => {
      if (hiddenSet.has(p.id)) return;
      (p.hashtags || []).forEach((rawTag) => {
        const key = rawTag.toLowerCase();
        const prev = counts.get(key);
        counts.set(key, {
          tag: prev?.tag || rawTag,
          count: (prev?.count || 0) + 1,
        });
      });
    });
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [posts, hiddenSet]);

  // Filtered & ranked posts respecting blocked users and private account visibility (SocialContext.posts already guards both)
  const filteredPosts = useMemo(() => {
    return posts
      .filter((p) => {
        if (hiddenSet.has(p.id)) return false;
        if (selectedCategory !== 'All') {
          if (selectedCategory === 'Reels & Video') {
            if (p.mediaType !== 'video' && !p.isReel) return false;
          } else if ((p.category || 'All') !== selectedCategory) {
            return false;
          }
        }
        if (selectedHashtag) {
          const hasTag = (p.hashtags || []).some(
            (t) => t.toLowerCase() === selectedHashtag.toLowerCase()
          );
          if (!hasTag && !p.text.toLowerCase().includes(selectedHashtag.toLowerCase())) {
            return false;
          }
        }
        if (cleanUserQuery) {
          const inText = p.text.toLowerCase().includes(cleanUserQuery);
          const inAuthor =
            p.authorName.toLowerCase().includes(cleanUserQuery) ||
            p.authorUsername.toLowerCase().includes(cleanUserQuery);
          const inTags = (p.hashtags || []).some((t) =>
            t.toLowerCase().includes(cleanUserQuery)
          );
          const inPoll = p.poll?.question.toLowerCase().includes(cleanUserQuery);
          if (!inText && !inAuthor && !inTags && !inPoll) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const scoreA =
          a.likesCount +
          a.commentsCount * 2 +
          (a.savesCount || 0) * 2 +
          (a.viewsCount || 0) * 0.05;
        const scoreB =
          b.likesCount +
          b.commentsCount * 2 +
          (b.savesCount || 0) * 2 +
          (b.viewsCount || 0) * 0.05;
        return scoreB - scoreA || b.createdAt - a.createdAt;
      });
  }, [posts, hiddenSet, selectedCategory, selectedHashtag, cleanUserQuery]);

  const trendingReels = useMemo(
    () =>
      filteredPosts
        .filter((p) => p.mediaType === 'video' || p.isReel)
        .slice(0, 6),
    [filteredPosts]
  );

  // Popular & Recommended Creators
  const popularCreators = useMemo(() => {
    const reasonMap = new Map(
      (aiRecommendations?.creators || []).map((c) => [c.uid, c.reason])
    );

    return users
      .filter((u) => {
        if (u.uid === currentUser?.uid) return false;
        if (u.status !== 'active' || blockedUidSet.has(u.uid)) return false;
        if (!cleanUserQuery) return true;
        return (
          u.nameLower.includes(cleanUserQuery) ||
          u.usernameLower.includes(cleanUserQuery) ||
          u.bio.toLowerCase().includes(cleanUserQuery)
        );
      })
      .map((u) => ({
        user: u,
        reason: reasonMap.get(u.uid),
        score:
          (u.followersCount || 0) * 2 +
          (u.isVerified ? 50 : 0) +
          (u.creatorPlan?.enabled ? 20 : 0) +
          (reasonMap.has(u.uid) ? 35 : 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  }, [users, currentUser?.uid, blockedUidSet, cleanUserQuery, aiRecommendations]);

  // Personalized AI / Discovery post highlights
  const recommendedPostCards = useMemo(() => {
    const recMap = new Map(
      (aiRecommendations?.posts || []).map((entry) => [entry.id, entry.reason])
    );
    const items: Array<{ post: Post; reason: string }> = [];
    for (const entry of aiRecommendations?.posts || []) {
      const matched = posts.find((p) => p.id === entry.id && !hiddenSet.has(p.id));
      if (matched) items.push({ post: matched, reason: entry.reason });
    }
    if (items.length === 0) {
      filteredPosts.slice(0, 3).forEach((p) => {
        items.push({
          post: p,
          reason: recMap.get(p.id) || 'Trending across VIBOOK creators',
        });
      });
    }
    return items.slice(0, 4);
  }, [aiRecommendations, posts, hiddenSet, filteredPosts]);

  const paginatedPosts = filteredPosts.slice(0, visibleCount);
  const hasMore = visibleCount < filteredPosts.length;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchParams(queryText.trim() ? { q: queryText.trim() } : {});
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-blue-600" />
            <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
              VIBOOK Explore
            </h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Trending posts, Reels, verified creators, hashtags, and personalized discovery.
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="relative w-full md:w-80">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => {
              setQueryText(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="Search creators, posts, #tags..."
            className="w-full h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </form>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {EXPLORE_CATEGORIES.map((category) => {
          const active = selectedCategory === category;
          return (
            <button
              key={category}
              type="button"
              onClick={() => {
                setSelectedCategory(category);
                setVisibleCount(PAGE_SIZE);
              }}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      {/* Trending Hashtags */}
      {trendingHashtags.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-1.5">
              <Hash className="h-4 w-4 text-violet-600" />
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Trending Hashtags
              </h2>
            </div>
            {selectedHashtag && (
              <button
                type="button"
                onClick={() => setSelectedHashtag('')}
                className="text-xs font-medium text-blue-600 hover:underline"
              >
                Clear tag filter
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {trendingHashtags.map((item) => {
              const active = selectedHashtag.toLowerCase() === item.tag.toLowerCase();
              return (
                <button
                  key={item.tag}
                  type="button"
                  onClick={() =>
                    setSelectedHashtag(active ? '' : item.tag)
                  }
                  className={`text-sm font-medium transition-colors inline-flex items-baseline gap-1.5 ${
                    active
                      ? 'text-blue-600 dark:text-blue-400 underline underline-offset-4 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:text-blue-600'
                  }`}
                >
                  <span>{item.tag}</span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Personalized AI Recommendations */}
      {recommendedPostCards.length > 0 && !selectedHashtag && selectedCategory === 'All' && !cleanUserQuery && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-600" />
                <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  Recommended for You
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  · {aiRecommendations?.source === 'gemini' ? 'Ranked by Gemini AI' : 'Smart Feed Ranking'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tailored to your interests, likes, saved posts, and followed creators.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loadingAiRecommendations}
                onClick={() => fetchAiRecommendations(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingAiRecommendations ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              {hiddenSet.size > 0 && (
                <button
                  type="button"
                  onClick={() => resetRecommendationHistory()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Hidden ({hiddenSet.size})
                </button>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {recommendedPostCards.map(({ post, reason }) => (
              <div
                key={post.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col justify-between gap-3 bg-slate-50/50 dark:bg-slate-950/40"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Link to={`/profile/${post.authorId}`} className="flex items-center gap-2 min-w-0">
                      <Avatar src={post.authorAvatar} name={post.authorName} size="xs" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {post.authorName}
                      </span>
                      <VerifiedBadge
                        verified={users.find((u) => u.uid === post.authorId)?.isVerified}
                        size="sm"
                      />
                    </Link>
                    <button
                      type="button"
                      onClick={() => hideRecommendation(post.id)}
                      title="Hide recommendation"
                      aria-label="Hide recommendation"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">{reason}</p>
                  <p className="text-sm text-slate-700 dark:text-slate-200 line-clamp-2">
                    {post.text || post.poll?.question || 'Shared media post'}
                  </p>
                </div>

                {post.mediaUrl && post.mediaType === 'image' && (
                  <img
                    src={post.mediaUrl}
                    alt={post.text || 'Recommended post'}
                    referrerPolicy="no-referrer"
                    className="w-full h-32 rounded-lg object-cover"
                  />
                )}

                <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-200/60 dark:border-slate-800 font-mono tabular-nums">
                  <span>
                    {post.likesCount} likes · {post.commentsCount} comments
                  </span>
                  <Link
                    to={`/profile/${post.authorId}`}
                    className="font-sans font-semibold text-blue-600 hover:underline"
                  >
                    View Creator
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Popular & Recommended Creators */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Popular & Recommended Creators
            </h2>
          </div>
          <Link to="/search" className="text-xs font-medium text-blue-600 hover:underline">
            Directory search
          </Link>
        </div>

        {popularCreators.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
            No matching creators found.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {popularCreators.map(({ user, reason }) => {
              const isFollowing = followingUidSet.has(user.uid);
              const pendingReq = pendingFollowMap.get(user.uid);

              return (
                <div
                  key={user.uid}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <Link to={`/profile/${user.uid}`} className="flex items-center gap-3 min-w-0">
                      <Avatar src={user.avatarUrl} name={user.name} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {user.name}
                          </p>
                          <VerifiedBadge verified={user.isVerified} size="sm" />
                        </div>
                        <p className="text-xs text-slate-500 truncate">@{user.username}</p>
                      </div>
                    </Link>

                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {reason || user.bio || 'Sharing stories and creations on VIBOOK.'}
                    </p>

                    <p className="text-[11px] font-mono tabular-nums text-slate-500">
                      {user.followersCount ?? 0} followers
                      {user.creatorPlan?.enabled ? ` · $${user.creatorPlan.monthlyPriceUsd}/mo tier` : ''}
                    </p>
                  </div>

                  {isFollowing ? (
                    <button
                      type="button"
                      onClick={() => setUnfollowTarget(user)}
                      className="w-full min-h-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Following
                    </button>
                  ) : pendingReq ? (
                    <button
                      type="button"
                      onClick={() => cancelFollowRequest(pendingReq)}
                      className="w-full min-h-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Requested
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => followUser(user)}
                      className="w-full min-h-[38px] rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Follow
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Trending Reels & Videos */}
      {trendingReels.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Play className="h-4 w-4 text-violet-600" />
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Trending Reels & Videos
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {trendingReels.map((reel) => (
              <div
                key={reel.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                {reel.mediaUrl ? (
                  <video
                    src={reel.mediaUrl}
                    controls
                    preload="metadata"
                    className="w-full h-48 bg-slate-950 object-cover"
                  />
                ) : (
                  <div className="h-48 bg-gradient-to-br from-blue-600 to-violet-600 p-4 flex items-end text-white text-sm font-medium">
                    {reel.text}
                  </div>
                )}
                <div className="p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Link to={`/profile/${reel.authorId}`} className="flex items-center gap-2 min-w-0">
                      <Avatar src={reel.authorAvatar} name={reel.authorName} size="xs" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {reel.authorName}
                      </span>
                      <VerifiedBadge
                        verified={users.find((u) => u.uid === reel.authorId)?.isVerified}
                        size="sm"
                      />
                    </Link>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      {reel.viewsCount || 0} views
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {reel.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Trending Posts Feed */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Trending Posts
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {filteredPosts.length} results
          </span>
        </div>

        {paginatedPosts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              No matching public or followed posts found
            </p>
            <p className="text-xs text-slate-500">
              Try another category, clear the hashtag filter, or refresh your recommendations.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {paginatedPosts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
            {hasMore && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="min-h-[42px] px-6 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-500 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  Load more trending posts ({filteredPosts.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(unfollowTarget)}
        title={`Unfollow @${unfollowTarget?.username || ''}?`}
        description={
          unfollowTarget
            ? `You will stop seeing ${unfollowTarget.name}'s follower-only posts and stories.`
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
