import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Shield,
  Users,
  Flag,
  FileText,
  EyeOff,
  Eye,
  Trash2,
  Ban,
  CheckCircle2,
  XCircle,
  Search,
  BadgeCheck,
  Coins,
  BarChart3,
  History,
  ExternalLink,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { Avatar } from '../components/Avatar';
import { VerifiedBadge } from '../components/VerifiedBadge';

type AdminTab = 'reports' | 'verification' | 'monetization' | 'polls' | 'users' | 'posts' | 'audit';

export function AdminPage() {
  const { currentUser, isAdmin, isDemoMode } = useAuth();
  const {
    users,
    posts,
    reports,
    verificationRequests,
    withdrawalRequests,
    creatorTransactions,
    auditLogs,
    adminSetUserStatus,
    adminToggleHidePost,
    adminDeletePost,
    adminResolveReport,
    adminReviewVerification,
    adminSetUserVerified,
    adminReviewWithdrawal,
    adminSetMonetizationApproved,
  } = useSocial();

  const [tab, setTab] = useState<AdminTab>('reports');
  const [userSearch, setUserSearch] = useState('');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.nameLower.includes(q) || u.usernameLower.includes(q)
    );
  }, [users, userSearch]);

  const pollPosts = useMemo(() => posts.filter((p) => Boolean(p.poll)), [posts]);

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center">
        <Shield className="h-8 w-8 text-rose-600 mx-auto mb-3" />
        <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
          Administrator access required
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Admin permissions are verified on the server via Firestore Security Rules.
        </p>
      </div>
    );
  }

  const openReportsCount = reports.filter((r) => r.status === 'open').length;
  const pendingVerCount = verificationRequests.filter((r) => r.status === 'pending').length;
  const pendingWithdrawalsCount = withdrawalRequests.filter((w) => w.status === 'pending').length;
  const suspendedUsersCount = users.filter((u) => u.status === 'suspended').length;

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-col gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Admin Console
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isDemoMode
              ? 'Demo moderation workspace — live actions are enforced by Firestore Security Rules.'
              : 'Server-verified moderation, verification badges, monetization payouts, and governance.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
          {(
            [
              { id: 'reports', label: `Reports (${openReportsCount})` },
              { id: 'verification', label: `Verification (${pendingVerCount})` },
              { id: 'monetization', label: `Monetization (${pendingWithdrawalsCount})` },
              { id: 'polls', label: `Polls (${pollPosts.length})` },
              { id: 'users', label: `Users (${users.length})` },
              { id: 'posts', label: `Posts (${posts.length})` },
              { id: 'audit', label: `Audit (${auditLogs.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === item.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Members</span>
            <Users className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {users.length}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            {suspendedUsersCount} suspended
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Open Reports</span>
            <Flag className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {openReportsCount}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Verification Queue</span>
            <BadgeCheck className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {pendingVerCount}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            {users.filter((u) => u.isVerified).length} verified accounts
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Payout Queue</span>
            <Coins className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {pendingWithdrawalsCount}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            {creatorTransactions.length} ledger entries
          </p>
        </div>
      </div>

      {/* Reports Queue */}
      {tab === 'reports' && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          {reports.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No moderation reports submitted.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {reports.map((rep) => {
                const targetPost =
                  rep.targetType === 'post' || rep.targetType === 'poll'
                    ? posts.find((p) => p.id === rep.targetId)
                    : null;
                return (
                  <div key={rep.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-900 dark:text-white capitalize">
                          {rep.targetType} report · {rep.reason}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>by @{rep.reporterUsername}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDistanceToNow(rep.createdAt, { addSuffix: true })}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold capitalize ${
                            rep.status === 'open'
                              ? 'text-amber-600'
                              : rep.status === 'resolved'
                              ? 'text-emerald-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {rep.status}
                        </span>
                      </div>
                      {rep.details && (
                        <p className="text-sm text-slate-700 dark:text-slate-300">{rep.details}</p>
                      )}
                      {targetPost && (
                        <p className="text-xs text-slate-500 truncate max-w-xl">
                          Target {rep.targetType}: "{targetPost.poll?.question || targetPost.text || '[Media post]'}"
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {targetPost && (
                        <button
                          type="button"
                          onClick={() => adminToggleHidePost(targetPost)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                        >
                          {targetPost.isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          {targetPost.isHidden ? 'Unhide Post' : 'Hide Post'}
                        </button>
                      )}
                      {rep.status === 'open' && (
                        <>
                          <button
                            type="button"
                            onClick={() => adminResolveReport(rep.id, 'resolved')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Resolve
                          </button>
                          <button
                            type="button"
                            onClick={() => adminResolveReport(rep.id, 'dismissed')}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Dismiss
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Blue Verification Review Queue */}
      {tab === 'verification' && (
        <div className="space-y-5">
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Verification Applications ({verificationRequests.length})
              </h2>
            </div>
            {verificationRequests.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No verification requests submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {verificationRequests.map((req) => (
                  <div key={req.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/profile/${req.uid}`}
                            className="text-sm font-semibold text-slate-900 dark:text-white hover:underline"
                          >
                            {req.name}
                          </Link>
                          <span className="text-xs text-slate-500">@{req.username}</span>
                          <span
                            className={`text-xs font-semibold uppercase ${
                              req.status === 'approved'
                                ? 'text-emerald-600'
                                : req.status === 'rejected'
                                ? 'text-rose-600'
                                : 'text-amber-600'
                            }`}
                          >
                            · {req.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Category: {req.category} · Document: {req.documentType.replace(/_/g, ' ')} ·{' '}
                          {formatDistanceToNow(req.createdAt, { addSuffix: true })}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {req.documentUrl && (
                          <a
                            href={req.documentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-blue-600 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            View Document
                          </a>
                        )}
                        {req.supportingLink && (
                          <a
                            href={req.supportingLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            Portfolio Link
                          </a>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-slate-700 dark:text-slate-300">{req.note}</p>

                    {req.status === 'pending' && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={reviewNotes[req.id] || ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          placeholder="Optional review note..."
                          className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            adminReviewVerification(req, 'approved', reviewNotes[req.id])
                          }
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          Approve & Grant Badge
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            adminReviewVerification(req, 'rejected', reviewNotes[req.id])
                          }
                          className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-semibold"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              Direct Badge Governance
            </h2>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {users.map((u) => (
                <div
                  key={u.uid}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-100 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={u.avatarUrl} name={u.name} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {u.name}
                        </p>
                        <VerifiedBadge verified={u.isVerified} size="sm" />
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">@{u.username}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => adminSetUserVerified(u.uid, !u.isVerified)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 ${
                      u.isVerified
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        : 'bg-sky-600 hover:bg-sky-700 text-white'
                    }`}
                  >
                    {u.isVerified ? 'Revoke Badge' : 'Verify'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Creator Monetization & Withdrawals */}
      {tab === 'monetization' && (
        <div className="space-y-5">
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Creator Withdrawal Requests ({withdrawalRequests.length})
              </h2>
            </div>
            {withdrawalRequests.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No withdrawal requests submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {withdrawalRequests.map((w) => (
                  <div key={w.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {w.creatorName} (@{w.creatorUsername}) ·{' '}
                        <span className="font-mono tabular-nums text-emerald-600">
                          ${w.amountUsd.toFixed(2)}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {w.payoutMethod} · {w.accountLabel} · Status:{' '}
                        <span className="font-semibold uppercase">{w.status}</span> ·{' '}
                        {formatDistanceToNow(w.createdAt, { addSuffix: true })}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {w.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => adminReviewWithdrawal(w, 'approved', 'Approved by admin')}
                          className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                        >
                          Approve
                        </button>
                      )}
                      {(w.status === 'pending' || w.status === 'approved') && (
                        <>
                          <button
                            type="button"
                            onClick={() => adminReviewWithdrawal(w, 'paid', 'Marked paid')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            onClick={() => adminReviewWithdrawal(w, 'rejected', 'Declined by admin')}
                            className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-semibold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              Creator Monetization Approvals
            </h2>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {users.map((u) => (
                <div
                  key={u.uid}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-100 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {u.name}
                      </p>
                      <VerifiedBadge verified={u.isVerified} size="sm" />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      @{u.username} · {u.monetizationApproved ? 'Monetization Enabled' : 'Standard'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => adminSetMonetizationApproved(u.uid, !u.monetizationApproved)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                      u.monetizationApproved
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {u.monetizationApproved ? 'Revoke' : 'Approve Creator'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Polls Moderation */}
      {tab === 'polls' && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {pollPosts.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No active polls.</p>
          ) : (
            pollPosts.map((p) => (
              <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <BarChart3 className="h-3.5 w-3.5 text-blue-600" />
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {p.authorName}
                    </span>
                    <span>@{p.authorUsername}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      {p.poll?.totalVotes || 0} votes
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {p.poll?.question}
                  </p>
                  <p className="text-xs text-slate-500">
                    Options: {p.poll?.options.map((o) => `${o.text} (${o.votesCount})`).join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => adminToggleHidePost(p)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    {p.isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {p.isHidden ? 'Restore' : 'Hide'}
                  </button>
                  <button
                    type="button"
                    onClick={() => adminDeletePost(p)}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* User Management */}
      {tab === 'users' && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800">
            <div className="relative max-w-sm">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filter users by name or @handle"
                className="w-full h-10 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Member</th>
                  <th className="py-3 px-4 font-semibold">Role</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Posts</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredUsers.map((u) => {
                  const isSelf = u.uid === currentUser?.uid;
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <Link to={`/profile/${u.uid}`} className="flex items-center gap-2.5">
                          <Avatar src={u.avatarUrl} name={u.name} size="sm" />
                          <div>
                            <div className="flex items-center gap-1">
                              <p className="font-semibold text-slate-900 dark:text-white">{u.name}</p>
                              <VerifiedBadge verified={u.isVerified} size="sm" />
                            </div>
                            <p className="text-xs text-slate-500">@{u.username}</p>
                          </div>
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-xs capitalize text-slate-600 dark:text-slate-300">
                        {u.role}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={`font-semibold capitalize ${
                            u.status === 'active' ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                        {u.postsCount}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isSelf ? (
                          <span className="text-xs text-slate-400">Current Admin</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              adminSetUserStatus(
                                u.uid,
                                u.status === 'active' ? 'suspended' : 'active'
                              )
                            }
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                              u.status === 'active'
                                ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 hover:bg-rose-100'
                                : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 hover:bg-emerald-100'
                            }`}
                          >
                            {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Post Moderation */}
      {tab === 'posts' && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {posts.map((p) => (
            <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900 dark:text-white">{p.authorName}</span>
                  <VerifiedBadge
                    verified={users.find((u) => u.uid === p.authorId)?.isVerified}
                    size="sm"
                  />
                  <span>@{p.authorUsername}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDistanceToNow(p.createdAt, { addSuffix: true })}</span>
                  {p.isHidden && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-rose-600 font-semibold">Hidden</span>
                    </>
                  )}
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300 mt-1 line-clamp-2">
                  {p.text || p.poll?.question || `[${p.mediaType} attachment]`}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => adminToggleHidePost(p)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {p.isHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  {p.isHidden ? 'Restore' : 'Hide'}
                </button>
                <button
                  type="button"
                  onClick={() => adminDeletePost(p)}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-semibold inline-flex items-center gap-1 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Audit Logs */}
      {tab === 'audit' && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {auditLogs.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No audit entries yet.</p>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <History className="h-4 w-4 text-violet-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {log.action} · @{log.actorUsername}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{log.summary}</p>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {formatDistanceToNow(log.createdAt, { addSuffix: true })}
                </span>
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
}

