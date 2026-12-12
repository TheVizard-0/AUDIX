import React, { useMemo, useRef, useState } from 'react';
import {
  Clock,
  Folder,
  FolderPlus,
  Headphones,
  ListPlus,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMediaApp } from '../context/MediaAppContext';
import { formatTime } from '../services/metadataParser';
import { ArtworkImage } from '../components/ArtworkImage';
import type { VideoItem } from '../types/media';

type VideoSection = 'all' | 'folders' | 'playlists' | 'history';

export const VideosView: React.FC = () => {
  const {
    videos,
    playlists,
    history,
    isImporting,
    openVideoPlayer,
    startVideoAudioOnly,
    importVideoFiles,
    removeVideo,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addItemToPlaylist,
    removeItemFromPlaylist,
    setVideoQueueIds,
    clearHistory,
    showToast,
  } = useMediaApp();

  const [section, setSection] = useState<VideoSection>('all');
  const [search, setSearch] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [playlistModalVideo, setPlaylistModalVideo] = useState<VideoItem | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const videoPlaylists = useMemo(
    () => playlists.filter((p) => p.mediaType === 'video'),
    [playlists]
  );

  const filteredVideos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return videos.filter(
      (v) => !q || v.title.toLowerCase().includes(q) || v.folder.toLowerCase().includes(q)
    );
  }, [videos, search]);

  const folderGroups = useMemo(() => {
    const map = new Map<string, VideoItem[]>();
    for (const v of filteredVideos) {
      const arr = map.get(v.folder) ?? [];
      arr.push(v);
      map.set(v.folder, arr);
    }
    return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
  }, [filteredVideos]);

  const videoHistory = useMemo(
    () =>
      history
        .filter((h) => h.mediaType === 'video')
        .map((h) => ({ entry: h, video: videos.find((v) => v.id === h.mediaId) }))
        .filter((x): x is { entry: typeof history[number]; video: VideoItem } => Boolean(x.video)),
    [history, videos]
  );

  const activePlaylist = videoPlaylists.find((p) => p.id === selectedPlaylistId) ?? null;

  const renderVideoCard = (video: VideoItem, queueList: string[]) => {
    const pct = video.duration > 0 ? Math.min(100, (video.lastPosition / video.duration) * 100) : 0;
    return (
      <div key={video.id} className="neu-card rounded-2xl overflow-hidden flex flex-col">
        <button
          type="button"
          onClick={() => {
            setVideoQueueIds(queueList);
            openVideoPlayer(video.id);
          }}
          className="relative aspect-video w-full overflow-hidden group text-left"
        >
          <ArtworkImage
            src={video.thumbnailUrl}
            alt={video.title}
            variant="video"
            className="w-full h-full rounded-none"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent flex items-end justify-between p-3.5">
            <span className="text-xs font-mono-tabular text-white/95">
              {video.width}×{video.height} · {formatTime(video.duration)}
            </span>
            <span className="w-10 h-10 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
              <Play className="w-4 h-4 fill-current translate-x-0.5" />
            </span>
          </div>
          {pct > 1 && (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/25">
              <div className="h-full" style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }} />
            </div>
          )}
        </button>

        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
          <div>
            <p className="text-sm font-bold line-clamp-1">{video.title}</p>
            <p className="text-xs mt-1 truncate" style={{ color: 'var(--text-muted)' }}>
              {video.folder} · {video.format}
              {video.lastPosition > 1 ? ` · Resume ${formatTime(video.lastPosition)}` : ''}
            </p>
          </div>

          <div className="flex items-center justify-between gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => startVideoAudioOnly(video.id, video.lastPosition)}
              className="neu-btn px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              title="Play Audio Only in background"
            >
              <Headphones className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              Audio Only
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setVideoQueueIds((prev) => (prev.includes(video.id) ? prev : [...prev, video.id]));
                  showToast('Added to Video Queue.');
                }}
                className="neu-btn w-9 h-9 rounded-xl flex items-center justify-center"
                title="Add to Video Queue"
                aria-label="Add to Video Queue"
              >
                <ListPlus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPlaylistModalVideo(video)}
                className="neu-btn w-9 h-9 rounded-xl flex items-center justify-center"
                title="Add to Video Playlist"
                aria-label="Add to Video Playlist"
              >
                <Plus className="w-4 h-4" />
              </button>
              {!video.isBuiltIn && (
                <button
                  type="button"
                  onClick={() => removeVideo(video.id)}
                  className="neu-btn w-9 h-9 rounded-xl flex items-center justify-center"
                  title="Remove local video"
                  aria-label="Remove local video"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-8">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mov,.m4v,.mkv"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) importVideoFiles(e.target.files);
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
          if (e.target.files) importVideoFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Local Videos</h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            {videos.length} offline videos · Hardware-decoded up to 4K with gestures, subtitles & PiP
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
            {isImporting ? 'Indexing...' : 'Import Videos'}
          </button>
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            disabled={isImporting}
            className="neu-btn px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            Scan Video Folder
          </button>
        </div>
      </div>

      {/* Search & Section Tabs */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="neu-inset rounded-2xl px-4 py-2.5 flex items-center gap-3 flex-1">
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search local videos or folders..."
            className="bg-transparent w-full text-sm focus:outline-none"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} aria-label="Clear search">
              <X className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </button>
          )}
        </div>

        <div className="neu-inset p-1.5 rounded-2xl flex items-center gap-1 overflow-x-auto thin-scroll">
          {(
            [
              ['all', 'All Videos'],
              ['folders', 'Folders'],
              ['playlists', 'Playlists'],
              ['history', 'History'],
            ] as Array<[VideoSection, string]>
          ).map(([key, label]) => {
            const active = section === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSection(key);
                  setSelectedFolder(null);
                  setSelectedPlaylistId(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
                  active ? 'neu-card-sm' : ''
                }`}
                style={{ color: active ? 'var(--accent)' : 'var(--text-secondary)' }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* All Videos Grid */}
      {section === 'all' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredVideos.map((v) =>
            renderVideoCard(
              v,
              filteredVideos.map((x) => x.id)
            )
          )}
        </div>
      )}

      {/* Video Folders */}
      {section === 'folders' && (
        <div className="space-y-4">
          {selectedFolder ? (
            <>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedFolder(null)}
                  className="neu-btn px-3.5 py-2 rounded-xl text-xs font-medium"
                >
                  ← All Video Folders
                </button>
                <h2 className="text-base font-bold">{selectedFolder}</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {(folderGroups.find((f) => f.name === selectedFolder)?.items ?? []).map((v, _, arr) =>
                  renderVideoCard(
                    v,
                    arr.map((x) => x.id)
                  )
                )}
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {folderGroups.map((folder) => (
                <button
                  key={folder.name}
                  type="button"
                  onClick={() => setSelectedFolder(folder.name)}
                  className="neu-card rounded-2xl p-4 flex items-center gap-4 text-left"
                >
                  <div className="neu-inset w-14 h-14 rounded-2xl flex items-center justify-center shrink-0">
                    <Folder className="w-6 h-6" style={{ color: 'var(--accent)' }} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{folder.name}</p>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      {folder.items.length} {folder.items.length === 1 ? 'video' : 'videos'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Video Playlists */}
      {section === 'playlists' && (
        <div className="space-y-5">
          {activePlaylist ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedPlaylistId(null)}
                  className="neu-btn px-3.5 py-2 rounded-xl text-xs font-medium"
                >
                  ← All Video Playlists
                </button>
                <h2 className="text-lg font-bold">{activePlaylist.name}</h2>
                <button
                  type="button"
                  disabled={activePlaylist.itemIds.length === 0}
                  onClick={() => {
                    setVideoQueueIds(activePlaylist.itemIds);
                    openVideoPlayer(activePlaylist.itemIds[0]);
                  }}
                  className="neu-btn-accent px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-40"
                >
                  Play Queue
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {activePlaylist.itemIds.map((id) => {
                  const vid = videos.find((v) => v.id === id);
                  if (!vid) return null;
                  return (
                    <div key={id} className="space-y-2">
                      {renderVideoCard(vid, activePlaylist.itemIds)}
                      <button
                        type="button"
                        onClick={() => removeItemFromPlaylist(activePlaylist.id, id)}
                        className="text-xs font-medium px-2"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Remove from playlist
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newPlaylistName.trim()) return;
                  createPlaylist(newPlaylistName, 'video');
                  setNewPlaylistName('');
                }}
                className="neu-card rounded-2xl p-4 flex flex-col sm:flex-row gap-3"
              >
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="Create a new offline video playlist..."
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
                {videoPlaylists.map((pl) => (
                  <div key={pl.id} className="neu-card rounded-2xl p-4 flex flex-col justify-between gap-4">
                    {renamingId === pl.id ? (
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
                            setRenamingId(null);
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
                          {pl.itemIds.length} {pl.itemIds.length === 1 ? 'video' : 'videos'}
                        </p>
                      </button>
                    )}

                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        disabled={pl.itemIds.length === 0}
                        onClick={() => {
                          setVideoQueueIds(pl.itemIds);
                          openVideoPlayer(pl.itemIds[0]);
                        }}
                        className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Play
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(pl.id);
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

      {/* Video Watch History */}
      {section === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Recently played videos ({videoHistory.length})
            </p>
            {videoHistory.length > 0 && (
              <button
                type="button"
                onClick={() => clearHistory('video')}
                className="text-xs font-semibold"
                style={{ color: 'var(--accent)' }}
              >
                Clear Video History
              </button>
            )}
          </div>
          {videoHistory.length === 0 ? (
            <div className="neu-card rounded-3xl p-10 text-center space-y-2">
              <Clock className="w-6 h-6 mx-auto" style={{ color: 'var(--text-muted)' }} />
              <p className="text-sm font-semibold">No video history yet</p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Videos you watch are tracked locally so you can resume right where you left off.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {videoHistory.map(({ video }) =>
                renderVideoCard(
                  video,
                  videoHistory.map((h) => h.video.id)
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Add to Video Playlist Modal */}
      {playlistModalVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'var(--overlay-scrim)' }}
          onClick={() => setPlaylistModalVideo(null)}
        >
          <div
            className="neu-card w-full max-w-md rounded-3xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-base font-bold">Add to Video Playlist</h3>
                <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {playlistModalVideo.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlaylistModalVideo(null)}
                className="neu-btn w-9 h-9 rounded-full flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              {videoPlaylists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    addItemToPlaylist(pl.id, playlistModalVideo.id);
                    setPlaylistModalVideo(null);
                  }}
                  className="neu-btn w-full rounded-xl px-4 py-3 text-left flex items-center justify-between"
                >
                  <span className="text-sm font-medium truncate">{pl.name}</span>
                  <span className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                    {pl.itemIds.length} videos
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
