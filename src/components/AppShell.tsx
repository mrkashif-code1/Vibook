import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Users,
  MessageSquare,
  Bell,
  Search,
  User,
  Settings,
  Shield,
  Sun,
  Moon,
  LogOut,
  UserPlus,
  Check,
  TrendingUp,
  Compass,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useSocial } from '../context/SocialContext';
import { BrandLogo } from './BrandLogo';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

const TRENDING_TOPICS = [
  { topic: '#DesignSystems', posts: '1.4k posts' },
  { topic: '#BlueHourPhotography', posts: '890 posts' },
  { topic: '#IndieCreators', posts: '640 posts' },
  { topic: '#ArchitectureDaily', posts: '512 posts' },
];

export function AppShell() {
  const { currentUser, isDemoMode, isAdmin, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const {
    users,
    friendUidSet,
    followingUidSet,
    followRequests,
    friendRequests,
    blockedUidSet,
    unreadMessagesCount,
    unreadNotificationsCount,
    pendingFollowRequestsCount,
    pendingFriendRequestsCount,
    followUser,
    sendFriendRequest,
  } = useSocial();
  const navigate = useNavigate();
  const location = useLocation();
  const [quickQuery, setQuickQuery] = useState('');

  if (!currentUser) return null;

  const totalPendingRequests = pendingFollowRequestsCount + pendingFriendRequestsCount;

  const navItems = [
    { to: '/feed', label: 'Home Feed', icon: Home, badge: 0 },
    { to: '/explore', label: 'Explore', icon: Compass, badge: 0 },
    { to: '/friends', label: 'Friends', icon: Users, badge: totalPendingRequests },
    { to: '/messages', label: 'Messages', icon: MessageSquare, badge: unreadMessagesCount },
    { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadNotificationsCount },
    { to: '/search', label: 'Discover', icon: Search, badge: 0 },
    { to: '/creator', label: 'Creator Studio', icon: Sparkles, badge: 0 },
    { to: `/profile/${currentUser.uid}`, label: 'Profile', icon: User, badge: 0 },
    { to: '/settings', label: 'Settings', icon: Settings, badge: 0 },
  ];

  if (isAdmin) {
    navItems.push({ to: '/admin', label: 'Admin Console', icon: Shield, badge: 0 });
  }

  const pendingOutgoingFollowUids = new Set(
    followRequests
      .filter((r) => r.fromUid === currentUser.uid && r.status === 'pending')
      .map((r) => r.toUid)
  );

  const pendingOutgoingUids = new Set(
    friendRequests
      .filter((r) => r.fromUid === currentUser.uid && r.status === 'pending')
      .map((r) => r.toUid)
  );

  const suggestedFriends = users
    .filter(
      (u) =>
        u.uid !== currentUser.uid &&
        u.status === 'active' &&
        (!friendUidSet.has(u.uid) || !followingUidSet.has(u.uid)) &&
        !blockedUidSet.has(u.uid)
    )
    .slice(0, 4);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickQuery.trim()) return;
    navigate(`/search?q=${encodeURIComponent(quickQuery.trim())}`);
    setQuickQuery('');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const showRightSidebar =
    location.pathname.startsWith('/feed') ||
    location.pathname.startsWith('/friends') ||
    location.pathname.startsWith('/notifications');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Compact Top Header (<= 54px) */}
      <header className="lg:hidden sticky top-0 z-30 h-[54px] bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 flex items-center justify-between gap-3">
        <Link to="/feed" className="shrink-0">
          <BrandLogo size="sm" />
        </Link>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => navigate('/search')}
            aria-label="Search VIBOOK"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Search className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/notifications')}
            aria-label="Notifications"
            className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Bell className="h-5 w-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-2 right-2 px-1 min-w-[15px] h-3.5 rounded-full bg-violet-600 text-white text-[9px] font-mono font-bold flex items-center justify-center">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => navigate(isAdmin ? '/admin' : '/settings')}
            aria-label={isAdmin ? 'Admin Console' : 'Settings'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {isAdmin ? <Shield className="h-5 w-5 text-blue-600" /> : <Settings className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Main 3-Column Desktop / Full-Width Mobile Container */}
      <div className="max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8 pb-20 lg:pb-10 pt-4 lg:pt-6">
        <div className="flex gap-6 items-start">
          {/* Desktop Left Sidebar Navigation */}
          <aside className="hidden lg:flex flex-col w-64 shrink-0 sticky top-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center justify-between px-2 pb-4 border-b border-slate-100 dark:border-slate-800">
              <Link to="/feed">
                <BrandLogo size="md" />
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>

            {isDemoMode && (
              <div className="mt-3 px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-xs text-blue-800 dark:text-blue-200 leading-snug">
                Interactive Demo Mode active. Sign out anytime to connect a live Firebase account.
              </div>
            )}

            <nav aria-label="Primary navigation" className="mt-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`
                    }
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge > 0 && (
                      <span className="font-mono tabular-nums text-xs font-semibold px-1.5 py-0.5 rounded-md bg-violet-600 text-white">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>

            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <Link
                to={`/profile/${currentUser.uid}`}
                className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
              >
                <Avatar src={currentUser.avatarUrl} name={currentUser.name} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {currentUser.name}
                    </p>
                    <VerifiedBadge verified={currentUser.isVerified} size="sm" />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    @{currentUser.username}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-2 w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                <span>{isDemoMode ? 'Exit Demo' : 'Log Out'}</span>
              </button>
            </div>
          </aside>

          {/* Central Viewport */}
          <main className="flex-1 min-w-0">
            <Outlet />
          </main>

          {/* Desktop Right Sidebar (Search, Suggested Friends, Trends) */}
          {showRightSidebar && (
            <aside className="hidden xl:flex flex-col gap-5 w-80 shrink-0 sticky top-6">
              <form onSubmit={handleQuickSearch} className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="Search people or @usernames"
                  className="w-full h-11 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 pl-10 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </form>

              {/* Suggested Friends */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                    Suggested Friends
                  </h2>
                  <Link
                    to="/friends"
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    See all
                  </Link>
                </div>

                {suggestedFriends.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    You are connected with everyone in this directory.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {suggestedFriends.map((person) => {
                      const sentFriend = pendingOutgoingUids.has(person.uid);
                      const isFriend = friendUidSet.has(person.uid);
                      const isFollowing = followingUidSet.has(person.uid);
                      const sentFollow = pendingOutgoingFollowUids.has(person.uid);
                      return (
                        <li key={person.uid} className="flex items-center justify-between gap-2">
                          <Link
                            to={`/profile/${person.uid}`}
                            className="flex items-center gap-2.5 min-w-0"
                          >
                            <Avatar src={person.avatarUrl} name={person.name} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                  {person.name}
                                </p>
                                <VerifiedBadge verified={person.isVerified} size="sm" />
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                @{person.username}
                              </p>
                            </div>
                          </Link>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={isFollowing || sentFollow}
                              onClick={() => followUser(person)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                                isFollowing || sentFollow
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                  : 'bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white'
                              }`}
                            >
                              {isFollowing ? 'Following' : sentFollow ? 'Req.' : 'Follow'}
                            </button>
                            {!isFriend && (
                              <button
                                type="button"
                                disabled={sentFriend}
                                onClick={() => sendFriendRequest(person)}
                                title={sentFriend ? 'Friend request sent' : 'Add Friend'}
                                aria-label={sentFriend ? 'Friend request sent' : `Add ${person.name} as friend`}
                                className={`inline-flex items-center justify-center p-1.5 rounded-xl text-xs font-medium transition-colors ${
                                  sentFriend
                                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                                    : 'border border-slate-200 dark:border-slate-700 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30'
                                }`}
                              >
                                {sentFriend ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <UserPlus className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Trending Topics */}
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <TrendingUp className="h-4 w-4 text-violet-600" />
                  <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                    Community Trends
                  </h2>
                </div>
                <ul className="space-y-2.5">
                  {TRENDING_TOPICS.map((item) => (
                    <li key={item.topic}>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/search?q=${encodeURIComponent(item.topic.replace('#', ''))}`)
                        }
                        className="w-full text-left flex items-center justify-between py-1 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                      >
                        <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                          {item.topic}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {item.posts}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar (58px, <= 15% mobile height) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[58px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center"
      >
        {[
          { to: '/feed', label: 'Feed', icon: Home, badge: 0 },
          { to: '/explore', label: 'Explore', icon: Compass, badge: 0 },
          { to: '/friends', label: 'Friends', icon: Users, badge: totalPendingRequests },
          { to: '/messages', label: 'Messages', icon: MessageSquare, badge: unreadMessagesCount },
          { to: `/profile/${currentUser.uid}`, label: 'Profile', icon: User, badge: 0 },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium transition-colors ${
                  isActive
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`
              }
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {tab.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2 px-1 min-w-[16px] h-4 rounded-full bg-violet-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                    {tab.badge > 9 ? '9+' : tab.badge}
                  </span>
                )}
              </div>
              <span className="mt-0.5">{tab.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
