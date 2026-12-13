import { EQ_FREQUENCIES, HEADPHONE_PROFILES } from '../data/eqPresets';
import type { BandCount, EqualizerState } from '../types/media';

/**
 * Real-time Web Audio API DSP Engine for SONYRA.
 * Signal Flow:
 *   MediaElementSource -> PreampGain -> [10|15|31 Peaking BiquadFilters]
 *   -> BassShelf(80Hz) -> TrebleShelf(10kHz)
 *   -> HeadphoneProfile (LowShelf + MidPeak + HighShelf)
 *   -> Mid/Side Stereo Virtualizer Matrix
 *   -> Soft Limiter (DynamicsCompressorNode)
 *   -> AnalyserNode (FFT 2048) -> MasterGain -> Destination
 */
class AudioDspEngine {
  private ctx: AudioContext | null = null;
  private sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

  private inputBus: GainNode | null = null;
  private preampNode: GainNode | null = null;
  private bandNodes: BiquadFilterNode[] = [];
  private bassNode: BiquadFilterNode | null = null;
  private trebleNode: BiquadFilterNode | null = null;
  private hpLowNode: BiquadFilterNode | null = null;
  private hpMidNode: BiquadFilterNode | null = null;
  private hpHighNode: BiquadFilterNode | null = null;

  // Mid/Side stereo width nodes
  private splitter: ChannelSplitterNode | null = null;
  private merger: ChannelMergerNode | null = null;
  private lToMid: GainNode | null = null;
  private rToMid: GainNode | null = null;
  private lToSide: GainNode | null = null;
  private rToSide: GainNode | null = null;
  private midBus: GainNode | null = null;
  private sideBus: GainNode | null = null;
  private sideToL: GainNode | null = null;
  private sideToR: GainNode | null = null;
  private midToL: GainNode | null = null;
  private midToR: GainNode | null = null;

  private limiterNode: DynamicsCompressorNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;

  private currentBandCount: BandCount = 10;
  private lastAppliedState: EqualizerState | null = null;
  private masterVolume = 1;

  private getQForBandCount(count: BandCount): number {
    if (count === 31) return 4.3;
    if (count === 15) return 2.1;
    return 1.41;
  }

