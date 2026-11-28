import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  createId,
  db,
  handleFirestoreError,
  OperationType,
  toMillis,
} from '../lib/firebase';
import { DEMO_CALLS } from '../data/demoSeed';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { useSocial } from './SocialContext';
import type {
  CallSession,
  CallType,
  GroupCallRoomScaffold,
  ReportReason,
  UserPublic,
} from '../types/vibook';

export type CallPhase = 'idle' | 'calling' | 'ringing' | 'connecting' | 'connected' | 'ended';

export const GROUP_CALL_FUTURE_MODULE: {
  enabled: boolean;
  architecture: string;
  maxParticipants: number;
  roadmapNote: string;
  sampleScaffold: GroupCallRoomScaffold;
} = {
  enabled: false,
  architecture: 'Mesh-to-SFU WebRTC room adapter (ready for LiveKit / mediasoup integration)',
  maxParticipants: 8,
  roadmapNote:
    'One-to-one audio and video WebRTC calls are live today. Multi-party group call rooms share the same participant authorization and media device layer.',
  sampleScaffold: {
    id: 'room_future_preview',
    hostUid: '',
    title: 'Creator Studio Room',
    callType: 'video',
    participantUids: [],
    maxParticipants: 8,
    status: 'scheduled',
  },
};

interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

