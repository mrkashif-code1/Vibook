import React, { useRef, useState } from 'react';
import {
  BarChart3,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  Plus,
  Send,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { useToast } from '../context/ToastContext';
import { validateMediaFile } from '../lib/firebase';
import type { PostAudience } from '../types/vibook';
import { EXPLORE_CATEGORIES, VALIDATION_LIMITS } from '../types/vibook';
import { Avatar } from './Avatar';

const AUDIENCE_OPTIONS: { value: PostAudience; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: 'public', label: 'Public', icon: Globe },
  { value: 'followers', label: 'Followers', icon: Users },
  { value: 'friends', label: 'Friends', icon: Users },
  { value: 'only_me', label: 'Only me', icon: Lock },
];

const POST_CATEGORIES = EXPLORE_CATEGORIES.filter((c) => c !== 'All');

export function PostComposer() {
  const { currentUser } = useAuth();
  const { createPost } = useSocial();
  const { showToast } = useToast();

  const [text, setText] = useState('');
  const [audience, setAudience] = useState<PostAudience>(
    currentUser?.isPrivate ? 'followers' : 'public'
  );
  const [category, setCategory] = useState<string>('Creators');
  const [isReel, setIsReel] = useState(false);

  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  const [pollEnabled, setPollEnabled] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [pollExpiryHours, setPollExpiryHours] = useState<string>('72');

  const [submitting, setSubmitting] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  if (!currentUser) return null;

  const handleFilePick = (file: File | undefined, kind: 'image' | 'video') => {
    if (!file) return;
    const check = validateMediaFile(file, kind);
    if (!check.valid) {
      showToast('error', check.error || 'Invalid file.');
      return;
    }
    setMediaFile(file);
    setMediaType(check.mediaType);
    setPreviewUrl(URL.createObjectURL(file));
    if (check.mediaType === 'video') {
      setIsReel(true);
    } else {
      setIsReel(false);
    }
  };

  const clearMedia = () => {
    setMediaFile(null);
    setMediaType(null);
    setPreviewUrl(null);
    setUploadProgress(0);
    setIsReel(false);
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const resetPoll = () => {
    setPollEnabled(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollAllowMultiple(false);
    setPollExpiryHours('72');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !mediaFile && !pollEnabled) {
      showToast('error', 'Write a message, attach media, or add a poll.');
      return;
    }

    const expiresAt =
      pollEnabled && pollExpiryHours !== 'none'
        ? Date.now() + Number(pollExpiryHours) * 3600 * 1000
        : null;

    setSubmitting(true);
    try {
      await createPost({
        text,
        audience,
        mediaFile,
        category,
        isReel: mediaType === 'video' ? isReel : false,
        poll: pollEnabled
          ? {
              question: pollQuestion,
              options: pollOptions,
              allowMultiple: pollAllowMultiple,
              expiresAt,
            }
          : null,
        onProgress: setUploadProgress,
      });
      setText('');
      clearMedia();
      resetPoll();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not publish post.');
    } finally {
      setSubmitting(false);
      setUploadProgress(0);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 mb-5"
    >
      <div className="flex gap-3">
        <Avatar src={currentUser.avatarUrl} name={currentUser.name} size="md" />
        <div className="flex-1 min-w-0">
          <textarea
            rows={3}
            maxLength={VALIDATION_LIMITS.POST_TEXT_MAX}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Share an update or #hashtag with your network, ${currentUser.name.split(' ')[0]}...`}
            className="w-full resize-none rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-sm sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          {/* Interactive Poll Builder */}
          {pollEnabled && (
            <div className="mt-3 rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
                  <BarChart3 className="h-4 w-4" />
                  <span>Create Poll</span>
                </div>
                <button
                  type="button"
                  onClick={resetPoll}
                  aria-label="Remove poll"
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <input
                type="text"
                maxLength={VALIDATION_LIMITS.POLL_QUESTION_MAX}
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Ask a poll question..."
                className="w-full h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 text-sm"
              />

              <div className="space-y-2">
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.POLL_OPTION_MAX}
                      value={opt}
                      onChange={(e) =>
                        setPollOptions((prev) =>
                          prev.map((val, i) => (i === idx ? e.target.value : val))
                        )
                      }
                      placeholder={`Option ${idx + 1}`}
                      className="flex-1 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 text-sm"
                    />
                    {pollOptions.length > VALIDATION_LIMITS.POLL_OPTIONS_MIN && (
                      <button
                        type="button"
                        onClick={() =>
                          setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove option ${idx + 1}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  {pollOptions.length < VALIDATION_LIMITS.POLL_OPTIONS_MAX && (
                    <button
                      type="button"
                      onClick={() => setPollOptions((prev) => [...prev, ''])}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add option
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pollAllowMultiple}
                      onChange={(e) => setPollAllowMultiple(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    Multiple choice
                  </label>
                </div>

                <select
                  aria-label="Poll expiration"
                  value={pollExpiryHours}
                  onChange={(e) => setPollExpiryHours(e.target.value)}
                  className="h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 text-xs"
                >
                  <option value="24">24 hours</option>
                  <option value="72">3 days</option>
                  <option value="168">7 days</option>
                  <option value="none">No expiry</option>
                </select>
              </div>
            </div>
          )}

          {previewUrl && (
            <div className="relative mt-3 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
              {mediaType === 'video' ? (
                <div>
                  <video src={previewUrl} controls className="w-full max-h-72 object-contain" />
                  <label className="flex items-center gap-2 px-3 py-2 bg-slate-900 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isReel}
                      onChange={(e) => setIsReel(e.target.checked)}
                      className="rounded text-blue-600"
                    />
                    <span>Feature in Explore Reels & Video feed</span>
                  </label>
                </div>
              ) : (
                <img src={previewUrl} alt="Upload preview" className="w-full max-h-72 object-cover" />
              )}
              <button
                type="button"
                onClick={clearMedia}
                aria-label="Remove attached media"
                className="absolute top-2.5 right-2.5 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-slate-950/75 text-white hover:bg-slate-950 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {submitting && uploadProgress > 0 && uploadProgress < 100 && (
            <div className="mt-3">
              <div className="flex justify-between text-xs text-slate-500 mb-1">
                <span>Uploading media...</span>
                <span className="font-mono tabular-nums">{uploadProgress}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => handleFilePick(e.target.files?.[0], 'image')}
                className="hidden"
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => handleFilePick(e.target.files?.[0], 'video')}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <ImageIcon className="h-4 w-4 text-blue-600" />
                Photo
              </button>
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Video className="h-4 w-4 text-violet-600" />
                Video
              </button>
              <button
                type="button"
                onClick={() => setPollEnabled((v) => !v)}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                  pollEnabled
                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <BarChart3 className="h-4 w-4 text-blue-600" />
                Poll
              </button>

              <select
                aria-label="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 border-none px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {POST_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                id="post-audience"
                aria-label="Audience"
                value={currentUser.isPrivate && audience === 'public' ? 'followers' : audience}
                onChange={(e) => setAudience(e.target.value as PostAudience)}
                className="min-h-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 border-none px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {AUDIENCE_OPTIONS.filter((opt) =>
                  currentUser.isPrivate ? opt.value !== 'public' : true
                ).map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting || (!text.trim() && !mediaFile && !pollEnabled)}
              className="inline-flex items-center gap-2 min-h-[40px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Post
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
