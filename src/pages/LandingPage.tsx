import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  MessageSquare,
  ShieldCheck,
  Users,
  Sparkles,
  Sun,
  Moon,
  Play,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { ASSET_IMAGES } from '../data/demoSeed';
import { BrandLogo } from '../components/BrandLogo';
import { SetupGuideModal } from '../components/SetupGuideModal';

export function LandingPage() {
  const { enterDemoMode, isAuthenticated } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [setupOpen, setSetupOpen] = useState(false);

  const handleDemoLaunch = () => {
    enterDemoMode('demo_alex');
    navigate('/feed');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandLogo size="md" />
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#safety" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Safety
            </a>
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Firebase Setup
            </button>
            <Link
              to="/login"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Log In
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={isAuthenticated ? '/feed' : '/signup'}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? 'Open Feed' : 'Create Account'}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-blue-600 dark:text-blue-400 tracking-wide mb-3">
              Connect · Share · Discover
            </p>
            <h1 className="font-display font-extrabold tracking-tight text-slate-900 dark:text-white text-[clamp(2.25rem,4vw,3.75rem)] leading-[1.08] [text-wrap:balance]">
              A calmer social space built for real conversations.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              VIBOOK brings stories, photo and video sharing, private one-to-one messaging, and
              friend circles together in one fast, privacy-focused community platform.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={isAuthenticated ? '/feed' : '/signup'}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-600/20 transition-colors whitespace-nowrap"
              >
                {isAuthenticated ? 'Go to Home Feed' : 'Get Started Free'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={handleDemoLaunch}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Play className="h-4 w-4 text-violet-600" />
                Explore Demo Mode
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-6 text-xs text-slate-500 dark:text-slate-400">
              <span>Real-time Cloud Firestore</span>
              <span aria-hidden="true">·</span>
              <span>End-to-end Privacy Rules</span>
              <span aria-hidden="true">·</span>
              <span>Desktop & Mobile Ready</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] sm:min-h-[360px] rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
              <img
                src={ASSET_IMAGES.hero}
                alt="Creators and friends collaborating in a sunlit lounge on VIBOOK"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white tracking-tight">
            Everything your community needs, without the noise.
          </h2>
          <p className="mt-2.5 text-slate-600 dark:text-slate-400 text-base">
            Designed from first principles for fast interaction across desktop, tablet, and mobile browsers.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          <div className="md:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400 mb-3">
                <Sparkles className="h-4 w-4" />
                <span>01. Rich Media Feed & Stories</span>
              </div>
              <h3 className="text-xl font-display font-bold text-slate-900 dark:text-white">
                Share text, high-resolution photos, and video with granular audience controls.
              </h3>
              <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                Publish updates to Everyone, Friends Only, or Only Me. React with real-time likes,
                nested comments, share links, and 24-hour visual stories.
              </p>
            </div>
            <div className="mt-6 rounded-xl overflow-hidden border border-slate-100 dark:border-slate-800 h-48">
              <img
                src={ASSET_IMAGES.postDesign}
                alt="Creative desk at blue hour"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-violet-600 dark:text-violet-400 mb-3">
                <MessageSquare className="h-4 w-4" />
                <span>02. Real-Time Messaging</span>
              </div>
              <h3 className="text-xl font-display font-bold text-slate-900 dark:text-white">
                Private 1-to-1 chats synced live.
              </h3>
              <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Instant conversation threads with unread counts, timestamps, and strict participant-only
                Firestore security enforcement.
              </p>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>Live Listeners</span>
              <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">0ms poll</span>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400 mb-3">
              <Users className="h-4 w-4" />
              <span>03. Friend Circles & Search</span>
            </div>
            <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              Meaningful two-way connections
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Send, accept, decline, or cancel friend requests. Discover creators instantly by full name or @username.
            </p>
          </div>

          <div id="safety" className="md:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-3">
                <ShieldCheck className="h-4 w-4" />
                <span>04. Verified Safety & Admin Moderation</span>
              </div>
              <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                Built on zero-trust Firestore rules & isolated PII
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                Report harmful content, block accounts immediately, and moderate reports from a dedicated
                server-verified Admin Console.
              </p>
            </div>
            <Link
              to="/login"
              className="shrink-0 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Sign In to VIBOOK
            </Link>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <span aria-hidden="true">·</span>
            <span>Connect · Share · Discover</span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <Wrench className="h-4 w-4" />
              Firebase Setup
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            </button>
          </div>
        </div>
      </footer>

      <SetupGuideModal open={setupOpen} onClose={() => setSetupOpen(false)} />
    </div>
  );
}
