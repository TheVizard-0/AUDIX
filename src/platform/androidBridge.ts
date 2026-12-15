/**
 * SONYRA Android WebView Native Bridge
 *
 * Uses AndroidX WebViewCompat.addWebMessageListener ("sonyraHost"), locked on the
 * Kotlin side strictly to https://appassets.androidplatform.net.
 *
 * Offline & Privacy Guarantee:
 * - Normal media player operation is 100% offline.
 * - No automatic update checks on startup or in the background.
 * - GitHub Releases metadata & optional APK download run ONLY when explicitly invoked
 *   by the user via checkForAndroidUpdate() / downloadAndInstallAndroidUpdate().
 */

export interface AndroidSafeAreaInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface AndroidAppVersionInfo {
  versionName: string;
  versionCode: number;
  applicationId: string;
  platform: 'android' | 'web';
  updateRepoConfigured: boolean;
  updateRepo: string;
}

export interface AndroidUpdateCheckResult {
  status: 'up-to-date' | 'update-available' | 'not-configured' | 'offline-or-error';
  currentVersion: string;
  latestVersion?: string;
  releaseName?: string;
  releaseNotes?: string;
  publishedAt?: string;
  downloadUrl?: string;
  assetName?: string;
  assetSizeBytes?: number;
  message: string;
}

export interface AndroidUpdateInstallProgress {
  stage: 'starting' | 'downloading' | 'verifying' | 'installer-launched' | 'permission-required' | 'error';
  progressPercent: number;
  downloadedBytes?: number;
  totalBytes?: number;
  message: string;
}

interface AndroidWebMessageObject {
  postMessage: (message: string) => void;
  onmessage: ((event: { data: string }) => void) | null;
}

declare global {
  interface Window {
    sonyraHost?: AndroidWebMessageObject;
  }
}

interface PendingRequest {
  resolve: (payload: unknown) => void;
  reject: (err: Error) => void;
  timer: number;
}

type BackHandler = () => boolean;
type ProgressListener = (progress: AndroidUpdateInstallProgress) => void;

const pendingRequests = new Map<string, PendingRequest>();
const backHandlers = new Set<BackHandler>();
const progressListeners = new Set<ProgressListener>();

let bridgeInitialized = false;
let requestCounter = 0;

function getWebMessagePort(): AndroidWebMessageObject | null {
  if (typeof window === 'undefined') return null;
  const host = window.sonyraHost;
  if (host && typeof host.postMessage === 'function') {
    return host;
  }
  return null;
}

export function isAndroidWebView(): boolean {
  if (getWebMessagePort() !== null) return true;
  if (typeof __SONYRA_ANDROID_BUNDLE__ !== 'undefined' && __SONYRA_ANDROID_BUNDLE__) {
    return true;
  }
  if (typeof window !== 'undefined' && window.location?.hostname === 'appassets.androidplatform.net') {
    return true;
  }
  return false;
}

export function getBundledAppVersion(): string {
  if (typeof __SONYRA_APP_VERSION__ !== 'undefined' && __SONYRA_APP_VERSION__) {
    return __SONYRA_APP_VERSION__;
  }
  return '1.0.0';
}

function applySafeAreaInsets(insets: Partial<AndroidSafeAreaInsets>): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const top = Math.max(0, Math.round(Number(insets.top ?? 0)));
  const bottom = Math.max(0, Math.round(Number(insets.bottom ?? 0)));
  const left = Math.max(0, Math.round(Number(insets.left ?? 0)));
  const right = Math.max(0, Math.round(Number(insets.right ?? 0)));
  root.style.setProperty('--android-safe-top', `${top}px`);
  root.style.setProperty('--android-safe-bottom', `${bottom}px`);
  root.style.setProperty('--android-safe-left', `${left}px`);
  root.style.setProperty('--android-safe-right', `${right}px`);
}

function postRawMessage(type: string, payload?: Record<string, unknown>, id?: string): boolean {
  const port = getWebMessagePort();
  if (!port) return false;
  try {
    port.postMessage(
      JSON.stringify({
        type,
        id: id ?? null,
        payload: payload ?? {},
      })
    );
    return true;
  } catch {
    return false;
  }
}

function invokeNative<T>(
  type: string,
  payload?: Record<string, unknown>,
  timeoutMs = 20000
): Promise<T> {
  const port = getWebMessagePort();
  if (!port) {
    return Promise.reject(new Error('Android native bridge is unavailable in browser mode.'));
  }

  initAndroidBridge();

  const id = `req_${Date.now()}_${++requestCounter}`;
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      pendingRequests.delete(id);
      reject(new Error(`Native bridge request "${type}" timed out.`));
    }, timeoutMs);

    pendingRequests.set(id, {
      resolve: (val) => resolve(val as T),
      reject,
      timer,
    });

    const sent = postRawMessage(type, payload, id);
    if (!sent) {
      window.clearTimeout(timer);
      pendingRequests.delete(id);
      reject(new Error(`Failed to send native message "${type}".`));
    }
  });
}

