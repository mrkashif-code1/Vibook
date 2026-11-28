import React, { useState } from 'react';
import { Check, Coins, Crown, Flag, ShieldAlert, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import type { ReportReason, UserPublic } from '../types/vibook';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface CreatorSupportModalProps {
  creator: UserPublic;
  onClose: () => void;
}

const TIP_PRESETS = [3, 5, 15, 25];

export function CreatorSupportModal({ creator, onClose }: CreatorSupportModalProps) {
  const { currentUser } = useAuth();
  const {
    paymentConfig,
    creatorSubscriptions,
    subscribeToCreator,
    cancelCreatorSubscription,
    sendCreatorTip,
    submitReport,
  } = useSocial();

  const [tab, setTab] = useState<'membership' | 'tip' | 'report'>(
    creator.creatorPlan?.enabled ? 'membership' : 'tip'
  );
  const [tipAmount, setTipAmount] = useState<number>(5);
  const [tipNote, setTipNote] = useState('');
  const [reportReason, setReportReason] = useState<ReportReason>('fraud');
  const [reportDetails, setReportDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const activeSubscription = creatorSubscriptions.find(
    (s) =>
      s.subscriberUid === currentUser?.uid &&
      s.creatorUid === creator.uid &&
      s.status === 'active'
  );

  const handleSubscribeToggle = async () => {
    setBusy(true);
    try {
      if (activeSubscription) {
        await cancelCreatorSubscription(creator.uid);
      } else {
        await subscribeToCreator(creator);
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleTipSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await sendCreatorTip(creator, tipAmount, tipNote);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await submitReport('creator', creator.uid, creator.uid, reportReason, reportDetails);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar src={creator.avatarUrl} name={creator.name} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-display font-bold text-slate-900 dark:text-white truncate">
                  Support {creator.name}
                </h2>
                <VerifiedBadge verified={creator.isVerified} size="sm" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">@{creator.username}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close creator support modal"
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Honest Payment Gateway Notice */}
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
            paymentConfig.paymentProviderConfigured
              ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
              : 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
          }`}
        >
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            {paymentConfig.paymentProviderConfigured
              ? `${paymentConfig.providerName} billing is configured for creator transactions.`
              : 'Payment gateway (STRIPE_SECRET_KEY) is not configured yet. Entries record to the VIBOOK creator ledger for preview without charging real cards.'}
          </span>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('membership')}
            className={`py-2 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1 ${
              tab === 'membership'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Crown className="h-3.5 w-3.5" />
            <span>Membership</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('tip')}
            className={`py-2 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1 ${
              tab === 'tip'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Coins className="h-3.5 w-3.5" />
            <span>Send Gift</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('report')}
            className={`py-2 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1 ${
              tab === 'report'
                ? 'bg-white dark:bg-slate-900 text-rose-600 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Flag className="h-3.5 w-3.5" />
            <span>Report</span>
          </button>
        </div>

        {tab === 'membership' && (
          <div className="space-y-4">
            {creator.creatorPlan?.enabled ? (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-display font-bold text-slate-900 dark:text-white">
                      Creator Membership
                    </span>
                    <span className="text-lg font-display font-bold tabular-nums text-blue-600 dark:text-blue-400">
                      ${creator.creatorPlan.monthlyPriceUsd}/mo
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {creator.creatorPlan.perks.map((perk, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"
                      >
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSubscribeToggle}
                  className={`w-full py-2.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 ${
                    activeSubscription
                      ? 'border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                      : 'bg-gradient-to-r from-blue-600 to-violet-600 text-white hover:from-blue-700 hover:to-violet-700'
                  }`}
                >
                  {busy
                    ? 'Updating...'
                    : activeSubscription
                    ? 'Cancel Active Membership'
                    : `Subscribe for $${creator.creatorPlan.monthlyPriceUsd}/month`}
                </button>
              </>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-6">
                {creator.name} has not enabled monthly creator memberships yet. You can still send a
                one-time virtual gift.
              </p>
            )}
          </div>
        )}

        {tab === 'tip' && (
          <form onSubmit={handleTipSubmit} className="space-y-4">
            <div className="grid grid-cols-4 gap-2">
              {TIP_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTipAmount(amt)}
                  className={`py-2 rounded-xl text-sm font-mono tabular-nums font-semibold border transition-colors ${
                    tipAmount === amt
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  ${amt}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Custom Amount (USD)
              </label>
              <input
                type="number"
                min={1}
                max={500}
                step={1}
                value={tipAmount}
                onChange={(e) => setTipAmount(Number(e.target.value))}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Encouragement Note (optional)
              </label>
              <input
                type="text"
                maxLength={240}
                value={tipNote}
                onChange={(e) => setTipNote(e.target.value)}
                placeholder="Say thanks for a post or video..."
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {busy ? 'Recording...' : `Send $${tipAmount} Virtual Gift`}
            </button>
          </form>
        )}

        {tab === 'report' && (
          <form onSubmit={handleReportSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Monetization / Creator Policy Issue
              </label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as ReportReason)}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm"
              >
                <option value="fraud">Misleading perks or monetization fraud</option>
                <option value="spam">Spam solicitation</option>
                <option value="harassment">Abusive behavior</option>
                <option value="other">Other</option>
              </select>
            </div>
            <textarea
              rows={3}
              required
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Explain the issue for VIBOOK trust & safety..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {busy ? 'Submitting...' : 'Report Creator Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
