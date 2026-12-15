import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/400-italic.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import App from './App.tsx';
import './index.css';
import { initAndroidBridge, isAndroidWebView } from './platform/androidBridge';

const runningInAndroidWebView = isAndroidWebView();

if (runningInAndroidWebView) {
  document.documentElement.classList.add('android-webview');
  initAndroidBridge();
} else if (!__SONYRA_ANDROID_BUNDLE__) {
  // Register offline-capable PWA service worker only in standard browser builds
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(<App />);
