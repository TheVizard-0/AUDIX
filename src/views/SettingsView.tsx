import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  Loader2,
  Monitor,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMediaApp } from '../context/MediaAppContext';
import { THEME_REGISTRY } from '../themes/themeRegistry';
import { SonyraMonogram } from '../components/SonyraMonogram';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  checkForAndroidUpdate,
  downloadAndInstallAndroidUpdate,
  getAppVersionInfo,
  getBundledAppVersion,
  isAndroidWebView,
  subscribeAndroidUpdateProgress,
  type AndroidAppVersionInfo,
  type AndroidUpdateCheckResult,
  type AndroidUpdateInstallProgress,
} from '../platform/androidBridge';
import type { AppearanceMode, AspectRatioMode } from '../types/media';

export const SettingsView: React.FC = () => {
  const {
    preferences,
    isDark,
    tracks,
    videos,
    playlists,
    customPresets,
    setThemeId,
    setAppearanceMode,
    updatePreferences,
    rescanAndVerifyLibrary,
    clearHistory,
    exportPresetsJson,
    importPresetsJson,
    showToast,
  } = useMediaApp();

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const inAndroidWebView = isAndroidWebView();
  const [versionInfo, setVersionInfo] = useState<AndroidAppVersionInfo>({
    versionName: getBundledAppVersion(),
    versionCode: 1,
    applicationId: 'com.sonyra.player',
    platform: inAndroidWebView ? 'android' : 'web',
    updateRepoConfigured: false,
    updateRepo: '',
  });
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateCheckResult, setUpdateCheckResult] = useState<AndroidUpdateCheckResult | null>(null);
  const [isInstallingUpdate, setIsInstallingUpdate] = useState(false);
  const [installProgress, setInstallProgress] = useState<AndroidUpdateInstallProgress | null>(null);

  useEffect(() => {
    let active = true;
    // Reads installed local app metadata only — zero network requests.
    getAppVersionInfo().then((info) => {
      if (active) setVersionInfo(info);
    });
    const unsubscribe = subscribeAndroidUpdateProgress((progress) => {
      if (!active) return;
      setInstallProgress(progress);
      if (
        progress.stage === 'installer-launched' ||
        progress.stage === 'permission-required' ||
        progress.stage === 'error'
      ) {
        setIsInstallingUpdate(false);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleManualCheckForUpdate = async () => {
    if (isCheckingUpdate) return;
    setIsCheckingUpdate(true);
    setInstallProgress(null);
    try {
      const result = await checkForAndroidUpdate();
      setUpdateCheckResult(result);
    } catch (err) {
      setUpdateCheckResult({
        status: 'offline-or-error',
        currentVersion: versionInfo.versionName,
        message:
          err instanceof Error
            ? err.message
            : 'Unable to check for updates right now. Please verify your internet connection.',
      });
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const handleDownloadAndInstallUpdate = async () => {
    if (!updateCheckResult?.downloadUrl || !updateCheckResult.latestVersion || isInstallingUpdate) {
      return;
    }
    setIsInstallingUpdate(true);
    setInstallProgress({
      stage: 'starting',
      progressPercent: 0,
      message: 'Preparing update download…',
    });
    try {
      const finalStatus = await downloadAndInstallAndroidUpdate(
        updateCheckResult.downloadUrl,
        updateCheckResult.latestVersion,
        updateCheckResult.assetName
      );
      setInstallProgress(finalStatus);
      if (finalStatus.stage === 'installer-launched') {
        showToast('Android installer opened. Confirm installation to update SONYRA.');
      } else if (finalStatus.stage === 'permission-required') {
        showToast('Allow installing updates from SONYRA in Android settings, then tap Install again.');
      }
    } catch (err) {
      setInstallProgress({
        stage: 'error',
        progressPercent: 0,
        message:
          err instanceof Error ? err.message : 'Download failed. Your installed version was not changed.',
      });
    } finally {
      setIsInstallingUpdate(false);
    }
  };

  const handleExport = () => {
    const json = exportPresetsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sonyra-eq-backup-${new Date().toISOString().slice(0, 10)}.sonyra.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported local EQ preset backup (.sonyra.json).');
  };

  return (
    <div className="space-y-8 pb-8">
      <input
        ref={importInputRef}
        type="file"
        accept=".json,.sonyra.json,application/json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            const txt = await f.text();
            const res = importPresetsJson(txt);
            if (res.error) showToast(res.error);
          }
          e.target.value = '';
        }}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings & Personalization</h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            7 dual-variant themes · Local offline preferences · Zero cloud dependencies
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Appearance Mode (System / Light / Dark) */}
      <section className="neu-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold">Appearance Mode</h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              Switch manually or follow your device appearance automatically (currently {isDark ? 'Dark' : 'Light'}).
            </p>
          </div>
          <div className="neu-inset p-1.5 rounded-2xl flex items-center gap-1 self-start sm:self-auto">
            {(
              [
                ['system', 'System', Monitor],
                ['light', 'Light', Sun],
                ['dark', 'Dark', Moon],
              ] as Array<[AppearanceMode, string, typeof Monitor]>
            ).map(([mode, label, Icon]) => {
              const selected = preferences.appearanceMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAppearanceMode(mode)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                    selected ? 'neu-card-sm' : ''
                  }`}
                  style={{ color: selected ? 'var(--accent)' : 'var(--text-secondary)' }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 7 Premium Dual-Variant Themes Gallery */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Theme Studio ({THEME_REGISTRY.length} Complete Themes)</h3>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Each includes Light & Dark variants
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {THEME_REGISTRY.map((theme) => {
              const active = preferences.themeId === theme.id;
              const preview = isDark ? theme.dark : theme.light;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setThemeId(theme.id)}
                  className={`rounded-2xl p-4 text-left transition-all flex flex-col justify-between gap-4 ${
                    active ? 'neu-inset' : 'neu-card-sm hover:opacity-95'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p
                        className="text-sm font-bold truncate"
                        style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                      >
                        {theme.name}
                      </p>
                      <p className="text-xs mt-1 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                        {theme.tagline}
                      </p>
                    </div>
                    {active && (
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>

                  {/* Dual Light / Dark Swatch Bar */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-5 h-5 rounded-full border"
                        style={{ backgroundColor: theme.light.bgCanvas, borderColor: 'var(--border-subtle)' }}
                        title="Light Canvas"
                      />
                      <span
                        className="w-5 h-5 rounded-full border"
                        style={{ backgroundColor: theme.light.accent, borderColor: 'var(--border-subtle)' }}
                        title="Light Accent"
                      />
                      <span
                        className="w-5 h-5 rounded-full border"
                        style={{ backgroundColor: theme.dark.bgCanvas, borderColor: 'var(--border-subtle)' }}
                        title="Dark Canvas"
                      />
                      <span
                        className="w-5 h-5 rounded-full border"
                        style={{ backgroundColor: theme.dark.accent, borderColor: 'var(--border-subtle)' }}
                        title="Dark Accent"
                      />
                    </div>
                    <span
                      className="text-[11px] font-mono-tabular px-2 py-0.5 rounded-md"
                      style={{
                        backgroundColor: preview.bgSurface,
                        color: preview.textPrimary,
                        border: `1px solid ${preview.borderSubtle}`,
                      }}
                    >
                      {isDark ? 'Dark' : 'Light'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Audio & Video Preferences */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="neu-card rounded-3xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold">Music Playback Preferences</h2>

          {(
            [
              {
                key: 'gaplessPlayback',
                title: 'Gapless Playback',
                desc: 'Pre-stage upcoming tracks for seamless transitions between songs.',
              },
              {
                key: 'resumeOnRestart',
                title: 'Resume Playback After Restart',
                desc: 'Restore your last track, queue, and timestamp automatically when reopening SONYRA.',
              },
              {
                key: 'rotateAlbumArt',
                title: 'Circular Artwork Motion',
                desc: 'Subtle vinyl rotation inside Now Playing and Mini-Player (respects Reduced Motion).',
              },
              {
                key: 'autoDuckOnInterruption',
                title: 'Smooth Interruption Handling',
                desc: 'Gracefully pause or attenuate audio when switching to video or system focus changes.',
              },
            ] as const
          ).map((item) => {
            const val = preferences[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-2 border-b last:border-b-0"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {item.desc}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={val}
                  onClick={() => updatePreferences({ [item.key]: !val })}
                  className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                    val ? 'neu-btn-accent' : 'neu-inset'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      val ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        <div className="neu-card rounded-3xl p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-bold">Video Player Defaults</h2>

          <div className="space-y-2">
            <label className="text-sm font-semibold block" htmlFor="default-aspect">
              Default Aspect Ratio & Fit Mode
            </label>
            <select
              id="default-aspect"
              value={preferences.defaultVideoAspect}
              onChange={(e) => updatePreferences({ defaultVideoAspect: e.target.value as AspectRatioMode })}
              className="neu-btn rounded-xl px-4 py-2.5 text-xs font-medium w-full focus:outline-none"
            >
              <option value="fit">Fit (Preserve Original Ratio)</option>
              <option value="fill">Fill Screen</option>
              <option value="zoom">Zoom (1.25x Crop)</option>
              <option value="16:9">Force 16:9 Widescreen</option>
              <option value="4:3">Force 4:3 Classic</option>
              <option value="stretch">Stretch to Viewport</option>
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Subtitle Text Scale</span>
              <span className="font-mono-tabular" style={{ color: 'var(--accent)' }}>
                {Math.round(preferences.subtitleFontScale * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.85}
              max={1.4}
              step={0.05}
              value={preferences.subtitleFontScale}
              onChange={(e) => updatePreferences({ subtitleFontScale: Number(e.target.value) })}
              className="neu-range w-full"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Gesture Swipe Sensitivity</span>
              <span className="font-mono-tabular" style={{ color: 'var(--accent)' }}>
                {preferences.gestureSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.1}
              value={preferences.gestureSensitivity}
              onChange={(e) => updatePreferences({ gestureSensitivity: Number(e.target.value) })}
              className="neu-range w-full"
            />
          </div>
        </div>
      </section>

      {/* Local Storage, Backup & Offline Guarantee */}
      <section className="neu-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              Local Offline Storage & Privacy
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Zero accounts, zero cloud sync, zero ads, zero telemetry. Everything stays strictly on this device.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="neu-inset rounded-2xl p-3.5">
            <p className="text-xl font-bold font-mono-tabular">{tracks.length}</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Local Songs
            </p>
          </div>
          <div className="neu-inset rounded-2xl p-3.5">
            <p className="text-xl font-bold font-mono-tabular">{videos.length}</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Local Videos
            </p>
          </div>
          <div className="neu-inset rounded-2xl p-3.5">
            <p className="text-xl font-bold font-mono-tabular">{playlists.length}</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Playlists
            </p>
          </div>
          <div className="neu-inset rounded-2xl p-3.5">
            <p className="text-xl font-bold font-mono-tabular">{customPresets.length}</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Custom EQ Presets
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={rescanAndVerifyLibrary}
            className="neu-btn px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4" />
            Verify Local Files
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="neu-btn px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export EQ Presets (.sonyra.json)
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="neu-btn px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            Import EQ Presets
          </button>
          <button
            type="button"
            onClick={() => clearHistory()}
            className="neu-btn px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            Clear Playback History
          </button>
        </div>
      </section>

      {/* About SONYRA & Manual App Updates */}
      <section className="neu-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="neu-disc-bezel w-14 h-14 rounded-full flex items-center justify-center shrink-0">
              <SonyraMonogram className="w-10 h-10" />
            </div>
            <div>
              <p className="font-display text-lg font-extrabold tracking-[0.08em]">SONYRA</p>
              <p className="text-sm font-medium mt-0.5" style={{ color: 'var(--accent)' }}>
                Feel Every Beat.
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Premium Offline Music &amp; Professional Video Player
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:items-end gap-1">
            <p className="text-xs font-mono-tabular font-semibold" style={{ color: 'var(--text-primary)' }}>
              Installed Version: v{versionInfo.versionName}
              {versionInfo.platform === 'android' ? ` (Build ${versionInfo.versionCode})` : ' (Web)'}
            </p>
            <p className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
              100% Local Offline Engine · Zero Telemetry
            </p>
          </div>
        </div>

        {/* Strictly Manual Update Check Row */}
        <div
          className="pt-4 border-t flex flex-col gap-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold">Application Updates</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Manual check only — SONYRA never checks for updates automatically or in the background.
              </p>
            </div>
            <button
              type="button"
              onClick={handleManualCheckForUpdate}
              disabled={isCheckingUpdate || isInstallingUpdate}
              className="neu-btn px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60 self-start sm:self-auto"
            >
              {isCheckingUpdate ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              {isCheckingUpdate ? 'Checking GitHub Releases…' : 'Check for Update'}
            </button>
          </div>

          {updateCheckResult && (
            <div className="neu-inset rounded-2xl p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                {updateCheckResult.status === 'up-to-date' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                ) : updateCheckResult.status === 'update-available' ? (
                  <Download className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--text-secondary)' }} />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {updateCheckResult.status === 'update-available'
                      ? `Update Available: v${updateCheckResult.latestVersion} (Current: v${updateCheckResult.currentVersion})`
                      : updateCheckResult.status === 'up-to-date'
                        ? `You are up to date (v${updateCheckResult.currentVersion})`
                        : 'Update Check Status'}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {updateCheckResult.message}
                  </p>
                  {updateCheckResult.releaseNotes && (
                    <p
                      className="text-xs whitespace-pre-line pt-1 line-clamp-4"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {updateCheckResult.releaseNotes}
                    </p>
                  )}
                </div>
              </div>

              {updateCheckResult.status === 'update-available' && updateCheckResult.downloadUrl && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadAndInstallUpdate}
                    disabled={isInstallingUpdate}
                    className="neu-btn-accent px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap disabled:opacity-60"
                  >
                    {isInstallingUpdate ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    {isInstallingUpdate
                      ? `Downloading (${installProgress?.progressPercent ?? 0}%)…`
                      : `Download & Install v${updateCheckResult.latestVersion}`}
                  </button>
                  {updateCheckResult.assetSizeBytes ? (
                    <span className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                      {(updateCheckResult.assetSizeBytes / (1024 * 1024)).toFixed(1)} MB APK
                    </span>
                  ) : null}
                </div>
              )}

              {installProgress && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {installProgress.message}
                  </p>
                  {installProgress.stage === 'downloading' && (
                    <div
                      className="w-full h-1.5 rounded-full overflow-hidden"
                      style={{ backgroundColor: 'var(--slider-track)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(0, installProgress.progressPercent))}%`,
                          backgroundColor: 'var(--accent)',
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
