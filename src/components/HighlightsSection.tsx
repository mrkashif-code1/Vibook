import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Lock,
  Plus,
  Settings2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useSocial } from '../context/SocialContext';
import type { Story, StoryHighlight, UserPublic } from '../types/vibook';
import { VALIDATION_LIMITS } from '../types/vibook';

interface HighlightsSectionProps {
  owner: UserPublic;
  isOwnProfile: boolean;
  highlights: StoryHighlight[];
}

export function HighlightsSection({ owner, isOwnProfile, highlights }: HighlightsSectionProps) {
  const {
    stories,
    createHighlight,
    updateHighlight,
    addStoryToHighlight,
    removeStoryFromHighlight,
    reorderHighlights,
    deleteHighlight,
  } = useSocial();

  const [viewingHighlight, setViewingHighlight] = useState<StoryHighlight | null>(null);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [manageOpen, setManageOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [visibility, setVisibility] = useState<StoryHighlight['visibility']>('public');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [selectedStoryId, setSelectedStoryId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [editingHighlight, setEditingHighlight] = useState<StoryHighlight | null>(null);
  const [error, setError] = useState('');

  const myStories = stories.filter((s) => s.authorId === owner.uid);

  if (!isOwnProfile && highlights.length === 0) return null;

  const openViewer = (hl: StoryHighlight) => {
    setViewingHighlight(hl);
    setViewerIndex(0);
  };

  const resetForm = () => {
    setTitle('');
    setVisibility('public');
    setCoverFile(null);
    setSelectedStoryId('');
    setEditingHighlight(null);
    setError('');
  };

  const startEdit = (hl: StoryHighlight) => {
    setEditingHighlight(hl);
    setTitle(hl.title);
    setVisibility(hl.visibility);
    setCoverFile(null);
    setSelectedStoryId('');
    setManageOpen(true);
  };

  const handleSaveHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const pickedStory: Story | null =
        myStories.find((s) => s.id === selectedStoryId) || null;
      if (editingHighlight) {
        await updateHighlight(editingHighlight.id, { title, visibility }, coverFile);
        if (pickedStory) {
          await addStoryToHighlight(editingHighlight.id, pickedStory);
        }
      } else {
        await createHighlight(title, visibility, coverFile, pickedStory);
      }
      resetForm();
      setManageOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save highlight.');
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const next = [...highlights];
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= next.length) return;
    const temp = next[index];
    next[index] = next[swapIdx];
    next[swapIdx] = temp;
    await reorderHighlights(next.map((h) => h.id));
  };

  const currentViewerItem = viewingHighlight?.items[viewerIndex];

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Story Highlights
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Saved collections preserved beyond 24-hour stories
          </p>
        </div>
        {isOwnProfile && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setManageOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>Manage</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-4 overflow-x-auto pb-1">
        {isOwnProfile && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setManageOpen(true);
            }}
            className="flex flex-col items-center gap-1.5 w-16 shrink-0 group"
          >
            <span className="h-14 w-14 rounded-full border-2 border-dashed border-blue-400 dark:border-blue-600 flex items-center justify-center text-blue-600 dark:text-blue-400 group-hover:bg-blue-50 dark:group-hover:bg-blue-950/30 transition-colors">
              <Plus className="h-5 w-5" />
            </span>
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate w-full text-center">
              New
            </span>
          </button>
        )}

        {highlights.map((hl) => {
          const cover = hl.coverUrl || hl.items[0]?.mediaUrl || '';
          return (
            <button
              key={hl.id}
              type="button"
              onClick={() => openViewer(hl)}
              className="flex flex-col items-center gap-1.5 w-16 shrink-0 group"
            >
              <span className="h-14 w-14 rounded-full p-0.5 bg-gradient-to-tr from-blue-600 to-violet-600">
                <span className="h-full w-full rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 flex items-center justify-center border-2 border-white dark:border-slate-900">
                  {cover ? (
                    <img
                      src={cover}
                      alt={hl.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-display font-bold text-slate-600 dark:text-slate-300">
                      {hl.title.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </span>
              </span>
              <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate w-full text-center">
                {hl.title}
              </span>
            </button>
          );
        })}

        {isOwnProfile && highlights.length === 0 && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Save your favorite moments permanently into highlights.
          </p>
        )}
      </div>

      {/* Highlight Viewer Modal */}
      {viewingHighlight && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl overflow-hidden bg-slate-900 text-white border border-slate-800 shadow-2xl">
            <div className="p-4 flex items-center justify-between border-b border-white/10">
              <div>
                <h3 className="text-sm font-display font-bold">{viewingHighlight.title}</h3>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {viewingHighlight.items.length}{' '}
                  {viewingHighlight.items.length === 1 ? 'story' : 'stories'} ·{' '}
                  {viewingHighlight.visibility}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {isOwnProfile && currentViewerItem && (
                  <button
                    type="button"
                    onClick={async () => {
                      await removeStoryFromHighlight(viewingHighlight.id, currentViewerItem.storyId);
                      const remaining = viewingHighlight.items.filter(
                        (i) => i.storyId !== currentViewerItem.storyId
                      );
                      setViewingHighlight(
                        remaining.length > 0 ? { ...viewingHighlight, items: remaining } : null
                      );
                      setViewerIndex(0);
                    }}
                    title="Remove story from highlight"
                    className="p-2 rounded-xl text-rose-300 hover:bg-white/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingHighlight(null)}
                  aria-label="Close highlight viewer"
                  className="p-2 rounded-xl text-slate-300 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {viewingHighlight.items.length > 1 && (
              <div className="flex gap-1 px-4 pt-3">
                {viewingHighlight.items.map((item, idx) => (
                  <div
                    key={item.storyId}
                    className={`h-1 flex-1 rounded-full ${
                      idx <= viewerIndex ? 'bg-white' : 'bg-white/25'
                    }`}
                  />
                ))}
              </div>
            )}

            <div className="relative min-h-[360px] flex items-center justify-center p-5">
              {currentViewerItem ? (
                currentViewerItem.mediaType === 'image' && currentViewerItem.mediaUrl ? (
                  <div className="w-full space-y-3">
                    <img
                      src={currentViewerItem.mediaUrl}
                      alt={currentViewerItem.caption || viewingHighlight.title}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-[380px] rounded-2xl object-cover"
                    />
                    {currentViewerItem.caption && (
                      <p className="text-sm text-slate-200 text-center">
                        {currentViewerItem.caption}
                      </p>
                    )}
                  </div>
                ) : (
                  <div
                    className={`w-full min-h-[280px] rounded-2xl bg-gradient-to-br ${currentViewerItem.gradient} p-6 flex items-center justify-center text-center`}
                  >
                    <p className="text-lg font-display font-semibold text-white">
                      {currentViewerItem.caption || viewingHighlight.title}
                    </p>
                  </div>
                )
              ) : (
                <p className="text-sm text-slate-400">
                  No archived stories in this highlight yet.
                </p>
              )}

              {viewingHighlight.items.length > 1 && (
                <>
                  <button
                    type="button"
                    disabled={viewerIndex === 0}
                    onClick={() => setViewerIndex((i) => Math.max(0, i - 1))}
                    aria-label="Previous story"
                    className="absolute left-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/50 text-white flex items-center justify-center disabled:opacity-30"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    disabled={viewerIndex >= viewingHighlight.items.length - 1}
                    onClick={() =>
                      setViewerIndex((i) => Math.min(viewingHighlight.items.length - 1, i + 1))
                    }
                    aria-label="Next story"
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/50 text-white flex items-center justify-center disabled:opacity-30"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manage / Create Highlights Modal */}
      {manageOpen && isOwnProfile && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {editingHighlight ? 'Edit Story Highlight' : 'Story Highlights Studio'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setManageOpen(false);
                }}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {highlights.length > 0 && !editingHighlight && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Existing Highlights (Reorder or Edit)
                </p>
                {highlights.map((hl, idx) => (
                  <div
                    key={hl.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {hl.title}
                      </p>
                      <p className="text-[11px] text-slate-500 flex items-center gap-1">
                        {hl.visibility === 'friends' ? (
                          <Lock className="h-3 w-3" />
                        ) : (
                          <Users className="h-3 w-3" />
                        )}
                        {hl.visibility} · {hl.items.length} stories
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, -1)}
                        aria-label="Move highlight up"
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === highlights.length - 1}
                        onClick={() => handleMove(idx, 1)}
                        aria-label="Move highlight down"
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(hl)}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteHighlight(hl.id)}
                        aria-label="Delete highlight"
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSaveHighlight} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {editingHighlight ? `Editing "${editingHighlight.title}"` : 'Create New Highlight'}
              </p>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.HIGHLIGHT_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Studio Nights, Travel 2026"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Visibility
                  </label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as StoryHighlight['visibility'])}
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm"
                  >
                    <option value="public">Public</option>
                    <option value="followers">Followers</option>
                    <option value="friends">Friends Only</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Custom Cover (optional)
                  </label>
                  <label className="h-10 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-3 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <ImagePlus className="h-4 w-4 text-blue-600 shrink-0" />
                    <span className="truncate">{coverFile ? coverFile.name : 'Choose cover image'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>

              {myStories.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Include Story (optional)
                  </label>
                  <select
                    value={selectedStoryId}
                    onChange={(e) => setSelectedStoryId(e.target.value)}
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm"
                  >
                    <option value="">Select one of your active stories...</option>
                    {myStories.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.caption ? st.caption.slice(0, 48) : `Story (${st.mediaType})`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {error && <p className="text-xs text-rose-600">{error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                {editingHighlight && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 text-white text-sm font-medium disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingHighlight ? 'Save Changes' : 'Create Highlight'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
