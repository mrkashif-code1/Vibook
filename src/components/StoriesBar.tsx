import React, { useRef, useState } from 'react';
import { Plus, X, Image as ImageIcon, Trash2, Loader2, BookmarkPlus } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { useToast } from '../context/ToastContext';
import { validateMediaFile } from '../lib/firebase';
import type { Story } from '../types/vibook';
import { STORY_TTL_MS, VALIDATION_LIMITS } from '../types/vibook';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

const GRADIENTS = [
  { id: 'from-blue-600 to-violet-700', label: 'Cobalt Violet' },
  { id: 'from-indigo-600 to-blue-700', label: 'Indigo Sky' },
  { id: 'from-violet-600 to-fuchsia-700', label: 'Electric Violet' },
  { id: 'from-slate-800 to-blue-900', label: 'Midnight Slate' },
];

export function StoriesBar() {
  const { currentUser, isAdmin } = useAuth();
  const {
    users,
    stories,
    storyHighlights,
    createStory,
    deleteStory,
    createHighlight,
    addStoryToHighlight,
    blockedUidSet,
  } = useSocial();
  const { showToast } = useToast();

  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [caption, setCaption] = useState('');
  const [gradient, setGradient] = useState(GRADIENTS[0].id);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [highlightPickerOpen, setHighlightPickerOpen] = useState(false);
  const [newHighlightTitle, setNewHighlightTitle] = useState('');
  const [savingHighlight, setSavingHighlight] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);

  // Enforce 24h live story window on the Stories bar; permanent stories live in Story Highlights
  const now = Date.now();
  const visibleStories = stories.filter(
    (s) => !blockedUidSet.has(s.authorId) && now - s.createdAt <= STORY_TTL_MS
  );

  const myHighlights = currentUser
    ? storyHighlights.filter((h) => h.ownerId === currentUser.uid)
    : [];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateMediaFile(file, 'image');
    if (!check.valid) {
      showToast('error', check.error || 'Invalid image file.');
      return;
    }
    setMediaFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const resetComposer = () => {
    setCaption('');
    setMediaFile(null);
    setPreviewUrl(null);
    setComposerOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createStory({ caption, gradient, mediaFile });
      resetComposer();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to post story.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAndSaveHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStory || !newHighlightTitle.trim()) return;
    setSavingHighlight(true);
    try {
      await createHighlight(newHighlightTitle.trim(), 'public', null, activeStory);
      setNewHighlightTitle('');
      setHighlightPickerOpen(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to save highlight.');
    } finally {
      setSavingHighlight(false);
    }
  };

  const activeAuthor = activeStory ? users.find((u) => u.uid === activeStory.authorId) : null;

  return (
    <>
      <section aria-label="Stories" className="mb-5">
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
          {/* Add Story Card */}
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="group relative w-28 sm:w-32 h-44 rounded-2xl shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between p-3 text-left hover:border-blue-500/60 transition-colors"
          >
            <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-display font-semibold text-slate-900 dark:text-white leading-tight">
                Add Story
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                24h moment
              </p>
            </div>
          </button>

          {/* Story Cards */}
          {visibleStories.map((story) => (
            <button
              key={story.id}
              type="button"
              onClick={() => {
                setActiveStory(story);
                setHighlightPickerOpen(false);
              }}
              className="group relative w-28 sm:w-32 h-44 rounded-2xl shrink-0 overflow-hidden border border-slate-200 dark:border-slate-800 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {story.mediaType === 'image' && story.mediaUrl ? (
                <img
                  src={story.mediaUrl}
                  alt={story.caption || `${story.authorName}'s story`}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              ) : (
                <div className={`absolute inset-0 bg-gradient-to-br ${story.gradient} p-3 flex items-center`}>
                  <p className="text-xs text-white/95 font-medium line-clamp-4 leading-snug">
                    {story.caption}
                  </p>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
              <div className="relative z-10 h-full flex flex-col justify-between p-2.5">
                <div className="p-0.5 rounded-full bg-gradient-to-tr from-blue-500 to-violet-500 w-fit">
                  <Avatar
                    src={story.authorAvatar}
                    name={story.authorName}
                    size="xs"
                    className="ring-2 ring-white dark:ring-slate-900"
                  />
                </div>
                <span className="text-xs font-medium text-white truncate">
                  {story.authorName}
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Create Story Modal */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create Story"
        >
          <form
            onSubmit={handleSubmit}
            className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Create Story
              </h3>
              <button
                type="button"
                onClick={resetComposer}
                aria-label="Close create story"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {previewUrl ? (
              <div className="relative rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 h-56">
                <img src={previewUrl} alt="Story preview" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setMediaFile(null);
                    setPreviewUrl(null);
                  }}
                  aria-label="Remove image"
                  className="absolute top-2 right-2 h-8 w-8 rounded-lg bg-slate-950/70 text-white flex items-center justify-center hover:bg-slate-950"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className={`rounded-xl bg-gradient-to-br ${gradient} p-5 h-44 flex items-center justify-center text-center`}>
                <p className="text-white font-medium text-sm leading-relaxed">
                  {caption.trim() || 'Your story text preview will appear here.'}
                </p>
              </div>
            )}

            <div>
              <label htmlFor="story-caption" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Caption ({caption.length}/{VALIDATION_LIMITS.STORY_CAPTION_MAX})
              </label>
              <textarea
                id="story-caption"
                rows={2}
                maxLength={VALIDATION_LIMITS.STORY_CAPTION_MAX}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Share a quick thought or photo caption..."
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {!previewUrl && (
              <div className="flex items-center gap-2">
                {GRADIENTS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGradient(g.id)}
                    aria-label={g.label}
                    className={`h-8 w-8 rounded-lg bg-gradient-to-br ${g.id} transition-transform ${
                      gradient === g.id ? 'ring-2 ring-offset-2 ring-blue-600 scale-105' : ''
                    }`}
                  />
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ImageIcon className="h-4 w-4 text-blue-600" />
                Upload Photo
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium transition-colors"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Publish Story
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Story Viewer Modal */}
      {activeStory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Story viewer"
        >
          <div className="relative max-w-md w-full h-[78vh] max-h-[680px] rounded-3xl overflow-hidden bg-slate-900 border border-slate-800 shadow-2xl flex flex-col justify-between">
            {activeStory.mediaType === 'image' && activeStory.mediaUrl ? (
              <img
                src={activeStory.mediaUrl}
                alt={activeStory.caption || activeStory.authorName}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div className={`absolute inset-0 bg-gradient-to-br ${activeStory.gradient}`} />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/75" />

            <div className="relative z-10 flex items-center justify-between p-4">
              <div className="flex items-center gap-2.5">
                <Avatar src={activeStory.authorAvatar} name={activeStory.authorName} size="sm" />
                <div>
                  <div className="flex items-center gap-1">
                    <p className="text-sm font-semibold text-white">{activeStory.authorName}</p>
                    <VerifiedBadge verified={activeAuthor?.isVerified} size="sm" />
                  </div>
                  <p className="text-xs text-white/75">
                    {formatDistanceToNow(activeStory.createdAt, { addSuffix: true })}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {currentUser?.uid === activeStory.authorId && (
                  <button
                    type="button"
                    onClick={() => setHighlightPickerOpen((v) => !v)}
                    title="Save to Story Highlight"
                    aria-label="Save to Story Highlight"
                    className="min-h-[40px] px-2.5 flex items-center gap-1.5 rounded-xl bg-black/45 text-white text-xs font-medium hover:bg-blue-600 transition-colors"
                  >
                    <BookmarkPlus className="h-4 w-4" />
                    <span className="hidden sm:inline">Highlight</span>
                  </button>
                )}
                {(currentUser?.uid === activeStory.authorId || isAdmin) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteStory(activeStory.id);
                      setActiveStory(null);
                    }}
                    aria-label="Delete story"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-black/40 text-white hover:bg-rose-600 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveStory(null)}
                  aria-label="Close story"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-black/40 text-white hover:bg-black/70 transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {highlightPickerOpen && currentUser?.uid === activeStory.authorId && (
              <div className="relative z-20 mx-4 rounded-2xl bg-slate-900/95 border border-white/15 p-4 text-white space-y-3">
                <p className="text-xs font-semibold">Save permanently to Story Highlight</p>
                {myHighlights.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {myHighlights.map((hl) => (
                      <button
                        key={hl.id}
                        type="button"
                        onClick={async () => {
                          await addStoryToHighlight(hl.id, activeStory);
                          setHighlightPickerOpen(false);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-blue-600 text-xs font-medium transition-colors"
                      >
                        + {hl.title}
                      </button>
                    ))}
                  </div>
                )}
                <form onSubmit={handleCreateAndSaveHighlight} className="flex gap-2">
                  <input
                    type="text"
                    required
                    maxLength={VALIDATION_LIMITS.HIGHLIGHT_TITLE_MAX}
                    value={newHighlightTitle}
                    onChange={(e) => setNewHighlightTitle(e.target.value)}
                    placeholder="New highlight name..."
                    className="flex-1 h-9 rounded-xl bg-white/10 border border-white/15 px-3 text-xs text-white placeholder:text-slate-400"
                  />
                  <button
                    type="submit"
                    disabled={savingHighlight}
                    className="px-3 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold"
                  >
                    {savingHighlight ? '...' : 'Save'}
                  </button>
                </form>
              </div>
            )}

            {activeStory.caption && (
              <div className="relative z-10 p-6">
                <p className="text-base text-white font-medium leading-relaxed drop-shadow-sm">
                  {activeStory.caption}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
