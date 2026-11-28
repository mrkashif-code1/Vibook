import React, { useEffect, useState } from 'react';
import { BarChart3, Check, Flag } from 'lucide-react';
import { useSocial } from '../context/SocialContext';
import type { Post } from '../types/vibook';

interface PollCardProps {
  post: Post;
  onReportPoll?: () => void;
}

function formatExpiryLabel(expiresAt?: number | null): string {
  if (!expiresAt) return 'Open poll';
  const diff = expiresAt - Date.now();
  if (diff <= 0) return 'Poll closed';
  const hours = Math.ceil(diff / 3600_000);
  if (hours < 24) return `${hours}h left`;
  const days = Math.ceil(hours / 24);
  return `${days}d left`;
}

export function PollCard({ post, onReportPoll }: PollCardProps) {
  const { myPollVotes, voteOnPoll } = useSocial();
  const poll = post.poll;
  const existingVote = myPollVotes[post.id] || [];
  const [selectedIds, setSelectedIds] = useState<string[]>(existingVote);
  const [voting, setVoting] = useState(false);

  useEffect(() => {
    setSelectedIds(existingVote);
  }, [post.id, existingVote.join(',')]);

  if (!poll) return null;

  const isExpired = Boolean(poll.expiresAt && poll.expiresAt <= Date.now());
  const hasVoted = existingVote.length > 0;
  const showResults = hasVoted || isExpired;

  const handleOptionClick = async (optionId: string) => {
    if (isExpired || voting) return;
    if (!poll.allowMultiple) {
      if (hasVoted) return;
      setVoting(true);
      try {
        await voteOnPoll(post, [optionId]);
      } finally {
        setVoting(false);
      }
      return;
    }

    setSelectedIds((prev) =>
      prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId]
    );
  };

  const handleSubmitMultiVote = async () => {
    if (!poll.allowMultiple || selectedIds.length === 0 || isExpired || voting) return;
    setVoting(true);
    try {
      await voteOnPoll(post, selectedIds);
    } finally {
      setVoting(false);
    }
  };

  const denominator = Math.max(
    1,
    poll.options.reduce((sum, o) => sum + o.votesCount, 0) || poll.totalVotes
  );

  return (
    <div className="mt-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-start gap-2">
          <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <p className="text-sm font-display font-bold text-slate-900 dark:text-white leading-snug">
            {poll.question}
          </p>
        </div>
        {onReportPoll && (
          <button
            type="button"
            onClick={onReportPoll}
            title="Report poll"
            aria-label="Report poll"
            className="text-slate-400 hover:text-rose-600 p-1 rounded-lg shrink-0"
          >
            <Flag className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="space-y-2">
        {poll.options.map((opt) => {
          const isPicked = selectedIds.includes(opt.id) || existingVote.includes(opt.id);
          const pct = showResults ? Math.round((opt.votesCount / denominator) * 100) : 0;

          return (
            <button
              key={opt.id}
              type="button"
              disabled={isExpired || (!poll.allowMultiple && hasVoted) || voting}
              onClick={() => handleOptionClick(opt.id)}
              className={`relative w-full text-left rounded-xl border px-3.5 py-2.5 overflow-hidden transition-colors min-h-[44px] flex items-center justify-between gap-3 ${
                isPicked
                  ? 'border-blue-600 dark:border-blue-500 bg-white dark:bg-slate-900'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-blue-700'
              } disabled:cursor-default`}
            >
              {showResults && (
                <span
                  className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                    isPicked
                      ? 'bg-blue-600/15 dark:bg-blue-500/20'
                      : 'bg-slate-200/60 dark:bg-slate-700/40'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              )}

              <span className="relative z-10 flex items-center gap-2 min-w-0">
                <span
                  className={`h-4 w-4 rounded-${
                    poll.allowMultiple ? 'md' : 'full'
                  } border flex items-center justify-center shrink-0 ${
                    isPicked
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {isPicked && <Check className="h-2.5 w-2.5" />}
                </span>
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {opt.text}
                </span>
              </span>

              {showResults && (
                <span className="relative z-10 text-xs font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                  {pct}% ({opt.votesCount})
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="tabular-nums">
          {poll.allowMultiple ? 'Multiple choice' : 'Single choice'} · {poll.totalVotes}{' '}
          {poll.totalVotes === 1 ? 'vote' : 'votes'} · {formatExpiryLabel(poll.expiresAt)}
        </span>

        {poll.allowMultiple && !isExpired && (
          <button
            type="button"
            disabled={selectedIds.length === 0 || voting}
            onClick={handleSubmitMultiVote}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium disabled:opacity-50"
          >
            {voting ? 'Saving...' : hasVoted ? 'Update Vote' : 'Submit Vote'}
          </button>
        )}
      </div>
    </div>
  );
}
