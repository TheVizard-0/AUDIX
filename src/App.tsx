import React from 'react';
import {
  Film,
  Home,
  Moon,
  Music,
  Settings,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { MediaAppProvider, useMediaApp } from './context/MediaAppContext';
import { SonyraMonogram } from './components/SonyraMonogram';
import { SplashScreen } from './components/SplashScreen';
import { MiniPlayer } from './components/MiniPlayer';
import { NowPlayingModal } from './components/NowPlayingModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { HomeView } from './views/HomeView';
import { MusicLibraryView } from './views/MusicLibraryView';
import { VideosView } from './views/VideosView';
import { EqualizerView } from './views/EqualizerView';
import { SettingsView } from './views/SettingsView';
import type { ActiveTab } from './types/media';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'music', label: 'Music', icon: Music },
  { id: 'videos', label: 'Videos', icon: Film },
  { id: 'equalizer', label: 'Equalizer', icon: SlidersHorizontal },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const AppShell: React.FC = () => {
  const { activeTab, setActiveTab, isDark, setAppearanceMode, toastMessage, isHydrated } = useMediaApp();

  const toggleQuickAppearance = () => {
    setAppearanceMode(isDark ? 'light' : 'dark');
  };

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <SplashScreen ready={isHydrated} />

      {/* Desktop Left Navigation Rail */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen p-5 justify-between border-r"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="space-y-8">
          {/* Brand Mark */}
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="neu-btn w-10 h-10 rounded-full flex items-center justify-center shrink-0">
              <SonyraMonogram className="w-7 h-7" />
            </div>
            <span className="font-display text-lg font-extrabold tracking-[0.08em] whitespace-nowrap">
              SONYRA
            </span>
          </div>

          {/* 5 Primary Navigation Destinations */}
          <nav className="space-y-2" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full px-4 py-3 rounded-2xl flex items-center gap-3.5 text-sm font-semibold transition-all whitespace-nowrap ${
                    active ? 'neu-inset' : 'hover:opacity-85'
                  }`}
                  style={{ color: active ? 'var(--accent)' : 'var(--text-secondary)' }}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={toggleQuickAppearance}
          className="neu-btn w-full px-4 py-3 rounded-2xl flex items-center justify-between text-xs font-semibold"
          aria-label="Toggle Light or Dark Mode"
        >
          <span>{isDark ? 'Dark Appearance' : 'Light Appearance'}</span>
          {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>
      </aside>

      {/* Main Content + Persistent Mini-Player Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Compact Mobile Top Bar */}
        <header
          className="lg:hidden sticky top-0 z-30 px-4 h-14 flex items-center justify-between border-b backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 88%, transparent)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <SonyraMonogram className="w-7 h-7 shrink-0" />
            <span className="font-display text-base font-extrabold tracking-[0.08em] whitespace-nowrap">
              SONYRA
            </span>
          </div>
          <button
            type="button"
            onClick={toggleQuickAppearance}
            className="neu-btn w-10 h-10 rounded-full flex items-center justify-center"
            aria-label="Toggle Light or Dark Mode"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        {/* Active View Scroll Surface */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-44 lg:pb-32">
          {activeTab === 'home' && <HomeView />}
          {activeTab === 'music' && <MusicLibraryView />}
          {activeTab === 'videos' && <VideosView />}
          {activeTab === 'equalizer' && <EqualizerView />}
          {activeTab === 'settings' && <SettingsView />}
        </main>

        {/* Floating Neumorphic Mini-Player */}
        <div className="fixed left-0 right-0 lg:left-64 bottom-[74px] lg:bottom-5 z-30 px-3 sm:px-6 pointer-events-none">
          <div className="max-w-3xl mx-auto pointer-events-auto">
            <MiniPlayer />
          </div>
        </div>

        {/* Mobile Fixed Bottom 5-Tab Bar */}
        <nav
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe border-t backdrop-blur-md grid grid-cols-5 items-center"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
            borderColor: 'var(--border-subtle)',
          }}
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="flex flex-col items-center justify-center gap-1 h-full min-h-[44px]"
                style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Full-Screen Overlays */}
      <NowPlayingModal />
      <VideoPlayerModal />

      {/* Non-Intrusive Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 max-w-sm pointer-events-none">
          <div
            className="neu-card rounded-2xl px-4 py-3 text-xs font-semibold shadow-xl"
            style={{ color: 'var(--text-primary)' }}
            role="status"
          >
            {toastMessage}
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <MediaAppProvider>
      <AppShell />
    </MediaAppProvider>
  );
}
