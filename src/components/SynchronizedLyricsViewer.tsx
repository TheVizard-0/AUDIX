import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Edit3, FileText, LocateFixed, Minus, Plus, RotateCcw, Upload, X } from 'lucide-react';
import { useMediaApp } from '../context/MediaAppContext';
import {
  findActiveLyricIndex,
  formatLyricsToLrc,
  formatTime,
  parseLrcLyrics,
} from '../services/metadataParser';
import type { AudioTrack, LyricLine, SubtitleCue } from '../types/media';

interface SynchronizedLyricsViewerProps {
  track: AudioTrack | null;
  videoSubtitleCues?: SubtitleCue[];
  videoTitle?: string;
  currentTime: number;
  duration: number;
  onSeek: (sec: number) => void;
}

export const SynchronizedLyricsViewer: React.FC<SynchronizedLyricsViewerProps> = ({
  track,
  videoSubtitleCues,
  videoTitle,
  currentTime,
  duration,
  onSeek,
}) => {
  const { updateTrackLyrics, importLrcForTrack } = useMediaApp();

  const [syncOffset, setSyncOffset] = useState(0);
  const [autoScrollLocked, setAutoScrollLocked] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState('');

  const listRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastTrackIdRef = useRef<string | null>(null);

  // Reset editor and offset cleanly when switching tracks
  useEffect(() => {
    const id = track?.id ?? videoTitle ?? null;
    if (lastTrackIdRef.current !== id) {
      lastTrackIdRef.current = id;
      setSyncOffset(0);
      setIsEditing(false);
      setAutoScrollLocked(true);
    }
  }, [track?.id, videoTitle]);

  const lines: LyricLine[] = useMemo(() => {
    if (track?.lyrics && track.lyrics.length > 0) {
      return track.lyrics;
    }
    if (!track && videoSubtitleCues && videoSubtitleCues.length > 0) {
      return videoSubtitleCues.map((c) => ({ timeSec: c.startSec, text: c.text }));
    }
    return [];
  }, [track, videoSubtitleCues]);

  const activeIndex = useMemo(
    () => findActiveLyricIndex(lines, currentTime, syncOffset),
    [lines, currentTime, syncOffset]
  );

  // Smoothly keep active lyric line vertically centered unless user manually scrolled
  useEffect(() => {
    if (!autoScrollLocked || isEditing || activeIndex < 0) return;
    const container = listRef.current;
    const el = lineRefs.current.get(activeIndex);
    if (!container || !el) return;

    const targetTop = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  }, [activeIndex, autoScrollLocked, isEditing]);

  const handleOpenEditor = () => {
    setDraftText(
      lines.length > 0
        ? formatLyricsToLrc(lines)
        : '[00:00.00] Paste [mm:ss.xx] LRC lines or plain lyrics here\n[00:04.50] Tap any verse to jump playback instantly'
    );
    setIsEditing(true);
  };

  const handleSaveDraft = () => {
    if (!track) return;
    const parsed = parseLrcLyrics(draftText, duration || track.duration || 180);
    updateTrackLyrics(track.id, parsed);
    setIsEditing(false);
    setAutoScrollLocked(true);
  };

  const handleImportLrcFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !track) return;
    await importLrcForTrack(track.id, file);
    setIsEditing(false);
    setAutoScrollLocked(true);
  };

  const adjustOffset = (delta: number) => {
    setSyncOffset((prev) => Number(Math.max(-5, Math.min(5, prev + delta)).toFixed(1)));
  };

  return (
    <div className="w-full h-full flex flex-col gap-3">
      {/* Lyrics Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Live Sync Offset Controls */}
        <div className="neu-inset rounded-xl px-1.5 py-1 flex items-center gap-1">
          <button
            type="button"
            onClick={() => adjustOffset(-0.2)}
            className="neu-btn w-7 h-7 rounded-lg flex items-center justify-center"
            aria-label="Delay lyrics by 0.2 seconds"
            title="Shift lyrics earlier (-0.2s)"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSyncOffset(0)}
            className="px-2 py-1 text-[11px] font-mono-tabular whitespace-nowrap"
            style={{ color: syncOffset !== 0 ? 'var(--accent)' : 'var(--text-secondary)' }}
            title="Reset lyric sync offset to 0.0s"
          >
            Sync {syncOffset >= 0 ? '+' : ''}
            {syncOffset.toFixed(1)}s
          </button>
          <button
            type="button"
            onClick={() => adjustOffset(0.2)}
            className="neu-btn w-7 h-7 rounded-lg flex items-center justify-center"
            aria-label="Advance lyrics by 0.2 seconds"
            title="Shift lyrics later (+0.2s)"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Offline LRC Import & Inline Editor Controls */}
        {track && (
          <div className="flex items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".lrc,.txt,text/plain"
              onChange={handleImportLrcFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="neu-btn px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Upload className="w-3.5 h-3.5" />
              Load .LRC
            </button>
            <button
              type="button"
              onClick={() => (isEditing ? setIsEditing(false) : handleOpenEditor())}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                isEditing ? 'neu-inset' : 'neu-btn'
              }`}
              style={{ color: isEditing ? 'var(--accent)' : 'var(--text-secondary)' }}
            >
              {isEditing ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
              {isEditing ? 'Cancel' : 'Edit'}
            </button>
          </div>
        )}
      </div>

      {/* Main Synchronized Stage */}
      <div className="neu-inset relative flex-1 w-full rounded-3xl overflow-hidden flex flex-col">
        {isEditing ? (
          <div className="flex-1 flex flex-col p-3.5 gap-2.5">
            <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>Offline LRC Editor · supports [mm:ss.xx] timestamps or plain text</span>
              {syncOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => setSyncOffset(0)}
                  className="flex items-center gap-1"
                  style={{ color: 'var(--accent)' }}
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset offset
                </button>
              )}
            </div>
            <textarea
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="flex-1 w-full rounded-2xl p-3 text-xs font-mono-tabular resize-none outline-none border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                borderColor: 'var(--border-subtle)',
              }}
              placeholder="[00:02.00] Enter timestamped lyrics..."
              aria-label="Timestamped lyrics editor"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="neu-btn px-3.5 py-2 rounded-xl text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveDraft}
                className="neu-btn-accent px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                Save Locally
              </button>
            </div>
          </div>
        ) : lines.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-8 gap-3">
            <div className="neu-card-sm w-12 h-12 rounded-2xl flex items-center justify-center">
              <FileText className="w-5 h-5" style={{ color: 'var(--text-muted)' }} />
            </div>
            <div className="space-y-1 max-w-xs">
              <p className="text-sm font-semibold">No Synchronized Lyrics Yet</p>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {track
                  ? 'Import a local .LRC file or paste timestamped lyrics to follow along completely offline.'
                  : 'Attach an .SRT or .VTT subtitle file in the Video Player to view synced dialogue here.'}
              </p>
            </div>
            {track && (
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="neu-btn-accent px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import .LRC File
                </button>
                <button
                  type="button"
                  onClick={handleOpenEditor}
                  className="neu-btn px-4 py-2 rounded-xl text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Paste Lyrics
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div
              ref={listRef}
              onWheel={() => setAutoScrollLocked(false)}
              onTouchStart={() => setAutoScrollLocked(false)}
              className="flex-1 overflow-y-auto thin-scroll px-5 sm:px-7 py-24 space-y-3"
              aria-live="polite"
            >
              {lines.map((line, idx) => {
                const isActive = idx === activeIndex;
                const isPast = activeIndex >= 0 && idx < activeIndex;
                return (
                  <button
                    key={`${line.timeSec}-${idx}`}
                    ref={(el) => {
                      if (el) lineRefs.current.set(idx, el);
                      else lineRefs.current.delete(idx);
                    }}
                    type="button"
                    onClick={() => {
                      onSeek(Math.max(0, line.timeSec - syncOffset));
                      setAutoScrollLocked(true);
                    }}
                    className={`w-full text-left rounded-2xl px-3.5 py-2.5 transition-all duration-200 flex items-baseline gap-3 ${
                      isActive ? 'neu-card-sm' : 'hover:opacity-90'
                    }`}
                    style={{
                      opacity: isActive ? 1 : isPast ? 0.45 : 0.68,
                    }}
                  >
                    <span
                      className="text-[11px] font-mono-tabular shrink-0 w-10"
                      style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)' }}
                    >
                      {formatTime(line.timeSec)}
                    </span>
                    <span
                      className={`leading-snug transition-all duration-200 ${
                        isActive ? 'text-base sm:text-lg font-bold' : 'text-sm sm:text-base font-medium'
                      }`}
                      style={{ color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)' }}
                    >
                      {line.text}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Re-lock Auto-Scroll floating button when user scrolled manually */}
            {!autoScrollLocked && activeIndex >= 0 && (
              <button
                type="button"
                onClick={() => setAutoScrollLocked(true)}
                className="neu-btn-accent absolute bottom-3 right-3 px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                Sync to Current
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
