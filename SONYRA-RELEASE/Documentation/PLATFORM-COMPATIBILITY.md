# SONYRA — Platform Compatibility & Capability Matrix

**Application:** SONYRA (*Feel Every Beat.*)  
**Core Stack:** Shared Rust (`sonyra-core`, `sonyra-dsp`, `sonyra-storage`, `sonyra-media`) + Slint GPU-accelerated UI  
**Offline Architecture:** Strictly local storage (SQLite WAL) and local media APIs across every platform.

---

## 1. Platform Runtime & Media Stack

| Component | Android | iOS | Windows 10 / 11 | macOS |
| :--- | :--- | :--- | :--- | :--- |
| **Minimum OS** | Android 8.0 (API 26) | iOS 16.0 | Windows 10 1903 (x64) | macOS 13.0 Ventura |
| **CPU Architectures** | `arm64-v8a`, `armeabi-v7a`, `x86_64` | `arm64` | `x86_64` (MSVC) | Universal (`arm64` Apple Silicon + `x86_64` Intel) |
| **UI Renderer** | Slint (`backend-android-activity-06` + OpenGL ES / FemtoVG) | Slint (`renderer-femtovg` / Skia Metal) | Slint (`renderer-winit` + Direct3D/OpenGL) | Slint (`renderer-winit` + Metal/OpenGL) |
| **Audio Decoding** | Rust `symphonia` (MP3, FLAC, WAV, AAC/M4A, OGG Vorbis, Opus, ALAC) | Rust `symphonia` | Rust `symphonia` | Rust `symphonia` |
| **Audio Output** | `cpal` (AAudio / Oboe low-latency) | `cpal` (CoreAudio AVAudioSession) | `cpal` (WASAPI shared/exclusive) | `cpal` (CoreAudio HAL) |
| **31-Band DSP Engine** | `sonyra-dsp` (64-bit biquad + FFT) | `sonyra-dsp` (64-bit biquad + FFT) | `sonyra-dsp` (64-bit biquad + FFT) | `sonyra-dsp` (64-bit biquad + FFT) |
| **Video Engine** | **Jetpack Media3 (ExoPlayer)** | **AVFoundation (`AVPlayer`)** | **libmpv (`libmpv-2.dll`)** | **AVFoundation (`AVPlayer` + VideoToolbox)** |
| **Local Database** | SQLite 3 (WAL mode via `rusqlite`) | SQLite 3 (WAL mode via `rusqlite`) | SQLite 3 (WAL mode via `rusqlite`) | SQLite 3 (WAL mode via `rusqlite`) |
| **Network Permissions** | **None** (`INTERNET` explicitly omitted) | **None** (local files only) | **None** (`AppxManifest` declares zero network capability) | **None** (`com.apple.security.network.*` explicitly `false`) |

---

## 2. Feature Support Matrix

| Feature | Android | iOS | Windows 10/11 | macOS | Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Local Music Library Scan (Songs, Albums, Artists, Folders)** | Full | Full | Full | Full | Powered by `walkdir` + `lofty` metadata & embedded cover extraction |
| **Search, Playlists, Favourites, Queue, Shuffle, Repeat, History** | Full | Full | Full | Full | Persisted locally in SQLite WAL |
| **Background Audio Playback** | Full | Full | Full | Full | Android `MediaSessionService`, iOS `UIBackgroundModes: audio` |
| **Real-Time FFT Spectrum Visualizer** | Full | Full | Full | Full | 2048-point `rustfft` Hann-windowed spectrum |
| **Synchronized `.LRC` Lyrics Viewer** | Full | Full | Full | Full | Embedded tags + sidecar `.lrc` files |
| **10 / 15 / 31-Band Equalizer + Real-Time DSP** | Full | Full | Full | Full | Log-space Hermite curve resampling across modes |
| **10 Built-In + Unlimited Custom Presets (Max 15 Quick-Access)** | Full | Full | Full | Full | `.sonyra.json` export & import |
| **Preamp, Bass Boost, Treble, Headphone Profile, Limiter** | Full | Full | Full | Full | 64-bit floating-point biquad filters in `sonyra-dsp` |
| **Mid/Side Stereo Virtualizer** | Full | Full | Full | Full | Software Mid/Side decorrelation in `sonyra-dsp` |
| **Hardware-Accelerated Local Video Playback** | Full | Full | Full | Full | MediaCodec (Android), VideoToolbox (iOS/macOS), D3D11VA/DXVA2 (`libmpv` Windows) |
| **Video Fullscreen, Resume Playback, Speed (0.25x–4.0x), Playlists** | Full | Full | Full | Full | Positions saved automatically in SQLite |
| **Subtitles (`.srt`, `.vtt`, embedded) & Multiple Audio Tracks** | Full | Full | Full | Full | Media3 TrackSelector, AVPlayer MediaSelection, libmpv track IDs |
| **Picture-in-Picture (PiP)** | Full (API 26+) | Full | Floating Window | Full (AVKit PiP) | Platform-native PiP APIs |
| **Touch Gesture Controls (Seek / Brightness / Volume)** | Full | Full | N/A (Keyboard + Mouse) | N/A (Keyboard + Trackpad) | Touch gestures active on mobile form factors |
| **Resizable Desktop Window + Keyboard Shortcuts** | Adaptive | Adaptive | Full | Full | Native desktop window frame + media key support |
| **7 Approved Themes × Light & Dark (14 Variants) + System Default** | Full | Full | Full | Full | Royal Purple, AMOLED Black, Rose Gold, Soft Neumorphism, Sky Blue, Dual Neumorphism, Ivory Cream |
| **100% Offline Operation (Airplane Mode Verified)** | Full | Full | Full | Full | Zero external endpoints or cloud dependencies |

---

## 3. Supported Media Formats

- **Audio:** MP3, FLAC, WAV (PCM/IEEE float), M4A/AAC, ALAC, OGG Vorbis, Opus, AIFF.
- **Video:** MP4 (H.264/AVC, H.265/HEVC, AV1 where hardware-supported), MOV, MKV/WebM (full container support on Android Media3 & Windows libmpv; MP4/MOV native on iOS/macOS AVFoundation).
- **Lyrics & Subtitles:** `.lrc` (synchronized timestamps), `.srt` (SubRip), `.vtt` (WebVTT), and embedded media track subtitles.
- **Preset Files:** `.sonyra.json` (canonical format).
