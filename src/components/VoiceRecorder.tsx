import React, { useEffect, useRef, useState } from 'react';
import { Mic, Send, Square, Trash2 } from 'lucide-react';
import { useToast } from '../context/ToastContext';

interface VoiceRecorderProps {
  onSend: (audioBlob: Blob, durationSec: number, waveform: number[]) => Promise<void>;
  disabled?: boolean;
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function VoiceRecorder({ onSend, disabled }: VoiceRecorderProps) {
  const { showToast } = useToast();
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [sending, setSending] = useState(false);
  const [liveBars, setLiveBars] = useState<number[]>([20, 35, 50, 30, 45, 60, 25, 40]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const waveformSamplesRef = useRef<number[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const cancelledRef = useRef(false);
  const startTimeRef = useRef(0);

  const stopResources = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopResources();
  }, []);

  const startRecording = async () => {
    if (disabled || recording || sending) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('error', 'Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      waveformSamplesRef.current = [];
      cancelledRef.current = false;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      // Capture real microphone amplitude samples
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        timerRef.current = window.setInterval(() => {
          const sec = Math.floor((Date.now() - startTimeRef.current) / 1000);
          setElapsedSec(sec);

          analyser.getByteFrequencyData(data);
          const avg = data.reduce((a, b) => a + b, 0) / Math.max(1, data.length);
          const level = Math.max(15, Math.min(98, Math.round((avg / 128) * 100)));
          waveformSamplesRef.current.push(level);
          setLiveBars((prev) => [...prev.slice(1), level]);

          if (sec >= 180) {
            finishAndSend();
          }
        }, 250);
      } catch {
        timerRef.current = window.setInterval(() => {
          setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
        }, 500);
      }

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const wasCancelled = cancelledRef.current;
        const duration = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const blobType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: blobType });

        // Resample waveform to 20 clean bars
        const raw = waveformSamplesRef.current;
        const bars: number[] = [];
        const targetBars = 20;
        if (raw.length === 0) {
          for (let i = 0; i < targetBars; i++) bars.push(35 + ((i * 17) % 45));
        } else {
          for (let i = 0; i < targetBars; i++) {
            const idx = Math.min(raw.length - 1, Math.floor((i / targetBars) * raw.length));
            bars.push(raw[idx]);
          }
        }

        stopResources();
        setRecording(false);
        setElapsedSec(0);

        if (wasCancelled || blob.size === 0) return;

        setSending(true);
        try {
          await onSend(blob, duration, bars);
        } catch (err) {
          showToast('error', err instanceof Error ? err.message : 'Unable to send voice message.');
        } finally {
          setSending(false);
        }
      };

      startTimeRef.current = Date.now();
      setElapsedSec(0);
      setRecording(true);
      recorder.start(200);
    } catch (err) {
      stopResources();
      showToast(
        'error',
        err instanceof Error && err.message.toLowerCase().includes('permission')
          ? 'Microphone permission denied. Enable microphone access in browser settings.'
          : 'Could not access microphone.'
      );
    }
  };

  const cancelRecording = () => {
    cancelledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopResources();
      setRecording(false);
    }
  };

  const finishAndSend = () => {
    cancelledRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  if (recording) {
    return (
      <div className="flex items-center gap-2 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-xl px-2.5 py-1.5 flex-1">
        <button
          type="button"
          onClick={cancelRecording}
          aria-label="Discard voice recording"
          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/40"
        >
          <Trash2 className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Square className="h-2.5 w-2.5 fill-rose-600 text-rose-600 shrink-0" />
          <span className="text-xs font-mono tabular-nums font-semibold text-rose-700 dark:text-rose-300">
            {formatSec(elapsedSec)}
          </span>
          <div className="flex items-center gap-0.5 h-5 flex-1 overflow-hidden">
            {liveBars.map((val, idx) => (
              <span
                key={idx}
                className="flex-1 rounded-full bg-rose-500/80 transition-all"
                style={{ height: `${Math.max(18, val)}%` }}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={finishAndSend}
          aria-label="Send voice message"
          className="min-h-[38px] px-3 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Send</span>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled || sending}
      onClick={startRecording}
      title="Record voice message"
      aria-label="Record voice message"
      className="min-h-[44px] min-w-[44px] shrink-0 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:border-blue-300 transition-colors disabled:opacity-50"
    >
      <Mic className="h-4 w-4" />
    </button>
  );
}