const DEFAULT_ICE_SERVERS: IceServerConfig[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

interface CallContextValue {
  callHistory: CallSession[];
  activeCall: CallSession | null;
  incomingCall: CallSession | null;
  callPhase: CallPhase;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  isCameraOff: boolean;
  facingMode: 'user' | 'environment';
  elapsedSec: number;
  mediaError: string | null;
  turnConfigured: boolean;
  startCall: (target: UserPublic, callType: CallType) => Promise<void>;
  acceptCall: (call: CallSession) => Promise<void>;
  rejectCall: (call: CallSession) => Promise<void>;
  endCall: () => Promise<void>;
  toggleMute: () => void;
  toggleCamera: () => void;
  switchCamera: () => Promise<void>;
  clearMediaError: () => void;
  reportCallAbuse: (call: CallSession, reason: ReportReason, details: string) => Promise<void>;
}

const CallContext = createContext<CallContextValue | null>(null);

function mapCallDoc(id: string, x: Record<string, any>): CallSession {
  return {
    id: x.id || id,
    participants: x.participants || [x.callerId, x.calleeId],
    callerId: x.callerId,
    callerName: x.callerName || '',
    callerUsername: x.callerUsername || '',
    callerAvatar: x.callerAvatar || '',
    calleeId: x.calleeId,
    calleeName: x.calleeName || '',
    calleeUsername: x.calleeUsername || '',
    calleeAvatar: x.calleeAvatar || '',
    callType: x.callType === 'audio' ? 'audio' : 'video',
    status: x.status || 'ended',
    offer: x.offer,
    answer: x.answer,
    durationSec: typeof x.durationSec === 'number' ? x.durationSec : 0,
    startedAt: typeof x.startedAt === 'number' ? x.startedAt : undefined,
    endedAt: typeof x.endedAt === 'number' ? x.endedAt : undefined,
    createdAt: toMillis(x.createdAt),
    updatedAt: toMillis(x.updatedAt),
  };
}

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { currentUser, isAuthenticated, isDemoMode } = useAuth();
  const { showToast } = useToast();
  const { blockedUidSet, submitReport } = useSocial();

  const [callHistory, setCallHistory] = useState<CallSession[]>([]);
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [callPhase, setCallPhase] = useState<CallPhase>('idle');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [iceServers, setIceServers] = useState<IceServerConfig[]>(DEFAULT_ICE_SERVERS);
  const [turnConfigured, setTurnConfigured] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const demoPeerBRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const activeCallRef = useRef<CallSession | null>(null);
  const callStartTimestampRef = useRef<number | null>(null);
  const signalingUnsubsRef = useRef<(() => void)[]>([]);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  // Fetch ICE configuration from Express backend
  useEffect(() => {
    let cancelled = false;
    fetch('/api/calls/ice-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          setIceServers(data.iceServers);
        }
        setTurnConfigured(Boolean(data.turnConfigured));
      })
      .catch(() => {
        // Fallback silently to Google STUN servers
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cleanup helper
  const cleanupMediaAndConnections = useCallback(() => {
    signalingUnsubsRef.current.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
    signalingUnsubsRef.current = [];
    pendingIceCandidatesRef.current = [];

    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }

    if (demoPeerBRef.current) {
      try {
        demoPeerBRef.current.close();
      } catch {
        // ignore
      }
      demoPeerBRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      localStreamRef.current = null;
    }

    setLocalStream(null);
    setRemoteStream(null);
    setIsMuted(false);
    setIsCameraOff(false);
    setFacingMode('user');
    setElapsedSec(0);
    callStartTimestampRef.current = null;
  }, []);

  // Load demo call history
  useEffect(() => {
    if (!isDemoMode || !currentUser) return;
    setCallHistory(DEMO_CALLS);
  }, [isDemoMode, currentUser?.uid]);

  // Live Firestore call history & incoming call listener
  useEffect(() => {
    if (isDemoMode || !isAuthenticated || !currentUser || !db) return;
    const uid = currentUser.uid;

    const unsub = onSnapshot(
      query(collection(db, 'calls'), where('participants', 'array-contains', uid), limit(40)),
      (snap) => {
        const list = snap.docs
          .map((d) => mapCallDoc(d.id, d.data()))
          .sort((a, b) => b.createdAt - a.createdAt);
        setCallHistory(list);

        // Detect ringing incoming call
        const ringingForMe = list.find(
          (c) =>
            c.calleeId === uid &&
            c.status === 'ringing' &&
            !blockedUidSet.has(c.callerId) &&
            Date.now() - c.createdAt < 90_000
        );

        if (ringingForMe && activeCallRef.current?.id !== ringingForMe.id) {
          setIncomingCall(ringingForMe);
          setCallPhase((prev) => (prev === 'idle' ? 'ringing' : prev));
        } else if (!ringingForMe) {
          setIncomingCall((prev) => {
            if (!prev) return null;
            const updated = list.find((c) => c.id === prev.id);
            if (!updated || updated.status !== 'ringing') {
              return null;
            }
            return prev;
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'calls')
    );

    return () => unsub();
  }, [isDemoMode, isAuthenticated, currentUser?.uid, blockedUidSet]);

  // Duration ticker while connected
  useEffect(() => {
    if (callPhase !== 'connected') return;
    if (!callStartTimestampRef.current) {
      callStartTimestampRef.current = Date.now();
    }
    const timer = window.setInterval(() => {
      if (callStartTimestampRef.current) {
        setElapsedSec(Math.max(0, Math.floor((Date.now() - callStartTimestampRef.current) / 1000)));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callPhase]);

  const requestUserMedia = async (callType: CallType, mode: 'user' | 'environment' = 'user') => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Camera and microphone APIs require a modern browser on HTTPS (or localhost).'
      );
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
        video:
          callType === 'video'
            ? {
                facingMode: mode,
                width: { ideal: 1280 },
                height: { ideal: 720 },
              }
            : false,
      });
      return stream;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.toLowerCase().includes('permission') || message.toLowerCase().includes('notallowed')) {
        throw new Error(
          `Permission denied for ${callType === 'video' ? 'camera/microphone' : 'microphone'}. Allow media access in your browser site settings and try again.`
        );
      }
      if (message.toLowerCase().includes('notfound') || message.toLowerCase().includes('requested device not found')) {
        throw new Error(
          `No ${callType === 'video' ? 'camera or microphone' : 'microphone'} device was detected on this device.`
        );
      }
      throw new Error(`Unable to start media capture: ${message}`);
    }
  };

  const sendCallNotification = async (
    recipientUid: string,
    type: 'incoming_call' | 'missed_call',
    callId: string,
    message: string
  ) => {
    if (!currentUser || isDemoMode || !db || recipientUid === currentUser.uid) return;
    const notifId = createId('ntf');
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientUid,
        actorUid: currentUser.uid,
        actorName: currentUser.name,
        actorUsername: currentUser.username,
        actorAvatar: currentUser.avatarUrl || '',
        type,
        entityId: callId,
        message: message.slice(0, 280),
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal notification failure
    }
  };

  const flushPendingIce = async (pc: RTCPeerConnection) => {
    const queued = [...pendingIceCandidatesRef.current];
    pendingIceCandidatesRef.current = [];
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale candidates
      }
    }
  };

  const startCall = async (target: UserPublic, callType: CallType) => {
    if (!currentUser) {
      showToast('error', 'Please sign in before placing a call.');
      return;
    }
    if (target.uid === currentUser.uid) {
      showToast('error', 'You cannot call yourself.');
      return;
    }
    if (blockedUidSet.has(target.uid)) {
      showToast('error', 'Unblock this member before placing a call.');
      return;
    }
    if (activeCallRef.current) {
      showToast('info', 'End your current call first.');
      return;
    }

    setMediaError(null);
    let stream: MediaStream;
    try {
      stream = await requestUserMedia(callType, 'user');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to access microphone/camera.';
      setMediaError(msg);
      showToast('error', msg);
      return;
    }

    localStreamRef.current = stream;
    setLocalStream(stream);
    setIsMuted(false);
    setIsCameraOff(false);
    setFacingMode('user');

    const callId = createId('call');
    const now = Date.now();

    // Demo Mode: Real local WebRTC peer connection pair (loopback verification, no fake video streams)
    if (isDemoMode) {
      const pcA = new RTCPeerConnection({ iceServers });
      const pcB = new RTCPeerConnection({ iceServers });
      pcRef.current = pcA;
      demoPeerBRef.current = pcB;

      const remoteMedia = new MediaStream();
      setRemoteStream(remoteMedia);

      stream.getTracks().forEach((track) => {
        pcA.addTrack(track, stream);
      });

      pcB.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((t) => remoteMedia.addTrack(t));
      };

      pcA.onicecandidate = (e) => {
        if (e.candidate) pcB.addIceCandidate(e.candidate).catch(() => {});
      };
      pcB.onicecandidate = (e) => {
        if (e.candidate) pcA.addIceCandidate(e.candidate).catch(() => {});
      };

      const offer = await pcA.createOffer();
      await pcA.setLocalDescription(offer);
      await pcB.setRemoteDescription(offer);
      const answer = await pcB.createAnswer();
      await pcB.setLocalDescription(answer);
      await pcA.setRemoteDescription(answer);

      const session: CallSession = {
        id: callId,
        participants: [currentUser.uid, target.uid],
        callerId: currentUser.uid,
        callerName: currentUser.name,
        callerUsername: currentUser.username,
        callerAvatar: currentUser.avatarUrl,
        calleeId: target.uid,
        calleeName: target.name,
        calleeUsername: target.username,
        calleeAvatar: target.avatarUrl,
        callType,
        status: 'accepted',
        startedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      setActiveCall(session);
      setCallHistory((prev) => [session, ...prev]);
      callStartTimestampRef.current = now;
      setCallPhase('connected');
      return;
    }

    if (!db) {
      cleanupMediaAndConnections();
      showToast('error', 'Firestore signaling is unavailable.');
      return;
    }

    const firestoreDb = db;
    try {
      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;

      const remoteMedia = new MediaStream();
      setRemoteStream(remoteMedia);

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => {
          remoteMedia.addTrack(track);
        });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          if (!callStartTimestampRef.current) {
            callStartTimestampRef.current = Date.now();
          }
          setCallPhase('connected');
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          showToast('info', 'Call connection interrupted.');
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const session: CallSession = {
        id: callId,
        participants: [currentUser.uid, target.uid],
        callerId: currentUser.uid,
        callerName: currentUser.name,
        callerUsername: currentUser.username,
        callerAvatar: currentUser.avatarUrl || '',
        calleeId: target.uid,
        calleeName: target.name,
        calleeUsername: target.username,
        calleeAvatar: target.avatarUrl || '',
        callType,
        status: 'ringing',
        offer: { type: offer.type, sdp: offer.sdp || '' },
        createdAt: now,
        updatedAt: now,
      };

      await setDoc(doc(firestoreDb, 'calls', callId), {
        id: callId,
        participants: [currentUser.uid, target.uid],
        callerId: currentUser.uid,
        callerName: currentUser.name,
        callerUsername: currentUser.username,
        callerAvatar: currentUser.avatarUrl || '',
        calleeId: target.uid,
        calleeName: target.name,
        calleeUsername: target.username,
        calleeAvatar: target.avatarUrl || '',
        callType,
        status: 'ringing',
        offer: { type: offer.type, sdp: offer.sdp || '' },
        durationSec: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setActiveCall(session);
      setCallPhase('calling');

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        addDoc(collection(firestoreDb, 'calls', callId, 'callerCandidates'), {
          senderUid: currentUser.uid,
          candidate: JSON.stringify(event.candidate.toJSON()),
          createdAt: serverTimestamp(),
        }).catch(() => {});
      };

      const unsubCallDoc = onSnapshot(doc(firestoreDb, 'calls', callId), async (snap) => {
        if (!snap.exists()) return;
        const data = mapCallDoc(snap.id, snap.data());
        setActiveCall(data);

        if (data.answer && !pc.currentRemoteDescription) {
          try {
            setCallPhase('connecting');
            await pc.setRemoteDescription(new RTCSessionDescription(data.answer as RTCSessionDescriptionInit));
            await flushPendingIce(pc);
            if (!callStartTimestampRef.current) {
              callStartTimestampRef.current = Date.now();
            }
            setCallPhase('connected');
          } catch {
            // ignore duplicate setRemoteDescription
          }
        }

        if (data.status === 'rejected' || data.status === 'ended' || data.status === 'missed') {
          if (data.status === 'rejected') {
            showToast('info', `${target.name} declined the call.`);
          }
          cleanupMediaAndConnections();
          setActiveCall(null);
          setCallPhase('idle');
        }
      });

      const unsubCalleeIce = onSnapshot(
        collection(firestoreDb, 'calls', callId, 'calleeCandidates'),
        async (snap) => {
          for (const change of snap.docChanges()) {
            if (change.type !== 'added') continue;
            try {
              const raw = JSON.parse(change.doc.data().candidate) as RTCIceCandidateInit;
              if (pc.remoteDescription) {
                await pc.addIceCandidate(new RTCIceCandidate(raw));
              } else {
                pendingIceCandidatesRef.current.push(raw);
              }
            } catch {
              // ignore invalid candidate
            }
          }
        }
      );

      signalingUnsubsRef.current = [unsubCallDoc, unsubCalleeIce];

      await sendCallNotification(
        target.uid,
        'incoming_call',
        callId,
        `${currentUser.name} started a ${callType} call with you.`
      );
    } catch (err) {
      cleanupMediaAndConnections();
      setActiveCall(null);
      setCallPhase('idle');
      handleFirestoreError(err, OperationType.CREATE, `calls/${callId}`);
    }
  };

  const acceptCall = async (call: CallSession) => {
    if (!currentUser || !db) return;
    if (call.calleeId !== currentUser.uid) return;

    setMediaError(null);
    let stream: MediaStream;
    try {
      stream = await requestUserMedia(call.callType, 'user');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Microphone/camera access denied.';
      setMediaError(msg);
      showToast('error', msg);
      return;
    }

    localStreamRef.current = stream;
    setLocalStream(stream);
    setIncomingCall(null);
    setActiveCall(call);
    setCallPhase('connecting');

    const firestoreDb = db;
    try {
      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;

      const remoteMedia = new MediaStream();
      setRemoteStream(remoteMedia);

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => {
          remoteMedia.addTrack(track);
        });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          if (!callStartTimestampRef.current) {
            callStartTimestampRef.current = Date.now();
          }
          setCallPhase('connected');
        }
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        addDoc(collection(firestoreDb, 'calls', call.id, 'calleeCandidates'), {
          senderUid: currentUser.uid,
          candidate: JSON.stringify(event.candidate.toJSON()),
          createdAt: serverTimestamp(),
        }).catch(() => {});
      };

      if (!call.offer?.sdp) {
        throw new Error('Call signaling offer is missing.');
      }

      await pc.setRemoteDescription(new RTCSessionDescription(call.offer as RTCSessionDescriptionInit));
      await flushPendingIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      const startedAt = Date.now();
      await updateDoc(doc(firestoreDb, 'calls', call.id), {
        status: 'accepted',
        answer: { type: answer.type, sdp: answer.sdp || '' },
        startedAt,
        updatedAt: serverTimestamp(),
      });

      callStartTimestampRef.current = startedAt;
      setCallPhase('connected');

      const unsubCallDoc = onSnapshot(doc(firestoreDb, 'calls', call.id), (snap) => {
        if (!snap.exists()) return;
        const updated = mapCallDoc(snap.id, snap.data());
        setActiveCall(updated);
        if (updated.status === 'ended' || updated.status === 'rejected' || updated.status === 'missed') {
          cleanupMediaAndConnections();
          setActiveCall(null);
          setCallPhase('idle');
        }
      });

      const unsubCallerIce = onSnapshot(
        collection(firestoreDb, 'calls', call.id, 'callerCandidates'),
        async (snap) => {
          for (const change of snap.docChanges()) {
            if (change.type !== 'added') continue;
            try {
              const raw = JSON.parse(change.doc.data().candidate) as RTCIceCandidateInit;
              if (pc.remoteDescription) {
                await pc.addIceCandidate(new RTCIceCandidate(raw));
              } else {
                pendingIceCandidatesRef.current.push(raw);
              }
            } catch {
              // ignore invalid candidate
            }
          }
        }
      );

      signalingUnsubsRef.current = [unsubCallDoc, unsubCallerIce];
    } catch (err) {
      cleanupMediaAndConnections();
      setActiveCall(null);
      setCallPhase('idle');
      handleFirestoreError(err, OperationType.UPDATE, `calls/${call.id}`);
    }
  };

  const rejectCall = async (call: CallSession) => {
    setIncomingCall(null);
    setCallPhase('idle');
    if (isDemoMode || !db) return;
    try {
      await updateDoc(doc(db, 'calls', call.id), {
        status: 'rejected',
        endedAt: Date.now(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `calls/${call.id}`);
    }
  };

  const endCall = async () => {
    const current = activeCallRef.current;
    const duration = callStartTimestampRef.current
      ? Math.max(0, Math.floor((Date.now() - callStartTimestampRef.current) / 1000))
      : 0;
    const wasRingingAsCaller =
      current &&
      currentUser &&
      current.callerId === currentUser.uid &&
      current.status === 'ringing';

    cleanupMediaAndConnections();
    setActiveCall(null);
    setIncomingCall(null);
    setCallPhase('idle');

    if (!current) return;

    if (isDemoMode) {
      setCallHistory((prev) =>
        prev.map((c) =>
          c.id === current.id
            ? {
                ...c,
                status: 'ended',
                durationSec: duration,
                endedAt: Date.now(),
                updatedAt: Date.now(),
              }
            : c
        )
      );
      return;
    }

    if (!db) return;
    try {
      const nextStatus = wasRingingAsCaller ? 'missed' : 'ended';
      await updateDoc(doc(db, 'calls', current.id), {
        status: nextStatus,
        durationSec: duration,
        endedAt: Date.now(),
        updatedAt: serverTimestamp(),
      });

      if (wasRingingAsCaller && currentUser) {
        await sendCallNotification(
          current.calleeId,
          'missed_call',
          current.id,
          `Missed ${current.callType} call from ${currentUser.name}.`
        );
      }
    } catch {
      // ignore if peer already closed call
    }
  };

  const toggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !isMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextOff = !isCameraOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setIsCameraOff(nextOff);
  };

  const switchCamera = async () => {
    const current = activeCallRef.current;
    const stream = localStreamRef.current;
    if (!current || current.callType !== 'video' || !stream) return;

    const nextMode: 'user' | 'environment' = facingMode === 'user' ? 'environment' : 'user';
    try {
      const nextVideoStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextMode },
      });
      const newVideoTrack = nextVideoStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      newVideoTrack.enabled = !isCameraOff;

      // Replace track on active RTCPeerConnection sender
      if (pcRef.current) {
        const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(newVideoTrack);
        }
      }

      // Stop previous video tracks and update localStream
      stream.getVideoTracks().forEach((t) => {
        t.stop();
        stream.removeTrack(t);
      });
      stream.addTrack(newVideoTrack);
      setLocalStream(new MediaStream(stream.getTracks()));
      setFacingMode(nextMode);
    } catch {
      showToast('info', 'Only one camera lens is available on this device.');
    }
  };

  const reportCallAbuse = async (call: CallSession, reason: ReportReason, details: string) => {
    if (!currentUser) return;
    const otherUid = call.callerId === currentUser.uid ? call.calleeId : call.callerId;
    await submitReport('call', call.id, otherUid, reason, details);
  };

  useEffect(() => {
    return () => {
      cleanupMediaAndConnections();
    };
  }, [cleanupMediaAndConnections]);

  const value = useMemo<CallContextValue>(
    () => ({
      callHistory,
      activeCall,
      incomingCall,
      callPhase,
      localStream,
      remoteStream,
      isMuted,
      isCameraOff,
      facingMode,
      elapsedSec,
      mediaError,
      turnConfigured,
      startCall,
      acceptCall,
      rejectCall,
      endCall,
      toggleMute,
      toggleCamera,
      switchCamera,
      clearMediaError: () => setMediaError(null),
      reportCallAbuse,
    }),
    [
      callHistory,
      activeCall,
      incomingCall,
      callPhase,
      localStream,
      remoteStream,
      isMuted,
      isCameraOff,
      facingMode,
      elapsedSec,
      mediaError,
      turnConfigured,
    ]
  );

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
}

export function useCalls() {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error('useCalls must be used within CallProvider');
  return ctx;
}
