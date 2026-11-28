import React, { useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  BadgeCheck,
  CheckCircle2,
  Coins,
  Crown,
  DollarSign,
  Eye,
  FileCheck2,
  Flag,
  Loader2,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { useToast } from '../context/ToastContext';
import { validateVerificationDocFile } from '../lib/firebase';
import {
  VALIDATION_LIMITS,
  type CreatorPlan,
  type VerificationRequest,
} from '../types/vibook';
import { VerifiedBadge } from '../components/VerifiedBadge';

export function CreatorStudioPage() {
  const { currentUser } = useAuth();
  const {
    posts,
    verificationRequests,
    creatorTransactions,
    creatorSubscriptions,
    withdrawalRequests,
    paymentConfig,
    updateCreatorPlan,
    requestWithdrawal,
    submitVerificationRequest,
    submitReport,
  } = useSocial();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab =
    searchParams.get('tab') === 'verification' ? 'verification' : 'monetization';
  const [tab, setTab] = useState<'monetization' | 'verification'>(initialTab);

  // Membership Plan Form
  const [planEnabled, setPlanEnabled] = useState(
    Boolean(currentUser?.creatorPlan?.enabled)
  );
  const [monthlyPrice, setMonthlyPrice] = useState<number>(
    currentUser?.creatorPlan?.monthlyPriceUsd || 5
  );
  const [perks, setPerks] = useState<string[]>(
    currentUser?.creatorPlan?.perks?.length
      ? currentUser.creatorPlan.perks
      : ['Subscriber-only behind-the-scenes posts', 'Priority reply in comments']
  );
  const [savingPlan, setSavingPlan] = useState(false);

  // Withdrawal Request Form
  const [payoutMethod, setPayoutMethod] = useState('Bank Transfer');
  const [accountLabel, setAccountLabel] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState<number>(25);
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);

  // Verification Application Form
  const [verCategory, setVerCategory] = useState('Creator');
  const [docType, setDocType] =
    useState<VerificationRequest['documentType']>('government_id');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [supportingLink, setSupportingLink] = useState('');
  const [verNote, setVerNote] = useState('');
  const [submittingVer, setSubmittingVer] = useState(false);

  const myPosts = useMemo(
    () => posts.filter((p) => p.authorId === currentUser?.uid),
    [posts, currentUser?.uid]
  );

  const myTotalViews = useMemo(
    () => myPosts.reduce((sum, p) => sum + (p.viewsCount || 0), 0),
    [myPosts]
  );
  const myVideoViews = useMemo(
    () =>
      myPosts
        .filter((p) => p.mediaType === 'video' || p.isReel)
        .reduce((sum, p) => sum + (p.viewsCount || 0), 0),
    [myPosts]
  );
  const myTotalEngagements = useMemo(
    () =>
      myPosts.reduce(
        (sum, p) => sum + p.likesCount + p.commentsCount + (p.savesCount || 0),
        0
      ),
    [myPosts]
  );

  const myTransactions = useMemo(
    () =>
      creatorTransactions
        .filter((tx) => tx.toUid === currentUser?.uid)
        .sort((a, b) => b.createdAt - a.createdAt),
    [creatorTransactions, currentUser?.uid]
  );

  const mySubscribers = useMemo(
    () =>
      creatorSubscriptions.filter(
        (s) => s.creatorUid === currentUser?.uid && s.status === 'active'
      ),
    [creatorSubscriptions, currentUser?.uid]
  );

  const myWithdrawals = useMemo(
    () =>
      withdrawalRequests
        .filter((w) => w.creatorUid === currentUser?.uid)
        .sort((a, b) => b.createdAt - a.createdAt),
    [withdrawalRequests, currentUser?.uid]
  );

  const myVerificationReqs = useMemo(
    () =>
      verificationRequests
        .filter((r) => r.uid === currentUser?.uid)
        .sort((a, b) => b.createdAt - a.createdAt),
    [verificationRequests, currentUser?.uid]
  );

  if (!currentUser) return null;

  const grossRecordedUsd = myTransactions
    .filter((tx) => tx.status === 'completed')
    .reduce((sum, tx) => sum + tx.amountUsd, 0);

  const reservedWithdrawalsUsd = myWithdrawals
    .filter((w) => w.status === 'pending' || w.status === 'approved' || w.status === 'paid')
    .reduce((sum, w) => sum + w.amountUsd, 0);

  const availableLedgerBalance = Math.max(0, grossRecordedUsd - reservedWithdrawalsUsd);

  const followersCount = currentUser.followersCount || 0;
  const eligibilityChecks = [
    { label: 'Active standing account', passed: currentUser.status === 'active' },
    { label: 'At least 1 published post', passed: myPosts.length >= 1 },
    { label: 'At least 1 follower', passed: followersCount >= 1 },
    {
      label: 'Blue verification or admin monetization approval',
      passed: Boolean(currentUser.isVerified || currentUser.monetizationApproved),
    },
  ];

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const nextPlan: CreatorPlan = {
        enabled: planEnabled,
        monthlyPriceUsd: monthlyPrice,
        perks: perks.map((p) => p.trim()).filter(Boolean),
        subscribersCount: currentUser.creatorPlan?.subscribersCount || mySubscribers.length,
      };
      await updateCreatorPlan(nextPlan);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to update plan.');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleRequestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (withdrawAmount > availableLedgerBalance) {
      showToast(
        'error',
        `Requested amount exceeds your recorded ledger balance ($${availableLedgerBalance.toFixed(2)}).`
      );
      return;
    }
    setRequestingPayout(true);
    try {
      await requestWithdrawal(withdrawAmount, payoutMethod, accountLabel);
      setAccountLabel('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to submit payout request.');
    } finally {
      setRequestingPayout(false);
    }
  };

  const handleVerificationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docFile) {
      showToast('error', 'Please upload an identity or supporting verification document.');
      return;
    }
    setSubmittingVer(true);
    try {
      await submitVerificationRequest({
        category: verCategory,
        documentType: docType,
        documentFile: docFile,
        supportingLink,
        note: verNote,
      });
      setDocFile(null);
      setSupportingLink('');
      setVerNote('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmittingVer(false);
    }
  };

  const hasPendingVerification = myVerificationReqs.some((r) => r.status === 'pending');

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Header + Tab Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-violet-600" />
            <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
              Creator Studio
            </h1>
            <VerifiedBadge verified={currentUser.isVerified} size="md" />
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage creator monetization, analytics, payouts, and your Blue Verified badge.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
          <button
            type="button"
            onClick={() => {
              setTab('monetization');
              setSearchParams({});
            }}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'monetization'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Monetization & Analytics
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('verification');
              setSearchParams({ tab: 'verification' });
            }}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'verification'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Blue Verification
          </button>
        </div>
      </div>

      {tab === 'monetization' ? (
        <div className="space-y-5">
          {/* Payment Provider Readiness Notice */}
          <div
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              paymentConfig.paymentProviderConfigured
                ? 'bg-emerald-50/80 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200'
                : 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold text-sm">
                  {paymentConfig.paymentProviderConfigured
                    ? `${paymentConfig.providerName} Live Payout & Billing Configured`
                    : 'Creator Ledger Preview Mode (Payment Gateway Not Configured)'}
                </p>
                <p className="mt-0.5 opacity-90">
                  {paymentConfig.paymentProviderConfigured
                    ? 'Stripe secret credentials are detected on the backend server. Creator subscriptions, tips, and approved withdrawals can connect to live payout settlement.'
                    : 'No STRIPE_SECRET_KEY is configured on this server. Recorded tips, memberships, and payout requests are stored honestly as ledger entries without processing real bank transfers.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPolicyOpen((prev) => !prev)}
              className="px-3.5 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-current/20 text-xs font-semibold shrink-0 w-fit"
            >
              {policyOpen ? 'Hide Policies' : 'Monetization Policies'}
            </button>
          </div>

          {policyOpen && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                VIBOOK Creator Monetization & Payout Policies
              </h2>
              <p>
                1. Creators must maintain an active account free of unresolved spam, impersonation,
                or fraud violations.
              </p>
              <p>
                2. Membership perks advertised in your plan must match actual community deliverables.
                Members may report misleading monetization offers for admin review.
              </p>
              <p>
                3. Minimum withdrawal threshold is ${paymentConfig.payoutsMinimumUsd} USD from your
                recorded ledger balance. Withdrawals require administrator approval before settlement.
              </p>
            </div>
          )}

          {/* Analytics KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Recorded Earnings</span>
                <DollarSign className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                ${grossRecordedUsd.toFixed(2)}
              </p>
              <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                Available: ${availableLedgerBalance.toFixed(2)}
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Active Subscribers</span>
                <Users className="h-4 w-4 text-blue-600" />
              </div>
              <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {mySubscribers.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {planEnabled ? `$${monthlyPrice}/mo tier active` : 'Membership tier paused'}
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Post & Video Views</span>
                <Eye className="h-4 w-4 text-violet-600" />
              </div>
              <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {myTotalViews}
              </p>
              <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                {myVideoViews} Reel/video views
              </p>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Total Engagements</span>
                <TrendingUp className="h-4 w-4 text-blue-600" />
              </div>
              <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {myTotalEngagements}
              </p>
              <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                Across {myPosts.length} posts
              </p>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            {/* Membership Plan Settings */}
            <form
              onSubmit={handleSavePlan}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Crown className="h-4 w-4 text-violet-600" />
                  <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                    Membership Plan
                  </h2>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planEnabled}
                    onChange={(e) => setPlanEnabled(e.target.checked)}
                    className="h-4 w-4 accent-blue-600 rounded"
                  />
                  <span>{planEnabled ? 'Enabled' : 'Disabled'}</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Monthly Price (USD, $1–$199)
                </label>
                <input
                  type="number"
                  min={1}
                  max={199}
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(Number(e.target.value))}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm font-mono tabular-nums"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Member Perks ({perks.length}/6)
                  </label>
                  {perks.length < 6 && (
                    <button
                      type="button"
                      onClick={() => setPerks((p) => [...p, ''])}
                      className="text-xs font-semibold text-blue-600 inline-flex items-center gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Perk
                    </button>
                  )}
                </div>
                {perks.map((perk, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={120}
                      value={perk}
                      onChange={(e) =>
                        setPerks((prev) =>
                          prev.map((item, i) => (i === idx ? e.target.value : item))
                        )
                      }
                      placeholder={`Perk ${idx + 1}`}
                      className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
                    />
                    {perks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPerks((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-2 text-slate-400 hover:text-rose-600"
                        aria-label="Remove perk"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={savingPlan}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {savingPlan ? 'Saving Plan...' : 'Save Membership Plan'}
              </button>
            </form>

            {/* Eligibility & Withdrawal Request */}
            <div className="space-y-5">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  Creator Eligibility Checklist
                </h2>
                <ul className="space-y-2">
                  {eligibilityChecks.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300"
                    >
                      <span>{item.label}</span>
                      <span
                        className={`font-semibold ${
                          item.passed ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {item.passed ? 'Met' : 'Pending'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <form
                onSubmit={handleRequestWithdrawal}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 text-blue-600" />
                    <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                      Request Withdrawal
                    </h2>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    Min ${paymentConfig.payoutsMinimumUsd}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Payout Method
                    </label>
                    <select
                      value={payoutMethod}
                      onChange={(e) => setPayoutMethod(e.target.value)}
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Stripe Express">Stripe Express</option>
                      <option value="PayPal">PayPal</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Amount (USD)
                    </label>
                    <input
                      type="number"
                      min={paymentConfig.payoutsMinimumUsd}
                      max={Math.max(paymentConfig.payoutsMinimumUsd, availableLedgerBalance)}
                      step={1}
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(Number(e.target.value))}
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Destination Label (e.g. Account •••• 4821)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={accountLabel}
                    onChange={(e) => setAccountLabel(e.target.value)}
                    placeholder="Account •••• 4821"
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={
                    requestingPayout ||
                    availableLedgerBalance < paymentConfig.payoutsMinimumUsd
                  }
                  className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-50"
                >
                  {requestingPayout
                    ? 'Submitting...'
                    : availableLedgerBalance < paymentConfig.payoutsMinimumUsd
                    ? `Need $${paymentConfig.payoutsMinimumUsd} recorded balance to request`
                    : `Request $${withdrawAmount} Payout`}
                </button>
              </form>
            </div>
          </div>

          {/* Earnings Ledger & Payout History */}
          <div className="grid lg:grid-cols-2 gap-5">
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Coins className="h-4 w-4 text-emerald-600" />
                  Earnings Ledger ({myTransactions.length})
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    submitReport(
                      'creator',
                      currentUser.uid,
                      currentUser.uid,
                      'fraud',
                      'Creator monetization dispute / review requested from Creator Studio'
                    )
                  }
                  className="text-xs text-slate-500 hover:text-rose-600 inline-flex items-center gap-1"
                >
                  <Flag className="h-3 w-3" />
                  Report Issue
                </button>
              </div>
              {myTransactions.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No tips or memberships recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {myTransactions.slice(0, 8).map((tx) => (
                    <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {tx.fromName} · {tx.type === 'subscription' ? 'Membership' : 'Virtual Gift'}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {tx.note || formatDistanceToNow(tx.createdAt, { addSuffix: true })}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-bold text-emerald-600">
                        +${tx.amountUsd.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Withdrawal Requests ({myWithdrawals.length})
              </h2>
              {myWithdrawals.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No payout requests submitted yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {myWithdrawals.map((w) => (
                    <div key={w.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {w.payoutMethod} · {w.accountLabel}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatDistanceToNow(w.createdAt, { addSuffix: true })}
                          {w.reviewNote ? ` · ${w.reviewNote}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                          ${w.amountUsd.toFixed(2)}
                        </p>
                        <p
                          className={`text-[10px] font-semibold uppercase ${
                            w.status === 'paid' || w.status === 'approved'
                              ? 'text-emerald-600'
                              : w.status === 'rejected'
                              ? 'text-rose-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {w.status}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        /* Blue Verification Tab */
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="space-y-5">
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div
                  className={`h-11 w-11 rounded-2xl flex items-center justify-center ${
                    currentUser.isVerified
                      ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  <BadgeCheck className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>
                      {currentUser.isVerified
                        ? 'Your account is verified'
                        : 'Blue Verified Badge'}
                    </span>
                    <VerifiedBadge verified={currentUser.isVerified} size="md" />
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {currentUser.isVerified
                      ? 'Your verified checkmark appears across profiles, posts, comments, calls, and search.'
                      : 'Submit official supporting documentation for VIBOOK admin review. Badges cannot be self-assigned.'}
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-blue-600" />
                Application History
              </h2>
              {myVerificationReqs.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  No verification applications submitted yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {myVerificationReqs.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {req.category} · {req.documentType.replace(/_/g, ' ')}
                        </span>
                        <span
                          className={`text-[11px] font-semibold uppercase ${
                            req.status === 'approved'
                              ? 'text-emerald-600'
                              : req.status === 'rejected'
                              ? 'text-rose-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{req.note}</p>
                      {req.reviewNote && (
                        <p className="text-xs text-blue-600 dark:text-blue-400">
                          Admin note: {req.reviewNote}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-400">
                        Submitted {formatDistanceToNow(req.createdAt, { addSuffix: true })}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <form
            onSubmit={handleVerificationSubmit}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              Submit Verification Application
            </h2>

            {currentUser.isVerified ? (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-4 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Your account already carries the VIBOOK Blue Verified Badge.</span>
              </div>
            ) : hasPendingVerification ? (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-800 dark:text-amber-200">
                You already have a verification application pending administrator review.
              </div>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Category
                    </label>
                    <select
                      value={verCategory}
                      onChange={(e) => setVerCategory(e.target.value)}
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
                    >
                      <option value="Creator">Creator</option>
                      <option value="Designer / Artist">Designer / Artist</option>
                      <option value="Developer / Technologist">Developer / Technologist</option>
                      <option value="Journalist / Writer">Journalist / Writer</option>
                      <option value="Public Figure">Public Figure</option>
                      <option value="Brand / Organization">Brand / Organization</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Document Type
                    </label>
                    <select
                      value={docType}
                      onChange={(e) =>
                        setDocType(e.target.value as VerificationRequest['documentType'])
                      }
                      className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
                    >
                      <option value="government_id">Government Photo ID</option>
                      <option value="passport">Passport</option>
                      <option value="creator_press">Press / Creator Credential</option>
                      <option value="business_registration">Business Registration</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Upload Verification Document (JPG, PNG, WebP, or PDF, max 10 MB)
                  </label>
                  <label className="min-h-[44px] rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-3.5 py-2.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                    <Upload className="h-4 w-4 text-blue-600 shrink-0" />
                    <span className="truncate">
                      {docFile ? docFile.name : 'Select protected verification document'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const check = validateVerificationDocFile(file);
                        if (!check.valid) {
                          showToast('error', check.error || 'Invalid document.');
                          return;
                        }
                        setDocFile(file);
                      }}
                    />
                  </label>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Stored in private verification storage accessible only to you and VIBOOK admins.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Official Website / Portfolio Link (optional)
                  </label>
                  <input
                    type="url"
                    value={supportingLink}
                    onChange={(e) => setSupportingLink(e.target.value)}
                    placeholder="https://yourwebsite.com"
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Identity & Notability Details ({verNote.length}/{VALIDATION_LIMITS.REPORT_DETAILS_MAX})
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={VALIDATION_LIMITS.REPORT_DETAILS_MAX}
                    value={verNote}
                    onChange={(e) => setVerNote(e.target.value)}
                    placeholder="Describe your public presence, portfolio, or creator work..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingVer}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-sm font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  {submittingVer && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit Verification Request
                </button>
              </>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
              Looking to grow your audience first?{' '}
              <Link to="/explore" className="text-blue-600 hover:underline font-medium">
                Explore trending topics
              </Link>
              .
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
