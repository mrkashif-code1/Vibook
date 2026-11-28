import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Trash2 } from 'lucide-react';

interface VoiceMessagePlayerProps {
  audioUrl: string;
  durationSec?: number;
  waveform?: number[];
  isMine?: boolean;
  onDelete?: () => void;
}

const DEFAULT_WAVE = [24, 52, 74, 42, 86, 60, 48, 90, 58, 72, 36, 68, 82, 44, 62, 30];

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export function VoiceMessagePlayer({
  audioUrl,
  durationSec = 0,
  waveform,
  isMine = false,
  onDelete,
}: VoiceMessagePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalTime, setTotalTime] = useState(durationSec || 0);

  const bars = waveform && waveform.length > 0 ? waveform : DEFAULT_WAVE;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onLoadedMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setTotalTime(audio.duration);
      }
    };
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('ended', onEnded);
    };
  }, [audioUrl]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  const handleSeekBar = (idx: number) => {
    const audio = audioRef.current;
    if (!audio || !totalTime) return;
    const target = ((idx + 0.5) / bars.length) * totalTime;
    audio.currentTime = target;
    setCurrentTime(target);
  };

  const progress = totalTime > 0 ? Math.min(1, currentTime / totalTime) : 0;

  return (
    <div className="flex items-center gap-2.5 min-w-[200px] sm:min-w-[235px]">
      <audio ref={audioRef} src={audioUrl} preload="metadata" className="hidden" />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        className={`h-9 w-9 rounded-full shrink-0 flex items-center justify-center transition-colors ${
          isMine
            ? 'bg-white/20 hover:bg-white/30 text-white'
            : 'bg-blue-600 hover:bg-blue-700 text-white'
        }`}
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-0.5 h-6 cursor-pointer">
          {bars.map((val, idx) => {
            const barRatio = (idx + 1) / bars.length;
            const active = barRatio <= progress;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSeekBar(idx)}
                aria-label={`Seek to ${Math.round(barRatio * 100)}%`}
                className="flex-1 h-full flex items-center justify-center"
              >
                <span
                  className={`w-full rounded-full transition-colors ${
                    isMine
                      ? active
                        ? 'bg-white'
                        : 'bg-white/40'
                      : active
                      ? 'bg-blue-600 dark:bg-blue-400'
                      : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                  style={{ height: `${Math.max(20, Math.min(100, val))}%` }}
                />
              </button>
            );
          })}
        </div>
        <div
          className={`flex items-center justify-between text-[10px] font-mono tabular-nums mt-0.5 ${
            isMine ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <span>{playing || currentTime > 0 ? formatDuration(currentTime) : formatDuration(totalTime)}</span>
          <span>Voice</span>
        </div>
      </div>

      {isMine && onDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label="Delete voice message"
          title="Delete voice message"
          className="p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/15 shrink-0"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
