import { BikeSpec, GameSettings } from './types';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Generates a seamlessly looping, physically modeled 4-cylinder exhaust waveform
 * using individual asymmetric combustion pressure pulses, per-cylinder unevenness,
 * exhaust-valve noise puffs, and circular titanium-pipe comb resonance.
 */
function buildCombustionLoop(
  ctx: AudioContext,
  opts: {
    baseRpm: number;
    cycles: number;
    layout: BikeSpec['engineLayout'];
    aggression: number; // 0.35 idle -> 1.0 full scream
    valveNoise: number; // 0..1 breathy mechanical rasp
    pipeDelayMs: number;
    pipeFeedback: number;
  },
): AudioBuffer {
  const sr = ctx.sampleRate;
  // Each 4-stroke cycle = 2 crankshaft revolutions = 4 cylinder firings
  const exactSamplesPerCycle = (sr * 120) / opts.baseRpm;
  const totalSamples = Math.max(2048, Math.round(exactSamplesPerCycle * opts.cycles));
  const buf = ctx.createBuffer(1, totalSamples, sr);
  const out = buf.getChannelData(0);

  // Authentic uneven firing intervals (0..1 within one 2-rev 4-stroke cycle)
  let intervals: [number, number, number, number] = [0.0, 0.25, 0.5, 0.75];
  let cylGains: [number, number, number, number] = [1.0, 0.9, 1.08, 0.94];
  let cylJitter: [number, number, number, number] = [0.0, 0.005, -0.004, 0.003];

  if (opts.layout === 'inline4_cp') {
    // Yamaha R1 crossplane 270°-180°-90°-180° uneven firing intervals
    intervals = [0.0, 0.375, 0.625, 0.75];
    cylGains = [1.08, 0.94, 1.02, 0.9];
  } else if (opts.layout === 'v4' || opts.layout === 'v4_compact') {
    // Ducati/Aprilia V4 twin-pulse growl
    intervals = [0.0, 0.14, 0.5, 0.64];
    cylGains = [1.1, 0.88, 1.04, 0.92];
  } else if (opts.layout === 'inline4_tour') {
    cylGains = [1.0, 0.97, 1.02, 0.98];
    cylJitter = [0, 0.002, -0.002, 0.001];
  }

  // Deterministic pseudo-random generator for crisp repeatable mechanical texture
  let seed = 1337 + Math.round(opts.baseRpm);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const samplesPerCycle = totalSamples / opts.cycles;
  // Shorter pulses at higher RPM blend into a tight screaming roar; longer at idle chop!
  const pulseWidth = samplesPerCycle * (0.14 + (1 - opts.aggression) * 0.08);
  const ringFreq = 190 + opts.aggression * 460;

  for (let cyc = 0; cyc < opts.cycles; cyc++) {
    const cycGainVar = 0.92 + rand() * 0.16;
    for (let c = 0; c < 4; c++) {
      const startPos =
        (cyc + intervals[c] + cylJitter[c] + (rand() - 0.5) * 0.005) * samplesPerCycle;
      const amp = cylGains[c] * cycGainVar * (0.88 + rand() * 0.24);
      const decaySamples = pulseWidth * (0.88 + rand() * 0.26);
      const span = Math.min(totalSamples, Math.ceil(decaySamples * 4.5));

      for (let k = 0; k < span; k++) {
        const idx = ((Math.floor(startPos) + k) % totalSamples + totalSamples) % totalSamples;
        const u = k / decaySamples;
        // Sharp asymmetric combustion pressure spike (fast attack, woody exponential decay)
        const attack = Math.min(1, u * 5.2);
        const env = attack * Math.exp(-u * 1.42);
        // Subtle exhaust header ringing (no pure musical sine beep)
        const headerWave =
          Math.sin((2 * Math.PI * ringFreq * k) / sr) * 0.34 +
          Math.sin((2 * Math.PI * ringFreq * 1.87 * k) / sr) * 0.16;
        // Valve opening turbulent air crackle synced to the pulse
        const noiseBurst = (rand() * 2 - 1) * Math.exp(-u * 2.1) * opts.valveNoise;
        const sample = (env * (0.72 + headerWave) + noiseBurst) * amp;
        out[idx] += sample;
      }
    }
  }

  // Circular titanium exhaust pipe comb reflection (runs twice to wrap seamlessly!)
  const delaySamples = Math.max(12, Math.round((opts.pipeDelayMs / 1000) * sr));
  const pipe = new Float32Array(totalSamples);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < totalSamples; i++) {
      const prevIdx = (i - delaySamples + totalSamples) % totalSamples;
      pipe[i] = out[i] + pipe[prevIdx] * opts.pipeFeedback;
    }
  }

  // Warm soft saturation + gentle circular low-pass smoothing to kill digital harshness
  let maxAbs = 0.001;
  const shaped = new Float32Array(totalSamples);
  const smoothA = 0.26 + (1 - opts.aggression) * 0.28;
  let lp = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < totalSamples; i++) {
      const s = Math.tanh(pipe[i] * (0.55 + opts.aggression * 0.45));
      lp = lp + (s - lp) * (1 - smoothA);
      shaped[i] = lp;
      if (pass === 1 && Math.abs(lp) > maxAbs) maxAbs = Math.abs(lp);
    }
  }

  const norm = 0.85 / maxAbs;
  for (let i = 0; i < totalSamples; i++) {
    out[i] = shaped[i] * norm;
  }

  return buf;
}

