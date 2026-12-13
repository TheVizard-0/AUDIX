import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, AudioWaveform, Disc3, Pin, SlidersHorizontal } from 'lucide-react';
import { useMediaApp } from '../context/MediaAppContext';
import { EQ_FREQUENCIES, formatFrequencyLabel } from '../data/eqPresets';
import { audioDspEngine } from '../services/audioDspEngine';
import { ArtworkImage } from './ArtworkImage';

type VisualizerMode = 'bars' | 'radial' | 'wave';

interface NowPlayingVisualizerProps {
  artwork?: string;
  title: string;
  isPlaying: boolean;
  onTogglePlay: () => void;
}

const LOG_MIN = Math.log10(20);
const LOG_MAX = Math.log10(20000);
const BAR_COUNT = 48;
const PLOT_PAD_X = 14;
const PLOT_PAD_TOP = 18;
const PLOT_PAD_BOTTOM = 26;

function xToFrequency(normX: number): number {
  const clamped = Math.max(0, Math.min(1, normX));
  return Math.pow(10, LOG_MIN + clamped * (LOG_MAX - LOG_MIN));
}

function frequencyToX(freq: number): number {
  const clamped = Math.max(20, Math.min(20000, freq));
  return (Math.log10(clamped) - LOG_MIN) / (LOG_MAX - LOG_MIN);
}

