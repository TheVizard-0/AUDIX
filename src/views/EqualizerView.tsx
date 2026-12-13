import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Headphones,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Power,
  RotateCcw,
  Save,
  Settings2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMediaApp } from '../context/MediaAppContext';
import { EQ_FREQUENCIES, formatFrequencyLabel, HEADPHONE_PROFILES } from '../data/eqPresets';
import { audioDspEngine } from '../services/audioDspEngine';
import type { BandCount } from '../types/media';

const SPECTRUM_BAR_COUNT = 48;

export const EqualizerView: React.FC = () => {
  const {
    eqState,
    allPresets,
    customPresets,
    isPlaying,
    toggleEqEnabled,
    setBandCount,
    setBandGain,
    setPreampDb,
    setBassBoostDb,
    setTrebleDb,
    setVirtualizer,
    setHeadphoneProfile,
    applyPreset,
    resetEqToFlat,
    saveCustomPreset,
    updateCustomPreset,
    duplicatePreset,
    renameCustomPreset,
    deleteCustomPreset,
    toggleQuickAccessPreset,
    exportPresetsJson,
    importPresetsJson,
    showToast,
  } = useMediaApp();

  const [showSaveModal, setShowSaveModal] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [showManager, setShowManager] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const freqs = EQ_FREQUENCIES[eqState.bandCount];
  const activePreset = useMemo(
    () => allPresets.find((p) => p.id === eqState.activePresetId) ?? null,
    [allPresets, eqState.activePresetId]
  );

  const quickAccessPresets = useMemo(
    () =>
      eqState.quickAccessIds
        .map((id) => allPresets.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, 15),
    [eqState.quickAccessIds, allPresets]
  );

  // Real-time 60fps FFT Spectrum Visualizer + Acoustic Response Curve Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const fftBuffer = new Uint8Array(1024);
    const curvePoints = 120;
    const curveFreqs = new Float32Array(curvePoints);
    for (let i = 0; i < curvePoints; i++) {
      // Log scale from 20Hz to 20kHz
      curveFreqs[i] = 20 * Math.pow(1000, i / (curvePoints - 1));
    }

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width > 0 && height > 0) {
        if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
          canvas.width = Math.round(width * dpr);
          canvas.height = Math.round(height * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const styles = getComputedStyle(document.documentElement);
        const accent = styles.getPropertyValue('--accent').trim() || '#4F6DF5';
        const accentSoft = styles.getPropertyValue('--accent-soft').trim() || 'rgba(79,109,245,0.16)';
        const borderSubtle = styles.getPropertyValue('--border-subtle').trim() || 'rgba(148,163,184,0.2)';
        const textMuted = styles.getPropertyValue('--text-muted').trim() || '#64748B';

        ctx.clearRect(0, 0, width, height);

        // Horizontal dB grid lines (+12, +6, 0, -6, -12)
        const padY = 16;
        const usableH = height - padY * 2;
        ctx.strokeStyle = borderSubtle;
        ctx.lineWidth = 1;
        for (let g = 0; g <= 4; g++) {
          const y = padY + (usableH * g) / 4;
          ctx.beginPath();
          ctx.setLineDash(g === 2 ? [] : [3, 4]);
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }
        ctx.setLineDash([]);

        // Live FFT Frequency Spectrum Bars (logarithmically mapped)
        const hasSignal = audioDspEngine.getFrequencyData(fftBuffer);
        const sampleRate = audioDspEngine.getSampleRate();
        const binHz = sampleRate / 2048;

        const barGap = 3;
        const barW = Math.max(2, (width - barGap * (SPECTRUM_BAR_COUNT - 1)) / SPECTRUM_BAR_COUNT);
        ctx.fillStyle = accentSoft;

        for (let i = 0; i < SPECTRUM_BAR_COUNT; i++) {
          const fStart = 20 * Math.pow(1000, i / SPECTRUM_BAR_COUNT);
          const fEnd = 20 * Math.pow(1000, (i + 1) / SPECTRUM_BAR_COUNT);
          const b0 = Math.max(0, Math.floor(fStart / binHz));
          const b1 = Math.min(fftBuffer.length - 1, Math.max(b0, Math.ceil(fEnd / binHz)));
          let maxVal = 0;
          if (hasSignal) {
            for (let b = b0; b <= b1; b++) {
              if (fftBuffer[b] > maxVal) maxVal = fftBuffer[b];
            }
          }
          const norm = maxVal / 255;
          const barH = Math.max(2, norm * (height - 12));
          const x = i * (barW + barGap);
          ctx.beginPath();
          ctx.roundRect(x, height - barH, barW, barH, [3, 3, 0, 0]);
          ctx.fill();
        }

        // Real Biquad EQ Frequency Response Curve
        const responseDb = audioDspEngine.computeResponseCurve(curveFreqs);
        ctx.beginPath();
        for (let i = 0; i < curvePoints; i++) {
          const x = (i / (curvePoints - 1)) * width;
          const clampedDb = Math.max(-15, Math.min(15, responseDb[i]));
          const y = padY + usableH * (0.5 - clampedDb / 30);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = eqState.enabled ? accent : textMuted;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Subtle axis labels
        ctx.fillStyle = textMuted;
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillText('+12 dB', 8, padY - 4);
        ctx.fillText('0 dB', 8, padY + usableH / 2 - 4);
        ctx.fillText('-12 dB', 8, height - 4);
        ctx.fillText('20 Hz', width - 135, height - 4);
        ctx.fillText('1 kHz', width * 0.54, height - 4);
        ctx.fillText('20 kHz', width - 44, height - 4);
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [eqState, isPlaying]);

  const handleExportPresets = () => {
    const json = exportPresetsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sonyra-eq-presets-${new Date().toISOString().slice(0, 10)}.sonyra.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported local EQ preset file (.sonyra.json).');
  };

  return (
    <div className="space-y-6 pb-8">
      <input
        ref={importInputRef}
        type="file"
        accept=".json,.sonyra.json,application/json"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) {
            const text = await file.text();
            const res = importPresetsJson(text);
            if (res.error) showToast(res.error);
          }
          e.target.value = '';
        }}
      />

      {/* Top Control Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Equalizer Studio</h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Real-time {eqState.bandCount}-band parametric DSP · Active preset:{' '}
            <span style={{ color: 'var(--text-primary)' }} className="font-semibold">
              {activePreset ? activePreset.name : 'Custom Unsaved Curve'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={toggleEqEnabled}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap ${
              eqState.enabled ? 'neu-btn-accent' : 'neu-btn'
            }`}
          >
            <Power className="w-4 h-4" />
            {eqState.enabled ? 'Equalizer On' : 'Bypassed'}
          </button>

          {/* 10 / 15 / 31 Band Topology Switcher */}
          <div className="neu-inset p-1 rounded-xl flex items-center gap-1">
            {([10, 15, 31] as BandCount[]).map((count) => {
              const selected = eqState.bandCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => setBandCount(count)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono-tabular font-semibold whitespace-nowrap ${
                    selected ? 'neu-card-sm' : ''
                  }`}
                  style={{ color: selected ? 'var(--accent)' : 'var(--text-secondary)' }}
                >
                  {count}-Band
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={resetEqToFlat}
            className="neu-btn px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          {activePreset && !activePreset.isBuiltIn && (
            <button
              type="button"
              onClick={() => updateCustomPreset(activePreset.id)}
              className="neu-btn px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Update
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setNewPresetName('');
              setShowSaveModal(true);
            }}
            className="neu-btn px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Preset
          </button>

          <button
            type="button"
            onClick={() => setShowManager(true)}
            className="neu-btn px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Presets ({allPresets.length})
          </button>
        </div>
      </div>

      {/* Live Frequency Spectrum Visualizer + Response Curve */}
      <div className="neu-card rounded-3xl p-4 sm:p-5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold">Live Frequency Spectrum & Transfer Curve</span>
          <span className="font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
            {eqState.enabled ? 'Peak Limiter Active · -1.5 dBFS' : 'Direct Unprocessed Signal'}
          </span>
        </div>
        <div className="neu-inset rounded-2xl overflow-hidden h-36 sm:h-44 w-full">
          <canvas ref={canvasRef} className="w-full h-full block" />
        </div>
      </div>

      {/* Quick-Access Presets (Max 15 at a time) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Quick-Access Presets ({quickAccessPresets.length} / 15 slots)
          </p>
          <button
            type="button"
            onClick={() => setShowManager(true)}
            className="text-xs font-semibold"
            style={{ color: 'var(--accent)' }}
          >
            Customize Quick Slots
          </button>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto thin-scroll pb-1">
          {quickAccessPresets.map((preset) => {
            const active = eqState.activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                  active ? 'neu-btn-accent' : 'neu-btn'
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Precision Multi-Band Vertical Fader Console */}
      <div className="neu-card rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold">
            {eqState.bandCount}-Band Graphic Console
          </p>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Double-click any band readout to reset to 0.0 dB
          </p>
        </div>

        <div className="overflow-x-auto thin-scroll pb-2">
          <div
            className="grid gap-2 items-end"
            style={{
              gridTemplateColumns: `repeat(${eqState.bandCount}, minmax(${eqState.bandCount === 31 ? '44px' : '54px'}, 1fr))`,
              minWidth: eqState.bandCount === 31 ? '1420px' : eqState.bandCount === 15 ? '840px' : '580px',
            }}
          >
            {freqs.map((hz, index) => {
              const gain = eqState.gains[index] ?? 0;
              return (
                <div key={`${eqState.bandCount}-${hz}`} className="flex flex-col items-center gap-2.5">
                  <button
                    type="button"
                    onDoubleClick={() => setBandGain(index, 0)}
                    onClick={() => {
                      if (Math.abs(gain) > 0.01) setBandGain(index, 0);
                    }}
                    title="Click or double-click to reset band to 0 dB"
                    className="text-[11px] font-mono-tabular font-medium h-5 flex items-center justify-center"
                    style={{
                      color:
                        Math.abs(gain) > 0.1 && eqState.enabled
                          ? 'var(--accent)'
                          : 'var(--text-muted)',
                    }}
                  >
                    {gain > 0 ? `+${gain.toFixed(1)}` : gain.toFixed(1)}
                  </button>

                  {/* Vertical Slider Track */}
                  <div className="h-44 w-9 flex items-center justify-center neu-inset rounded-2xl py-2">
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={gain}
                      disabled={!eqState.enabled}
                      onChange={(e) => setBandGain(index, Number(e.target.value))}
                      className="neu-range w-36 -rotate-90 disabled:opacity-45"
                      aria-label={`${formatFrequencyLabel(hz)} Hz band gain`}
                    />
                  </div>

                  <span className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-secondary)' }}>
                    {formatFrequencyLabel(hz)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Additional Audio Processing Controls + Headphone Sound Profiles */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 neu-card rounded-3xl p-5 space-y-5">
          <h2 className="text-base font-bold">Mastering & Spatial Controls</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {/* Preamp */}
            <div className="neu-card-sm rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Preamp Gain</span>
                <span className="font-mono-tabular font-semibold" style={{ color: 'var(--accent)' }}>
                  {eqState.preampDb >= 0 ? '+' : ''}
                  {eqState.preampDb.toFixed(1)} dB
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={eqState.preampDb}
                disabled={!eqState.enabled}
                onChange={(e) => setPreampDb(Number(e.target.value))}
                className="neu-range w-full disabled:opacity-45"
                aria-label="Preamp Gain"
              />
            </div>

            {/* Bass Boost */}
            <div className="neu-card-sm rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Bass Boost (80 Hz Shelf)</span>
                <span className="font-mono-tabular font-semibold" style={{ color: 'var(--accent)' }}>
                  +{eqState.bassBoostDb.toFixed(1)} dB
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={0.5}
                value={eqState.bassBoostDb}
                disabled={!eqState.enabled}
                onChange={(e) => setBassBoostDb(Number(e.target.value))}
                className="neu-range w-full disabled:opacity-45"
                aria-label="Bass Boost"
              />
            </div>

            {/* Treble Control */}
            <div className="neu-card-sm rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Treble Control (10 kHz Shelf)</span>
                <span className="font-mono-tabular font-semibold" style={{ color: 'var(--accent)' }}>
                  {eqState.trebleDb >= 0 ? '+' : ''}
                  {eqState.trebleDb.toFixed(1)} dB
                </span>
              </div>
              <input
                type="range"
                min={-6}
                max={12}
                step={0.5}
                value={eqState.trebleDb}
                disabled={!eqState.enabled}
                onChange={(e) => setTrebleDb(Number(e.target.value))}
                className="neu-range w-full disabled:opacity-45"
                aria-label="Treble Control"
              />
            </div>

            {/* Virtualizer / Stereo Enhancement */}
            <div className="neu-card-sm rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Virtualizer & Stereo Width</span>
                <span className="font-mono-tabular font-semibold" style={{ color: 'var(--accent)' }}>
                  {eqState.virtualizer}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={eqState.virtualizer}
                disabled={!eqState.enabled}
                onChange={(e) => setVirtualizer(Number(e.target.value))}
                className="neu-range w-full disabled:opacity-45"
                aria-label="Stereo Virtualizer"
              />
            </div>
          </div>
        </div>

        {/* Headphone-Friendly Sound Profiles */}
        <div className="lg:col-span-5 neu-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Headphone Profiles</h2>
            <Headphones className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          </div>
          <div className="space-y-2.5">
            {HEADPHONE_PROFILES.map((hp) => {
              const selected = eqState.headphoneProfile === hp.id;
              return (
                <button
                  key={hp.id}
                  type="button"
                  onClick={() => setHeadphoneProfile(hp.id)}
                  className={`w-full rounded-2xl p-3.5 text-left transition-all ${
                    selected ? 'neu-inset' : 'neu-btn'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-sm font-semibold"
                      style={{ color: selected ? 'var(--accent)' : 'var(--text-primary)' }}
                    >
                      {hp.name}
                    </span>
                    <span className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                      {selected ? 'Active' : 'Select'}
                    </span>
                  </div>
                  <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                    {hp.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Save Custom Preset Modal */}
      {showSaveModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'var(--overlay-scrim)' }}
          onClick={() => setShowSaveModal(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveCustomPreset(newPresetName);
              setShowSaveModal(false);
            }}
            className="neu-card w-full max-w-md rounded-3xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Save Custom EQ Preset</h3>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="neu-btn w-9 h-9 rounded-full flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Stores all {eqState.bandCount} frequency bands, preamp, bass boost, treble, stereo width, and headphone profile offline.
            </p>
            <input
              type="text"
              autoFocus
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="e.g., Late Night Studio, Sennheiser Warmth..."
              className="neu-inset rounded-xl px-4 py-3 text-sm w-full focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="neu-btn px-4 py-2.5 rounded-xl text-xs font-medium"
              >
                Cancel
              </button>
              <button type="submit" className="neu-btn-accent px-5 py-2.5 rounded-xl text-xs font-semibold">
                Save Offline
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full Preset Manager & Local Import/Export Modal */}
      {showManager && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6"
          style={{ backgroundColor: 'var(--overlay-scrim)' }}
          onClick={() => setShowManager(false)}
        >
          <div
            className="neu-card w-full sm:max-w-2xl max-h-[85vh] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 flex items-center justify-between border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <h3 className="text-base font-bold">Preset Library & Quick-Access Slots</h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  10 Built-In · {customPresets.length} Custom (Unlimited) · {eqState.quickAccessIds.length} / 15 Pinned to Quick Access
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowManager(false)}
                className="neu-btn w-9 h-9 rounded-full flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-3 flex flex-wrap items-center gap-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={handleExportPresets}
                className="neu-btn px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export Local .sonyra.json
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="neu-btn px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Local Preset File
              </button>
            </div>

            <div className="overflow-y-auto thin-scroll p-5 space-y-2.5">
              {allPresets.map((preset) => {
                const isPinned = eqState.quickAccessIds.includes(preset.id);
                const isSelected = eqState.activePresetId === preset.id;
                return (
                  <div
                    key={preset.id}
                    className={`rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                      isSelected ? 'neu-inset' : 'neu-card-sm'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      {renamingId === preset.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            className="neu-inset rounded-lg px-2.5 py-1 text-xs flex-1"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              renameCustomPreset(preset.id, renameDraft);
                              setRenamingId(null);
                            }}
                            className="neu-btn-accent px-3 py-1 rounded-lg text-xs font-semibold"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => applyPreset(preset.id)}
                          className="text-left block w-full"
                        >
                          <p
                            className="text-sm font-semibold truncate"
                            style={{ color: isSelected ? 'var(--accent)' : 'var(--text-primary)' }}
                          >
                            {preset.name}
                          </p>
                          <p className="text-xs font-mono-tabular mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {preset.isBuiltIn ? 'Built-In' : 'Custom'} · {preset.bandCount}-Band · Preamp{' '}
                            {preset.preampDb >= 0 ? '+' : ''}
                            {preset.preampDb} dB
                          </p>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleQuickAccessPreset(preset.id)}
                        className="neu-btn px-2.5 h-8 rounded-lg flex items-center gap-1 text-xs font-medium"
                        style={{ color: isPinned ? 'var(--accent)' : 'var(--text-secondary)' }}
                        title={isPinned ? 'Unpin from quick access' : 'Pin to quick access (max 15)'}
                      >
                        {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                        {isPinned ? 'Pinned' : 'Pin'}
                      </button>

                      <button
                        type="button"
                        onClick={() => duplicatePreset(preset.id)}
                        className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center"
                        title="Duplicate preset"
                        aria-label="Duplicate preset"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      {!preset.isBuiltIn && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(preset.id);
                              setRenameDraft(preset.name);
                            }}
                            className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center"
                            title="Rename custom preset"
                            aria-label="Rename custom preset"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteCustomPreset(preset.id)}
                            className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center"
                            title="Delete custom preset"
                            aria-label="Delete custom preset"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
