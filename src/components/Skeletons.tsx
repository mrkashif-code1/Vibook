import React from 'react';

export function PostSkeleton() {
  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 animate-pulse">
      <div className="flex items-center gap-3 mb-4">
        <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-slate-800" />
        <div className="space-y-2 flex-1">
          <div className="h-3.5 w-36 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-24 rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>
      </div>
      <div className="space-y-2 mb-4">
        <div className="h-3.5 w-full rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-3.5 w-5/6 rounded bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="h-52 w-full rounded-xl bg-slate-100 dark:bg-slate-800/80 mb-4" />
      <div className="flex gap-6 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-20 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>
  );
}

export function FeedSkeletonList() {
  return (
    <div className="space-y-4">
      <PostSkeleton />
      <PostSkeleton />
    </div>
  );
}

export function UserRowSkeleton() {
  return (
    <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="h-11 w-11 rounded-full bg-slate-200 dark:bg-slate-800" />
        <div className="space-y-2">
          <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-24 rounded bg-slate-100 dark:bg-slate-800/70" />
        </div>
      </div>
      <div className="h-9 w-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
    </div>
  );
}
