import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Heart,
  MessageCircle,
  UserPlus,
  UserCheck,
  Clock,
  MessageSquare,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useSocial } from '../context/SocialContext';
import type { NotificationItem } from '../types/vibook';
import { Avatar } from '../components/Avatar';

export function NotificationsPage() {
  const { notifications, markNotificationRead, markAllNotificationsRead } = useSocial();
  const navigate = useNavigate();

  const handleOpen = async (item: NotificationItem) => {
    if (!item.read) {
      await markNotificationRead(item.id);
    }
    if (
      item.type === 'follow_request' ||
      item.type === 'friend_request' ||
      item.type === 'friend_accept'
    ) {
      navigate('/friends');
    } else if (item.type === 'follow' || item.type === 'follow_accept') {
      navigate(`/profile/${item.actorUid}`);
    } else if (item.type === 'message') {
      navigate(`/messages?conv=${encodeURIComponent(item.entityId)}`);
    } else if (item.type === 'system' && item.actorUid) {
      navigate(`/profile/${item.actorUid}`);
    } else {
      navigate('/feed');
    }
  };

  const getTypeIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'like':
        return <Heart className="h-4 w-4 text-rose-500" />;
      case 'comment':
        return <MessageCircle className="h-4 w-4 text-blue-600" />;
      case 'message':
        return <MessageSquare className="h-4 w-4 text-violet-600" />;
      case 'follow':
        return <UserPlus className="h-4 w-4 text-blue-600" />;
      case 'follow_request':
        return <Clock className="h-4 w-4 text-violet-600" />;
      case 'follow_accept':
        return <UserCheck className="h-4 w-4 text-emerald-600" />;
      case 'friend_request':
      case 'friend_accept':
        return <UserPlus className="h-4 w-4 text-emerald-600" />;
      default:
        return <Bell className="h-4 w-4 text-blue-600" />;
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
            Notifications
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Activity across followers, friend requests, posts, and messages.
          </p>
        </div>
        {notifications.some((n) => !n.read) && (
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <CheckCheck className="h-4 w-4 text-blue-600" />
            Mark all read
          </button>
        )}
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {notifications.length === 0 ? (
          <div className="p-10 text-center">
            <Bell className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              All caught up
            </p>
            <p className="text-xs text-slate-500 mt-1">
              New followers, follow requests, friend requests, likes, comments, and messages will appear here.
            </p>
          </div>
        ) : (
          notifications.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleOpen(item)}
              className={`w-full flex items-center gap-3.5 p-4 text-left transition-colors ${
                item.read
                  ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  : 'bg-blue-50/60 dark:bg-blue-950/20 hover:bg-blue-50 dark:hover:bg-blue-950/30'
              }`}
            >
              <Avatar src={item.actorAvatar} name={item.actorName} size="md" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-slate-800 dark:text-slate-200 leading-snug">
                  {item.message}
                </p>
                <div className="flex items-center gap-2 mt-1 text-xs text-slate-500">
                  {getTypeIcon(item.type)}
                  <span>{formatDistanceToNow(item.createdAt, { addSuffix: true })}</span>
                  {!item.read && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-blue-600 dark:text-blue-400">Unread</span>
                    </>
                  )}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