/**
 * Generates a seamlessly looping, physically modeled Kawasaki Ninja H2R
 * centrifugal supercharger impeller & planetary gear whine buffer.
 * Blends blade-chopped rushing air with subtle straight-cut gear mesh so it
 * screams like a real 130,000 RPM ram-air blower instead of a sterile synth wave.
 */
function buildSuperchargerLoop(ctx: AudioContext, baseRpm: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const durationSec = 0.5;
  const totalSamples = Math.round(sr * durationSec);
  const buf = ctx.createBuffer(1, totalSamples, sr);
  const out = buf.getChannelData(0);

  // Integer cycle counts guarantee a 100% click-free seamless loop
  // ~1,650 Hz impeller whistle & ~2,475 Hz planetary gear tooth harmonic at baseRpm = 7,000
  const impellerCycles = Math.round(1650 * durationSec); // 825 cycles / 0.5s
  const gearCycles = Math.round(2475 * durationSec); // 1238 cycles / 0.5s
  const shaftCycles = Math.round((baseRpm / 60) * durationSec); // mechanical shaft wobble

  let seed = 4242;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let airLp = 0;
  let maxAbs = 0.001;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / totalSamples;
    const shaftMod = 0.88 + 0.12 * Math.sin(2 * Math.PI * shaftCycles * t);
    const bladeEnv = 0.62 + 0.38 * Math.sin(2 * Math.PI * impellerCycles * t);

    // Filtered rushing intake air chopped by impeller blades
    const white = rand() * 2 - 1;
    airLp = airLp * 0.45 + white * 0.55;
    const choppedAir = airLp * bladeEnv * 0.58;

    // Subtle mechanical impeller + straight-cut planetary gear whine (warm & rounded)
    const impTone = Math.sin(2 * Math.PI * impellerCycles * t) * 0.34;
    const gearTone = Math.sin(2 * Math.PI * gearCycles * t) * 0.18;
    const halfCycles = Math.round(impellerCycles * 0.5);
    const halfWhine = Math.sin(2 * Math.PI * halfCycles * t) * 0.14;

    const s = Math.tanh((choppedAir + (impTone + gearTone + halfWhine) * shaftMod) * 1.15);
    out[i] = s;
    if (Math.abs(s) > maxAbs) maxAbs = Math.abs(s);
  }

  const norm = 0.78 / maxAbs;
  for (let i = 0; i < totalSamples; i++) {
    out[i] *= norm;
  }
  return buf;
}

/**
 * Physically modeled multi-loop superbike sound engine.
 * Crossfades seamless procedural 4-cylinder combustion loops across idle, mid,
 * and high-RPM ranges with real pitch scaling, filtered air-whistle supercharger,
 * and realistic pressurized-air blow-off flutter on throttle lift.
 */
