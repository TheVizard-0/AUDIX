import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Captions,
  Headphones,
  ListVideo,
  Lock,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Unlock,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useMediaApp } from '../context/MediaAppContext';
import { audioDspEngine } from '../services/audioDspEngine';
import { findActiveSubtitleCue, formatTime } from '../services/metadataParser';
import { getOrGenerateSynthWavUrl } from '../services/offlineMediaFactory';
import type { AspectRatioMode } from '../types/media';

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const ASPECT_MODES: AspectRatioMode[] = ['fit', 'fill', 'zoom', '16:9', '4:3', 'stretch'];

export const VideoPlayerModal: React.FC = () => {
  const {
    activeVideoId,
    videos,
    videoQueueIds,
    preferences,
    eqState,
    openVideoPlayer,
    closeVideoPlayer,
    updateVideoProgress,
    addSubtitleToVideo,
    startVideoAudioOnly,
    setActiveTab,
    showToast,
  } = useMediaApp();

  const video = useMemo(
    () => videos.find((v) => v.id === activeVideoId) ?? null,
    [videos, activeVideoId]
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const demoAudioRef = useRef<HTMLAudioElement | null>(null);
  const demoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const subFileInputRef = useRef<HTMLInputElement | null>(null);
  const posterImgRef = useRef<HTMLImageElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [aspectMode, setAspectMode] = useState<AspectRatioMode>(preferences.defaultVideoAspect);
  const [isLocked, setIsLocked] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMiniPip, setIsMiniPip] = useState(false);

  // Gestures: Brightness (0.35..1.4) & Volume (0..1) & Seek Preview
  const [brightness, setBrightness] = useState(1.0);
  const [vidVolume, setVidVolume] = useState(0.9);
  const [hudMessage, setHudMessage] = useState<{ icon: 'brightness' | 'volume' | 'seek'; text: string } | null>(null);

  // Subtitles & Audio Tracks
  const [activeSubtitleId, setActiveSubtitleId] = useState<string | null>(null);
  const [subtitleSyncSec, setSubtitleSyncSec] = useState(0);
  const [selectedAudioTrackIdx, setSelectedAudioTrackIdx] = useState(0);
  const [openDrawer, setOpenDrawer] = useState<'none' | 'subtitles' | 'queue'>('none');

  const hideTimerRef = useRef<number | null>(null);
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    mode: 'none' | 'brightness' | 'volume' | 'seek';
    startVal: number;
    seekTarget: number;
    lastTapAt: number;
  }>({ startX: 0, startY: 0, mode: 'none', startVal: 0, seekTarget: 0, lastTapAt: 0 });

  const isBuiltInDemo = Boolean(video?.isBuiltIn && !video?.objectUrl);

  // Reset per-video state when switching video
  useEffect(() => {
    if (!video) return;
    setCurrentTime(video.lastPosition || 0);
    setDuration(video.duration || 24);
    setActiveSubtitleId(video.subtitles[0]?.id ?? null);
    setSubtitleSyncSec(0);
    setSelectedAudioTrackIdx(0);
    setIsLocked(false);
    setIsMiniPip(false);
    setOpenDrawer('none');
    setShowControls(true);

    if (video.thumbnailUrl) {
      const img = new Image();
      img.src = video.thumbnailUrl;
      posterImgRef.current = img;
    }
  }, [video?.id]);

  // Helper to get active media element (native <video> or demo <audio>)
  const getMediaEl = (): HTMLMediaElement | null =>
    isBuiltInDemo ? demoAudioRef.current : videoElRef.current;

  // Bind media element lifecycle & Web Audio EQ routing
  useEffect(() => {
    if (!video) return;
    const media = getMediaEl();
    if (!media) return;

    audioDspEngine.attachMediaElement(media, eqState);
    audioDspEngine.setMasterVolume(vidVolume, 0.02);
    media.volume = 1;
    media.playbackRate = playbackSpeed;

    const srcUrl = isBuiltInDemo
      ? getOrGenerateSynthWavUrl(
          video.demoScene === 'acoustic-visualizer' ? 'aurora-synth' : 'midnight-vinyl',
          video.duration
        )
      : video.objectUrl || '';

    if (!srcUrl) return;
    media.src = srcUrl;
    media.load();

    const onLoaded = () => {
      const d = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : video.duration;
      setDuration(d);
      if (video.lastPosition > 0 && video.lastPosition < d - 1) {
        media.currentTime = video.lastPosition;
      }
      media.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      updateVideoProgress(video.id, video.lastPosition || 0, true);
    };

    const onTime = () => {
      setCurrentTime(media.currentTime);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      setIsPlaying(false);
      updateVideoProgress(video.id, media.currentTime, false);
    };
    const onEnded = () => {
      setIsPlaying(false);
      updateVideoProgress(video.id, media.duration, false);
      // Auto-advance video queue
      const idx = videoQueueIds.indexOf(video.id);
      if (idx !== -1 && idx + 1 < videoQueueIds.length) {
        openVideoPlayer(videoQueueIds[idx + 1]);
      }
    };

    media.addEventListener('loadedmetadata', onLoaded);
    media.addEventListener('timeupdate', onTime);
    media.addEventListener('play', onPlay);
    media.addEventListener('pause', onPause);
    media.addEventListener('ended', onEnded);

    return () => {
      updateVideoProgress(video.id, media.currentTime || 0, false);
      media.pause();
      media.removeEventListener('loadedmetadata', onLoaded);
      media.removeEventListener('timeupdate', onTime);
      media.removeEventListener('play', onPlay);
      media.removeEventListener('pause', onPause);
      media.removeEventListener('ended', onEnded);
    };
  }, [video?.id, isBuiltInDemo]);

  // Sync speed & volume
  useEffect(() => {
    const media = getMediaEl();
    if (media) media.playbackRate = playbackSpeed;
  }, [playbackSpeed, isBuiltInDemo]);

  useEffect(() => {
    audioDspEngine.setMasterVolume(vidVolume, 0.02);
  }, [vidVolume]);

  // Periodic resume position persistence every 4 seconds
  useEffect(() => {
    if (!video || !isPlaying) return;
    const t = window.setInterval(() => {
      const m = getMediaEl();
      if (m) updateVideoProgress(video.id, m.currentTime, false);
    }, 4000);
    return () => window.clearInterval(t);
  }, [video?.id, isPlaying]);

  // High-FPS synchronized cinema Canvas for built-in offline demo videos
  useEffect(() => {
    if (!video || !isBuiltInDemo) return;
    const canvas = demoCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const fft = new Uint8Array(256);

    const renderFrame = () => {
      const w = 1280;
      const h = 720;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const media = demoAudioRef.current;
      const t = media ? media.currentTime : 0;
      const dur = video.duration || 24;
      const prog = dur > 0 ? t / dur : 0;

      // Background: Ken Burns cinema drift on local generated still or atmospheric dark canvas
      ctx.fillStyle = '#090D16';
      ctx.fillRect(0, 0, w, h);

      const img = posterImgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        const scale = 1.04 + Math.sin(prog * Math.PI) * 0.08;
        const dw = w * scale;
        const dh = h * scale;
        const dx = (w - dw) * (0.3 + prog * 0.4);
        const dy = (h - dh) * 0.5;
        ctx.save();
        ctx.globalAlpha = video.demoScene === 'acoustic-visualizer' ? 0.42 : 0.9;
        ctx.drawImage(img, dx, dy, dw, dh);
        ctx.restore();
      }

      // Subtle atmospheric film vignette
      const grad = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, w * 0.65);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(4,7,14,0.68)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Live audio-reactive waveform / spectrum strip synced with active EQ
      audioDspEngine.getFrequencyData(fft);
      const bars = 64;
      const totalBarW = w * 0.72;
      const startX = (w - totalBarW) / 2;
      const barW = totalBarW / bars - 4;
      const baseY = video.demoScene === 'acoustic-visualizer' ? h * 0.58 : h * 0.84;
      const maxBarH = video.demoScene === 'acoustic-visualizer' ? 190 : 54;

      for (let i = 0; i < bars; i++) {
        const v = fft[i * 2] / 255;
        const bh = Math.max(3, v * maxBarH);
        const x = startX + i * (barW + 4);
        ctx.fillStyle = video.demoScene === 'acoustic-visualizer'
          ? `rgba(125, 165, 255, ${0.35 + v * 0.6})`
          : `rgba(255, 255, 255, ${0.22 + v * 0.55})`;
        ctx.beginPath();
        ctx.roundRect(x, baseY - bh, barW, bh, 4);
        ctx.fill();
      }

      raf = window.requestAnimationFrame(renderFrame);
    };

    raf = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(raf);
  }, [video, isBuiltInDemo]);

  const scheduleHideControls = () => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (openDrawer === 'none') setShowControls(false);
    }, 3400);
  };

  const togglePlay = () => {
    const media = getMediaEl();
    if (!media) return;
    audioDspEngine.ensureInitialized(eqState);
    if (media.paused) {
      media.play().catch(() => {});
    } else {
      media.pause();
    }
    setShowControls(true);
    scheduleHideControls();
  };

  const seekBy = (deltaSec: number) => {
    const media = getMediaEl();
    if (!media) return;
    const target = Math.max(0, Math.min(duration || 1, media.currentTime + deltaSec));
    media.currentTime = target;
    setCurrentTime(target);
    setHudMessage({ icon: 'seek', text: `${deltaSec > 0 ? '+' : ''}${Math.round(deltaSec)}s (${formatTime(target)})` });
    window.setTimeout(() => setHudMessage(null), 900);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isLocked) {
      setShowControls(true);
      scheduleHideControls();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const now = Date.now();

    // Double-tap left/right for -10s / +10s
    if (now - gestureRef.current.lastTapAt < 280) {
      if (relX < 0.35) seekBy(-10);
      else if (relX > 0.65) seekBy(10);
      else togglePlay();
      gestureRef.current.lastTapAt = 0;
      return;
    }
    gestureRef.current.lastTapAt = now;
    gestureRef.current.startX = e.clientX;
    gestureRef.current.startY = e.clientY;
    gestureRef.current.mode = 'none';
    gestureRef.current.startVal = relX < 0.5 ? brightness : vidVolume;
    gestureRef.current.seekTarget = currentTime;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isLocked || e.buttons === 0) return;
    const dx = e.clientX - gestureRef.current.startX;
    const dy = e.clientY - gestureRef.current.startY;
    const rect = e.currentTarget.getBoundingClientRect();
    const sens = preferences.gestureSensitivity;

    if (gestureRef.current.mode === 'none') {
      if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy)) {
        gestureRef.current.mode = 'seek';
      } else if (Math.abs(dy) > 16) {
        const isLeft = gestureRef.current.startX - rect.left < rect.width / 2;
        gestureRef.current.mode = isLeft ? 'brightness' : 'volume';
        gestureRef.current.startVal = isLeft ? brightness : vidVolume;
      } else {
        return;
      }
    }

    if (gestureRef.current.mode === 'brightness') {
      const next = Math.max(0.35, Math.min(1.4, gestureRef.current.startVal - (dy / rect.height) * 1.3 * sens));
      setBrightness(next);
      setHudMessage({ icon: 'brightness', text: `Brightness ${Math.round((next / 1.4) * 100)}%` });
    } else if (gestureRef.current.mode === 'volume') {
      const next = Math.max(0, Math.min(1, gestureRef.current.startVal - (dy / rect.height) * 1.2 * sens));
      setVidVolume(next);
      setHudMessage({ icon: 'volume', text: `Volume ${Math.round(next * 100)}%` });
    } else if (gestureRef.current.mode === 'seek') {
      const delta = (dx / rect.width) * Math.min(90, Math.max(15, duration)) * sens;
      const target = Math.max(0, Math.min(duration, currentTime + delta));
      gestureRef.current.seekTarget = target;
      setHudMessage({
        icon: 'seek',
        text: `${delta >= 0 ? '+' : ''}${Math.round(delta)}s · ${formatTime(target)}`,
      });
    }
  };

  const handlePointerUp = () => {
    if (gestureRef.current.mode === 'seek') {
      const media = getMediaEl();
      if (media) {
        media.currentTime = gestureRef.current.seekTarget;
        setCurrentTime(gestureRef.current.seekTarget);
      }
    } else if (gestureRef.current.mode === 'none') {
      setShowControls((prev) => {
        const next = !prev;
        if (next) scheduleHideControls();
        return next;
      });
    }
    gestureRef.current.mode = 'none';
    window.setTimeout(() => setHudMessage(null), 700);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((f) => !f);
    }
  };

  const triggerPip = async () => {
    if (!isBuiltInDemo && videoElRef.current && 'requestPictureInPicture' in videoElRef.current) {
      try {
        await videoElRef.current.requestPictureInPicture();
        return;
      } catch {
        // Fallback to in-app floating PiP cleanly
      }
    }
    setIsMiniPip((p) => !p);
    showToast(isMiniPip ? 'Returned to full video view.' : 'Picture-in-Picture floating window active.');
  };

  if (!video) return null;

  const activeSubTrack = video.subtitles.find((s) => s.id === activeSubtitleId) ?? null;
  const activeCue = activeSubTrack
    ? findActiveSubtitleCue(activeSubTrack.cues, currentTime, subtitleSyncSec)
    : null;

  const aspectClass: Record<AspectRatioMode, string> = {
    fit: 'w-full h-full object-contain',
    fill: 'w-full h-full object-cover',
    zoom: 'w-full h-full object-cover scale-125',
    '16:9': 'aspect-video max-w-full max-h-full object-fill',
    '4:3': 'aspect-[4/3] max-w-full max-h-full object-fill',
    stretch: 'w-full h-full object-fill',
  };

  const queueIndex = videoQueueIds.indexOf(video.id);

  // Floating Picture-in-Picture mode
  if (isMiniPip) {
    return (
      <div className="fixed bottom-24 right-4 z-50 w-72 sm:w-80 rounded-2xl overflow-hidden shadow-2xl border border-white/15 bg-black">
        <div className="relative aspect-video bg-black flex items-center justify-center">
          {isBuiltInDemo ? (
            <>
              <canvas ref={demoCanvasRef} className="w-full h-full object-cover" />
              <audio ref={demoAudioRef} className="hidden" />
            </>
          ) : (
            <video ref={videoElRef} playsInline className="w-full h-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/50 p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-white font-medium truncate pr-2">{video.title}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsMiniPip(false)}
                  className="w-7 h-7 rounded-lg bg-black/55 text-white flex items-center justify-center"
                  title="Expand Video"
                >
                  <Maximize className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={closeVideoPlayer}
                  className="w-7 h-7 rounded-lg bg-black/55 text-white flex items-center justify-center"
                  title="Close Video"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                className="w-9 h-9 rounded-full bg-white text-slate-900 flex items-center justify-center"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 translate-x-0.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-black text-white flex flex-col select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Playing video: ${video.title}`}
    >
      <input
        ref={subFileInputRef}
        type="file"
        accept=".srt,.vtt,text/vtt,text/plain"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            const added = await addSubtitleToVideo(video.id, f);
            if (added) setActiveSubtitleId(added.id);
          }
          e.target.value = '';
        }}
      />

      {/* Video Surface + Gesture Catcher */}
      <div
        className="relative flex-1 w-full h-full flex items-center justify-center overflow-hidden touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div
          className="w-full h-full flex items-center justify-center transition-transform duration-200"
          style={{ filter: `brightness(${brightness})` }}
        >
          {isBuiltInDemo ? (
            <>
              <canvas ref={demoCanvasRef} className={aspectClass[aspectMode]} />
              <audio ref={demoAudioRef} className="hidden" />
            </>
          ) : (
            <video ref={videoElRef} playsInline className={aspectClass[aspectMode]} />
          )}
        </div>

        {/* Active Subtitle Overlay */}
        {activeCue && (
          <div className="pointer-events-none absolute bottom-24 left-4 right-4 flex justify-center">
            <p
              className="px-4 py-2 rounded-xl bg-black/75 text-white text-center font-medium max-w-2xl leading-snug whitespace-pre-line shadow-lg"
              style={{ fontSize: `${Math.round(16 * preferences.subtitleFontScale)}px` }}
            >
              {activeCue.text}
            </p>
          </div>
        )}

        {/* Gesture HUD */}
        {hudMessage && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="px-5 py-3 rounded-2xl bg-black/75 backdrop-blur-md border border-white/15 flex items-center gap-2.5 text-sm font-mono-tabular">
              {hudMessage.icon === 'brightness' && <Sun className="w-4 h-4 text-amber-300" />}
              {hudMessage.icon === 'volume' && <Volume2 className="w-4 h-4 text-sky-300" />}
              <span>{hudMessage.text}</span>
            </div>
          </div>
        )}

        {/* Screen Lock Floating Unlock Button */}
        {isLocked && showControls && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              setIsLocked(false);
              setShowControls(true);
            }}
            className="absolute left-5 top-1/2 -translate-y-1/2 px-4 py-3 rounded-2xl bg-black/75 border border-white/20 flex items-center gap-2 text-xs font-semibold"
          >
            <Unlock className="w-4 h-4" />
            Unlock Screen
          </button>
        )}

        {/* Top & Bottom Overlay Controls */}
        {!isLocked && showControls && (
          <>
            {/* Top Header */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-0 left-0 right-0 p-4 sm:px-6 bg-gradient-to-b from-black/85 via-black/45 to-transparent flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={closeVideoPlayer}
                  className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                  aria-label="Back to videos"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-bold truncate">{video.title}</p>
                  <p className="text-[11px] font-mono-tabular text-white/70 truncate">
                    {video.width}×{video.height} · {aspectMode.toUpperCase()} · {playbackSpeed}x ·{' '}
                    {video.audioTrackLabels[selectedAudioTrackIdx] ?? 'Stereo'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => startVideoAudioOnly(video.id, currentTime)}
                  className="px-3 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                  title="Switch to Audio-Only background playback"
                >
                  <Headphones className="w-4 h-4" />
                  <span className="hidden sm:inline">Audio Only</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeVideoPlayer();
                    setActiveTab('equalizer');
                  }}
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  title="Open Equalizer"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={triggerPip}
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  title="Picture-in-Picture"
                >
                  <PictureInPicture2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsLocked(true)}
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  title="Lock Screen"
                >
                  <Lock className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Center Transport Controls */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute inset-0 pointer-events-none flex items-center justify-center gap-6"
            >
              <button
                type="button"
                onClick={() => seekBy(-10)}
                className="pointer-events-auto w-12 h-12 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 flex items-center justify-center text-xs font-mono-tabular"
                aria-label="Rewind 10 seconds"
              >
                -10s
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="pointer-events-auto w-16 h-16 rounded-full bg-white text-slate-950 flex items-center justify-center shadow-xl active:scale-95 transition-transform"
                aria-label={isPlaying ? 'Pause video' : 'Play video'}
              >
                {isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 translate-x-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => seekBy(10)}
                className="pointer-events-auto w-12 h-12 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 flex items-center justify-center text-xs font-mono-tabular"
                aria-label="Forward 10 seconds"
              >
                +10s
              </button>
            </div>

            {/* Bottom Controls */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-0 left-0 right-0 p-4 sm:px-6 bg-gradient-to-t from-black/90 via-black/55 to-transparent space-y-3"
            >
              {/* Scrubber */}
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono-tabular text-white/85 w-12">
                  {formatTime(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, duration)}
                  step={0.1}
                  value={Math.min(currentTime, duration || 1)}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    const m = getMediaEl();
                    if (m) m.currentTime = val;
                    setCurrentTime(val);
                  }}
                  className="neu-range flex-1"
                  aria-label="Video timeline"
                />
                <span className="text-xs font-mono-tabular text-white/85 w-12 text-right">
                  {formatTime(duration)}
                </span>
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={queueIndex <= 0}
                    onClick={() => openVideoPlayer(videoQueueIds[queueIndex - 1])}
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center disabled:opacity-35"
                    aria-label="Previous video"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={queueIndex === -1 || queueIndex >= videoQueueIds.length - 1}
                    onClick={() => openVideoPlayer(videoQueueIds[queueIndex + 1])}
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center disabled:opacity-35"
                    aria-label="Next video"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  {/* Playback Speed Selector (0.25x to 2x) */}
                  <select
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                    className="h-9 px-2.5 rounded-xl bg-white/15 text-white text-xs font-mono-tabular font-semibold focus:outline-none"
                    aria-label="Playback speed"
                  >
                    {SPEEDS.map((sp) => (
                      <option key={sp} value={sp} className="bg-slate-900 text-white">
                        {sp}x
                      </option>
                    ))}
                  </select>

                  {/* Aspect Ratio & Zoom Mode Cycler */}
                  <button
                    type="button"
                    onClick={() => {
                      const next = ASPECT_MODES[(ASPECT_MODES.indexOf(aspectMode) + 1) % ASPECT_MODES.length];
                      setAspectMode(next);
                      showToast(`Aspect mode: ${next.toUpperCase()}`);
                    }}
                    className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium uppercase whitespace-nowrap"
                  >
                    {aspectMode}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenDrawer((d) => (d === 'subtitles' ? 'none' : 'subtitles'))}
                    className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Captions className="w-4 h-4" />
                    Subtitles & Audio
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenDrawer((d) => (d === 'queue' ? 'none' : 'queue'))}
                    className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ListVideo className="w-4 h-4" />
                    Queue ({videoQueueIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                    aria-label="Toggle Fullscreen"
                  >
                    {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Subtitles, Sync & Audio Track Drawer */}
      {openDrawer === 'subtitles' && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4"
          onClick={() => setOpenDrawer('none')}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-slate-950 border border-white/15 p-5 space-y-5 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Subtitles & Audio Tracks</h3>
              <button
                type="button"
                onClick={() => setOpenDrawer('none')}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-white/70">Subtitle Track</p>
                <button
                  type="button"
                  onClick={() => subFileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Load External .SRT / .VTT
                </button>
              </div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setActiveSubtitleId(null)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium ${
                    activeSubtitleId === null ? 'bg-white text-slate-950 font-semibold' : 'bg-white/10'
                  }`}
                >
                  Off
                </button>
                {video.subtitles.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setActiveSubtitleId(sub.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between ${
                      activeSubtitleId === sub.id ? 'bg-white text-slate-950 font-semibold' : 'bg-white/10'
                    }`}
                  >
                    <span>{sub.label}</span>
                    <span className="font-mono-tabular opacity-70">{sub.cues.length} cues</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Subtitle Synchronization Stepper */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/70 font-semibold">Subtitle Synchronization Offset</span>
                <span className="font-mono-tabular">
                  {subtitleSyncSec >= 0 ? '+' : ''}
                  {subtitleSyncSec.toFixed(1)}s
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubtitleSyncSec((s) => Number(Math.max(-10, s - 0.5).toFixed(1)))}
                  className="px-3 py-2 rounded-xl bg-white/10 text-xs font-mono-tabular"
                >
                  -0.5s
                </button>
                <button
                  type="button"
                  onClick={() => setSubtitleSyncSec((s) => Number(Math.max(-10, s - 0.1).toFixed(1)))}
                  className="px-3 py-2 rounded-xl bg-white/10 text-xs font-mono-tabular"
                >
                  -0.1s
                </button>
                <button
                  type="button"
                  onClick={() => setSubtitleSyncSec(0)}
                  className="px-3 py-2 rounded-xl bg-white/10 text-xs flex-1"
                >
                  Reset Sync
                </button>
                <button
                  type="button"
                  onClick={() => setSubtitleSyncSec((s) => Number(Math.min(10, s + 0.1).toFixed(1)))}
                  className="px-3 py-2 rounded-xl bg-white/10 text-xs font-mono-tabular"
                >
                  +0.1s
                </button>
                <button
                  type="button"
                  onClick={() => setSubtitleSyncSec((s) => Number(Math.min(10, s + 0.5).toFixed(1)))}
                  className="px-3 py-2 rounded-xl bg-white/10 text-xs font-mono-tabular"
                >
                  +0.5s
                </button>
              </div>
            </div>

            {/* Audio Tracks */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-white/70">Audio Tracks</p>
              <div className="space-y-1.5">
                {video.audioTrackLabels.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setSelectedAudioTrackIdx(idx);
                      showToast(`Selected audio track: ${label}`);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium ${
                      selectedAudioTrackIdx === idx ? 'bg-white text-slate-950 font-semibold' : 'bg-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Video Queue Drawer */}
      {openDrawer === 'queue' && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4"
          onClick={() => setOpenDrawer('none')}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-slate-950 border border-white/15 p-5 space-y-3 text-white max-h-[75vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Video Playback Queue</h3>
              <button
                type="button"
                onClick={() => setOpenDrawer('none')}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto thin-scroll space-y-2">
              {videoQueueIds.map((id) => {
                const v = videos.find((x) => x.id === id);
                if (!v) return null;
                const active = v.id === video.id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      openVideoPlayer(v.id);
                      setOpenDrawer('none');
                    }}
                    className={`w-full text-left px-3.5 py-3 rounded-xl flex items-center justify-between gap-3 ${
                      active ? 'bg-white text-slate-950 font-semibold' : 'bg-white/10'
                    }`}
                  >
                    <span className="text-xs truncate">{v.title}</span>
                    <span className="text-[11px] font-mono-tabular shrink-0 opacity-75">
                      {formatTime(v.duration)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
