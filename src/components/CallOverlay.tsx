import React, { useEffect, useRef, useState } from 'react';
import {
  Flag,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCalls } from '../context/CallContext';
import { useSocial } from '../context/SocialContext';
import type { ReportReason } from '../types/vibook';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

function formatCallTime(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

export function CallOverlay() {
  const { currentUser } = useAuth();
  const { users } = useSocial();
  const {
    activeCall,
    incomingCall,
    callPhase,
    localStream,
    remoteStream,
    isMuted,
    isCameraOff,
    elapsedSec,
    mediaError,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
    switchCamera,
    clearMediaError,
    reportCallAbuse,
  } = useCalls();

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>('harassment');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, activeCall?.id, isCameraOff]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, activeCall?.id]);

  // 1. Permission / Device error modal when idle
  if (mediaError && !activeCall && !incomingCall) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center shrink-0">
                <VideoOff className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  Media Permission Required
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  WebRTC Call Setup
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearMediaError}
              aria-label="Close"
              className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {mediaError}
          </p>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={clearMediaError}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Incoming call alert
  if (incomingCall && !activeCall) {
    const callerUser = users.find((u) => u.uid === incomingCall.callerId);
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center shadow-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 mb-4">
            <PhoneIncoming className="h-4 w-4" />
            <span>
              Incoming {incomingCall.callType === 'video' ? 'Video' : 'Voice'} Call
            </span>
          </div>

          <div className="flex justify-center">
            <Avatar
              src={incomingCall.callerAvatar}
              name={incomingCall.callerName}
              size="xl"
              className="ring-4 ring-blue-500/20"
            />
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5">
            <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
              {incomingCall.callerName}
            </h2>
            <VerifiedBadge verified={callerUser?.isVerified} size="md" />
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            @{incomingCall.callerUsername}
          </p>

          <div className="mt-7 flex items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => rejectCall(incomingCall)}
              aria-label="Decline call"
              className="h-14 w-14 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-lg transition-colors"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={() => acceptCall(incomingCall)}
              aria-label="Accept call"
              className="h-14 w-14 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow-lg transition-colors"
            >
              {incomingCall.callType === 'video' ? (
                <Video className="h-6 w-6" />
              ) : (
                <Phone className="h-6 w-6" />
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Active / Outgoing Call Screen
  if (!activeCall || !currentUser) return null;

  const isCaller = activeCall.callerId === currentUser.uid;
  const peerName = isCaller ? activeCall.calleeName : activeCall.callerName;
  const peerUsername = isCaller ? activeCall.calleeUsername : activeCall.callerUsername;
  const peerAvatar = isCaller ? activeCall.calleeAvatar : activeCall.callerAvatar;
  const peerUid = isCaller ? activeCall.calleeId : activeCall.callerId;
  const peerUser = users.find((u) => u.uid === peerUid);

  const hasRemoteVideo =
    activeCall.callType === 'video' &&
    Boolean(remoteStream && remoteStream.getVideoTracks().length > 0);

  const statusText =
    callPhase === 'calling'
      ? 'Ringing...'
      : callPhase === 'connecting'
      ? 'Connecting...'
      : formatCallTime(elapsedSec);

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReport(true);
    try {
      await reportCallAbuse(activeCall, reportReason, reportDetails);
      setReportOpen(false);
      setReportDetails('');
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col">
      {/* Hidden audio tag ensures remote voice plays cleanly for both audio and video calls */}
      <audio ref={remoteAudioRef} autoPlay className="hidden" />

      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-4 bg-gradient-to-b from-slate-950/90 to-transparent z-10">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar src={peerAvatar} name={peerName} size="sm" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-display font-bold truncate">{peerName}</p>
              <VerifiedBadge verified={peerUser?.isVerified} size="sm" />
            </div>
            <p className="text-xs text-slate-300 font-mono tabular-nums">
              @{peerUsername} · {activeCall.callType === 'video' ? 'Video' : 'Voice'} · {statusText}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setReportOpen(true)}
          title="Report call abuse"
          aria-label="Report call abuse"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 transition-colors"
        >
          <Flag className="h-4 w-4" />
        </button>
      </div>

      {/* Main Media Viewport */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden px-4">
        {hasRemoteVideo ? (
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full max-w-5xl rounded-2xl object-cover bg-slate-900"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-center">
            <Avatar
              src={peerAvatar}
              name={peerName}
              size="xl"
              className="h-28 w-28 ring-4 ring-blue-500/30"
            />
            <div className="mt-4 flex items-center gap-1.5">
              <h2 className="text-xl font-display font-bold">{peerName}</h2>
              <VerifiedBadge verified={peerUser?.isVerified} size="md" />
            </div>
            <p className="mt-1 text-sm text-slate-400 font-mono tabular-nums">{statusText}</p>
            {activeCall.callType === 'video' && (
              <p className="mt-2 text-xs text-slate-500">
                Waiting for peer video stream...
              </p>
            )}
          </div>
        )}

        {/* Local Picture-in-Picture Preview */}
        {activeCall.callType === 'video' && !isCameraOff && localStream && (
          <div className="absolute bottom-4 right-4 sm:right-8 w-28 sm:w-40 aspect-[3/4] sm:aspect-video rounded-2xl overflow-hidden border border-white/20 bg-slate-900 shadow-2xl">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </div>

      {/* Bottom Controls Bar */}
      <div className="px-4 pb-8 pt-4 flex items-center justify-center gap-3 sm:gap-4 bg-gradient-to-t from-slate-950 to-transparent">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
          className={`h-12 w-12 sm:h-14 sm:w-14 rounded-full flex items-center justify-center transition-colors ${
            isMuted ? 'bg-amber-500 text-slate-950' : 'bg-white/15 hover:bg-white/25 text-white'
          }`}
        >
          {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        {activeCall.callType === 'video' && (
          <>
            <button
              type="button"
              onClick={toggleCamera}
              aria-label={isCameraOff ? 'Enable camera' : 'Disable camera'}
              className={`h-12 w-12 sm:h-14 sm:w-14 rounded-full flex items-center justify-center transition-colors ${
                isCameraOff
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {isCameraOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={switchCamera}
              aria-label="Switch front and rear camera"
              title="Switch camera"
              className="h-12 w-12 sm:h-14 sm:w-14 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
            >
              <SwitchCamera className="h-5 w-5" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={endCall}
          aria-label="End call"
          className="h-12 px-6 sm:h-14 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm flex items-center gap-2 shadow-lg transition-colors"
        >
          <PhoneOff className="h-5 w-5" />
          <span>End</span>
        </button>
      </div>

      {/* Report Call Abuse Sub-modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold">Report Calling Abuse</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Reason
              </label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as ReportReason)}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-sm"
              >
                <option value="harassment">Harassment or unwanted calls</option>
                <option value="inappropriate">Inappropriate video/audio</option>
                <option value="spam">Spam calling</option>
                <option value="fraud">Scam or impersonation</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Details
              </label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Describe what happened..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingReport}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium disabled:opacity-50"
              >
                {submittingReport ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