export class SuperbikeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private fxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private idleSrc: AudioBufferSourceNode | null = null;
  private midSrc: AudioBufferSourceNode | null = null;
  private highSrc: AudioBufferSourceNode | null = null;
  private idleGain: GainNode | null = null;
  private midGain: GainNode | null = null;
  private highGain: GainNode | null = null;
  private toneFilter: BiquadFilterNode | null = null;

  // Filtered-noise air supercharger whine + physically modeled impeller loop
  private scAirFilter: BiquadFilterNode | null = null;
  private scAirFilter2: BiquadFilterNode | null = null;
  private scRushFilter: BiquadFilterNode | null = null;
  private scAirGain: GainNode | null = null;
  private scLoopSrc: AudioBufferSourceNode | null = null;
  private scLoopGain: GainNode | null = null;
  private scBaseRpm = 7000;
  private boostPressure = 0;

  private noiseBuf: AudioBuffer | null = null;
  private windNoiseGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private brakeGain: GainNode | null = null;
  private musicOscA: OscillatorNode | null = null;
  private musicOscB: OscillatorNode | null = null;

  private idleBaseRpm = 1800;
  private midBaseRpm = 6200;
  private highBaseRpm = 11800;

  private prevThrottle = 0;
  private peakThrottleRecent = 0;
  private lastFlutterTime = 0;
  private lastPopTime = 0;

  private builtLayout: BikeSpec['engineLayout'] | null = null;
  private started = false;
  private muted = false;
  private currentBike: BikeSpec | null = null;
  private settings: GameSettings | null = null;

  public unlock(settings: GameSettings, bike: BikeSpec): void {
    this.settings = settings;
    this.currentBike = bike;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.buildGraph(bike.engineLayout);
    } else if (this.builtLayout !== bike.engineLayout) {
      this.rebuildCombustionLoops(bike.engineLayout);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.started = true;
    this.applySettings(settings);
  }

  private buildGraph(layout: BikeSpec['engineLayout']): void {
    if (!this.ctx) return;
    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.72;
    this.masterGain.connect(ctx.destination);

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 20;
    comp.ratio.value = 4.0;
    comp.attack.value = 0.004;
    comp.release.value = 0.1;
    comp.connect(this.masterGain);

    this.engineBus = ctx.createGain();
    this.engineBus.gain.value = 0;
    this.engineBus.connect(comp);

    // Warm muffler low-pass keeps the exhaust raw and realistic instead of fizzy
    this.toneFilter = ctx.createBiquadFilter();
    this.toneFilter.type = 'lowpass';
    this.toneFilter.frequency.value = 1800;
    this.toneFilter.Q.value = 0.75;
    this.toneFilter.connect(this.engineBus);

    // Subtle chest-thump body shelf
    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 140;
    lowShelf.gain.value = 4.5;
    lowShelf.connect(this.toneFilter);

    this.idleGain = ctx.createGain();
    this.midGain = ctx.createGain();
    this.highGain = ctx.createGain();
    this.idleGain.gain.value = 1;
    this.midGain.gain.value = 0;
    this.highGain.gain.value = 0;

    this.idleGain.connect(lowShelf);
    this.midGain.connect(lowShelf);
    this.highGain.connect(lowShelf);

    this.rebuildCombustionLoops(layout);

    // Looping pink-ish noise buffer for realistic air supercharger, wind, brakes, pops
    const bufferLen = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    let b0 = 0;
    for (let i = 0; i < bufferLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.92 * b0 + white * 0.08;
      data[i] = b0 * 2.0 + white * 0.35;
    }

    // Realistic H2R impeller air-whistle + ram-air duct rush
    const scNoiseSrc = ctx.createBufferSource();
    scNoiseSrc.buffer = this.noiseBuf;
    scNoiseSrc.loop = true;

    this.scAirFilter = ctx.createBiquadFilter();
    this.scAirFilter.type = 'bandpass';
    this.scAirFilter.frequency.value = 1850;
    this.scAirFilter.Q.value = 11.5;

    this.scAirFilter2 = ctx.createBiquadFilter();
    this.scAirFilter2.type = 'bandpass';
    this.scAirFilter2.frequency.value = 2800;
    this.scAirFilter2.Q.value = 13.0;

    this.scRushFilter = ctx.createBiquadFilter();
    this.scRushFilter.type = 'bandpass';
    this.scRushFilter.frequency.value = 4200;
    this.scRushFilter.Q.value = 2.2;

    this.scAirGain = ctx.createGain();
    this.scAirGain.gain.value = 0;

    const airWhistleMix = ctx.createGain();
    airWhistleMix.gain.value = 1.25;
    const rushMix = ctx.createGain();
    rushMix.gain.value = 0.42;

    scNoiseSrc.connect(this.scAirFilter).connect(airWhistleMix);
    scNoiseSrc.connect(this.scAirFilter2).connect(airWhistleMix);
    scNoiseSrc.connect(this.scRushFilter).connect(rushMix);
    airWhistleMix.connect(this.scAirGain);
    rushMix.connect(this.scAirGain);
    this.scAirGain.connect(this.engineBus);
    scNoiseSrc.start();

    // Physically modeled H2R centrifugal impeller + planetary gear loop (cuts right over exhaust!)
    const scLoopBuf = buildSuperchargerLoop(ctx, this.scBaseRpm);
    this.scLoopSrc = ctx.createBufferSource();
    this.scLoopSrc.buffer = scLoopBuf;
    this.scLoopSrc.loop = true;
    const scHighPass = ctx.createBiquadFilter();
    scHighPass.type = 'highpass';
    scHighPass.frequency.value = 900;
    this.scLoopGain = ctx.createGain();
    this.scLoopGain.gain.value = 0;
    this.scLoopSrc.connect(scHighPass).connect(this.scLoopGain).connect(this.engineBus);
    this.scLoopSrc.start();

    // FX bus
    this.fxGain = ctx.createGain();
    this.fxGain.gain.value = 0.65;
    this.fxGain.connect(comp);

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuf;
    windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 300;
    this.windFilter.Q.value = 0.85;
    this.windNoiseGain = ctx.createGain();
    this.windNoiseGain.gain.value = 0;
    windSrc.connect(this.windFilter).connect(this.windNoiseGain).connect(this.fxGain);
    windSrc.start();

    const brakeSrc = ctx.createBufferSource();
    brakeSrc.buffer = this.noiseBuf;
    brakeSrc.loop = true;
    const brakeFilter = ctx.createBiquadFilter();
    brakeFilter.type = 'bandpass';
    brakeFilter.frequency.value = 2100;
    brakeFilter.Q.value = 3.2;
    this.brakeGain = ctx.createGain();
    this.brakeGain.gain.value = 0;
    brakeSrc.connect(brakeFilter).connect(this.brakeGain).connect(this.fxGain);
    brakeSrc.start();

    // Very subtle ambient studio bed (Music slider)
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0;
    const mFilter = ctx.createBiquadFilter();
    mFilter.type = 'lowpass';
    mFilter.frequency.value = 220;
    this.musicOscA = ctx.createOscillator();
    this.musicOscA.type = 'triangle';
    this.musicOscA.frequency.value = 55;
    this.musicOscB = ctx.createOscillator();
    this.musicOscB.type = 'triangle';
    this.musicOscB.frequency.value = 82.4;
    this.musicOscA.connect(mFilter);
    this.musicOscB.connect(mFilter);
    mFilter.connect(this.musicGain);
    this.musicGain.connect(this.masterGain);
    this.musicOscA.start();
    this.musicOscB.start();
  }

  private rebuildCombustionLoops(layout: BikeSpec['engineLayout']): void {
    if (!this.ctx || !this.idleGain || !this.midGain || !this.highGain) return;
    const ctx = this.ctx;

    for (const src of [this.idleSrc, this.midSrc, this.highSrc]) {
      if (src) {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // ignore
        }
      }
    }

    const idleBuf = buildCombustionLoop(ctx, {
      baseRpm: this.idleBaseRpm,
      cycles: 6,
      layout,
      aggression: 0.3,
      valveNoise: 0.16,
      pipeDelayMs: 6.4,
      pipeFeedback: 0.34,
    });
    const midBuf = buildCombustionLoop(ctx, {
      baseRpm: this.midBaseRpm,
      cycles: 10,
      layout,
      aggression: 0.66,
      valveNoise: 0.24,
      pipeDelayMs: 4.1,
      pipeFeedback: 0.38,
    });
    const highBuf = buildCombustionLoop(ctx, {
      baseRpm: this.highBaseRpm,
      cycles: 14,
      layout,
      aggression: 0.96,
      valveNoise: 0.30,
      pipeDelayMs: 2.6,
      pipeFeedback: 0.32,
    });

    this.idleSrc = ctx.createBufferSource();
    this.idleSrc.buffer = idleBuf;
    this.idleSrc.loop = true;
    this.idleSrc.connect(this.idleGain);
    this.idleSrc.start();

    this.midSrc = ctx.createBufferSource();
    this.midSrc.buffer = midBuf;
    this.midSrc.loop = true;
    this.midSrc.connect(this.midGain);
    this.midSrc.start();

    this.highSrc = ctx.createBufferSource();
    this.highSrc.buffer = highBuf;
    this.highSrc.loop = true;
    this.highSrc.connect(this.highGain);
    this.highSrc.start();

    this.builtLayout = layout;
  }

  public setBike(bike: BikeSpec): void {
    this.currentBike = bike;
    if (this.ctx && this.builtLayout !== bike.engineLayout) {
      this.rebuildCombustionLoops(bike.engineLayout);
    }
  }

  public applySettings(settings: GameSettings): void {
    this.settings = settings;
    if (!this.ctx || !this.masterGain || !this.fxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(
      this.muted ? 0 : settings.masterVolume,
      now,
      0.04,
    );
    this.fxGain.gain.setTargetAtTime(settings.effectsVolume, now, 0.05);
    this.musicGain.gain.setTargetAtTime(settings.musicVolume * 0.06, now, 0.25);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.settings) this.applySettings(this.settings);
  }

  private playBlowOffAirChirp(rpmNorm: number): void {
    if (!this.ctx || !this.fxGain || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const engScale = this.settings?.engineVolume ?? 0.8;
    const intensity = Math.min(1, Math.max(0.45, (rpmNorm - 0.24) * 1.45));

    // Signature H2R pressurized air surge flutter ("STU-TU-TU-TU-TU!")
    const pulses = rpmNorm > 0.72 ? 5 : rpmNorm > 0.48 ? 4 : 3;
    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.056;
      const amp = Math.pow(0.72, i) * intensity * engScale;

      // Crisp high-velocity intake surge chirp
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const fStart = 3100 + rpmNorm * 2100 - i * 240;
      bp.frequency.setValueAtTime(fStart, t);
      bp.frequency.exponentialRampToValueAtTime(fStart * 0.62, t + 0.048);
      bp.Q.value = 5.4;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.48 * amp, t + 0.007);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.054);

      src.connect(bp).connect(g).connect(this.fxGain);
      src.start(t);
      src.stop(t + 0.06);

      // Subtle airy impeller-bark secondary layer for authentic H2R whistle flutter
      const src2 = this.ctx.createBufferSource();
      src2.buffer = this.noiseBuf;
      const bp2 = this.ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.setValueAtTime(fStart * 0.56, t);
      bp2.frequency.exponentialRampToValueAtTime(fStart * 0.36, t + 0.05);
      bp2.Q.value = 3.2;

      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.001, t);
      g2.gain.linearRampToValueAtTime(0.28 * amp, t + 0.008);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.056);

      src2.connect(bp2).connect(g2).connect(this.fxGain);
      src2.start(t);
      src2.stop(t + 0.062);
    }
  }

  private playExhaustCrack(strength = 1): void {
    if (!this.ctx || !this.fxGain || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const engScale = this.settings?.engineVolume ?? 0.8;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340 + Math.random() * 420, now);
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24 * strength * engScale, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    src.connect(bp).connect(g).connect(this.fxGain);
    src.start(now);
    src.stop(now + 0.06);
  }

  public update(params: {
    active: boolean;
    engineOn: boolean;
    rpm: number;
    redlineRpm: number;
    speedKmh: number;
    throttleAmt: number;
    brakeAmt: number;
  }): void {
    if (
      !this.started ||
      !this.ctx ||
      !this.engineBus ||
      !this.idleSrc ||
      !this.midSrc ||
      !this.highSrc ||
      !this.idleGain ||
      !this.midGain ||
      !this.highGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const settings = this.settings;
    const bike = this.currentBike;

    if (!params.active || !params.engineOn) {
      this.engineBus.gain.setTargetAtTime(0, now, 0.08);
      if (this.windNoiseGain) this.windNoiseGain.gain.setTargetAtTime(0, now, 0.08);
      if (this.brakeGain) this.brakeGain.gain.setTargetAtTime(0, now, 0.05);
      this.prevThrottle = 0;
      this.peakThrottleRecent = 0;
      return;
    }

    const rpm = Math.max(900, params.rpm);
    const rpmNorm = clamp(rpm / Math.max(1000, params.redlineRpm), 0.06, 1.05);
    const isSC = (bike?.engineLayout ?? 'inline4_sc') === 'inline4_sc';

    // Pitch-track each combustion loop by exact RPM ratio
    this.idleSrc.playbackRate.setTargetAtTime(clamp(rpm / this.idleBaseRpm, 0.5, 2.4), now, 0.025);
    this.midSrc.playbackRate.setTargetAtTime(clamp(rpm / this.midBaseRpm, 0.35, 2.1), now, 0.025);
    this.highSrc.playbackRate.setTargetAtTime(clamp(rpm / this.highBaseRpm, 0.3, 1.8), now, 0.025);

    // Smooth crossfade across Idle -> Mid -> High loops
    const wIdle = clamp(1 - (rpmNorm - 0.14) / 0.30, 0, 1);
    const wHigh = clamp((rpmNorm - 0.48) / 0.34, 0, 1);
    const wMid = clamp(1 - wIdle * 0.85 - wHigh * 0.85, 0.1, 1);
    this.idleGain.gain.setTargetAtTime(wIdle, now, 0.04);
    this.midGain.gain.setTargetAtTime(wMid, now, 0.04);
    this.highGain.gain.setTargetAtTime(wHigh, now, 0.04);

    // Throttle opens the exhaust muffler filter naturally
    if (this.toneFilter) {
      const cutoff = 720 + Math.pow(rpmNorm, 1.2) * 3200 + params.throttleAmt * 2100;
      this.toneFilter.frequency.setTargetAtTime(Math.min(6800, cutoff), now, 0.03);
    }

    // Authentic redline fuel/ignition-cut limiter stutter
    const limiterMul =
      rpmNorm >= 0.96 && params.throttleAmt > 0.35 ? (Math.sin(now * 105) > -0.1 ? 1.0 : 0.15) : 1.0;

    const engVol =
      (settings?.engineVolume ?? 0.8) *
      (0.28 + params.throttleAmt * 0.34 + rpmNorm * 0.28) *
      limiterMul;
    this.engineBus.gain.setTargetAtTime(engVol, now, 0.025);

    // Smooth dynamic supercharger boost tracking (spools fast under throttle, vents on lift!)
    const targetBoost = isSC
      ? clamp((rpmNorm - 0.14) * 1.25, 0, 1) * (0.35 + params.throttleAmt * 0.85)
      : 0;
    this.boostPressure += (targetBoost - this.boostPressure) * (targetBoost > this.boostPressure ? 0.28 : 0.12);

    // Dual-band ram-air duct whistle + high-RPM intake rush
    if (this.scAirFilter && this.scAirFilter2 && this.scRushFilter && this.scAirGain) {
      const whistleFreq = 1350 + Math.pow(rpmNorm, 1.08) * 3350;
      this.scAirFilter.frequency.setTargetAtTime(whistleFreq, now, 0.025);
      this.scAirFilter2.frequency.setTargetAtTime(whistleFreq * 1.5, now, 0.025);
      this.scRushFilter.frequency.setTargetAtTime(2800 + rpmNorm * 3800, now, 0.03);
      const scAirVol = isSC ? this.boostPressure * 0.92 : 0;
      this.scAirGain.gain.setTargetAtTime(scAirVol, now, 0.03);
    }

    // Physically modeled H2R impeller & planetary gear whine (distinctive jet-like scream!)
    if (this.scLoopSrc && this.scLoopGain) {
      const scRate = clamp(rpm / this.scBaseRpm, 0.35, 2.35);
      this.scLoopSrc.playbackRate.setTargetAtTime(scRate, now, 0.022);
      const scLoopVol = isSC
        ? clamp((rpmNorm - 0.12) * 1.2, 0, 1) * (0.14 + params.throttleAmt * 0.34 + this.boostPressure * 0.18)
        : 0;
      this.scLoopGain.gain.setTargetAtTime(scLoopVol, now, 0.025);
    }

    // Responsive H2R air blow-off flutter & exhaust overrun crack on every throttle lift-off!
    if (params.throttleAmt > this.peakThrottleRecent) {
      this.peakThrottleRecent = params.throttleAmt;
    } else {
      this.peakThrottleRecent = Math.max(params.throttleAmt, this.peakThrottleRecent - 0.022);
    }

    const lifted =
      (this.prevThrottle - params.throttleAmt > 0.1 && params.throttleAmt < 0.32) ||
      (this.peakThrottleRecent > 0.38 && params.throttleAmt < 0.18);

    if (lifted && rpmNorm > 0.28 && now - this.lastFlutterTime > 0.28) {
      this.lastFlutterTime = now;
      this.peakThrottleRecent = params.throttleAmt;
      if (isSC) {
        this.playBlowOffAirChirp(rpmNorm);
      }
      this.playExhaustCrack(0.7 + rpmNorm * 0.48);
    }

    if (
      params.throttleAmt < 0.08 &&
      rpmNorm > 0.55 &&
      now - this.lastPopTime > 0.18 + Math.random() * 0.24
    ) {
      if (Math.random() < 0.35) {
        this.lastPopTime = now;
        this.playExhaustCrack(0.45 + rpmNorm * 0.5);
      }
    }

    this.prevThrottle = params.throttleAmt;

    // Wind rush scales with speed
    const speedNorm = Math.min(1, params.speedKmh / 320);
    if (this.windNoiseGain && this.windFilter) {
      this.windFilter.frequency.setTargetAtTime(220 + speedNorm * 1350, now, 0.08);
      this.windNoiseGain.gain.setTargetAtTime(speedNorm * speedNorm * 0.3, now, 0.08);
    }

    // Brake scrub hiss
    if (this.brakeGain) {
      const brakeAud = params.brakeAmt * Math.min(1, params.speedKmh / 45) * 0.08;
      this.brakeGain.gain.setTargetAtTime(brakeAud, now, 0.04);
    }
  }

  public playShift(direction: 'up' | 'down'): void {
    if (!this.ctx || !this.fxGain || this.muted) return;
    this.playExhaustCrack(direction === 'up' ? 0.95 : 0.6);
  }

  public playClick(accent = false): void {
    if (!this.ctx || !this.fxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = accent ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(accent ? 540 : 380, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 760 : 240, now + 0.055);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g).connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playWarning(): void {
    if (!this.ctx || !this.fxGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(420, t);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g).connect(this.fxGain);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  public playCrash(): void {
    if (!this.ctx || !this.fxGain || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);
    lp.frequency.exponentialRampToValueAtTime(120, now + 0.38);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(lp).connect(g).connect(this.fxGain);
    src.start(now);
    src.stop(now + 0.45);
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.started = false;
  }
}