  public ensureInitialized(initialState?: EqualizerState): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.buildGraph(initialState?.bandCount ?? 10);
      if (initialState) {
        this.applyEqualizerState(initialState);
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public attachMediaElement(el: HTMLMediaElement, state?: EqualizerState): void {
    const ctx = this.ensureInitialized(state);
    if (!ctx || !this.inputBus) return;
    if (this.sources.has(el)) return;
    try {
      const source = ctx.createMediaElementSource(el);
      source.connect(this.inputBus);
      this.sources.set(el, source);
    } catch {
      // Already attached or unsupported element state
    }
  }

  private buildGraph(bandCount: BandCount): void {
    if (!this.ctx) return;
    const ctx = this.ctx;

    this.inputBus = ctx.createGain();
    this.preampNode = ctx.createGain();
    this.bassNode = ctx.createBiquadFilter();
    this.bassNode.type = 'lowshelf';
    this.bassNode.frequency.value = 80;

    this.trebleNode = ctx.createBiquadFilter();
    this.trebleNode.type = 'highshelf';
    this.trebleNode.frequency.value = 10000;

    this.hpLowNode = ctx.createBiquadFilter();
    this.hpLowNode.type = 'lowshelf';
    this.hpLowNode.frequency.value = 90;

    this.hpMidNode = ctx.createBiquadFilter();
    this.hpMidNode.type = 'peaking';
    this.hpMidNode.frequency.value = 2800;
    this.hpMidNode.Q.value = 1.1;

    this.hpHighNode = ctx.createBiquadFilter();
    this.hpHighNode.type = 'highshelf';
    this.hpHighNode.frequency.value = 9500;

    // Mid/Side Stereo Virtualizer Matrix
    this.splitter = ctx.createChannelSplitter(2);
    this.merger = ctx.createChannelMerger(2);

    this.lToMid = ctx.createGain();
    this.rToMid = ctx.createGain();
    this.lToMid.gain.value = 0.5;
    this.rToMid.gain.value = 0.5;

    this.lToSide = ctx.createGain();
    this.rToSide = ctx.createGain();
    this.lToSide.gain.value = 0.5;
    this.rToSide.gain.value = -0.5;

    this.midBus = ctx.createGain();
    this.sideBus = ctx.createGain();
    this.midBus.gain.value = 1.0;
    this.sideBus.gain.value = 1.0;

    this.midToL = ctx.createGain();
    this.midToR = ctx.createGain();
    this.midToL.gain.value = 1.0;
    this.midToR.gain.value = 1.0;

    this.sideToL = ctx.createGain();
    this.sideToR = ctx.createGain();
    this.sideToL.gain.value = 1.0;
    this.sideToR.gain.value = -1.0;

    // Transparent Anti-Clipping Peak Limiter
    this.limiterNode = ctx.createDynamicsCompressor();
    this.limiterNode.threshold.value = -1.5;
    this.limiterNode.knee.value = 6;
    this.limiterNode.ratio.value = 12;
    this.limiterNode.attack.value = 0.003;
    this.limiterNode.release.value = 0.08;

    this.analyserNode = ctx.createAnalyser();
    this.analyserNode.fftSize = 2048;
    this.analyserNode.smoothingTimeConstant = 0.8;
    this.analyserNode.minDecibels = -88;
    this.analyserNode.maxDecibels = -10;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.masterVolume;

    // Wire fixed post-EQ stage
    this.bassNode.connect(this.trebleNode);
    this.trebleNode.connect(this.hpLowNode);
    this.hpLowNode.connect(this.hpMidNode);
    this.hpMidNode.connect(this.hpHighNode);
    this.hpHighNode.connect(this.splitter);

    this.splitter.connect(this.lToMid, 0);
    this.splitter.connect(this.rToMid, 1);
    this.lToMid.connect(this.midBus);
    this.rToMid.connect(this.midBus);

    this.splitter.connect(this.lToSide, 0);
    this.splitter.connect(this.rToSide, 1);
    this.lToSide.connect(this.sideBus);
    this.rToSide.connect(this.sideBus);

    this.midBus.connect(this.midToL);
    this.midBus.connect(this.midToR);
    this.sideBus.connect(this.sideToL);
    this.sideBus.connect(this.sideToR);

    this.midToL.connect(this.merger, 0, 0);
    this.sideToL.connect(this.merger, 0, 0);
    this.midToR.connect(this.merger, 0, 1);
    this.sideToR.connect(this.merger, 0, 1);

    this.merger.connect(this.limiterNode);
    this.limiterNode.connect(this.analyserNode);
    this.analyserNode.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    this.inputBus.connect(this.preampNode);
    this.rebuildBandChain(bandCount);
  }

  private rebuildBandChain(bandCount: BandCount): void {
    if (!this.ctx || !this.preampNode || !this.bassNode) return;
    try {
      this.preampNode.disconnect();
    } catch {
      // Ignore if not connected
    }
    for (const node of this.bandNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }

    const freqs = EQ_FREQUENCIES[bandCount];
    const q = this.getQForBandCount(bandCount);
    this.bandNodes = freqs.map((freq) => {
      const f = this.ctx!.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = freq;
      f.Q.value = q;
      f.gain.value = 0;
      return f;
    });

    let prev: AudioNode = this.preampNode;
    for (const node of this.bandNodes) {
      prev.connect(node);
      prev = node;
    }
    prev.connect(this.bassNode);
    this.currentBandCount = bandCount;
  }

  public applyEqualizerState(state: EqualizerState): void {
    this.lastAppliedState = state;
    if (!this.ctx || !this.preampNode || !this.bassNode || !this.trebleNode || !this.sideBus) {
      return;
    }

    if (this.currentBandCount !== state.bandCount) {
      this.rebuildBandChain(state.bandCount);
    }

    const now = this.ctx.currentTime;
    const ramp = 0.025;

    if (!state.enabled) {
      this.preampNode.gain.setTargetAtTime(1.0, now, ramp);
      for (const node of this.bandNodes) {
        node.gain.setTargetAtTime(0, now, ramp);
      }
      this.bassNode.gain.setTargetAtTime(0, now, ramp);
      this.trebleNode.gain.setTargetAtTime(0, now, ramp);
      this.hpLowNode?.gain.setTargetAtTime(0, now, ramp);
      this.hpMidNode?.gain.setTargetAtTime(0, now, ramp);
      this.hpHighNode?.gain.setTargetAtTime(0, now, ramp);
      this.sideBus.gain.setTargetAtTime(1.0, now, ramp);
      return;
    }

    const preampLinear = Math.pow(10, state.preampDb / 20);
    this.preampNode.gain.setTargetAtTime(preampLinear, now, ramp);

    this.bandNodes.forEach((node, idx) => {
      const gainDb = state.gains[idx] ?? 0;
      node.gain.setTargetAtTime(Math.max(-12, Math.min(12, gainDb)), now, ramp);
    });

    this.bassNode.gain.setTargetAtTime(state.bassBoostDb, now, ramp);
    this.trebleNode.gain.setTargetAtTime(state.trebleDb, now, ramp);

    const hp = HEADPHONE_PROFILES.find((p) => p.id === state.headphoneProfile) ?? HEADPHONE_PROFILES[0];
    this.hpLowNode?.gain.setTargetAtTime(hp.lowShelfDb, now, ramp);
    this.hpMidNode?.gain.setTargetAtTime(hp.midPresenceDb, now, ramp);
    this.hpHighNode?.gain.setTargetAtTime(hp.highShelfDb, now, ramp);

    // Stereo virtualizer widens side signal cleanly from 1.0 (0%) up to 1.85 (100%)
    const stereoWidth = 1.0 + (state.virtualizer / 100) * 0.85;
    this.sideBus.gain.setTargetAtTime(stereoWidth, now, ramp);
  }

  public setMasterVolume(vol: number, rampSec = 0.03): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, rampSec);
    }
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyserNode) {
      target.fill(0);
      return false;
    }
    this.analyserNode.getByteFrequencyData(target);
    return true;
  }

  public getTimeDomainData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyserNode) {
      target.fill(128);
      return false;
    }
    this.analyserNode.getByteTimeDomainData(target);
    return true;
  }

  public getSampleRate(): number {
    return this.ctx?.sampleRate ?? 44100;
  }

  public getState(): EqualizerState | null {
    return this.lastAppliedState;
  }

  /**
   * Computes exact combined frequency response (dB) across an array of frequencies
   * using Web Audio BiquadFilterNode.getFrequencyResponse().
   */
  public computeResponseCurve(frequencies: Float32Array<ArrayBuffer>): Float32Array {
    const totalDb = new Float32Array(frequencies.length);
    const state = this.lastAppliedState;
    if (!state || !state.enabled) {
      return totalDb;
    }
    if (!this.ctx) {
      // Analytical approximation before AudioContext user gesture
      const bandFreqs = EQ_FREQUENCIES[state.bandCount];
      const q = this.getQForBandCount(state.bandCount);
      for (let i = 0; i < frequencies.length; i++) {
        const f = frequencies[i];
        let db = state.preampDb;
        for (let b = 0; b < bandFreqs.length; b++) {
          const g = state.gains[b] ?? 0;
          if (Math.abs(g) < 0.01) continue;
          const octDist = Math.log2(f / bandFreqs[b]);
          const bw = 1.4 / q;
          db += g * Math.exp(-(octDist * octDist) / (2 * bw * bw));
        }
        if (f < 140) db += state.bassBoostDb * (1 - f / 140) * 0.85;
        if (f > 6000) db += state.trebleDb * Math.min(1, (f - 6000) / 10000) * 0.85;
        totalDb[i] = Math.max(-18, Math.min(18, db));
      }
      return totalDb;
    }

    const mag = new Float32Array(frequencies.length);
    const phase = new Float32Array(frequencies.length);
    totalDb.fill(state.preampDb);

    const activeFilters: BiquadFilterNode[] = [
      ...this.bandNodes,
      ...(this.bassNode ? [this.bassNode] : []),
      ...(this.trebleNode ? [this.trebleNode] : []),
      ...(this.hpLowNode ? [this.hpLowNode] : []),
      ...(this.hpMidNode ? [this.hpMidNode] : []),
      ...(this.hpHighNode ? [this.hpHighNode] : []),
    ];

    for (const filter of activeFilters) {
      filter.getFrequencyResponse(frequencies, mag, phase);
      for (let i = 0; i < frequencies.length; i++) {
        const m = Math.max(1e-5, mag[i]);
        totalDb[i] += 20 * Math.log10(m);
      }
    }

    for (let i = 0; i < totalDb.length; i++) {
      totalDb[i] = Math.max(-18, Math.min(18, totalDb[i]));
    }
    return totalDb;
  }
}

export const audioDspEngine = new AudioDspEngine();
