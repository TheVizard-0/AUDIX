import React from 'react';
import { Pause, Play, SkipBack, SkipForward, SlidersHorizontal } from 'lucide-react';
import { useMediaApp } from '../context/MediaAppContext';
import { formatTime } from '../services/metadataParser';
import { ArtworkImage } from './ArtworkImage';

export const MiniPlayer: React.FC = () => {
  const {
    activeMediaType,
    activeTrack,
    activeVideoAudioItem,
    isPlaying,
    currentTime,
    duration,
    togglePlayPause,
    playNext,
    playPrevious,
    setNowPlayingOpen,
    setActiveTab,
    openVideoPlayer,
    preferences,
  } = useMediaApp();

  const hasItem = Boolean(activeTrack || activeVideoAudioItem);
  if (!hasItem) return null;

  const title = activeTrack?.title ?? activeVideoAudioItem?.title ?? 'My Music';
  const subtitle = activeTrack
    ? `${activeTrack.artist} · ${activeTrack.album}`
    : `Video Audio-Only · ${activeVideoAudioItem?.folder ?? ''}`;
  const art = activeTrack?.artworkUrl ?? activeVideoAudioItem?.thumbnailUrl;
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className="neu-card rounded-2xl overflow-hidden transition-transform"
      role="region"
      aria-label="Mini player"
    >
      {/* Hairline progress indicator */}
      <div className="h-[3px] w-full" style={{ backgroundColor: 'var(--slider-track)' }}>
        <div
          className="h-full transition-[width] duration-200 ease-out"
          style={{
            width: `${progressPct}%`,
            backgroundColor: 'var(--accent)',
          }}
        />
      </div>

      <div className="px-3.5 py-2.5 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (activeMediaType === 'video-audio' && activeVideoAudioItem) {
              openVideoPlayer(activeVideoAudioItem.id);
            } else {
              setNowPlayingOpen(true);
            }
          }}
          className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl focus-visible:outline-none"
          aria-label="Expand Now Playing"
        >
          <div className="p-0.5 rounded-full neu-card-sm shrink-0">
            <ArtworkImage
              src={art}
              alt={title}
              variant={activeMediaType === 'video-audio' ? 'video' : 'music'}
              className="w-11 h-11"
              circular
              spinning={isPlaying && preferences.rotateAlbumArt}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              {title}
            </p>
            <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {subtitle}
            </p>
          </div>
        </button>

        <div className="hidden sm:flex items-center gap-2 text-xs font-mono-tabular pr-1" style={{ color: 'var(--text-muted)' }}>
          <span>{formatTime(currentTime)}</span>
          <span>/</span>
          <span>{formatTime(duration)}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('equalizer')}
            className="hidden md:flex neu-btn w-9 h-9 rounded-full items-center justify-center"
            aria-label="Open Equalizer"
            title="Equalizer"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={playPrevious}
            className="neu-btn w-10 h-10 rounded-full flex items-center justify-center"
            aria-label="Previous track"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={togglePlayPause}
            className="neu-btn-accent w-11 h-11 rounded-full flex items-center justify-center"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 translate-x-0.5" />}
          </button>
          <button
            type="button"
            onClick={playNext}
            className="neu-btn w-10 h-10 rounded-full flex items-center justify-center"
            aria-label="Next track"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
