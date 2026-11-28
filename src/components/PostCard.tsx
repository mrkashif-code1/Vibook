import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Send,
  Share2,
  ShieldBan,
  Trash2,
  X,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { useToast } from '../context/ToastContext';
import type { Post, PostAudience, PostPoll, ReportReason } from '../types/vibook';
import { EXPLORE_CATEGORIES, VALIDATION_LIMITS } from '../types/vibook';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';
import { PollCard } from './PollCard';

interface PostCardProps {
  post: Post;
}

const POST_CATEGORIES = EXPLORE_CATEGORIES.filter((c) => c !== 'All');

export function PostCard({ post }: PostCardProps) {
  const { currentUser, isAdmin } = useAuth();
  const {
    likedPostIds,
    discoveryState,
    toggleLike,
    toggleSavePost,
    recordPostView,
    commentsByPost,
    subscribeComments,
    addComment,
    deleteComment,
    editPost,
    deletePost,
    sharePost,
    submitReport,
    blockUser,
    users,
  } = useSocial();
  const { showToast } = useToast();

  const [menuOpen, setMenuOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(post.text);
  const [editAudience, setEditAudience] = useState<PostAudience>(post.audience);
  const [editCategory, setEditCategory] = useState(post.category || 'Creators');
  const [editPollQuestion, setEditPollQuestion] = useState(post.poll?.question || '');
  const [editSaving, setEditSaving] = useState(false);

  const [reporting, setReporting] = useState(false);
  const [reportTargetType, setReportTargetType] = useState<'post' | 'poll'>('post');
  const [reportReason, setReportReason] = useState<ReportReason>('spam');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    recordPostView(post);
  }, [post.id]);

  useEffect(() => {
    if (!commentsOpen) return;
    const unsub = subscribeComments(post.id);
    return () => unsub();
  }, [commentsOpen, post.id, subscribeComments]);

  const isLiked = likedPostIds.has(post.id);
  const isSaved = discoveryState.savedPostIds.includes(post.id);
  const isOwner = currentUser?.uid === post.authorId;
  const comments = commentsByPost[post.id] || [];
  const authorUser = users.find((u) => u.uid === post.authorId);

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setCommentSubmitting(true);
    try {
      await addComment(post, commentText);
      setCommentText('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditSaving(true);
    try {
      let pollUpdate: PostPoll | undefined;
      if (post.poll && post.poll.totalVotes === 0 && editPollQuestion.trim()) {
        pollUpdate = {
          ...post.poll,
          question: editPollQuestion.trim().slice(0, VALIDATION_LIMITS.POLL_QUESTION_MAX),
        };
      }
      await editPost(post.id, editText, editAudience, pollUpdate, editCategory);
      setEditing(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to save post.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportSubmitting(true);
    try {
      await submitReport(reportTargetType, post.id, post.authorId, reportReason, reportDetails);
      setReporting(false);
      setReportDetails('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleBlockAuthor = async () => {
    const targetUser = authorUser || {
      uid: post.authorId,
      name: post.authorName,
      nameLower: post.authorName.toLowerCase(),
      username: post.authorUsername,
      usernameLower: post.authorUsername.toLowerCase(),
      bio: '',
      avatarUrl: post.authorAvatar,
      coverUrl: '',
      role: 'user' as const,
      status: 'active' as const,
      friendsCount: 0,
      postsCount: 0,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
    };
    await blockUser(targetUser);
    setMenuOpen(false);
  };

  const audienceLabel =
    post.audience === 'public'
      ? 'Public'
      : post.audience === 'followers'
      ? 'Followers'
      : post.audience === 'friends'
      ? 'Friends'
      : 'Only me';

  return (
    <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 transition-colors">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link to={`/profile/${post.authorId}`} className="shrink-0">
            <Avatar src={post.authorAvatar} name={post.authorName} size="md" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link
                to={`/profile/${post.authorId}`}
                className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white hover:underline truncate"
              >
                {post.authorName}
              </Link>
              <VerifiedBadge verified={authorUser?.isVerified} size="sm" />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>@{post.authorUsername}</span>
              <span aria-hidden="true">·</span>
              <span>{formatDistanceToNow(post.createdAt, { addSuffix: true })}</span>
              <span aria-hidden="true">·</span>
              <span>{audienceLabel}</span>
              {post.category && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{post.category}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Post options"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-1 w-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg py-1.5 z-20 text-sm">
              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setEditText(post.text);
                    setEditAudience(post.audience);
                    setEditCategory(post.category || 'Creators');
                    setEditPollQuestion(post.poll?.question || '');
                    setEditing(true);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Pencil className="h-4 w-4" />
                  Edit Post
                </button>
              )}
              {(isOwner || isAdmin) && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(true);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Post
                </button>
              )}
              {!isOwner && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setReportTargetType('post');
                      setReporting(true);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Flag className="h-4 w-4" />
                    Report Post
                  </button>
                  <button
                    type="button"
                    onClick={handleBlockAuthor}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <ShieldBan className="h-4 w-4" />
                    Block @{post.authorUsername}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Body Text */}
      {post.text && (
        <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
          {post.text}
        </p>
      )}

      {/* Unboxed Hashtags & Metrics Metadata Line */}
      {(post.hashtags?.length || post.viewsCount) ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          {post.hashtags?.slice(0, 5).map((tag) => (
            <Link
              key={tag}
              to={`/explore?q=${encodeURIComponent(tag)}`}
              className="font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              {tag}
            </Link>
          ))}
          {Number(post.viewsCount || 0) > 0 && (
            <span className="tabular-nums">
              {post.hashtags?.length ? '· ' : ''}
              {post.viewsCount} views
            </span>
          )}
        </div>
      ) : null}

      {/* Interactive Poll */}
      {post.poll && (
        <PollCard
          post={post}
          onReportPoll={
            !isOwner
              ? () => {
                  setReportTargetType('poll');
                  setReporting(true);
                }
              : undefined
          }
        />
      )}

      {/* Media */}
      {post.mediaType === 'image' && post.mediaUrl && (
        <div className="mt-3.5 rounded-xl overflow-hidden border border-slate-100 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
          <img
            src={post.mediaUrl}
            alt={`Shared by ${post.authorName}`}
            referrerPolicy="no-referrer"
            className="w-full max-h-[460px] object-cover"
          />
        </div>
      )}

      {post.mediaType === 'video' && post.mediaUrl && (
        <div className="mt-3.5 rounded-xl overflow-hidden border border-slate-100 dark:border-slate-800 bg-slate-950">
          <video src={post.mediaUrl} controls className="w-full max-h-[460px]" />
        </div>
      )}

      {/* Actions */}
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => toggleLike(post)}
          className={`inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
            isLiked
              ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />
          <span className="font-mono tabular-nums">{post.likesCount}</span>
          <span className="hidden sm:inline">Like</span>
        </button>

        <button
          type="button"
          onClick={() => setCommentsOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 rounded-xl text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <MessageCircle className="h-4 w-4" />
          <span className="font-mono tabular-nums">{post.commentsCount}</span>
          <span className="hidden sm:inline">Comment</span>
        </button>

        <button
          type="button"
          onClick={() => toggleSavePost(post)}
          className={`inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
            isSaved
              ? 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/40'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
          <span className="font-mono tabular-nums">{Number(post.savesCount || 0)}</span>
          <span className="hidden sm:inline">Save</span>
        </button>

        <button
          type="button"
          onClick={() => sharePost(post)}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 sm:px-3 rounded-xl text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <Share2 className="h-4 w-4" />
          <span className="font-mono tabular-nums">{post.sharesCount}</span>
          <span className="hidden sm:inline">Share</span>
        </button>
      </div>

      {/* Comments Section */}
      {commentsOpen && (
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={VALIDATION_LIMITS.COMMENT_TEXT_MAX}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment..."
              className="flex-1 min-h-[40px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={commentSubmitting || !commentText.trim()}
              aria-label="Send comment"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition-colors"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>

          {comments.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-1">
              No comments yet. Start the conversation.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {comments.map((cmt) => {
                const cmtUser = users.find((u) => u.uid === cmt.authorId);
                return (
                  <li key={cmt.id} className="flex items-start gap-2.5">
                    <Link to={`/profile/${cmt.authorId}`} className="shrink-0 mt-0.5">
                      <Avatar src={cmt.authorAvatar} name={cmt.authorName} size="xs" />
                    </Link>
                    <div className="flex-1 min-w-0 rounded-xl bg-slate-50 dark:bg-slate-950 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 min-w-0">
                          <Link
                            to={`/profile/${cmt.authorId}`}
                            className="text-xs font-semibold text-slate-900 dark:text-white hover:underline truncate"
                          >
                            {cmt.authorName}
                          </Link>
                          <VerifiedBadge verified={cmtUser?.isVerified} size="sm" />
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] text-slate-400">
                            {formatDistanceToNow(cmt.createdAt, { addSuffix: true })}
                          </span>
                          {(currentUser?.uid === cmt.authorId || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => deleteComment(post.id, cmt.id)}
                              aria-label="Delete comment"
                              className="text-slate-400 hover:text-rose-600 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 mt-0.5 break-words">
                        {cmt.text}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Edit Post Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveEdit}
            className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Edit Post
              </h3>
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label="Cancel edit"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <textarea
              rows={4}
              maxLength={VALIDATION_LIMITS.POST_TEXT_MAX}
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            {post.poll && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Poll Question {post.poll.totalVotes > 0 ? '(Locked after first vote)' : ''}
                </label>
                <input
                  type="text"
                  disabled={post.poll.totalVotes > 0}
                  value={editPollQuestion}
                  onChange={(e) => setEditPollQuestion(e.target.value)}
                  className="w-full h-10 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:opacity-60"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select
                  value={editAudience}
                  onChange={(e) => setEditAudience(e.target.value as PostAudience)}
                  className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  {!currentUser?.isPrivate && <option value="public">Public</option>}
                  <option value="followers">Followers</option>
                  <option value="friends">Friends</option>
                  <option value="only_me">Only me</option>
                </select>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  {POST_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xl">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Delete this post?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              This action permanently removes the post and cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deletePost(post.id);
                  setConfirmDelete(false);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Post / Poll Modal */}
      {reporting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleReportSubmit}
            className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {reportTargetType === 'poll' ? 'Report Poll' : 'Report Post'}
              </h3>
              <button
                type="button"
                onClick={() => setReporting(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Reason
              </label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as ReportReason)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-sm"
              >
                <option value="spam">Spam or misleading</option>
                <option value="harassment">Harassment or hate</option>
                <option value="misinformation">False information</option>
                <option value="inappropriate">Inappropriate content</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Additional details
              </label>
              <textarea
                rows={3}
                maxLength={VALIDATION_LIMITS.REPORT_DETAILS_MAX}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Share context for our moderation team..."
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReporting(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportSubmitting}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
              >
                {reportSubmitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </article>
  );
}