function handleHostMessage(rawData: string): void {
  let msg: {
    type?: string;
    id?: string | null;
    ok?: boolean;
    error?: string;
    payload?: Record<string, unknown>;
  };

  try {
    msg = JSON.parse(rawData);
  } catch {
    return;
  }

  // Handle RPC responses
  if (msg.type === 'response' && msg.id) {
    const pending = pendingRequests.get(msg.id);
    if (!pending) return;
    pendingRequests.delete(msg.id);
    window.clearTimeout(pending.timer);
    if (msg.ok) {
      pending.resolve(msg.payload ?? {});
    } else {
      pending.reject(new Error(msg.error || 'Native request failed.'));
    }
    return;
  }

  // Handle host push events
  switch (msg.type) {
    case 'system.insetsChanged': {
      applySafeAreaInsets((msg.payload ?? {}) as Partial<AndroidSafeAreaInsets>);
      break;
    }
    case 'system.backPressed': {
      let handled = false;
      for (const handler of Array.from(backHandlers).reverse()) {
        try {
          if (handler()) {
            handled = true;
            break;
          }
        } catch {
          // Ignore handler failure so Android can cleanly fall back
        }
      }
      postRawMessage('system.backHandled', { handled });
      break;
    }
    case 'app.updateProgress': {
      const progress = msg.payload as unknown as AndroidUpdateInstallProgress;
      if (progress && typeof progress.stage === 'string') {
        progressListeners.forEach((listener) => {
          try {
            listener(progress);
          } catch {
            // Keep other listeners unaffected
          }
        });
      }
      break;
    }
    default:
      break;
  }
}

export function initAndroidBridge(): void {
  if (bridgeInitialized) return;
  const port = getWebMessagePort();
  if (!port) return;

  bridgeInitialized = true;
  port.onmessage = (event) => {
    if (event && typeof event.data === 'string') {
      handleHostMessage(event.data);
    }
  };

  postRawMessage('bridge.init', {
    webVersion: getBundledAppVersion(),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  });
}

export function notifyAndroidWebReady(): void {
  if (!isAndroidWebView()) return;
  initAndroidBridge();
  postRawMessage('bridge.webReady', {
    version: getBundledAppVersion(),
    timestamp: Date.now(),
  });
}

export function syncAndroidSystemBars(backgroundHex: string, isDark: boolean): void {
  if (!getWebMessagePort()) return;
  initAndroidBridge();
  postRawMessage('system.setBarAppearance', {
    backgroundHex,
    isDark,
  });
}

export function registerAndroidBackHandler(handler: BackHandler): () => void {
  backHandlers.add(handler);
  return () => {
    backHandlers.delete(handler);
  };
}

export function subscribeAndroidUpdateProgress(listener: ProgressListener): () => void {
  progressListeners.add(listener);
  return () => {
    progressListeners.delete(listener);
  };
}

export async function getAppVersionInfo(): Promise<AndroidAppVersionInfo> {
  const fallback: AndroidAppVersionInfo = {
    versionName: getBundledAppVersion(),
    versionCode: 1,
    applicationId: 'com.sonyra.player',
    platform: isAndroidWebView() ? 'android' : 'web',
    updateRepoConfigured: false,
    updateRepo: '',
  };

  if (!getWebMessagePort()) {
    return fallback;
  }

  try {
    const info = await invokeNative<Partial<AndroidAppVersionInfo>>('app.getVersionInfo', {}, 5000);
    return {
      versionName: info.versionName || fallback.versionName,
      versionCode: typeof info.versionCode === 'number' ? info.versionCode : fallback.versionCode,
      applicationId: info.applicationId || fallback.applicationId,
      platform: 'android',
      updateRepoConfigured: Boolean(info.updateRepoConfigured),
      updateRepo: info.updateRepo || '',
    };
  } catch {
    return fallback;
  }
}

/**
 * Strictly manual update check — invoked ONLY after explicit user tap in Settings.
 */
export async function checkForAndroidUpdate(): Promise<AndroidUpdateCheckResult> {
  const currentVersion = getBundledAppVersion();
  if (!getWebMessagePort()) {
    return {
      status: 'not-configured',
      currentVersion,
      message: 'APK update checks are available inside the installed SONYRA Android app.',
    };
  }

  return invokeNative<AndroidUpdateCheckResult>('app.checkForUpdate', {}, 25000);
}

/**
 * Strictly manual APK download & Android system installer handoff.
 */
export async function downloadAndInstallAndroidUpdate(
  downloadUrl: string,
  version: string,
  assetName?: string
): Promise<AndroidUpdateInstallProgress> {
  if (!getWebMessagePort()) {
    return {
      stage: 'error',
      progressPercent: 0,
      message: 'Android installer handoff is only available inside the Android app.',
    };
  }

  return invokeNative<AndroidUpdateInstallProgress>(
    'app.downloadAndInstallUpdate',
    {
      downloadUrl,
      version,
      assetName: assetName ?? `SONYRA-${version}.apk`,
    },
    180000
  );
}
