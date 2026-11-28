import React, { useMemo, useState } from 'react';
import { Sparkles, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { StoriesBar } from '../components/StoriesBar';
import { PostComposer } from '../components/PostComposer';
import { PostCard } from '../components/PostCard';
import { FeedSkeletonList } from '../components/Skeletons';

type FeedTab = 'all' | 'following' | 'friends' | 'media';

export function FeedPage() {
  const { currentUser } = useAuth();
  const {
    posts,
    loadingFeed,
    feedError,
    hasMorePosts,
    loadMorePosts,
    friendUidSet,
    followingUidSet,
  } = useSocial();
  const [tab, setTab] = useState<FeedTab>('all');

  const filteredPosts = useMemo(() => {
    if (tab === 'following') {
      return posts.filter(
        (p) => p.authorId === currentUser?.uid || followingUidSet.has(p.authorId)
      );
    }
    if (tab === 'friends') {
      return posts.filter(
        (p) => p.authorId === currentUser?.uid || friendUidSet.has(p.authorId)
      );
    }
    if (tab === 'media') {
      return posts.filter((p) => p.mediaType !== 'none');
    }
    return posts;
  }, [posts, tab, currentUser?.uid, friendUidSet, followingUidSet]);

  return (
    <div className="max-w-2xl mx-auto">
      <StoriesBar />
      <PostComposer />

      {/* Feed Filter Tabs */}
      <div className="flex items-center justify-between gap-4 mb-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'All Posts' },
              { id: 'following', label: 'Following' },
              { id: 'friends', label: 'Friends' },
              { id: 'media', label: 'Photos & Video' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
          {filteredPosts.length} {filteredPosts.length === 1 ? 'post' : 'posts'}
        </span>
      </div>

      {/* States */}
      {loadingFeed ? (
        <FeedSkeletonList />
      ) : feedError ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 p-6 text-center">
          <AlertCircle className="h-7 w-7 text-rose-600 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">{feedError}</p>
          <p className="text-xs text-slate-500 mt-1">Check your network or Firestore rules configuration.</p>
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center">
          <Sparkles className="h-8 w-8 text-blue-600 mx-auto mb-3" />
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
            {tab === 'friends'
              ? 'No posts from friends yet'
              : tab === 'following'
              ? 'No posts from accounts you follow yet'
              : 'Your feed is ready for its first post'}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            {tab === 'friends'
              ? 'Add friends from Discover or Friends to see their updates here.'
              : tab === 'following'
              ? 'Follow creators and friends in Discover to see their latest posts here.'
              : 'Share a thought, photo, or short video above to start the conversation.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}

          {hasMorePosts && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={loadMorePosts}
                className="px-6 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                Load More Posts
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
