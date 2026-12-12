import React, { useRef } from 'react';
import {
  Film,
  FolderPlus,
  Heart,
  ListMusic,
  Music2,
  Play,
  Shuffle,
  SlidersHorizontal,
} from 'lucide-react';
import { useMediaApp } from '../context/MediaAppContext';
import { formatTime } from '../services/metadataParser';
import { ArtworkImage } from '../components/ArtworkImage';

export const HomeView: React.FC = () => {
  const {
    tracks,
    videos,
    playlists,
    favoriteIds,
    history,
    activeTrack,
    isPlaying,
    eqState,
    allPresets,
    playTrack,
    playQueue,
    openVideoPlayer,
    setActiveTab,
    setNowPlayingOpen,
    toggleEqEnabled,
    applyPreset,
    importAudioFiles,
    importVideoFiles,
  } = useMediaApp();

  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const recentMusicTracks = history
    .filter((h) => h.mediaType === 'music')
    .map((h) => tracks.find((t) => t.id === h.mediaId))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const displayRecentMusic =
    recentMusicTracks.length > 0 ? recentMusicTracks.slice(0, 6) : tracks.slice(0, 6);

  const recentlyAdded = [...tracks].sort((a, b) => b.dateAdded - a.dateAdded).slice(0, 4);

  const quickPresets = eqState.quickAccessIds
    .map((id) => allPresets.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, 6);

  const spotlightTrack = activeTrack ?? tracks[0];

  return (
    <div className="space-y-8 pb-6">
      {/* Hidden Offline Importers */}
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.flac,.wav,.aac,.m4a,.ogg,.opus"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) importAudioFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mov,.m4v,.mkv"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) importVideoFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Hero Spotlight & Offline Quick Actions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 neu-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            <div className="neu-disc-bezel rounded-full p-2.5 self-start sm:self-center shrink-0">
              <ArtworkImage
                src={spotlightTrack?.artworkUrl}
                alt={spotlightTrack?.title ?? 'My Music'}
                className="w-24 h-24 sm:w-28 sm:h-28"
                circular
                spinning={isPlaying && spotlightTrack?.id === activeTrack?.id}
              />
            </div>
            <div className="min-w-0 space-y-2">
              <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Offline Studio Library · {tracks.length} songs · {videos.length} videos
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight">
                {spotlightTrack ? spotlightTrack.title : 'Your Offline Sound Sanctuary'}
              </h1>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {spotlightTrack
                  ? `${spotlightTrack.artist} · ${spotlightTrack.album} · ${spotlightTrack.format}`
                  : 'Import local music and videos to listen completely offline.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (spotlightTrack) {
                  playTrack(spotlightTrack.id, tracks.map((t) => t.id));
                  setNowPlayingOpen(true);
                }
              }}
              className="neu-btn-accent px-5 py-3 rounded-2xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Play Now
            </button>
            <button
              type="button"
              onClick={() => playQueue(tracks.map((t) => t.id), 0, true)}
              className="neu-btn px-4 py-3 rounded-2xl text-sm font-medium flex items-center gap-2 whitespace-nowrap"
            >
              <Shuffle className="w-4 h-4" />
              Shuffle Library
            </button>
            <button
              type="button"
              onClick={() => audioInputRef.current?.click()}
              className="neu-btn px-4 py-3 rounded-2xl text-sm font-medium flex items-center gap-2 whitespace-nowrap"
            >
              <FolderPlus className="w-4 h-4" />
              Import Audio
            </button>
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="neu-btn px-4 py-3 rounded-2xl text-sm font-medium flex items-center gap-2 whitespace-nowrap"
            >
              <Film className="w-4 h-4" />
              Import Video
            </button>
          </div>
        </div>

        {/* Live Equalizer Quick Card */}
        <div className="lg:col-span-5 neu-card rounded-3xl p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">Sound Shaping</h2>
              <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                {eqState.bandCount}-band real-time DSP · Preamp {eqState.preampDb >= 0 ? '+' : ''}
                {eqState.preampDb.toFixed(1)} dB
              </p>
            </div>
            <button
              type="button"
              onClick={toggleEqEnabled}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
                eqState.enabled ? 'neu-btn-accent' : 'neu-btn'
              }`}
            >
              {eqState.enabled ? 'EQ Active' : 'EQ Bypass'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {quickPresets.map((preset) => {
              const selected = eqState.activePresetId === preset.id && eqState.enabled;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`px-3 py-2.5 rounded-xl text-xs font-medium truncate transition-all ${
                    selected ? 'neu-inset font-semibold' : 'neu-btn'
                  }`}
                  style={{ color: selected ? 'var(--accent)' : 'var(--text-primary)' }}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('equalizer')}
            className="neu-btn w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
          >
            <SlidersHorizontal className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            Open Full 10 / 15 / 31-Band Equalizer Studio
          </button>
        </div>
      </section>

      {/* Continue Watching Local Videos */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">Local Videos</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Resume offline playback with gestures, subtitles, and audio-only handoff
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('videos')}
            className="text-xs font-semibold whitespace-nowrap"
            style={{ color: 'var(--accent)' }}
          >
            View All Videos
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {videos.slice(0, 3).map((video) => {
            const pct = video.duration > 0 ? Math.min(100, (video.lastPosition / video.duration) * 100) : 0;
            return (
              <button
                key={video.id}
                type="button"
                onClick={() => openVideoPlayer(video.id)}
                className="neu-card rounded-2xl overflow-hidden text-left group transition-transform active:scale-[0.99]"
              >
                <div className="relative aspect-video w-full overflow-hidden">
                  <ArtworkImage
                    src={video.thumbnailUrl}
                    alt={video.title}
                    variant="video"
                    className="w-full h-full rounded-none"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex items-end justify-between p-3.5">
                    <span className="text-xs font-mono-tabular text-white/90">
                      {video.width}×{video.height} · {formatTime(video.duration)}
                    </span>
                    <span className="w-9 h-9 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                      <Play className="w-4 h-4 fill-current translate-x-0.5" />
                    </span>
                  </div>
                  {pct > 1 && (
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/25">
                      <div className="h-full" style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }} />
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <p className="text-sm font-semibold truncate">{video.title}</p>
                  <p className="text-xs mt-1 truncate" style={{ color: 'var(--text-muted)' }}>
                    {video.folder}
                    {video.lastPosition > 1 ? ` · Resume at ${formatTime(video.lastPosition)}` : ''}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recently Played Music */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">
              {recentMusicTracks.length > 0 ? 'Recently Played Music' : 'Studio Reference Tracks'}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Tap any track to launch lossless local playback
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('music')}
            className="text-xs font-semibold whitespace-nowrap"
            style={{ color: 'var(--accent)' }}
          >
            Open Music Library
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayRecentMusic.map((track) => {
            const isCurrent = track.id === activeTrack?.id;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => playTrack(track.id, tracks.map((t) => t.id))}
                className={`rounded-2xl p-3.5 flex items-center gap-3.5 text-left transition-all ${
                  isCurrent ? 'neu-inset' : 'neu-card-sm hover:opacity-95'
                }`}
              >
                <ArtworkImage src={track.artworkUrl} alt={track.title} className="w-14 h-14" circular />
                <div className="min-w-0 flex-1">
                  <p
                    className="text-sm font-semibold truncate"
                    style={{ color: isCurrent ? 'var(--accent)' : 'var(--text-primary)' }}
                  >
                    {track.title}
                  </p>
                  <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {track.artist}
                  </p>
                  <p className="text-xs font-mono-tabular mt-1" style={{ color: 'var(--text-muted)' }}>
                    {track.format} · {formatTime(track.duration)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Collections & Recently Added */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="neu-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Playlists & Favourites</h2>
            <button
              type="button"
              onClick={() => setActiveTab('music')}
              className="text-xs font-semibold"
              style={{ color: 'var(--accent)' }}
            >
              Manage
            </button>
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                if (favoriteIds.length > 0) playQueue(favoriteIds, 0);
                else setActiveTab('music');
              }}
              className="neu-btn w-full rounded-2xl px-4 py-3 flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-3">
                <Heart className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <div>
                  <p className="text-sm font-semibold">Favourite Songs</p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {favoriteIds.length} saved tracks
                  </p>
                </div>
              </div>
              <Play className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
            </button>

            {playlists.slice(0, 3).map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  if (pl.mediaType === 'music' && pl.itemIds.length > 0) {
                    playQueue(pl.itemIds, 0);
                  } else if (pl.mediaType === 'video' && pl.itemIds.length > 0) {
                    openVideoPlayer(pl.itemIds[0]);
                  }
                }}
                className="neu-btn w-full rounded-2xl px-4 py-3 flex items-center justify-between text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {pl.mediaType === 'video' ? (
                    <Film className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  ) : (
                    <ListMusic className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{pl.name}</p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {pl.mediaType === 'video' ? 'Video Playlist' : 'Music Playlist'} · {pl.itemIds.length} items
                    </p>
                  </div>
                </div>
                <Play className="w-4 h-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />
              </button>
            ))}
          </div>
        </div>

        <div className="neu-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Recently Added</h2>
            <Music2 className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {recentlyAdded.map((track) => (
              <button
                key={track.id}
                type="button"
                onClick={() => playTrack(track.id, tracks.map((t) => t.id))}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:opacity-85"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ArtworkImage src={track.artworkUrl} alt={track.title} className="w-10 h-10" circular />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{track.title}</p>
                    <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                      {track.artist} · {track.folder}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono-tabular shrink-0" style={{ color: 'var(--text-muted)' }}>
                  {formatTime(track.duration)}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
