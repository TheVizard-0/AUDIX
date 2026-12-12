import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Folder,
  FolderPlus,
  Heart,
  ListPlus,
  Pencil,
  Play,
  Plus,
  Search,
  Shuffle,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMediaApp } from '../context/MediaAppContext';
import { formatTime } from '../services/metadataParser';
import { ArtworkImage } from '../components/ArtworkImage';
import type { AudioTrack } from '../types/media';

type MusicSection = 'songs' | 'albums' | 'artists' | 'folders' | 'playlists' | 'favourites';
type SortMode = 'title' | 'artist' | 'recent' | 'duration';

export const MusicLibraryView: React.FC = () => {
  const {
    tracks,
    playlists,
    favoriteIds,
    activeTrack,
    isImporting,
    playTrack,
    playQueue,
    toggleFavorite,
    addToQueue,
    playNextInQueue,
    importAudioFiles,
    removeTrack,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addItemToPlaylist,
    removeItemFromPlaylist,
    reorderPlaylistItem,
  } = useMediaApp();

  const [section, setSection] = useState<MusicSection>('songs');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortMode>('recent');
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [renamingPlaylistId, setRenamingPlaylistId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [playlistModalTrack, setPlaylistModalTrack] = useState<AudioTrack | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const musicPlaylists = useMemo(
    () => playlists.filter((p) => p.mediaType === 'music'),
    [playlists]
  );

  const filteredSongs = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = tracks.filter((t) => {
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.folder.toLowerCase().includes(q)
      );
    });
    if (section === 'favourites') {
      list = list.filter((t) => favoriteIds.includes(t.id));
    }
    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'artist') return a.artist.localeCompare(b.artist);
      if (sortBy === 'duration') return b.duration - a.duration;
      return b.dateAdded - a.dateAdded;
    });
  }, [tracks, search, section, favoriteIds, sortBy]);

  const groupedCollections = useMemo(() => {
    const map = new Map<string, AudioTrack[]>();
    for (const track of filteredSongs) {
      const key =
        section === 'albums'
          ? track.album
          : section === 'artists'
          ? track.artist
          : track.folder;
      const arr = map.get(key) ?? [];
      arr.push(track);
      map.set(key, arr);
    }
    return Array.from(map.entries()).map(([name, items]) => ({
      name,
      items,
      artwork: items.find((i) => i.artworkUrl)?.artworkUrl,
      subtitle:
        section === 'albums'
          ? items[0]?.artist ?? ''
          : `${items.length} ${items.length === 1 ? 'song' : 'songs'}`,
    }));
  }, [filteredSongs, section]);

  const activePlaylist = musicPlaylists.find((p) => p.id === selectedPlaylistId) ?? null;

  const renderTrackRow = (track: AudioTrack, queueSource: string[]) => {
    const isCurrent = activeTrack?.id === track.id;
    const isFav = favoriteIds.includes(track.id);
    return (
      <div
        key={track.id}
        className={`rounded-2xl px-3.5 py-3 flex items-center gap-3.5 transition-all ${
          isCurrent ? 'neu-inset' : 'neu-card-sm'
        }`}
      >
        <button
          type="button"
          onClick={() => playTrack(track.id, queueSource)}
          className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
        >
          <ArtworkImage src={track.artworkUrl} alt={track.title} className="w-12 h-12" circular />
          <div className="min-w-0 flex-1">
            <p
              className="text-sm font-semibold truncate"
              style={{ color: isCurrent ? 'var(--accent)' : 'var(--text-primary)' }}
            >
              {track.title}
            </p>
            <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {track.artist} · {track.album}
            </p>
            <p className="text-xs font-mono-tabular mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {track.format} · {formatTime(track.duration)}
              {track.isMissing ? ' · File Missing' : ''}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => toggleFavorite(track.id)}
            className="neu-btn w-9 h-9 rounded-full flex items-center justify-center"
            aria-label={isFav ? 'Unfavourite' : 'Favourite'}
          >
            <Heart
              className="w-4 h-4"
              style={{
                color: isFav ? 'var(--accent)' : 'var(--text-secondary)',
                fill: isFav ? 'var(--accent)' : 'none',
              }}
            />
          </button>
          <button
            type="button"
            onClick={() => playNextInQueue(track.id)}
            className="hidden sm:flex neu-btn px-2.5 h-9 rounded-xl items-center text-xs font-medium whitespace-nowrap"
            title="Play Next"
          >
            Next
          </button>
          <button
            type="button"
            onClick={() => addToQueue(track.id)}
            className="neu-btn w-9 h-9 rounded-full flex items-center justify-center"
            title="Add to Queue"
            aria-label="Add to Queue"
          >
            <ListPlus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setPlaylistModalTrack(track)}
            className="neu-btn w-9 h-9 rounded-full flex items-center justify-center"
            title="Add to Playlist"
            aria-label="Add to Playlist"
          >
            <Plus className="w-4 h-4" />
          </button>
          {!track.isBuiltIn && (
            <button
              type="button"
              onClick={() => removeTrack(track.id)}
              className="neu-btn w-9 h-9 rounded-full flex items-center justify-center"
              title="Remove local file"
              aria-label="Remove local file"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-6">
      <input
        ref={fileInputRef}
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
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files) importAudioFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Header & Local Importers */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Music Library</h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            {tracks.length} local tracks · MP3, FLAC, WAV, AAC, M4A, OGG supported offline
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
            className="neu-btn-accent px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            {isImporting ? 'Scanning...' : 'Import Songs'}
          </button>
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            disabled={isImporting}
            className="neu-btn px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            Scan Folder
          </button>
        </div>
      </div>

      {/* Search & Sort Row */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="neu-inset rounded-2xl px-4 py-2.5 flex items-center gap-3 flex-1">
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search songs, albums, artists, or folders..."
            className="bg-transparent w-full text-sm focus:outline-none"
            aria-label="Search music library"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} aria-label="Clear search">
              <X className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </button>
          )}
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortMode)}
          className="neu-btn rounded-2xl px-4 py-2.5 text-xs font-medium focus:outline-none"
          aria-label="Sort songs"
        >
          <option value="recent">Recently Added</option>
          <option value="title">Title (A–Z)</option>
          <option value="artist">Artist (A–Z)</option>
          <option value="duration">Duration</option>
        </select>
      </div>

      {/* Section Segmented Navigation */}
      <div className="neu-inset p-1.5 rounded-2xl flex items-center gap-1 overflow-x-auto thin-scroll">
        {(
          [
            ['songs', 'Songs'],
            ['albums', 'Albums'],
            ['artists', 'Artists'],
            ['folders', 'Folders'],
            ['playlists', 'Playlists'],
            ['favourites', 'Favourites'],
          ] as Array<[MusicSection, string]>
        ).map(([key, label]) => {
          const active = section === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSection(key);
                setSelectedGroup(null);
                setSelectedPlaylistId(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                active ? 'neu-card-sm' : ''
              }`}
              style={{ color: active ? 'var(--accent)' : 'var(--text-secondary)' }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Songs & Favourites List */}
      {(section === 'songs' || section === 'favourites') && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Showing {filteredSongs.length} {filteredSongs.length === 1 ? 'song' : 'songs'}
            </p>
            {filteredSongs.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => playQueue(filteredSongs.map((t) => t.id), 0, false)}
                  className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Play All
                </button>
                <button
                  type="button"
                  onClick={() => playQueue(filteredSongs.map((t) => t.id), 0, true)}
                  className="neu-btn px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Shuffle
                </button>
              </div>
            )}
          </div>

          {filteredSongs.length === 0 ? (
            <div className="neu-card rounded-3xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold">No matching songs found</p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {section === 'favourites'
                  ? 'Tap the heart button on any song to build your offline favourites.'
                  : 'Try another search query or import local audio files from your device.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredSongs.map((track) =>
                renderTrackRow(
                  track,
                  filteredSongs.map((t) => t.id)
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Albums / Artists / Folders Grouped Browser */}
      {(section === 'albums' || section === 'artists' || section === 'folders') && (
        <div className="space-y-4">
          {selectedGroup ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedGroup(null)}
                  className="neu-btn px-3.5 py-2 rounded-xl text-xs font-medium"
                >
                  ← Back to {section}
                </button>
                <h2 className="text-base font-bold truncate">{selectedGroup}</h2>
                <button
                  type="button"
                  onClick={() => {
                    const group = groupedCollections.find((g) => g.name === selectedGroup);
                    if (group) playQueue(group.items.map((t) => t.id), 0);
                  }}
                  className="neu-btn-accent px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
                >
                  Play All
                </button>
              </div>
              <div className="space-y-2.5">
                {(groupedCollections.find((g) => g.name === selectedGroup)?.items ?? []).map((t, _, arr) =>
                  renderTrackRow(
                    t,
                    arr.map((x) => x.id)
                  )
                )}
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {groupedCollections.map((group) => (
                <button
                  key={group.name}
                  type="button"
                  onClick={() => setSelectedGroup(group.name)}
                  className="neu-card rounded-2xl p-4 flex items-center gap-4 text-left hover:opacity-95"
                >
                  {section === 'folders' ? (
                    <div className="neu-inset w-14 h-14 rounded-2xl flex items-center justify-center shrink-0">
                      <Folder className="w-6 h-6" style={{ color: 'var(--accent)' }} />
                    </div>
                  ) : (
                    <ArtworkImage
                      src={group.artwork}
                      alt={group.name}
                      className="w-14 h-14"
                      circular={section === 'artists'}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold truncate">{group.name}</p>
                    <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      {group.subtitle}
                    </p>
                    <p className="text-xs font-mono-tabular mt-1" style={{ color: 'var(--text-muted)' }}>
                      {group.items.length} {group.items.length === 1 ? 'track' : 'tracks'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Unlimited Local Playlists */}
      {section === 'playlists' && (
        <div className="space-y-5">
          {activePlaylist ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedPlaylistId(null)}
                  className="neu-btn px-3.5 py-2 rounded-xl text-xs font-medium"
                >
                  ← All Playlists
                </button>
                <h2 className="text-lg font-bold">{activePlaylist.name}</h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => playQueue(activePlaylist.itemIds, 0)}
                    disabled={activePlaylist.itemIds.length === 0}
                    className="neu-btn-accent px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-40"
                  >
                    Play Playlist
                  </button>
                </div>
              </div>

              {activePlaylist.itemIds.length === 0 ? (
                <div className="neu-card rounded-2xl p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No tracks in this playlist yet. Use the + icon on any song to add it here.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activePlaylist.itemIds.map((id, idx) => {
                    const track = tracks.find((t) => t.id === id);
                    if (!track) return null;
                    return (
                      <div key={`${id}-${idx}`} className="neu-card-sm rounded-2xl px-3.5 py-2.5 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => playTrack(track.id, activePlaylist.itemIds)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <ArtworkImage src={track.artworkUrl} alt={track.title} className="w-11 h-11" circular />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{track.title}</p>
                            <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                              {track.artist} · {formatTime(track.duration)}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => reorderPlaylistItem(activePlaylist.id, idx, idx - 1)}
                            disabled={idx === 0}
                            className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center disabled:opacity-35"
                            aria-label="Move track up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => reorderPlaylistItem(activePlaylist.id, idx, idx + 1)}
                            disabled={idx === activePlaylist.itemIds.length - 1}
                            className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center disabled:opacity-35"
                            aria-label="Move track down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItemFromPlaylist(activePlaylist.id, id)}
                            className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center"
                            aria-label="Remove from playlist"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newPlaylistName.trim()) return;
                  createPlaylist(newPlaylistName, 'music');
                  setNewPlaylistName('');
                }}
                className="neu-card rounded-2xl p-4 flex flex-col sm:flex-row gap-3"
              >
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="Create a new offline music playlist..."
                  className="neu-inset rounded-xl px-4 py-2.5 text-sm flex-1 focus:outline-none"
                />
                <button
                  type="submit"
                  className="neu-btn-accent px-5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap"
                >
                  Create Playlist
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {musicPlaylists.map((pl) => (
                  <div key={pl.id} className="neu-card rounded-2xl p-4 flex flex-col justify-between gap-4">
                    {renamingPlaylistId === pl.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          className="neu-inset rounded-lg px-2.5 py-1.5 text-sm flex-1"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            renamePlaylist(pl.id, renameText);
                            setRenamingPlaylistId(null);
                          }}
                          className="neu-btn-accent px-3 py-1.5 rounded-lg text-xs font-semibold"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedPlaylistId(pl.id)}
                        className="text-left"
                      >
                        <p className="text-base font-bold truncate">{pl.name}</p>
                        <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                          {pl.itemIds.length} {pl.itemIds.length === 1 ? 'song' : 'songs'}
                        </p>
                      </button>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => playQueue(pl.itemIds, 0)}
                        disabled={pl.itemIds.length === 0}
                        className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Play
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingPlaylistId(pl.id);
                            setRenameText(pl.name);
                          }}
                          className="neu-btn w-9 h-9 rounded-xl flex items-center justify-center"
                          aria-label="Rename playlist"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePlaylist(pl.id)}
                          className="neu-btn w-9 h-9 rounded-xl flex items-center justify-center"
                          aria-label="Delete playlist"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Add to Playlist Modal */}
      {playlistModalTrack && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'var(--overlay-scrim)' }}
          onClick={() => setPlaylistModalTrack(null)}
        >
          <div
            className="neu-card w-full max-w-md rounded-3xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-base font-bold">Add to Playlist</h3>
                <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {playlistModalTrack.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlaylistModalTrack(null)}
                className="neu-btn w-9 h-9 rounded-full flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto thin-scroll">
              {musicPlaylists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    addItemToPlaylist(pl.id, playlistModalTrack.id);
                    setPlaylistModalTrack(null);
                  }}
                  className="neu-btn w-full rounded-xl px-4 py-3 text-left flex items-center justify-between"
                >
                  <span className="text-sm font-medium truncate">{pl.name}</span>
                  <span className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                    {pl.itemIds.length} tracks
                  </span>
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newPlaylistName.trim()) return;
                createPlaylist(newPlaylistName, 'music', [playlistModalTrack.id]);
                setNewPlaylistName('');
                setPlaylistModalTrack(null);
              }}
              className="flex items-center gap-2 pt-1"
            >
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Or new playlist name..."
                className="neu-inset rounded-xl px-3.5 py-2 text-xs flex-1"
              />
              <button type="submit" className="neu-btn-accent px-4 py-2 rounded-xl text-xs font-semibold">
                Create & Add
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
