import React from 'react';
import { ChevronUp, Heart, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useMediaApp } from '../context/MediaAppContext';
import { ArtworkImage } from './ArtworkImage';

export const MiniPlayer: React.FC = () => {
  const {
    activeMediaType,
    activeTrack,
    activeVideoAudioItem,
    isPlaying,
    currentTime,
    duration,
    favoriteIds,
    togglePlayPause,
    playNext,
    playPrevious,
    toggleFavorite,
    setNowPlayingOpen,
    openVideoPlayer,
    preferences,
  } = useMediaApp();

  const hasItem = Boolean(activeTrack || activeVideoAudioItem);
  if (!hasItem) return null;

  const title = activeTrack?.title ?? activeVideoAudioItem?.title ?? 'SONYRA';
  const subtitle = activeTrack
    ? `${activeTrack.artist} · ${activeTrack.album}`
    : `Video Audio-Only · ${activeVideoAudioItem?.folder ?? ''}`;
  const art = activeTrack?.artworkUrl ?? activeVideoAudioItem?.thumbnailUrl;
  const isFav = activeTrack ? favoriteIds.includes(activeTrack.id) : false;
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const handleExpand = () => {
    if (activeMediaType === 'video-audio' && activeVideoAudioItem) {
      openVideoPlayer(activeVideoAudioItem.id);
    } else {
      setNowPlayingOpen(true);
    }
  };

  return (
    <div
      className="neu-card rounded-3xl overflow-hidden select-none"
      role="region"
      aria-label="Floating mini player"
    >
      {/* Thin Top Progress Hairline */}
      <div
        className="w-full h-[3px]"
        style={{ backgroundColor: 'var(--slider-track)' }}
        aria-hidden="true"
      >
        <div
          className="h-full transition-[width] duration-150 ease-out"
          style={{
            width: `${progressPct}%`,
            backgroundColor: 'var(--accent)',
          }}
        />
      </div>

      {/* Sculpted Neumorphic Controls Row */}
      <div className="px-3.5 sm:px-4 py-2.5 flex items-center gap-3">
        {/* Track Info + Artwork Trigger */}
        <button
          type="button"
          onClick={handleExpand}
          className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-2xl focus-visible:outline-none group"
          aria-label="Expand Now Playing"
        >
          <ArtworkImage
            src={art}
            alt={title}
            variant={activeMediaType === 'video-audio' ? 'video' : 'music'}
            className="w-11 h-11 shrink-0 transition-transform duration-200 group-hover:scale-105"
            circular
            spinning={isPlaying && preferences.rotateAlbumArt}
          />

          <div className="min-w-0 flex-1">
            <p
              className="text-sm font-bold truncate tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {title}
            </p>
            <p
              className="text-xs truncate mt-0.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              {subtitle}
            </p>
          </div>
        </button>

        {/* Raised Tactile Transport Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {activeTrack && (
            <button
              type="button"
              onClick={() => toggleFavorite(activeTrack.id)}
              className="hidden sm:flex neu-btn w-10 h-10 rounded-full items-center justify-center"
              aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
              title={isFav ? 'Favourited' : 'Add to favourites'}
            >
              <Heart
                className="w-4 h-4"
                style={{
                  color: isFav ? 'var(--accent)' : 'var(--text-secondary)',
                  fill: isFav ? 'var(--accent)' : 'none',
                }}
              />
            </button>
          )}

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
            {isPlaying ? (
              <Pause className="w-5 h-5" />
            ) : (
              <Play className="w-5 h-5 translate-x-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={playNext}
            className="neu-btn w-10 h-10 rounded-full flex items-center justify-center"
            aria-label="Next track"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleExpand}
            className="hidden sm:flex neu-btn w-10 h-10 rounded-full items-center justify-center"
            aria-label="Open full player"
            title="Expand player"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
