import type { LyricLine, SubtitleCue } from '../types/media';

export interface ParsedAudioMeta {
  title: string;
  artist: string;
  album: string;
  year?: string;
  genre?: string;
  artworkUrl?: string;
  lyrics?: LyricLine[];
}

function cleanFileName(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
}

function decodeTextFrame(bytes: Uint8Array, encoding: number): string {
  try {
    if (encoding === 0) {
      return new TextDecoder('iso-8859-1').decode(bytes).replace(/\0/g, '').trim();
    }
    if (encoding === 1 || encoding === 2) {
      const hasBomLE = bytes[0] === 0xff && bytes[1] === 0xfe;
      const hasBomBE = bytes[0] === 0xfe && bytes[1] === 0xff;
      const slice = hasBomLE || hasBomBE ? bytes.subarray(2) : bytes;
      return new TextDecoder(hasBomBE || encoding === 2 ? 'utf-16be' : 'utf-16le')
        .decode(slice)
        .replace(/\0/g, '')
        .trim();
    }
    return new TextDecoder('utf-8').decode(bytes).replace(/\0/g, '').trim();
  } catch {
    return '';
  }
}

function bytesToBase64DataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mime || 'image/jpeg'};base64,${btoa(binary)}`;
}

/**
 * Pure TypeScript offline ID3v2 (v2.3 & v2.4) metadata & embedded APIC artwork parser.
 */
export async function parseAudioMetadata(file: File): Promise<ParsedAudioMeta> {
  const fallbackName = cleanFileName(file.name);
  const parts = fallbackName.split(' - ');
  const result: ParsedAudioMeta = {
    title: parts.length > 1 ? parts.slice(1).join(' - ').trim() : fallbackName,
    artist: parts.length > 1 ? parts[0].trim() : 'Unknown Artist',
    album: 'Local Library',
  };

  try {
    // Read first 512KB which covers virtually all ID3v2 headers + embedded cover art
    const headBuf = await file.slice(0, Math.min(file.size, 524288)).arrayBuffer();
    const view = new DataView(headBuf);
    const bytes = new Uint8Array(headBuf);

    // Check ID3v2 header
    if (bytes.length > 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
      const majorVersion = bytes[3];
      const tagSize =
        ((bytes[6] & 0x7f) << 21) |
        ((bytes[7] & 0x7f) << 14) |
        ((bytes[8] & 0x7f) << 7) |
        (bytes[9] & 0x7f);

      let offset = 10;
      const limit = Math.min(bytes.length, 10 + tagSize);

      while (offset + 10 <= limit) {
        const frameId = String.fromCharCode(
          bytes[offset],
          bytes[offset + 1],
          bytes[offset + 2],
          bytes[offset + 3]
        );
        if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

        const frameSize =
          majorVersion === 4
            ? ((bytes[offset + 4] & 0x7f) << 21) |
              ((bytes[offset + 5] & 0x7f) << 14) |
              ((bytes[offset + 6] & 0x7f) << 7) |
              (bytes[offset + 7] & 0x7f)
            : view.getUint32(offset + 4, false);

        offset += 10;
        if (frameSize <= 0 || offset + frameSize > limit) break;

        const payload = bytes.subarray(offset, offset + frameSize);
        if (frameId === 'TIT2') {
          const val = decodeTextFrame(payload.subarray(1), payload[0]);
          if (val) result.title = val;
        } else if (frameId === 'TPE1' || frameId === 'TPE2') {
          const val = decodeTextFrame(payload.subarray(1), payload[0]);
          if (val && (frameId === 'TPE1' || result.artist === 'Unknown Artist')) {
            result.artist = val;
          }
        } else if (frameId === 'TALB') {
          const val = decodeTextFrame(payload.subarray(1), payload[0]);
          if (val) result.album = val;
        } else if (frameId === 'TYER' || frameId === 'TDRC') {
          const val = decodeTextFrame(payload.subarray(1), payload[0]);
          if (val) result.year = val.slice(0, 4);
        } else if (frameId === 'TCON') {
          const val = decodeTextFrame(payload.subarray(1), payload[0]);
          if (val) result.genre = val.replace(/^\(\d+\)/, '').trim();
        } else if (frameId === 'APIC' && !result.artworkUrl && payload.length > 16) {
          const encoding = payload[0];
          let p = 1;
          let mimeEnd = p;
          while (mimeEnd < payload.length && payload[mimeEnd] !== 0) mimeEnd++;
          const mime = new TextDecoder('iso-8859-1').decode(payload.subarray(p, mimeEnd));
          p = mimeEnd + 1;
          p += 1; // picture type byte
          // skip description
          if (encoding === 1 || encoding === 2) {
            while (p + 1 < payload.length && !(payload[p] === 0 && payload[p + 1] === 0)) p += 2;
            p += 2;
          } else {
            while (p < payload.length && payload[p] !== 0) p++;
            p += 1;
          }
          if (p < payload.length) {
            result.artworkUrl = bytesToBase64DataUrl(payload.subarray(p), mime);
          }
        } else if (frameId === 'USLT' && !result.lyrics && payload.length > 5) {
          const encoding = payload[0];
          let p = 4; // skip encoding (1) + language (3)
          if (encoding === 1 || encoding === 2) {
            while (p + 1 < payload.length && !(payload[p] === 0 && payload[p + 1] === 0)) p += 2;
            p += 2;
          } else {
            while (p < payload.length && payload[p] !== 0) p++;
            p += 1;
          }
          if (p < payload.length) {
            const rawLyrics = decodeTextFrame(payload.subarray(p), encoding);
            const parsed = parseLrcLyrics(rawLyrics);
            if (parsed.length > 0) result.lyrics = parsed;
          }
        }

        offset += frameSize;
      }
    }
  } catch {
    // Safe fallback to filename metadata
  }

  return result;
}

export function probeAudioDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const el = document.createElement('audio');
    el.preload = 'metadata';
    const done = (val: number) => {
      el.removeAttribute('src');
      el.load();
      resolve(Number.isFinite(val) && val > 0 ? val : 0);
    };
    el.onloadedmetadata = () => done(el.duration);
    el.onerror = () => done(0);
    el.src = url;
  });
}

export function extractVideoMetadataAndThumbnail(
  url: string
): Promise<{ duration: number; width: number; height: number; thumbnailUrl?: string }> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    let settled = false;

    const finish = (thumb?: string) => {
      if (settled) return;
      settled = true;
      const out = {
        duration: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0,
        width: video.videoWidth || 1280,
        height: video.videoHeight || 720,
        thumbnailUrl: thumb,
      };
      video.removeAttribute('src');
      video.load();
      resolve(out);
    };

    const timer = window.setTimeout(() => finish(), 4500);

    video.onloadedmetadata = () => {
      const targetTime = Math.min(Math.max(0.5, video.duration * 0.15), Math.max(0.5, video.duration - 0.2));
      try {
        video.currentTime = Number.isFinite(targetTime) ? targetTime : 0.2;
      } catch {
        window.clearTimeout(timer);
        finish();
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        const targetW = 480;
        const ratio = (video.videoHeight || 720) / (video.videoWidth || 1280);
        canvas.width = targetW;
        canvas.height = Math.round(targetW * ratio);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          finish(canvas.toDataURL('image/jpeg', 0.8));
          return;
        }
      } catch {
        // Ignore capture failure
      }
      finish();
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish();
    };

    video.src = url;
  });
}

function parseTimestamp(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 3) {
    return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
  }
  if (parts.length === 2) {
    return Number(parts[0]) * 60 + Number(parts[1]);
  }
  return 0;
}

/**
 * Parses local .SRT and .VTT subtitle files into timed cue records.
 */
export function parseSubtitleFile(content: string): SubtitleCue[] {
  const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/^WEBVTT[^\n]*\n?/i, '');
  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];
  let idCounter = 1;

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) continue;

    const timeLineIndex = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIndex === -1) continue;

    const [startRaw, endRaw] = lines[timeLineIndex].split('-->');
    if (!startRaw || !endRaw) continue;

    const startSec = parseTimestamp(startRaw);
    const endSec = parseTimestamp(endRaw.split(' ')[0]);
    const text = lines
      .slice(timeLineIndex + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();

    if (text && endSec > startSec) {
      cues.push({
        id: idCounter++,
        startSec,
        endSec,
        text,
      });
    }
  }

  return cues.sort((a, b) => a.startSec - b.startSec);
}

export function findActiveSubtitleCue(
  cues: SubtitleCue[],
  currentTimeSec: number,
  syncOffsetSec: number
): SubtitleCue | null {
  const t = currentTimeSec + syncOffsetSec;
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const cue = cues[mid];
    if (t >= cue.startSec && t <= cue.endSec) return cue;
    if (t < cue.startSec) hi = mid - 1;
    else lo = mid + 1;
  }
  return null;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Parses standard .LRC timestamped lyrics ([mm:ss.xx] or [mm:ss.xxx])
 * including multi-timestamp chorus lines. Falls back to evenly spaced lines
 * if plain un-timestamped lyrics text is pasted.
 */
export function parseLrcLyrics(rawContent: string, fallbackDurationSec = 180): LyricLine[] {
  const lines = rawContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const parsed: LyricLine[] = [];
  const tagRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const matches = [...trimmed.matchAll(tagRegex)];
    if (matches.length === 0) continue;

    const text = trimmed.replace(tagRegex, '').trim();
    if (!text) continue;

    for (const m of matches) {
      const mins = parseInt(m[1], 10);
      const secs = parseInt(m[2], 10);
      const fracRaw = m[3] ?? '0';
      const frac =
        fracRaw.length === 3
          ? parseInt(fracRaw, 10) / 1000
          : fracRaw.length === 2
          ? parseInt(fracRaw, 10) / 100
          : parseInt(fracRaw, 10) / 10;
      parsed.push({
        timeSec: Number((mins * 60 + secs + frac).toFixed(2)),
        text,
      });
    }
  }

  if (parsed.length > 0) {
    return parsed.sort((a, b) => a.timeSec - b.timeSec);
  }

  // Fallback for plain text lyrics without timestamps: evenly distribute across duration
  const plainLines = lines
    .map((l) => l.replace(/^\[[a-zA-Z]+:[^\]]*\]/, '').trim())
    .filter(Boolean);
  if (plainLines.length === 0) return [];
  const step = Math.max(2, fallbackDurationSec / plainLines.length);
  return plainLines.map((text, idx) => ({
    timeSec: Number((idx * step).toFixed(2)),
    text,
  }));
}

export function formatLyricsToLrc(lines: LyricLine[]): string {
  return lines
    .map((line) => {
      const mins = Math.floor(line.timeSec / 60);
      const secs = Math.floor(line.timeSec % 60);
      const hundredths = Math.round((line.timeSec - Math.floor(line.timeSec)) * 100) % 100;
      return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}] ${line.text}`;
    })
    .join('\n');
}

export function findActiveLyricIndex(
  lines: LyricLine[],
  currentTimeSec: number,
  syncOffsetSec = 0
): number {
  if (lines.length === 0) return -1;
  const t = currentTimeSec + syncOffsetSec;
  if (t < lines[0].timeSec) return -1;

  let lo = 0;
  let hi = lines.length - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].timeSec <= t) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}
