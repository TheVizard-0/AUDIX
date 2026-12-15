import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type PluginOption} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function resolveAppVersion(): string {
  try {
    const gradlePath = path.resolve(
      __dirname,
      'SONYRA-RELEASE/Source/platforms/android/app/build.gradle.kts'
    );
    if (fs.existsSync(gradlePath)) {
      const content = fs.readFileSync(gradlePath, 'utf8');
      const match = content.match(/versionName\s*=\s*"([^"]+)"/);
      if (match?.[1]) return match[1];
    }
  } catch {
    // Fallback below
  }
  return '1.0.0';
}

export default defineConfig(() => {
  const isAndroidTarget = process.env.VITE_TARGET === 'android';
  const appVersion = resolveAppVersion();
  const androidAssetsWebDir = path.resolve(
    __dirname,
    'SONYRA-RELEASE/Source/platforms/android/app/src/main/assets/web'
  );

  const plugins: PluginOption[] = [
    react(),
    tailwindcss(),
  ];

  if (isAndroidTarget) {
    // Provide a harmless no-op virtual:pwa-register module when building
    // the Android WebView bundle so no Service Worker is ever registered.
    plugins.push({
      name: 'sonyra-android-disable-pwa-register',
      resolveId(id) {
        if (id === 'virtual:pwa-register') {
          return '\0virtual:pwa-register';
        }
        return null;
      },
      load(id) {
        if (id === '\0virtual:pwa-register') {
          return 'export function registerSW() { return async () => {}; }\n';
        }
        return null;
      },
    });
  } else {
    plugins.push(
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'SONYRA — Offline Music & Video Player',
          short_name: 'SONYRA',
          description:
            'Feel Every Beat. Premium offline music player, 10/15/31-band professional equalizer, and advanced local video player.',
          theme_color: '#E8ECF2',
          background_color: '#E8ECF2',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff,woff2}'],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      })
    );
  }

  // Copies src/assets into dist/ so root-relative URLs like
  // "/src/assets/images/..." still resolve in production builds, and syncs
  // the offline bundle into Android assets/web/ when VITE_TARGET=android.
  plugins.push({
    name: 'copy-unbundled-src-assets',
    apply: 'build',
    closeBundle(error?: Error): void {
      if (error) {
        return;
      }
      const distDir = path.resolve(__dirname, 'dist');
      const srcAssets = path.resolve(__dirname, 'src/assets');
      const distAssets = path.resolve(distDir, 'src/assets');
      if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
        fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
      }
      if (isAndroidTarget && fs.existsSync(distDir)) {
        fs.rmSync(androidAssetsWebDir, {recursive: true, force: true});
        fs.mkdirSync(androidAssetsWebDir, {recursive: true});
        fs.cpSync(distDir, androidAssetsWebDir, {recursive: true, force: true});
      }
    },
  });

  return {
    base: '/',
    define: {
      __SONYRA_ANDROID_BUNDLE__: JSON.stringify(isAndroidTarget),
      __SONYRA_APP_VERSION__: JSON.stringify(appVersion),
    },
    build: {
      target: ['es2020', 'chrome89'],
    },
    plugins,
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
