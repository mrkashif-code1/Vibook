import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Send,
  Search,
  ArrowLeft,
  Plus,
  MessageSquare,
  X,
  Phone,
  Video,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Trash2,
  Flag,
  Users,
} from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { useCalls, GROUP_CALL_FUTURE_MODULE } from '../context/CallContext';
import { useToast } from '../context/ToastContext';
import type { CallSession, ReportReason, UserPublic } from '../types/vibook';
import { VALIDATION_LIMITS } from '../types/vibook';
import { Avatar } from '../components/Avatar';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { VoiceMessagePlayer } from '../components/VoiceMessagePlayer';

function formatCallDuration(sec?: number): string {
  if (!sec || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function MessagesPage() {
  const { currentUser } = useAuth();
  const {
    users,
    conversations,
    messagesByConv,
    blockedUidSet,
    subscribeMessages,
    sendMessage,
    sendVoiceMessage,
    deleteMessage,
    markConversationRead,
    openOrCreateConversation,
  } = useSocial();
  const { callHistory, startCall, reportCallAbuse } = useCalls();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialConv = searchParams.get('conv');
  const [selectedConvId, setSelectedConvId] = useState<string | null>(initialConv);
  const [leftTab, setLeftTab] = useState<'chats' | 'calls'>('chats');
  const [convSearch, setConvSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [reportCallTarget, setReportCallTarget] = useState<CallSession | null>(null);
  const [reportReason, setReportReason] = useState<ReportReason>('harassment');
  const [reportDetails, setReportDetails] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialConv) {
      setSelectedConvId(initialConv);
      setLeftTab('chats');
    } else if (!selectedConvId && conversations.length > 0 && window.innerWidth >= 768) {
      setSelectedConvId(conversations[0].id);
    }
  }, [initialConv, conversations.length]);

  useEffect(() => {
    if (!selectedConvId) return;
    const unsub = subscribeMessages(selectedConvId);
    markConversationRead(selectedConvId);
    return () => unsub();
  }, [selectedConvId, subscribeMessages]);

  const activeMessages = selectedConvId ? messagesByConv[selectedConvId] || [] : [];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, selectedConvId]);

  const visibleConversations = useMemo(() => {
    if (!currentUser) return [];
    const q = convSearch.trim().toLowerCase();
    return conversations.filter((c) => {
      const otherUid = c.participants.find((id) => id !== currentUser.uid) || '';
      if (blockedUidSet.has(otherUid)) return false;
      const otherInfo = c.participantInfo?.[otherUid];
      if (!q) return true;
      return (
        otherInfo?.name?.toLowerCase().includes(q) ||
        otherInfo?.username?.toLowerCase().includes(q)
      );
    });
  }, [conversations, currentUser, convSearch, blockedUidSet]);

  const visibleCalls = useMemo(() => {
    if (!currentUser) return [];
    const q = convSearch.trim().toLowerCase();
    return callHistory.filter((c) => {
      const isCaller = c.callerId === currentUser.uid;
      const otherUid = isCaller ? c.calleeId : c.callerId;
      if (blockedUidSet.has(otherUid)) return false;
      if (!q) return true;
      const otherName = (isCaller ? c.calleeName : c.callerName).toLowerCase();
      const otherUsername = (isCaller ? c.calleeUsername : c.callerUsername).toLowerCase();
      return otherName.includes(q) || otherUsername.includes(q);
    });
  }, [callHistory, currentUser, convSearch, blockedUidSet]);

  const activeConv = conversations.find((c) => c.id === selectedConvId) || null;
  const activeOtherUid =
    activeConv && currentUser
      ? activeConv.participants.find((id) => id !== currentUser.uid) || ''
      : '';
  const activeOtherInfo = activeConv ? activeConv.participantInfo?.[activeOtherUid] : null;
  const activeOtherUser: UserPublic | null =
    users.find((u) => u.uid === activeOtherUid) ||
    (activeOtherInfo && activeOtherUid
      ? {
          uid: activeOtherUid,
          name: activeOtherInfo.name,
          nameLower: activeOtherInfo.name.toLowerCase(),
          username: activeOtherInfo.username,
          usernameLower: activeOtherInfo.username.toLowerCase(),
          bio: '',
          avatarUrl: activeOtherInfo.avatarUrl || '',
          coverUrl: '',
          role: 'user',
          status: 'active',
          friendsCount: 0,
          postsCount: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }
      : null);

  if (!currentUser) return null;

  const otherUnreadCount = Number(activeConv?.unreadCounts?.[activeOtherUid] || 0);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !activeOtherUser || !draft.trim()) return;
    setSending(true);
    try {
      const text = draft;
      setDraft('');
      await sendMessage(selectedConvId, activeOtherUser, text);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleStartChat = async (target: UserPublic) => {
    try {
      const convId = await openOrCreateConversation(target);
      setSelectedConvId(convId);
      setLeftTab('chats');
      setSearchParams({ conv: convId });
      setNewChatOpen(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to start conversation.');
    }
  };

  const handleCallFromHistory = (call: CallSession, type: 'audio' | 'video') => {
    const isCaller = call.callerId === currentUser.uid;
    const otherUid = isCaller ? call.calleeId : call.callerId;
    const found = users.find((u) => u.uid === otherUid);
    const target: UserPublic = found || {
      uid: otherUid,
      name: isCaller ? call.calleeName : call.callerName,
      nameLower: (isCaller ? call.calleeName : call.callerName).toLowerCase(),
      username: isCaller ? call.calleeUsername : call.callerUsername,
      usernameLower: (isCaller ? call.calleeUsername : call.callerUsername).toLowerCase(),
      bio: '',
      avatarUrl: isCaller ? call.calleeAvatar : call.callerAvatar,
      coverUrl: '',
      role: 'user',
      status: 'active',
      friendsCount: 0,
      postsCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    startCall(target, type);
  };

  const handleSubmitCallReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportCallTarget) return;
    await reportCallAbuse(reportCallTarget, reportReason, reportDetails);
    setReportCallTarget(null);
    setReportDetails('');
  };

  const availableContacts = users.filter(
    (u) => u.uid !== currentUser.uid && u.status === 'active' && !blockedUidSet.has(u.uid)
  );

  return (
    <div className="max-w-5xl mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden h-[calc(100vh-145px)] lg:h-[calc(100vh-56px)] flex">
      {/* Left Conversation & Call History List */}
      <div
        className={`w-full md:w-80 shrink-0 border-r border-slate-200 dark:border-slate-800 flex flex-col ${
          selectedConvId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            Messages
          </h1>
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            aria-label="Start new conversation"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {/* Chats | Calls Toggle */}
        <div className="px-3 pt-2.5 pb-1 grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => setLeftTab('chats')}
            className={`min-h-[36px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              leftTab === 'chats'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chats</span>
          </button>
          <button
            type="button"
            onClick={() => setLeftTab('calls')}
            className={`min-h-[36px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              leftTab === 'calls'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Phone className="h-3.5 w-3.5" />
            <span>Calls ({visibleCalls.length})</span>
          </button>
        </div>

        <div className="p-3 border-b border-slate-100 dark:border-slate-800">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
              placeholder={leftTab === 'chats' ? 'Search conversations' : 'Search call history'}
              className="w-full h-10 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {leftTab === 'chats' ? (
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
            {visibleConversations.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No conversations yet. Tap + to message someone.
              </div>
            ) : (
              visibleConversations.map((conv) => {
                const otherUid = conv.participants.find((id) => id !== currentUser.uid) || '';
                const matchedUser = users.find((u) => u.uid === otherUid);
                const other = conv.participantInfo?.[otherUid] || {
                  name: 'VIBOOK Member',
                  username: 'member',
                  avatarUrl: '',
                };
                const unread = Number(conv.unreadCounts?.[currentUser.uid] || 0);
                const isSelected = conv.id === selectedConvId;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setSelectedConvId(conv.id);
                      setSearchParams({ conv: conv.id });
                    }}
                    className={`w-full flex items-center gap-3 p-3.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-blue-50/80 dark:bg-blue-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <Avatar src={other.avatarUrl} name={other.name} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {other.name}
                          </p>
                          <VerifiedBadge verified={matchedUser?.isVerified} size="sm" />
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0 font-mono tabular-nums">
                          {formatDistanceToNow(conv.lastMessageAt, { addSuffix: false })}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {conv.lastMessageText || 'Start chatting...'}
                        </p>
                        {unread > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-blue-600 text-white text-[10px] font-mono font-bold tabular-nums shrink-0">
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
            {/* Future-Ready Group Call Module Card */}
            <div className="p-3 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-slate-900 dark:text-white">
                    <Users className="h-3.5 w-3.5 text-violet-600" />
                    Group Calls Module
                  </span>
                  <span className="text-[10px] font-mono text-violet-600 dark:text-violet-400">
                    Up to {GROUP_CALL_FUTURE_MODULE.maxParticipants}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {GROUP_CALL_FUTURE_MODULE.roadmapNote}
                </p>
              </div>
            </div>

            {visibleCalls.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No call history yet. Open a chat to place a voice or video call.
              </div>
            ) : (
              visibleCalls.map((call) => {
                const isCaller = call.callerId === currentUser.uid;
                const otherUid = isCaller ? call.calleeId : call.callerId;
                const otherUser = users.find((u) => u.uid === otherUid);
                const otherName = isCaller ? call.calleeName : call.callerName;
                const otherAvatar = isCaller ? call.calleeAvatar : call.callerAvatar;
                const isMissed = call.status === 'missed' || call.status === 'rejected';

                return (
                  <div
                    key={call.id}
                    className="p-3.5 flex items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <Link
                      to={`/profile/${otherUid}`}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      <Avatar src={otherAvatar} name={otherName} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {otherName}
                          </p>
                          <VerifiedBadge verified={otherUser?.isVerified} size="sm" />
                        </div>
                        <p
                          className={`text-[11px] flex items-center gap-1 font-mono tabular-nums ${
                            isMissed ? 'text-rose-600' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {isMissed ? (
                            <PhoneMissed className="h-3 w-3 shrink-0" />
                          ) : isCaller ? (
                            <PhoneOutgoing className="h-3 w-3 shrink-0" />
                          ) : (
                            <PhoneIncoming className="h-3 w-3 shrink-0" />
                          )}
                          <span>
                            {call.callType === 'video' ? 'Video' : 'Voice'} ·{' '}
                            {isMissed ? call.status : formatCallDuration(call.durationSec)} ·{' '}
                            {formatDistanceToNow(call.createdAt, { addSuffix: true })}
                          </span>
                        </p>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCallFromHistory(call, 'audio')}
                        aria-label={`Audio call ${otherName}`}
                        title="Audio call"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCallFromHistory(call, 'video')}
                        aria-label={`Video call ${otherName}`}
                        title="Video call"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-950/30"
                      >
                        <Video className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportCallTarget(call)}
                        aria-label="Report call"
                        title="Report call abuse"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Right Active Thread */}
      <div className={`flex-1 flex flex-col min-w-0 ${selectedConvId ? 'flex' : 'hidden md:flex'}`}>
        {selectedConvId && activeOtherUser ? (
          <>
            <div className="p-3.5 sm:p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedConvId(null);
                    setSearchParams({});
                  }}
                  aria-label="Back to conversations"
                  className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <Link to={`/profile/${activeOtherUser.uid}`} className="flex items-center gap-3 min-w-0">
                  <Avatar src={activeOtherUser.avatarUrl} name={activeOtherUser.name} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-display font-bold text-slate-900 dark:text-white truncate">
                        {activeOtherUser.name}
                      </p>
                      <VerifiedBadge verified={activeOtherUser.isVerified} size="sm" />
                    </div>
                    <p className="text-xs text-slate-500 truncate">@{activeOtherUser.username}</p>
                  </div>
                </Link>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => startCall(activeOtherUser, 'audio')}
                  aria-label={`Start voice call with ${activeOtherUser.name}`}
                  title="Voice Call"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
                >
                  <Phone className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => startCall(activeOtherUser, 'video')}
                  aria-label={`Start video call with ${activeOtherUser.name}`}
                  title="Video Call"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white transition-colors"
                >
                  <Video className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/60 dark:bg-slate-950/60">
              {activeMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-sm text-slate-500">
                  <MessageSquare className="h-8 w-8 text-blue-600 mb-2 opacity-75" />
                  <p>Say hello or send a voice note to {activeOtherUser.name}.</p>
                </div>
              ) : (
                activeMessages.map((m, idx) => {
                  const mine = m.senderId === currentUser.uid;
                  const isLastMessage = idx === activeMessages.length - 1;
                  const readLabel = mine && isLastMessage ? (otherUnreadCount === 0 ? ' · Read' : ' · Sent') : '';
                  const isVoice = m.messageType === 'audio' && Boolean(m.audioUrl);

                  return (
                    <div key={m.id} className={`group flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          mine
                            ? 'bg-blue-600 text-white rounded-br-sm'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm'
                        }`}
                      >
                        {isVoice && m.audioUrl ? (
                          <VoiceMessagePlayer
                            audioUrl={m.audioUrl}
                            durationSec={m.audioDurationSec}
                            waveform={m.waveform}
                            isMine={mine}
                            onDelete={mine ? () => deleteMessage(selectedConvId, m.id) : undefined}
                          />
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <p className="break-words whitespace-pre-wrap">{m.text}</p>
                            {mine && (
                              <button
                                type="button"
                                onClick={() => deleteMessage(selectedConvId, m.id)}
                                aria-label="Delete message"
                                title="Delete message"
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-white/70 hover:text-white shrink-0 transition-opacity"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                        <p
                          className={`text-[10px] mt-1 font-mono tabular-nums ${
                            mine ? 'text-blue-100 text-right' : 'text-slate-400'
                          }`}
                        >
                          {format(m.createdAt, 'h:mm a')}
                          {readLabel}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="p-3 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
            >
              <VoiceRecorder
                disabled={sending}
                onSend={(blob, dur, wave) =>
                  sendVoiceMessage(selectedConvId, activeOtherUser, blob, dur, wave)
                }
              />
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.MESSAGE_TEXT_MAX}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Message ${activeOtherUser.name}...`}
                className="flex-1 h-11 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
                className="min-h-[44px] min-w-[44px] px-4 flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center mb-3">
              <MessageSquare className="h-6 w-6" />
            </div>
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Your private inbox
            </h2>
            <p className="text-sm text-slate-500 mt-1 max-w-xs">
              Select a conversation on the left to chat, send voice messages, or start a WebRTC voice or video call.
            </p>
            <button
              type="button"
              onClick={() => setNewChatOpen(true)}
              className="mt-4 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold"
            >
              New Message
            </button>
          </div>
        )}
      </div>

      {/* New Chat Modal */}
      {newChatOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Start New Chat
              </h3>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3 max-h-80 overflow-y-auto space-y-1.5">
              {availableContacts.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">No contacts available.</p>
              ) : (
                availableContacts.map((person) => (
                  <button
                    key={person.uid}
                    type="button"
                    onClick={() => handleStartChat(person)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors"
                  >
                    <Avatar src={person.avatarUrl} name={person.name} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {person.name}
                        </p>
                        <VerifiedBadge verified={person.isVerified} size="sm" />
                      </div>
                      <p className="text-xs text-slate-500 truncate">@{person.username}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Report Call Modal */}
      {reportCallTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSubmitCallReport}
            className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Report Call Abuse
              </h3>
              <button
                type="button"
                onClick={() => setReportCallTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as ReportReason)}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm"
            >
              <option value="harassment">Harassment or unwanted calls</option>
              <option value="spam">Spam calling</option>
              <option value="nudity">Inappropriate video behavior</option>
              <option value="other">Other</option>
            </select>
            <textarea
              rows={3}
              required
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Describe what happened during this call..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportCallTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
