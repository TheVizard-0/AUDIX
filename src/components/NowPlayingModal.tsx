import React, { useState } from 'react';
import {
  Activity,
  AlignLeft,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Clock,
  Disc3,
  Heart,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useMediaApp } from '../context/MediaAppContext';
import { formatTime } from '../services/metadataParser';
import { ArtworkImage } from './ArtworkImage';
import { NowPlayingVisualizer } from './NowPlayingVisualizer';
import { SynchronizedLyricsViewer } from './SynchronizedLyricsViewer';

type StageMode = 'artwork' | 'spectrum' | 'lyrics';

export const NowPlayingModal: React.FC = () => {
  const {
    isNowPlayingOpen,
    setNowPlayingOpen,
    activeMediaType,
    activeTrack,
    activeVideoAudioItem,
    isPlaying,
    currentTime,
    duration,
    volume,
    queueIds,
    tracks,
    shuffle,
    repeat,
    favoriteIds,
    preferences,
    eqState,
    allPresets,
    sleepTimerRemainingSec,
    togglePlayPause,
    playNext,
    playPrevious,
    seekTo,
    setVolume,
    toggleShuffle,
    cycleRepeat,
    toggleFavorite,
    playTrack,
    removeFromQueue,
    moveQueueItem,
    setSleepTimerMinutes,
    cancelSleepTimer,
    setActiveTab,
    openVideoPlayer,
  } = useMediaApp();

  const [stageMode, setStageMode] = useState<StageMode>('artwork');
  const [showQueue, setShowQueue] = useState(false);
  const [showSleepMenu, setShowSleepMenu] = useState(false);
  const [customSleepMin, setCustomSleepMin] = useState('20');

  if (!isNowPlayingOpen) return null;

  const title = activeTrack?.title ?? activeVideoAudioItem?.title ?? 'No Track Selected';
  const artist = activeTrack?.artist ?? (activeVideoAudioItem ? 'Video Audio-Only' : 'Offline Library');
  const album = activeTrack?.album ?? activeVideoAudioItem?.folder ?? '';
  const artwork = activeTrack?.artworkUrl ?? activeVideoAudioItem?.thumbnailUrl;
  const isFav = activeTrack ? favoriteIds.includes(activeTrack.id) : false;
  const activePresetName =
    allPresets.find((p) => p.id === eqState.activePresetId)?.name ?? 'Custom Curve';

  const queueTracks = queueIds
    .map((id) => tracks.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto thin-scroll pt-safe pb-safe px-safe"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Now Playing"
    >
      {/* Top Bar */}
      <div className="max-w-4xl w-full mx-auto px-5 pt-4 pb-2 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setNowPlayingOpen(false)}
          className="neu-btn w-11 h-11 rounded-full flex items-center justify-center shrink-0"
          aria-label="Close Now Playing"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        <div className="text-center min-w-0">
          <p className="text-xs font-medium tracking-wide" style={{ color: 'var(--text-muted)' }}>
            {activeMediaType === 'video-audio' ? 'Playing Video Audio' : 'Now Playing'}
          </p>
          <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {activeTrack ? `${activeTrack.format} · ${Math.round(activeTrack.sampleRateHz / 1000)} kHz` : album}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNowPlayingOpen(false);
            setActiveTab('equalizer');
          }}
          className="neu-btn w-11 h-11 rounded-full flex items-center justify-center shrink-0"
          aria-label="Open Equalizer"
          title={`Equalizer: ${eqState.enabled ? activePresetName : 'Bypassed'}`}
        >
          <SlidersHorizontal className="w-4 h-4" style={{ color: eqState.enabled ? 'var(--accent)' : 'var(--text-secondary)' }} />
        </button>
      </div>

      {/* Main Content (Adaptive Portrait / Compact Landscape) */}
      <div className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-6 py-3 flex flex-col landscape:flex-row lg:flex-col items-center justify-center gap-5 landscape:gap-8 lg:gap-5">
        <div className="w-full max-w-xl landscape:w-1/2 lg:w-full flex flex-col items-center gap-4">
          {/* Stage Mode Switcher (Artwork / Spectrum / Lyrics) */}
          <div
            className="neu-inset rounded-2xl p-1 flex items-center gap-1"
            role="tablist"
            aria-label="Now Playing display mode"
          >
            {(
              [
                { id: 'artwork', label: 'Artwork', icon: Disc3 },
                { id: 'spectrum', label: 'Spectrum', icon: Activity },
                { id: 'lyrics', label: 'Lyrics', icon: AlignLeft },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = stageMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStageMode(tab.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    active ? 'neu-btn-accent' : ''
                  }`}
                  style={active ? undefined : { color: 'var(--text-secondary)' }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Consistent-Height Centerpiece Stage */}
          <div className="w-full h-[280px] sm:h-[320px] landscape:h-[220px] lg:landscape:h-[336px] flex items-center justify-center">
            {stageMode === 'artwork' && (
              <div className="relative flex items-center justify-center">
                <div className="neu-disc-bezel rounded-full p-3.5 sm:p-5">
                  <div className="relative rounded-full overflow-hidden">
                    <ArtworkImage
                      src={artwork}
                      alt={title}
                      variant={activeMediaType === 'video-audio' ? 'video' : 'music'}
                      className="w-52 h-52 sm:w-64 sm:h-64 landscape:w-44 landscape:h-44 lg:landscape:w-72 lg:landscape:h-72"
                      circular
                      spinning={isPlaying && preferences.rotateAlbumArt}
                    />
                    {/* Subtle vinyl spindle dot */}
                    <div
                      className="absolute inset-0 m-auto w-7 h-7 rounded-full border-2 pointer-events-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        boxShadow: 'inset 2px 2px 5px var(--shadow-dark)',
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {stageMode === 'spectrum' && (
              <NowPlayingVisualizer
                artwork={artwork}
                title={title}
                isPlaying={isPlaying}
                onTogglePlay={togglePlayPause}
              />
            )}

            {stageMode === 'lyrics' && (
              <SynchronizedLyricsViewer
                track={activeTrack}
                videoSubtitleCues={activeVideoAudioItem?.subtitles[0]?.cues}
                videoTitle={activeVideoAudioItem?.title}
                currentTime={currentTime}
                duration={duration}
                onSeek={seekTo}
              />
            )}
          </div>
        </div>

        {/* Right / Bottom Controls Column */}
        <div className="w-full max-w-xl landscape:w-1/2 lg:w-full flex flex-col items-center gap-5">
          {/* Track Title, Artist & Favourite */}
          <div className="w-full flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-2xl sm:text-3xl landscape:text-xl lg:landscape:text-3xl font-bold truncate tracking-tight">
                {title}
              </h2>
              <p className="text-sm sm:text-base mt-1 truncate" style={{ color: 'var(--text-secondary)' }}>
                {artist}
                {album ? ` · ${album}` : ''}
              </p>
            </div>
            {activeTrack && (
              <button
                type="button"
                onClick={() => toggleFavorite(activeTrack.id)}
                className="neu-btn w-12 h-12 rounded-full flex items-center justify-center shrink-0"
                aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
              >
                <Heart
                  className="w-5 h-5"
                  style={{
                    color: isFav ? 'var(--accent)' : 'var(--text-secondary)',
                    fill: isFav ? 'var(--accent)' : 'none',
                  }}
                />
              </button>
            )}
          </div>

          {activeMediaType === 'video-audio' && activeVideoAudioItem && (
            <button
              type="button"
              onClick={() => openVideoPlayer(activeVideoAudioItem.id)}
              className="neu-btn px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap"
            >
              Return to Video Screen
            </button>
          )}

        {/* Tactile Seek Scrubber */}
        <div className="w-full space-y-2">
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={0.1}
            value={Math.min(currentTime, duration || 1)}
            onChange={(e) => seekTo(Number(e.target.value))}
            className="neu-range w-full"
            aria-label="Seek track position"
          />
          <div className="flex items-center justify-between text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
            <span>{formatTime(currentTime)}</span>
            <span>
              {eqState.enabled ? `${eqState.bandCount}-Band EQ · ${activePresetName}` : 'EQ Bypassed'}
            </span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Sculpted Raised Playback Controls */}
        <div className="w-full flex items-center justify-between max-w-md mx-auto">
          <button
            type="button"
            onClick={toggleShuffle}
            className="neu-btn w-11 h-11 rounded-full flex items-center justify-center"
            style={{ color: shuffle ? 'var(--accent)' : 'var(--text-secondary)' }}
            aria-label="Toggle shuffle"
            aria-pressed={shuffle}
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={playPrevious}
            className="neu-btn w-14 h-14 rounded-full flex items-center justify-center"
            aria-label="Previous track"
          >
            <SkipBack className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={togglePlayPause}
            className="neu-btn-accent w-18 h-18 rounded-full flex items-center justify-center"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 translate-x-0.5" />}
          </button>

          <button
            type="button"
            onClick={playNext}
            className="neu-btn w-14 h-14 rounded-full flex items-center justify-center"
            aria-label="Next track"
          >
            <SkipForward className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={cycleRepeat}
            className="neu-btn w-11 h-11 rounded-full flex items-center justify-center"
            style={{ color: repeat !== 'off' ? 'var(--accent)' : 'var(--text-secondary)' }}
            aria-label={`Repeat mode: ${repeat}`}
          >
            {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
          </button>
        </div>

        {/* Volume + Sleep Timer + Queue Row */}
        <div className="w-full max-w-md flex flex-col gap-4 pt-1 pb-4">
          <div className="flex items-center gap-3 px-2">
            <Volume2 className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="neu-range flex-1"
              aria-label="Playback volume"
            />
            <span className="text-xs font-mono-tabular w-9 text-right" style={{ color: 'var(--text-muted)' }}>
              {Math.round(volume * 100)}%
            </span>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowSleepMenu((s) => !s)}
              className="neu-btn px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs font-medium whitespace-nowrap"
              style={{ color: sleepTimerRemainingSec ? 'var(--accent)' : 'var(--text-secondary)' }}
            >
              <Clock className="w-4 h-4" />
              {sleepTimerRemainingSec
                ? `Sleep ${formatTime(sleepTimerRemainingSec)}`
                : 'Sleep Timer'}
            </button>

            <button
              type="button"
              onClick={() => setShowQueue(true)}
              className="neu-btn px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs font-medium whitespace-nowrap"
              style={{ color: 'var(--text-secondary)' }}
            >
              <ListMusic className="w-4 h-4" />
              Up Next ({queueTracks.length})
            </button>
          </div>

          {showSleepMenu && (
            <div className="neu-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">Sleep Timer</p>
                {sleepTimerRemainingSec !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      cancelSleepTimer();
                      setShowSleepMenu(false);
                    }}
                    className="text-xs font-medium"
                    style={{ color: 'var(--accent)' }}
                  >
                    Turn Off
                  </button>
                )}
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[5, 15, 30, 45, 60].map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => {
                      setSleepTimerMinutes(min);
                      setShowSleepMenu(false);
                    }}
                    className="neu-btn py-2 rounded-xl text-xs font-mono-tabular font-medium"
                  >
                    {min}m
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={customSleepMin}
                  onChange={(e) => setCustomSleepMin(e.target.value)}
                  className="neu-inset rounded-xl px-3 py-2 text-xs font-mono-tabular w-24"
                  aria-label="Custom sleep timer minutes"
                />
                <button
                  type="button"
                  onClick={() => {
                    const n = parseInt(customSleepMin, 10);
                    if (n > 0) {
                      setSleepTimerMinutes(n);
                      setShowSleepMenu(false);
                    }
                  }}
                  className="neu-btn-accent px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap"
                >
                  Set Custom Minutes
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
      </div>

      {/* Up Next Play Queue Drawer */}
      {showQueue && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6"
          style={{ backgroundColor: 'var(--overlay-scrim)' }}
          onClick={() => setShowQueue(false)}
        >
          <div
            className="neu-card w-full sm:max-w-lg max-h-[80vh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 flex items-center justify-between border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <h3 className="text-base font-bold">Play Queue</h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {queueTracks.length} queued songs · reorder or jump anytime
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQueue(false)}
                className="neu-btn w-9 h-9 rounded-full flex items-center justify-center"
                aria-label="Close Queue"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto thin-scroll p-3 space-y-2">
              {queueTracks.map((track, idx) => {
                const isCurrent = track.id === activeTrack?.id;
                return (
                  <div
                    key={`${track.id}-${idx}`}
                    className={`rounded-2xl px-3 py-2.5 flex items-center gap-3 ${isCurrent ? 'neu-inset' : 'neu-card-sm'}`}
                  >
                    <button
                      type="button"
                      onClick={() => playTrack(track.id, queueIds)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <ArtworkImage src={track.artworkUrl} alt={track.title} className="w-10 h-10" circular />
                      <div className="min-w-0">
                        <p
                          className="text-sm font-medium truncate"
                          style={{ color: isCurrent ? 'var(--accent)' : 'var(--text-primary)' }}
                        >
                          {track.title}
                        </p>
                        <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                          {track.artist} · {formatTime(track.duration)}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveQueueItem(idx, idx - 1)}
                        disabled={idx === 0}
                        className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center disabled:opacity-35"
                        aria-label="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveQueueItem(idx, idx + 1)}
                        disabled={idx === queueTracks.length - 1}
                        className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center disabled:opacity-35"
                        aria-label="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromQueue(idx)}
                        className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center"
                        aria-label="Remove from queue"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
