import React from 'react';
import { X, ShieldCheck, Database, KeyRound, CloudUpload } from 'lucide-react';
import { isFirebaseConfigured, resolvedFirebaseConfig } from '../lib/firebase';

interface SetupGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function SetupGuideModal({ open, onClose }: SetupGuideModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-guide-title"
    >
      <div className="max-w-2xl w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="setup-guide-title"
              className="text-lg font-display font-bold text-slate-900 dark:text-white"
            >
              Firebase Configuration & Deployment Guide
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isFirebaseConfigured
                ? `Connected to project: ${resolvedFirebaseConfig?.projectId}`
                : 'Running in Demo Mode until Firebase credentials are supplied'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup guide"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 py-5 text-sm text-slate-700 dark:text-slate-300">
          <div className="flex gap-3">
            <KeyRound className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white">
                1. Enable Authentication Providers
              </h3>
              <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
                Google Sign-In works immediately. To also enable Email/Password sign-up and password
                reset, open Firebase Console &rarr; Authentication &rarr; Sign-in method and toggle
                on Email/Password.
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <Database className="h-5 w-5 text-violet-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white">
                2. Cloud Firestore & Security Rules
              </h3>
              <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
                VIBOOK uses hardened rules in <code className="font-mono text-xs">firestore.rules</code>{' '}
                to protect private accounts, calls signaling, polls & single-choice vote locking,
                verification applications, creator monetization ledgers, highlights, and private
                messages. Deploy rules via{' '}
                <code className="font-mono text-xs">firebase deploy --only firestore:rules</code>.
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <CloudUpload className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white">
                3. Firebase Storage for Photos, Videos, Voice Notes & Verification Docs
              </h3>
              <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
                Enable Storage in Firebase Console and deploy <code className="font-mono text-xs">storage.rules</code>{' '}
                via <code className="font-mono text-xs">firebase deploy --only storage</code> to
                enforce media size caps and protect <code className="font-mono text-xs">voiceMessages/</code>,{' '}
                <code className="font-mono text-xs">highlights/</code>, and{' '}
                <code className="font-mono text-xs">verificationDocs/</code>.
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white">
                4. Phase 3 Backend Environment Variables & Build
              </h3>
              <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed">
                Configure optional server-side environment secrets in <code className="font-mono text-xs">.env</code>{' '}
                or AI Studio Secrets: <code className="font-mono text-xs">GEMINI_API_KEY</code> for
                AI Explore ranking, <code className="font-mono text-xs">STRIPE_SECRET_KEY</code> for
                live creator billing, and <code className="font-mono text-xs">TURN_SERVER_URL</code> /{' '}
                <code className="font-mono text-xs">TURN_USERNAME</code> /{' '}
                <code className="font-mono text-xs">TURN_CREDENTIAL</code> for strict NAT WebRTC relay.
                Build and run with <code className="font-mono text-xs">npm run build && npm start</code>.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