export const NowPlayingVisualizer: React.FC<NowPlayingVisualizerProps> = ({
  artwork,
  title,
  isPlaying,
  onTogglePlay,
}) => {
  const { eqState, setBandGain, toggleEqEnabled } = useMediaApp();

  const [mode, setMode] = useState<VisualizerMode>('bars');
  const [peakHold, setPeakHold] = useState(true);
  const [sculptEq, setSculptEq] = useState(false);
  const [probeReadout, setProbeReadout] = useState<{
    freqLabel: string;
    levelLabel: string;
    bandLabel?: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<{
    active: boolean;
    dragging: boolean;
    normX: number;
    normY: number;
  }>({ active: false, dragging: false, normX: 0.5, normY: 0.5 });

  const eqStateRef = useRef(eqState);
  eqStateRef.current = eqState;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const peakHoldRef = useRef(peakHold);
  peakHoldRef.current = peakHold;
  const sculptEqRef = useRef(sculptEq);
  sculptEqRef.current = sculptEq;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  // Persistent bar smoothing & peak hold arrays
  const smoothBarsRef = useRef<Float32Array>(new Float32Array(BAR_COUNT));
  const peakBarsRef = useRef<Float32Array>(new Float32Array(BAR_COUNT));
  const peakVelocityRef = useRef<Float32Array>(new Float32Array(BAR_COUNT));
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = Boolean(mq?.matches);
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq?.addEventListener('change', onChange);
    return () => mq?.removeEventListener('change', onChange);
  }, []);

  const applyInteractiveBandSculpt = useCallback(
    (normX: number, normY: number) => {
      const state = eqStateRef.current;
      const freqs = EQ_FREQUENCIES[state.bandCount];
      const freq = xToFrequency(normX);

      let nearestIdx = 0;
      let bestDist = Infinity;
      const logF = Math.log10(freq);
      for (let i = 0; i < freqs.length; i++) {
        const d = Math.abs(Math.log10(freqs[i]) - logF);
        if (d < bestDist) {
          bestDist = d;
          nearestIdx = i;
        }
      }

      if (!state.enabled) {
        toggleEqEnabled();
      }
      // normY: 0 at top (+12 dB), 1 at bottom (-12 dB)
      const gainDb = Math.max(-12, Math.min(12, (0.5 - normY) * 24));
      const rounded = Number(gainDb.toFixed(1));
      setBandGain(nearestIdx, rounded);
      setProbeReadout({
        freqLabel: formatFrequencyLabel(freqs[nearestIdx]),
        levelLabel: `${rounded >= 0 ? '+' : ''}${rounded.toFixed(1)} dB`,
        bandLabel: `Band ${nearestIdx + 1}`,
      });
    },
    [setBandGain, toggleEqEnabled]
  );

  const updatePointerCoords = useCallback(
    (clientX: number, clientY: number, shouldSculpt: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const plotW = Math.max(1, rect.width - PLOT_PAD_X * 2);
      const plotH = Math.max(1, rect.height - PLOT_PAD_TOP - PLOT_PAD_BOTTOM);
      const normX = Math.max(0, Math.min(1, (clientX - rect.left - PLOT_PAD_X) / plotW));
      const normY = Math.max(0, Math.min(1, (clientY - rect.top - PLOT_PAD_TOP) / plotH));
      pointerRef.current.normX = normX;
      pointerRef.current.normY = normY;
      pointerRef.current.active = true;

      if (shouldSculpt && modeRef.current === 'bars' && sculptEqRef.current) {
        applyInteractiveBandSculpt(normX, normY);
      } else if (modeRef.current === 'bars') {
        const freq = xToFrequency(normX);
        const barIdx = Math.min(BAR_COUNT - 1, Math.floor(normX * BAR_COUNT));
        const val = smoothBarsRef.current[barIdx] ?? 0;
        const db = Math.round(-88 + val * 78);
        setProbeReadout({
          freqLabel: formatFrequencyLabel(Math.round(freq)),
          levelLabel: val > 0.01 ? `${db} dB` : '−∞ dB',
        });
      } else {
        setProbeReadout(null);
      }
    },
    [applyInteractiveBandSculpt]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerRef.current.dragging = true;
    updatePointerCoords(e.clientX, e.clientY, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    updatePointerCoords(e.clientX, e.clientY, pointerRef.current.dragging);
  };

  const handlePointerUp = () => {
    pointerRef.current.dragging = false;
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
    pointerRef.current.dragging = false;
    setProbeReadout(null);
  };

  // Main real-time 60fps FFT render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const freqData = new Uint8Array(1024);
    const timeData = new Uint8Array(1024);
    const curvePoints = 128;
    const curveFreqs = new Float32Array(curvePoints);
    for (let i = 0; i < curvePoints; i++) {
      curveFreqs[i] = xToFrequency(i / (curvePoints - 1));
    }

    let rafId = 0;
    let frameCount = 0;
    let cssW = container.clientWidth || 400;
    let cssH = container.clientHeight || 220;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      cssW = Math.max(200, Math.round(rect.width));
      cssH = Math.max(180, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(container);

    const draw = () => {
      frameCount++;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      // Throttle subtly when prefers-reduced-motion is enabled
      if (reducedMotionRef.current && frameCount % 3 !== 0) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const styles = getComputedStyle(document.documentElement);
      const accent = styles.getPropertyValue('--accent').trim() || '#5B7CFA';
      const accentSecondary = styles.getPropertyValue('--accent-secondary').trim() || '#818CF8';
      const textMuted = styles.getPropertyValue('--text-muted').trim() || '#80889B';
      const borderSubtle = styles.getPropertyValue('--border-subtle').trim() || 'rgba(128,128,128,0.16)';

      ctx.clearRect(0, 0, cssW, cssH);

      const hasFreq = audioDspEngine.getFrequencyData(freqData);
      const hasTime = audioDspEngine.getTimeDomainData(timeData);
      const sampleRate = audioDspEngine.getSampleRate();
      const nyquist = sampleRate / 2;
      const binCount = freqData.length;

      // Aggregate logarithmic bins for 48 spectrum bars
      const smooth = smoothBarsRef.current;
      const peaks = peakBarsRef.current;
      const peakVel = peakVelocityRef.current;

      for (let i = 0; i < BAR_COUNT; i++) {
        const fLo = xToFrequency(i / BAR_COUNT);
        const fHi = xToFrequency((i + 1) / BAR_COUNT);
        const bLo = Math.max(1, Math.floor((fLo / nyquist) * binCount));
        const bHi = Math.min(binCount - 1, Math.max(bLo, Math.ceil((fHi / nyquist) * binCount)));

        let maxMag = 0;
        let sumMag = 0;
        if (hasFreq && isPlayingRef.current) {
          for (let b = bLo; b <= bHi; b++) {
            const v = freqData[b] / 255;
            if (v > maxMag) maxMag = v;
            sumMag += v;
          }
        }
        const avgMag = sumMag / Math.max(1, bHi - bLo + 1);
        const target = maxMag * 0.65 + avgMag * 0.35;

        // Smooth attack/release
        const attack = target > smooth[i] ? 0.42 : 0.16;
        smooth[i] = smooth[i] + (target - smooth[i]) * attack;
        if (smooth[i] < 0.004) smooth[i] = 0;

        // Peak hold with gentle gravity
        if (smooth[i] >= peaks[i]) {
          peaks[i] = smooth[i];
          peakVel[i] = 0;
        } else {
          peakVel[i] += 0.0011;
          peaks[i] = Math.max(smooth[i], peaks[i] - peakVel[i]);
        }
      }

      const activeMode = modeRef.current;

      if (activeMode === 'bars') {
        const plotW = cssW - PLOT_PAD_X * 2;
        const plotH = cssH - PLOT_PAD_TOP - PLOT_PAD_BOTTOM;
        const plotBottom = PLOT_PAD_TOP + plotH;

        // Subtle horizontal dB grid lines
        ctx.strokeStyle = borderSubtle;
        ctx.lineWidth = 1;
        for (let g = 0; g <= 4; g++) {
          const y = PLOT_PAD_TOP + (plotH * g) / 4;
          ctx.beginPath();
          ctx.moveTo(PLOT_PAD_X, y);
          ctx.lineTo(PLOT_PAD_X + plotW, y);
          ctx.stroke();
        }

        // Frequency axis labels (logarithmic)
        const freqMarks = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
        ctx.fillStyle = textMuted;
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        for (const f of freqMarks) {
          const x = PLOT_PAD_X + frequencyToX(f) * plotW;
          if (x < PLOT_PAD_X + 12 || x > PLOT_PAD_X + plotW - 12) continue;
          ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x, cssH - 8);
        }

        // Spectrum Bars
        const slotW = plotW / BAR_COUNT;
        const barW = Math.max(2, slotW - 2.2);
        const grad = ctx.createLinearGradient(0, PLOT_PAD_TOP, 0, plotBottom);
        grad.addColorStop(0, accentSecondary);
        grad.addColorStop(0.55, accent);
        grad.addColorStop(1, accent);

        for (let i = 0; i < BAR_COUNT; i++) {
          const x = PLOT_PAD_X + i * slotW + (slotW - barW) / 2;
          const h = Math.max(2, smooth[i] * plotH);
          const y = plotBottom - h;

          ctx.globalAlpha = smooth[i] > 0.01 ? 0.88 : 0.22;
          ctx.fillStyle = grad;
          ctx.beginPath();
          const radius = Math.min(3, barW / 2);
          ctx.roundRect(x, y, barW, h, [radius, radius, 1, 1]);
          ctx.fill();

          if (peakHoldRef.current && peaks[i] > 0.025) {
            const py = plotBottom - peaks[i] * plotH;
            ctx.globalAlpha = 0.92;
            ctx.fillStyle = accentSecondary;
            ctx.fillRect(x, py - 2, barW, 2);
          }
        }
        ctx.globalAlpha = 1;

        // Live EQ frequency-response curve overlay (always visible in Sculpt EQ mode, subtle otherwise)
        const state = eqStateRef.current;
        if (state.enabled || sculptEqRef.current) {
          const responseDb = audioDspEngine.computeResponseCurve(curveFreqs);
          ctx.save();
          ctx.strokeStyle = sculptEqRef.current ? accentSecondary : accent;
          ctx.lineWidth = sculptEqRef.current ? 2.25 : 1.5;
          ctx.globalAlpha = sculptEqRef.current ? 0.95 : 0.45;
          ctx.beginPath();
          for (let i = 0; i < curvePoints; i++) {
            const x = PLOT_PAD_X + (i / (curvePoints - 1)) * plotW;
            const normDb = 0.5 - Math.max(-12, Math.min(12, responseDb[i])) / 24;
            const y = PLOT_PAD_TOP + normDb * plotH;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();

          // Draw draggable EQ band handles when Sculpt EQ is toggled on
          if (sculptEqRef.current) {
            const freqs = EQ_FREQUENCIES[state.bandCount];
            const showEvery = state.bandCount === 31 ? 2 : 1;
            for (let b = 0; b < freqs.length; b += showEvery) {
              const bx = PLOT_PAD_X + frequencyToX(freqs[b]) * plotW;
              const g = state.gains[b] ?? 0;
              const by = PLOT_PAD_TOP + (0.5 - g / 24) * plotH;
              ctx.globalAlpha = 0.95;
              ctx.fillStyle = accent;
              ctx.beginPath();
              ctx.arc(bx, by, state.bandCount === 31 ? 3 : 4, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }

        // Interactive crosshair readout on hover/drag
        if (pointerRef.current.active) {
          const px = PLOT_PAD_X + pointerRef.current.normX * plotW;
          const py = PLOT_PAD_TOP + pointerRef.current.normY * plotH;
          ctx.save();
          ctx.strokeStyle = accent;
          ctx.globalAlpha = 0.45;
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px, PLOT_PAD_TOP);
          ctx.lineTo(px, plotBottom);
          ctx.stroke();
          if (sculptEqRef.current) {
            ctx.beginPath();
            ctx.moveTo(PLOT_PAD_X, py);
            ctx.lineTo(PLOT_PAD_X + plotW, py);
            ctx.stroke();
          }
          ctx.restore();
        }
      } else if (activeMode === 'radial') {
        const cx = cssW / 2;
        const cy = cssH / 2;
        const innerR = Math.min(cssW, cssH) * 0.26;
        const maxBarLen = Math.min(cssW, cssH) * 0.21;
        const spokes = 64;

        // Subtle concentric acoustic rings
        ctx.strokeStyle = borderSubtle;
        ctx.lineWidth = 1;
        for (const mult of [1.0, 1.38, 1.76]) {
          ctx.beginPath();
          ctx.arc(cx, cy, innerR * mult, 0, Math.PI * 2);
          ctx.stroke();
        }

        for (let i = 0; i < spokes; i++) {
          // Mirror spectrum symmetrically around the disc
          const halfIdx = i < spokes / 2 ? i : spokes - 1 - i;
          const barIdx = Math.min(BAR_COUNT - 1, Math.floor((halfIdx / (spokes / 2)) * BAR_COUNT));
          const mag = smooth[barIdx] ?? 0;
          const peakMag = peaks[barIdx] ?? 0;

          const angle = (i / spokes) * Math.PI * 2 - Math.PI / 2;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);

          const len = Math.max(4, mag * maxBarLen);
          const x1 = cx + cos * (innerR + 4);
          const y1 = cy + sin * (innerR + 4);
          const x2 = cx + cos * (innerR + 4 + len);
          const y2 = cy + sin * (innerR + 4 + len);

          ctx.strokeStyle = i % 2 === 0 ? accent : accentSecondary;
          ctx.globalAlpha = mag > 0.01 ? 0.9 : 0.25;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          if (peakHoldRef.current && peakMag > 0.03) {
            const px = cx + cos * (innerR + 8 + peakMag * maxBarLen);
            const py = cy + sin * (innerR + 8 + peakMag * maxBarLen);
            ctx.fillStyle = accentSecondary;
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            ctx.arc(px, py, 1.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      } else {
        // Wave: Real-time Time-Domain Oscilloscope + mirrored harmonic fill
        const plotW = cssW - PLOT_PAD_X * 2;
        const midY = cssH / 2;
        const amp = (cssH - 44) * 0.44;

        // Center zero-crossing reference line
        ctx.strokeStyle = borderSubtle;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(PLOT_PAD_X, midY);
        ctx.lineTo(PLOT_PAD_X + plotW, midY);
        ctx.stroke();

        // Subtle vertical quarter ticks
        for (let q = 1; q <= 3; q++) {
          const qx = PLOT_PAD_X + (plotW * q) / 4;
          ctx.beginPath();
          ctx.moveTo(qx, 16);
          ctx.lineTo(qx, cssH - 16);
          ctx.stroke();
        }

        const sampleStep = 4;
        const count = Math.floor(timeData.length / sampleStep);

        // Soft mirrored envelope ribbon
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const x = PLOT_PAD_X + (i / (count - 1)) * plotW;
          const raw = hasTime && isPlayingRef.current ? (timeData[i * sampleStep] - 128) / 128 : 0;
          const y = midY - Math.abs(raw) * amp * 0.85;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = count - 1; i >= 0; i--) {
          const x = PLOT_PAD_X + (i / (count - 1)) * plotW;
          const raw = hasTime && isPlayingRef.current ? (timeData[i * sampleStep] - 128) / 128 : 0;
          const y = midY + Math.abs(raw) * amp * 0.85;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.14;
        ctx.fill();
        ctx.restore();

        // Crisp primary waveform stroke
        const strokeGrad = ctx.createLinearGradient(PLOT_PAD_X, 0, PLOT_PAD_X + plotW, 0);
        strokeGrad.addColorStop(0, accent);
        strokeGrad.addColorStop(0.5, accentSecondary);
        strokeGrad.addColorStop(1, accent);

        ctx.strokeStyle = strokeGrad;
        ctx.lineWidth = 2.25;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const x = PLOT_PAD_X + (i / (count - 1)) * plotW;
          const raw = hasTime && isPlayingRef.current ? (timeData[i * sampleStep] - 128) / 128 : 0;
          const y = midY + raw * amp;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.fillStyle = textMuted;
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('TIME-DOMAIN OSCILLOSCOPE', PLOT_PAD_X, cssH - 8);
        ctx.textAlign = 'right';
        ctx.fillText(`${(sampleRate / 1000).toFixed(1)} kHz · 2048 FFT`, PLOT_PAD_X + plotW, cssH - 8);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="w-full h-full flex flex-col gap-3">
      {/* Visualizer Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="neu-inset rounded-xl p-1 flex items-center gap-1" role="tablist" aria-label="Visualizer style">
          {(
            [
              { id: 'bars', label: 'Bars', icon: Activity },
              { id: 'radial', label: 'Radial', icon: Disc3 },
              { id: 'wave', label: 'Wave', icon: AudioWaveform },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(item.id);
                  if (item.id !== 'bars') setSculptEq(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  active ? 'neu-btn-accent' : ''
                }`}
                style={active ? undefined : { color: 'var(--text-secondary)' }}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {mode !== 'wave' && (
            <button
              type="button"
              onClick={() => setPeakHold((p) => !p)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1 whitespace-nowrap ${
                peakHold ? 'neu-inset' : 'neu-btn'
              }`}
              style={{ color: peakHold ? 'var(--accent)' : 'var(--text-secondary)' }}
              aria-pressed={peakHold}
              title="Toggle peak hold markers"
            >
              <Pin className="w-3.5 h-3.5" />
              Peaks
            </button>
          )}
          {mode === 'bars' && (
            <button
              type="button"
              onClick={() => setSculptEq((s) => !s)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1 whitespace-nowrap ${
                sculptEq ? 'neu-btn-accent' : 'neu-btn'
              }`}
              style={sculptEq ? undefined : { color: 'var(--text-secondary)' }}
              aria-pressed={sculptEq}
              title="Drag vertically on the spectrum to sculpt live EQ bands"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Sculpt EQ
            </button>
          )}
        </div>
      </div>

      {/* Interactive FFT Stage */}
      <div
        ref={containerRef}
        className="neu-inset relative flex-1 w-full rounded-3xl overflow-hidden select-none"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          className={`w-full h-full block touch-none ${
            mode === 'bars' ? (sculptEq ? 'cursor-ns-resize' : 'cursor-crosshair') : 'cursor-default'
          }`}
          aria-label="Real-time audio frequency spectrum visualizer"
        />

        {/* Center Compact Album Disc in Radial Mode */}
        {mode === 'radial' && (
          <button
            type="button"
            onClick={onTogglePlay}
            className="absolute inset-0 m-auto w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden border-2 transition-transform active:scale-95"
            style={{
              borderColor: 'var(--border-subtle)',
              boxShadow: '0 6px 20px var(--shadow-dark)',
            }}
            aria-label={isPlaying ? 'Pause playback' : 'Resume playback'}
          >
            <ArtworkImage
              src={artwork}
              alt={title}
              className="w-full h-full"
              circular
              spinning={isPlaying}
            />
          </button>
        )}

        {/* Top-left Live Probe Readout or Mode Hint */}
        <div className="pointer-events-none absolute top-2.5 left-3.5 right-3.5 flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
          <span style={{ color: probeReadout ? 'var(--accent)' : 'var(--text-muted)' }}>
            {probeReadout
              ? `${probeReadout.bandLabel ? `${probeReadout.bandLabel} · ` : ''}${probeReadout.freqLabel} · ${probeReadout.levelLabel}`
              : sculptEq
              ? 'Drag vertically on spectrum to shape live EQ'
              : mode === 'bars'
              ? '20 Hz – 20 kHz · Hover to inspect'
              : mode === 'radial'
              ? '360° Mirrored FFT Halo'
              : 'Live Post-EQ Signal'}
          </span>
          {!isPlaying && (
            <span style={{ color: 'var(--text-muted)' }}>Paused</span>
          )}
        </div>
      </div>
    </div>
  );
};
