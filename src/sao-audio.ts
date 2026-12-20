/** Local Web Audio instruments shared by the six-act dive and the arena. */
export class SAOSoundEngine {
  public ctx: AudioContext | null = null;
  public master: GainNode | null = null;
  public dryBus: GainNode | null = null;
  public wetBus: GainNode | null = null;
  public enabled = true;
  public unlocked = false;

  private _convolver: ConvolverNode | null = null;
  private _lastTimeMs = -1;
  private _noiseBuffer: AudioBuffer | null = null;
  private _activeNodes: AudioScheduledSourceNode[] = [];
  private _lastHpTickAt = 0;
  private _lastImpact = -1;
  private _lastHoverAt = 0;
  private _lastLowHpWarnAt = 0;

  // Aincrad / Millennium Ambient & Dreamcore Y2K BGM Sequencer State
  private _ambienceGain: GainNode | null = null;
  private _ambienceSources: AudioScheduledSourceNode[] = [];
  private _ambienceRunning = false;
  private _globalUnlockBound = false;

  private _bgmPlaying = false;
  private _bgmTrackIdx = 0;
  private _bgmVolume = 0.78;
  private _bgmTimer = 0;
  private _bgmNextNoteTime = 0;
  private _bgmStep = 0;
  private _bgmGain: GainNode | null = null;
  private _lastBeatTime = 0;

  constructor() {
    this._bindGlobalAutoUnlock();
  }

  private _bindGlobalAutoUnlock(): void {
    if (typeof window === "undefined" || this._globalUnlockBound) return;
    this._globalUnlockBound = true;
    const tryUnlock = () => {
      void this.unlock().then((ok) => {
        if (ok) {
          window.removeEventListener("pointerdown", tryUnlock, true);
          window.removeEventListener("keydown", tryUnlock, true);
          window.removeEventListener("touchstart", tryUnlock, true);
        }
      });
    };
    window.addEventListener("pointerdown", tryUnlock, {
      capture: true,
      passive: true,
    });
    window.addEventListener("keydown", tryUnlock, {
      capture: true,
      passive: true,
    });
    window.addEventListener("touchstart", tryUnlock, {
      capture: true,
      passive: true,
    });
  }

  init(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.master = ctx.createGain();
      this.master.gain.value = this.enabled ? 0.54 : 0.0;

      this.dryBus = ctx.createGain();
      this.dryBus.gain.value = 0.92;

      this.wetBus = ctx.createGain();
      this.wetBus.gain.value = 0.44;

      // Mastering Stereo Limiter / Compressor
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 14;
      comp.ratio.value = 4.5;
      comp.attack.value = 0.002;
      comp.release.value = 0.16;

      this._buildNoiseBuffer();
      this._convolver = this._buildStereoHallConvolver(ctx);

      this.dryBus.connect(this.master);
      if (this._convolver) {
        this.wetBus.connect(this._convolver);
        this._convolver.connect(this.master);
      } else {
        this.wetBus.connect(this.master);
      }
      this.master.connect(comp);
      comp.connect(ctx.destination);
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  private _buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    const buf = this.ctx.createBuffer(2, len, sr);
    const left = buf.getChannelData(0);
    const right = buf.getChannelData(1);
    for (let i = 0; i < len; i++) {
      left[i] = Math.random() * 2 - 1;
      right[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buf;
  }

  /**
   * Procedurally synthesizes a lush 1.55s Stereo Aincrad Crystalline Hall Impulse Response
   */
  private _buildStereoHallConvolver(ctx: AudioContext): ConvolverNode | null {
    try {
      const sr = ctx.sampleRate;
      const duration = 1.55;
      const length = Math.floor(sr * duration);
      const ir = ctx.createBuffer(2, length, sr);
      const L = ir.getChannelData(0);
      const R = ir.getChannelData(1);

      // Crisp early reflections (cyberspace glass cathedral)
      const earlyMs = [11, 19, 29, 43, 61, 83];
      for (let e = 0; e < earlyMs.length; e++) {
        const idx = Math.floor((earlyMs[e] / 1000) * sr);
        if (idx < length) {
          const amp = 0.32 * Math.pow(0.78, e);
          L[idx] += (e % 2 === 0 ? 1 : -0.6) * amp;
          R[idx] += (e % 2 === 1 ? 1 : -0.6) * amp;
        }
      }

      // Smoothly damped stereo diffuse tail
      let lpL = 0;
      let lpR = 0;
      for (let i = Math.floor(0.012 * sr); i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, 2.85) * 0.24;
        const damp = 0.42 - t * 0.24;
        lpL = lpL + ((Math.random() * 2 - 1) * env - lpL) * damp;
        lpR = lpR + ((Math.random() * 2 - 1) * env - lpR) * damp;
        L[i] += lpL;
        R[i] += lpR;
      }

      const conv = ctx.createConvolver();
      conv.buffer = ir;
      return conv;
    } catch {
      return null;
    }
  }

  async unlock(): Promise<boolean> {
    this.init();
    if (!this.ctx) return false;
    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    this.unlocked = this.ctx.state === "running";
    return this.unlocked;
  }

  setEnabled(flag: boolean): void {
    this.enabled = Boolean(flag);
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.enabled ? 0.54 : 0.0, now, 0.025);
    }
    if (!this.enabled) {
      this.stopDive();
      this.stopArenaAmbience();
      this._pauseBgmSchedulerOnly();
    } else if (this._bgmPlaying) {
      this._ensureBgmScheduler();
    }
  }

  resetTimeline(): void {
    this.stopAll();
  }

  stopAll(): void {
    this.stopDive();
    const list = this._activeNodes.splice(0);
    for (let i = 0; i < list.length; i++) {
      try {
        list[i].stop();
      } catch {
        // Ignore stopped nodes
      }
    }
  }

  private _track(node: AudioScheduledSourceNode): void {
    this._activeNodes.push(node);
    node.onended = () => {
      const idx = this._activeNodes.indexOf(node);
      if (idx !== -1) this._activeNodes.splice(idx, 1);
    };
  }

  private _ready(): boolean {
    return Boolean(
      this.enabled &&
        this.ctx &&
        this.dryBus &&
        this.wetBus &&
        this.ctx.state === "running",
    );
  }

  /**
   * Connect a node to dry & stereo reverb buses with optional stereo pan (-1..+1)
   */
  private _route(
    sourceOut: AudioNode,
    dryAmt = 1.0,
    wetAmt = 0.35,
    pan = 0.0,
  ): void {
    if (!this.ctx || !this.dryBus || !this.wetBus) return;
    let target: AudioNode = sourceOut;
    if (
      typeof this.ctx.createStereoPanner === "function" &&
      Math.abs(pan) > 0.01
    ) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(
        Math.max(-1, Math.min(1, pan)),
        this.ctx.currentTime,
      );
      sourceOut.connect(panner);
      target = panner;
    }
    if (dryAmt > 0.001) {
      const dg = this.ctx.createGain();
      dg.gain.value = dryAmt;
      target.connect(dg);
      dg.connect(this.dryBus);
    }
    if (wetAmt > 0.001) {
      const wg = this.ctx.createGain();
      wg.gain.value = wetAmt;
      target.connect(wg);
      wg.connect(this.wetBus);
    }
  }

  /**
   * Core FM Glass / Crystal Bell Voice — creates the unmistakable A-1 Pictures SAO glass chime timbre!
   */
  private _playFmCrystalBell(
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    modRatio = 2.756,
    modIndex = 1.8,
    wetAmt = 0.48,
    pan = 0.0,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;

    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const env = ctx.createGain();

    carrier.type = "sine";
    carrier.frequency.setValueAtTime(freq, startTime);

    // Metallic/glass bell FM partial decays rapidly for crisp mallet "ting!" attack
    mod.type = "sine";
    mod.frequency.setValueAtTime(freq * modRatio, startTime);
    modGain.gain.setValueAtTime(freq * modIndex, startTime);
    modGain.gain.exponentialRampToValueAtTime(
      0.5,
      startTime + Math.min(0.065, duration * 0.4),
    );

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.0035);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    this._route(env, 0.95, wetAmt, pan);

    carrier.start(startTime);
    mod.start(startTime);
    carrier.stop(startTime + duration + 0.02);
    mod.stop(startTime + duration + 0.02);
    this._track(carrier);
    this._track(mod);
  }

  // A short scheduling horizon keeps the visual clock authoritative while
  // allowing notes closer together than one display frame to remain distinct.
  private _score: {
    at: number;
    sustain: number;
    run: (when: number, late: number) => void;
  }[] = [];
  private _cursor = 0;
  private _letters = 0;
  private _diveBus?: GainNode;
  private _diveWet?: GainNode;
  private _voices = new Set<AudioScheduledSourceNode>();

  stopDive(): void {
    this._cursor = 0;
    this._lastTimeMs = -1;
    if (!this.ctx || !this._diveBus) return;
    const now = this.ctx.currentTime;
    this._diveBus.gain.setTargetAtTime(0, now, 0.006);
    this._diveWet?.gain.setTargetAtTime(0, now, 0.006);
    for (const v of this._voices) v.stop(now + 0.034);
    this._voices.clear();
    this._diveBus = this._diveWet = undefined;
  }

  updateTimeline(tMs: number, isScrubbing: boolean, letters = 13): void {
    if (isScrubbing || !this._ready() || !this.ctx) {
      if (this._diveBus) this.stopDive();
      return;
    }
    if (tMs < this._lastTimeMs - 5 || letters !== this._letters)
      this.stopDive();
    if (!this._score.length || letters !== this._letters) {
      this._letters = letters;
      this._composeDive(letters);
    }
    if (!this._diveBus) {
      this._diveBus = this.ctx.createGain();
      this._diveWet = this.ctx.createGain();
      this._diveBus.connect(this.dryBus!);
      this._diveWet.connect(this.wetBus!);
    }
    this._lastTimeMs = tMs;
    const now = this.ctx.currentTime;
    while (this._cursor < this._score.length) {
      const cue = this._score[this._cursor];
      if (cue.at > tMs + 90) break;
      this._cursor++;
      const delay = (cue.at - tMs) / 1000;
      // Late audio unlock resumes sustained textures only. Never flush a
      // backlog of key clicks or confirmation notes in a single frame.
      if (delay >= -0.024 || -delay < cue.sustain - 0.09)
        cue.run(now + Math.max(0, delay), Math.max(0, -delay));
    }
  }

  private _composeDive(letters: number) {
    const ctx = this.ctx!;
    this._score = [];
    const voice = (
      ms: number,
      seconds: number,
      from: number,
      to: number,
      level: number,
      attack: number,
      hold: number,
      pan: number,
      endPan: number,
      send: number,
      noise = false,
    ) => {
      this._score.push({
        at: ms,
        sustain: seconds > 0.58 ? seconds : 0,
        run: (t, late) => {
          const len = seconds - late;
          if (len < 0.006) return;
          const ratio = late / seconds;
          const end = t + len;
          const env = ctx.createGain();
          const startHz = from * (to / from) ** ratio;
          let source: AudioScheduledSourceNode;
          if (noise) {
            const wind = ctx.createBufferSource();
            wind.buffer = this._noiseBuffer;
            wind.loop = true;
            const filter = ctx.createBiquadFilter();
            filter.type = "bandpass";
            filter.Q.value = 1.24;
            filter.frequency.setValueAtTime(startHz, t);
            filter.frequency.exponentialRampToValueAtTime(to, end);
            wind.connect(filter).connect(env);
            source = wind;
          } else {
            const tone = ctx.createOscillator();
            tone.frequency.setValueAtTime(startHz, t);
            tone.frequency.exponentialRampToValueAtTime(to, end);
            tone.connect(env);
            source = tone;
          }
          const peak = t + Math.min(len * 0.65, Math.max(0.003, attack - late));
          const release = Math.min(
            end - 0.002,
            Math.max(peak, t + hold - late),
          );
          const gain =
            level *
            Math.exp(
              (-5 * Math.max(0, late - hold)) / Math.max(0.001, seconds - hold),
            );
          env.gain.setValueAtTime(0, t);
          env.gain.linearRampToValueAtTime(gain, peak);
          env.gain.setValueAtTime(gain, release);
          env.gain.exponentialRampToValueAtTime(0.00001, end);
          const p = ctx.createStereoPanner();
          p.pan.setValueAtTime(pan + (endPan - pan) * ratio, t);
          p.pan.linearRampToValueAtTime(endPan, end);
          env.connect(p).connect(this._diveBus!);
          const wet = ctx.createGain();
          wet.gain.value = send;
          p.connect(wet).connect(this._diveWet!);
          this._voices.add(source);
          source.onended = () => this._voices.delete(source);
          if (source instanceof AudioBufferSourceNode)
            source.start(t, (ms * 0.00137 + late) % 1.98);
          else source.start(t);
          source.stop(end + 0.008);
        },
      });
    };
    const air = (
      ms: number,
      len: number,
      a: number,
      b: number,
      g: number,
      pan = 0,
      finish = -pan,
      crest = 0.46,
    ) =>
      voice(
        ms,
        len,
        a,
        b,
        g,
        len * crest,
        len * Math.min(0.94, crest + 0.08),
        pan,
        finish,
        0.33,
        true,
      );
    const tone = (
      ms: number,
      len: number,
      a: number,
      b: number,
      g: number,
      attack = 0.006,
      hold = 0.02,
      pan = 0,
      send = 0.28,
    ) => voice(ms, len, a, b, g, attack, hold, pan, pan, send);
    const glass = (
      ms: number,
      note: number,
      dur: number,
      g: number,
      pan = 0,
    ) => {
      tone(ms, dur, note * 1.002, note, g, 0.004, 0.014, pan, 0.66);
      tone(
        ms + 2,
        dur * 0.48,
        note * 2.007,
        note * 1.998,
        g * 0.21,
        0.003,
        0.009,
        pan,
        0.42,
      );
      tone(
        ms + 1,
        dur * 0.2,
        note * 3.11,
        note * 3.09,
        g * 0.055,
        0.002,
        0.006,
        pan,
        0.31,
      );
    };
    const pad = (ms: number, len: number, notes: number[], g: number) => {
      notes.forEach((hz, i) => {
        const side = i % 2 ? 1 : -1;
        const v = g / (1 + i * 0.26);
        tone(
          ms + 12 * i,
          len,
          hz * 0.998,
          hz * 1.001,
          v,
          0.17 * len,
          0.63 * len,
          side * 0.33,
          0.72,
        );
        tone(
          ms + 18 * i,
          len * 0.98,
          hz * 1.004,
          hz * 0.999,
          v * 0.67,
          0.23 * len,
          0.58 * len,
          -side * 0.55,
          0.62,
        );
      });
    };

    // Contact, lock and ignition. State the D–A–E figure quietly first.
    tone(8, 0.25, 146, 53, 0.19);
    pad(20, 1.84, [73.42, 146.83, 220], 0.066);
    air(26, 0.52, 2400, 310, 0.104, -0.52, 0.52, 0.08);
    [293.66, 440, 659.25].forEach((f, i) => {
      const ms = [560, 1120, 1640][i],
        side = [-0.38, 0.38, 0][i];
      glass(ms, f * 2, 0.37, 0.098, side);
      tone(ms, 0.125, f, f * 0.97, 0.102, 0.004, 0.014, side);
    });
    air(920, 0.935, 150, 3700, 0.224, 0.62, 0, 0.88);
    tone(1320, 0.52, 123, 588, 0.053, 0.32, 0.44);
    tone(1840, 0.76, 134, 37, 0.46, 0.009, 0.12);
    tone(1842, 0.43, 260, 67, 0.142, 0.008, 0.06);
    air(1844, 0.61, 4300, 550, 0.237, 0, 0, 0.012);
    pad(1850, 1.35, [146.83, 220, 293.66, 369.99], 0.074);
    [587.33, 880, 1318.51, 1479.98, 1174.66, 880].forEach((n, i) =>
      glass(
        1860 + [0, 43, 102, 202, 317, 460][i],
        n,
        0.89,
        0.107 / (1 + i * 0.28),
        Math.sin(i * 2.1) * 0.68,
      ),
    );

    // Opposite moving formants cross the ears at each acceleration.
    air(2500, 2.91, 154, 2300, 0.32, -0.78, 0.66, 0.69);
    air(2630, 2.72, 236, 3600, 0.19, 0.82, -0.68, 0.76);
    tone(2590, 2.73, 54, 146.83, 0.115, 0.44, 2.23);
    tone(2620, 2.69, 108, 293.66, 0.056, 0.64, 2.17);
    [2780, 3260, 3680, 4050, 4370, 4640, 4860, 5030].forEach((ms, i) => {
      const s = i % 2 ? 1 : -1;
      air(
        ms,
        0.39 - i * 0.022,
        2400 + i * 130,
        234,
        0.151,
        s * 0.93,
        -s * 0.79,
        0.27,
      );
      voice(
        ms + 19,
        0.28,
        417 + i * 40,
        128,
        0.036,
        0.045,
        0.071,
        s * 0.86,
        -s * 0.73,
        0.26,
      );
    });
    pad(3810, 1.59, [110, 220, 329.63, 493.88], 0.068);
    air(4970, 0.471, 630, 5100, 0.196, 0, 0, 0.79);
    tone(5360, 0.48, 122, 49, 0.22);
    glass(5380, 1174.66, 0.76, 0.086);
    // Near-silence behind the five precise left/right checks.
    pad(5450, 3.19, [146.83, 220, 329.63], 0.032);
    for (const [ms, s] of [
      [5450, -1],
      [6900, 1],
      [8190, -1],
    ]) {
      air(ms, 0.31, 1820, 347, 0.074, 0.75 * s, -0.56 * s, 0.18);
      [0, 19, 45, 81, 133].forEach((d, i) =>
        tone(
          ms + d,
          0.035,
          912 + i * 90,
          468,
          0.047,
          0.003,
          0.004,
          s * (0.44 - i * 0.14),
        ),
      );
    }
    [6020, 6320, 7240, 7520, 7800].forEach((ms, i) => {
      const f = [587.33, 659.25, 739.99, 880, 987.77][i];
      const s = [-0.44, 0.44, -0.44, 0.44, 0.29][i];
      glass(ms, f, 0.286, 0.117, s);
      glass(ms + 52, f * 1.5, 0.38, 0.072, s * 0.64);
    });
    glass(8470, 587.33, 0.6, 0.088);
    air(8810, 0.39, 350, 2410, 0.104, -0.49, 0.42);
    pad(8870, 2.24, [123.47, 185, 293.66], 0.042);
    glass(8910, 739.99, 0.34, 0.098, -0.15);
    glass(9420, 1108.73, 0.46, 0.097, 0.15);
    air(9740, 0.24, 1830, 283, 0.113, 0.51, -0.36, 0.21);
    for (const [start, duration, count, hz] of [
      [9940, 360, letters, 1130],
      [10360, 380, 10, 870],
    ]) {
      for (let i = 1; i <= count; i++) {
        const at = start + (duration * i) / count;
        const pan = (i / count - 0.5) * 0.67;
        tone(
          at,
          0.032,
          hz + (i % 3) * 66,
          hz * 0.62,
          0.054,
          0.002,
          0.004,
          pan,
          0.12,
        );
        air(at, 0.023, 3100, 1200, 0.096, pan, pan, 0.07);
      }
    }
    [440, 659.25, 880].forEach((f, i) =>
      glass(10840 + i * 51, f, 0.39, 0.107, (i - 1) * 0.27),
    );
    // Converge to centre, then open the chord outward into the arena.
    air(11048, 0.51, 288, 3790, 0.162, -0.79, 0, 0.73);
    air(11078, 0.485, 344, 2860, 0.144, 0.82, 0, 0.71);
    tone(11500, 0.91, 119, 50, 0.34, 0.011, 0.085);
    pad(11510, 1.26, [146.83, 220, 293.66, 369.99, 440, 659.25], 0.109);
    [293.66, 440, 659.25, 880, 1174.66, 1479.98].forEach((f, i) =>
      glass(
        11522 + i * 78,
        f,
        1.18 - 0.067 * i,
        0.113 / (1 + 0.24 * i),
        0.24 * (i - 2.5),
      ),
    );
    this._score.sort((a, b) => a.at - b.at);
  }

  // =========================================================================
  // 2. Iconic SAO Diegetic Menu & HP-Bar Drain Counter Sound Effects!
  // =========================================================================

  /**
   * Iconic SAO Two-Finger Swipe Dropdown Menu Chime ("Karan-piroron~!")
   */
  playSaoMenuOpen(): void {
    if (!this._ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Exact crystal wind-chime intervals: B5 -> E6 -> F#6 -> B6 -> E7
    const cascade = [987.77, 1318.51, 1479.98, 1975.53, 2637.02];
    cascade.forEach((f, i) => {
      this._playFmCrystalBell(
        f,
        now + i * 0.024,
        0.38 + i * 0.04,
        0.145,
        2.756,
        2.2,
        0.62,
        -0.4 + i * 0.2,
      );
    });
  }

  /**
   * Canonical SAO Menu Item Confirm / Crystal Tap ("Pi-ling!")
   */
  playMenuClose(): void {
    if (!this._ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    [1975.53, 1479.98, 987.77].forEach((f, i) =>
      this._playFmCrystalBell(
        f,
        now + i * 0.036,
        0.23,
        0.085,
        2.756,
        1.3,
        0.42,
        0.25 - i * 0.25,
      ),
    );
  }

  playBossSlam(): void {
    if (!this._ready() || !this.ctx) return;
    const ctx = this.ctx,
      t = ctx.currentTime;
    const bass = ctx.createOscillator(),
      gain = ctx.createGain();
    bass.frequency.setValueAtTime(141, t);
    bass.frequency.exponentialRampToValueAtTime(32, t + 0.29);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.48, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.43);
    bass.connect(gain);
    this._route(gain, 0.98, 0.36);
    bass.start(t);
    bass.stop(t + 0.44);
    this._track(bass);
    [343, 527, 881].forEach((f, i) =>
      this._playFmCrystalBell(
        f,
        t + i * 0.013,
        0.53,
        0.117,
        1.87,
        3.25,
        0.7,
        i * 0.42 - 0.42,
      ),
    );
  }

  playSaoMenuSelect(): void {
    if (!this._ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._playFmCrystalBell(1479.98, now, 0.18, 0.15, 2.756, 1.8, 0.48, -0.12);
    this._playFmCrystalBell(
      2217.46,
      now + 0.032,
      0.32,
      0.18,
      2.756,
      2.0,
      0.55,
      0.12,
    );
  }

  playMenuCrystalTap(freq = 1567.98): void {
    if (!this._ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._playFmCrystalBell(freq, now, 0.24, 0.15, 2.756, 1.8, 0.5, 0);
  }

  /**
   * Subtle SAO Cursor Hover Glass Micro-Tick (throttled so sweeping across buttons sounds crisp)
   */
  playSaoHoverTick(): void {
    if (!this._ready() || !this.ctx) return;
    const nowMs = performance.now();
    if (nowMs - this._lastHoverAt < 55) return;
    this._lastHoverAt = nowMs;
    this._playFmCrystalBell(
      2349.32,
      this.ctx.currentTime,
      0.055,
      0.055,
      3.1,
      1.0,
      0.22,
      0,
    );
  }

  /**
   * Famous SAO HP Gauge Decreasing Digital Crystal Counter ("bibibibibibi...")
   * Call continuously while ghostHpPct > actualHpPct!
   */
  tickHpGaugeDrain(hpZone: "ok" | "warn" | "danger", isBossBar = false): void {
    if (!this._ready() || !this.ctx) return;
    const nowMs = performance.now();
    if (nowMs - this._lastHpTickAt < 44) return;
    this._lastHpTickAt = nowMs;

    const now = this.ctx.currentTime;
    const baseFreq = isBossBar
      ? 1975.53
      : hpZone === "danger"
        ? 1396.91
        : hpZone === "warn"
          ? 1661.22
          : 2093.0;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.setValueAtTime(baseFreq * 1.12, now + 0.014);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.072, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(g);
    this._route(g, 0.95, 0.16, isBossBar ? 0.08 : -0.25);
    osc.start(now);
    osc.stop(now + 0.036);
    this._track(osc);

    // Canonical SAO Red-Zone Critical HP Two-Tone Digital Alert!
    if (
      !isBossBar &&
      hpZone === "danger" &&
      nowMs - this._lastLowHpWarnAt > 1800
    ) {
      this._lastLowHpWarnAt = nowMs;
      [1174.66, 880.0].forEach((f, idx) => {
        this._playFmCrystalBell(
          f,
          now + 0.06 + idx * 0.11,
          0.16,
          0.14,
          3.5,
          2.2,
          0.35,
          -0.2,
        );
      });
    }
  }

  // =========================================================================
  // 3. Authentic SAO Dual-Blades, Sword Skill Charge, Parry & Polygon Shatter
  // =========================================================================

  /**
   * Forged-Steel & Crystalline Blade Cleave (Elucidator vs Dark Repulser distinction!)
   */
  playSwordSlash(comboStep = 0, heavy = false): void {
    if (!this._ready() || !this.ctx || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dur = heavy ? 0.25 : 0.16;
    const isDarkRepulser = comboStep % 2 === 1;
    const pan = isDarkRepulser ? -0.25 : 0.25;

    // 1. High-velocity aerodynamic blade whoosh
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(heavy ? 2.4 : 3.4, now);
    const startF = (heavy ? 2600 : 3100) + (comboStep % 4) * 220;
    bp.frequency.setValueAtTime(startF, now);
    bp.frequency.exponentialRampToValueAtTime(heavy ? 360 : 540, now + dur);

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(heavy ? 0.3 : 0.21, now + 0.014);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(ng);
    this._route(ng, 0.95, 0.32, pan);
    src.start(now);
    src.stop(now + dur + 0.02);
    this._track(src);

    // 2. Tempered Steel Singing Edge (Inharmonic steel modes: 1.0, 1.59, 2.14!)
    const rootF = (isDarkRepulser ? 1140 : 880) + comboStep * 85;
    [1.0, 1.59, 2.14].forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const rg = ctx.createGain();
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(rootF * ratio * 1.24, now);
      osc.frequency.exponentialRampToValueAtTime(
        rootF * ratio * 0.84,
        now + dur,
      );
      rg.gain.setValueAtTime((heavy ? 0.085 : 0.055) / (1 + idx * 0.5), now);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.95);
      osc.connect(rg);
      this._route(rg, 0.85, 0.45, pan);
      osc.start(now);
      osc.stop(now + dur);
      this._track(osc);
    });
  }

  /**
   * Canonical SAO Sword Skill System-Assist Photon Charge ("SHING—KIIIIIIN!!")
   */
  playSwordSkillActivate(skillIndex: number): void {
    if (!this._ready() || !this.ctx || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // High-harmonic photon blade ignition shimmer ("Kiiiiin!")
    const skillRoots = [1479.98, 1174.66, 1760.0, 1975.53];
    const f0 = skillRoots[skillIndex % 4];

    [f0, f0 * 1.5, f0 * 2.0, f0 * 2.756].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 1 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(f * 0.93, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.02, now + 0.065);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.15 / (1 + i * 0.35), now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.44 + i * 0.05);
      osc.connect(g);
      this._route(g, 0.8, 0.72, (i % 2 === 0 ? -1 : 1) * 0.3);
      osc.start(now);
      osc.stop(now + 0.62);
      this._track(osc);
    });

    if (skillIndex === 1) {
      // [2] Vorpal Strike: Heavy Crimson Power-Coil Sub Charge + Supersonic Sonic Boom Crack!
      const coil = ctx.createOscillator();
      const cg = ctx.createGain();
      coil.type = "sawtooth";
      coil.frequency.setValueAtTime(95, now);
      coil.frequency.exponentialRampToValueAtTime(520, now + 0.14);
      cg.gain.setValueAtTime(0.2, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      coil.connect(cg);
      this._route(cg, 0.95, 0.4, 0);
      coil.start(now);
      coil.stop(now + 0.3);
      this._track(coil);
    } else if (skillIndex === 2) {
      // [3] Horizontal Square: 4 Spatialized Diamond-Corner Flash Pings!
      const pans = [-0.75, 0.0, 0.75, 0.0];
      for (let c = 0; c < 4; c++) {
        this._playFmCrystalBell(
          1760 + c * 220,
          now + 0.181 + c * 0.131,
          0.26,
          0.14,
          2.756,
          2.0,
          0.6,
          pans[c],
        );
      }
    } else if (skillIndex === 3) {
      // [4] Starburst Stream: Twin-Blade Cross Unsheathe Metallic Ring!
      this._playFmCrystalBell(
        2637.02,
        now + 0.02,
        0.55,
        0.18,
        2.41,
        2.6,
        0.75,
        -0.4,
      );
      this._playFmCrystalBell(
        3135.96,
        now + 0.05,
        0.55,
        0.18,
        2.41,
        2.6,
        0.75,
        0.4,
      );
    }
  }

  playHitImpact(critical = false): void {
    if (!this._ready() || !this.ctx || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // A single blade crossing multiple bodies shares its transient.
    if (now - this._lastImpact < 0.032) return;
    this._lastImpact = now;
    // 1. Visceral low-end impact punch
    const punch = ctx.createOscillator();
    const pg = ctx.createGain();
    punch.type = "sine";
    punch.frequency.setValueAtTime(critical ? 260 : 185, now);
    punch.frequency.exponentialRampToValueAtTime(42, now + 0.13);
    pg.gain.setValueAtTime(critical ? 0.36 : 0.25, now);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    punch.connect(pg);
    this._route(pg, 1.0, 0.18, 0);
    punch.start(now);
    punch.stop(now + 0.15);
    this._track(punch);

    // 2. Crisp anime slash bite transient
    const snap = ctx.createBufferSource();
    snap.buffer = this._noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(2.5, now);
    bp.frequency.setValueAtTime(critical ? 3200 : 2200, now);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(critical ? 0.24 : 0.15, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    snap.connect(bp);
    bp.connect(sg);
    this._route(sg, 0.95, 0.28, (Math.random() - 0.5) * 0.4);
    snap.start(now);
    snap.stop(now + 0.075);
    this._track(snap);

    if (critical) {
      this._playFmCrystalBell(2637.02, now, 0.22, 0.13, 2.756, 2.1, 0.5, 0.15);
    }
  }

  /**
   * Forged-Anvil Steel-on-Steel X-Guard Parry Clash ("CLANG—KIIIN!!")
   */
  playParrySpark(): void {
    if (!this._ready() || !this.ctx || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 6 Inharmonic Tempered-Steel Anvil Clash Partials
    const steelModes = [1340, 2036, 2894, 3810, 4960, 6240];
    steelModes.forEach((f, i) => {
      this._playFmCrystalBell(
        f,
        now,
        0.52 - i * 0.05,
        0.21 / (1 + i * 0.24),
        1.414,
        2.8,
        0.68,
        (i % 2 === 0 ? -1 : 1) * 0.35,
      );
    });

    // Sub Shockwave Thump
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(190, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.32);
    sg.gain.setValueAtTime(0.38, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    sub.connect(sg);
    this._route(sg, 1.0, 0.25, 0);
    sub.start(now);
    sub.stop(now + 0.36);
    this._track(sub);
  }

  /**
   * Canonical 2-Stage SAO Monster Death Blue Polygon Glass Shatter ("Crack... PASHAAAAN—twinkle!")
   */
  playPolygonShatter(isBoss = false): void {
    if (!this._ready() || !this.ctx || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Stage 1: High-passed Ice/Glass Fracture Crunch Burst
    const crunch = ctx.createBufferSource();
    crunch.buffer = this._noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(2800, now);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.001, now);
    cg.gain.linearRampToValueAtTime(isBoss ? 0.32 : 0.22, now + 0.012);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + (isBoss ? 0.32 : 0.2));
    crunch.connect(hp);
    hp.connect(cg);
    this._route(cg, 0.85, 0.72, 0);
    crunch.start(now);
    crunch.stop(now + 0.35);
    this._track(crunch);

    // Stage 2: Wide-Stereo Cascading FM Glass Prism Shards Floating Upward
    const shardCount = isBoss ? 18 : 11;
    const prismScale = [
      1760.0, 1975.53, 2349.32, 2637.02, 2959.96, 3520.0, 3951.07, 4698.63,
      5274.04,
    ];
    for (let i = 0; i < shardCount; i++) {
      const t0 = now + 0.015 + i * (isBoss ? 0.034 : 0.025);
      const note = prismScale[(i * 2 + (i % 3)) % prismScale.length];
      const pan = Math.sin(i * 2.3) * 0.85;
      this._playFmCrystalBell(
        note,
        t0,
        isBoss ? 0.44 : 0.28,
        isBoss ? 0.14 : 0.11,
        2.756,
        2.3,
        0.75,
        pan,
      );
    }

    // Hollow Aincrad Vacuum Implosion Sub Release
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(isBoss ? 175 : 135, now);
    sub.frequency.exponentialRampToValueAtTime(
      30,
      now + (isBoss ? 0.62 : 0.34),
    );
    sg.gain.setValueAtTime(isBoss ? 0.38 : 0.24, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + (isBoss ? 0.65 : 0.36));
    sub.connect(sg);
    this._route(sg, 1.0, 0.3, 0);
    sub.start(now);
    sub.stop(now + 0.68);
    this._track(sub);
  }

  playStepDodge(): void {
    if (!this._ready() || !this.ctx || !this._noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(2.2, now);
    bp.frequency.setValueAtTime(1200, now);
    bp.frequency.exponentialRampToValueAtTime(3200, now + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    src.connect(bp);
    bp.connect(g);
    this._route(g, 0.9, 0.35, 0);
    src.start(now);
    src.stop(now + 0.15);
    this._track(src);
  }

  playPlayerHit(): void {
    if (!this._ready() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = "sawtooth";
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(44, now + 0.2);
    tg.gain.setValueAtTime(0.26, now);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    thud.connect(tg);
    this._route(tg, 1.0, 0.2, 0);
    thud.start(now);
    thud.stop(now + 0.24);
    this._track(thud);

    // SAO Shield Damage Digital Alert Double-Chime
    this._playFmCrystalBell(1046.5, now, 0.1, 0.13, 3.2, 2.0, 0.3, -0.2);
    this._playFmCrystalBell(
      783.99,
      now + 0.068,
      0.14,
      0.14,
      3.2,
      2.0,
      0.3,
      0.2,
    );
  }

  playBossWarning(): void {
    if (!this._ready() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // SAO Cardinal Boss Raid Alert Siren + Deep Brass Horn
    [0, 0.28].forEach((offset) => {
      this._playFmCrystalBell(
        880.0,
        now + offset,
        0.22,
        0.16,
        3.5,
        2.4,
        0.55,
        offset === 0 ? -0.35 : 0.35,
      );
    });

    [73.42, 110.0, 146.83].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 0.93, now + 0.95);
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(580, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18 / (1 + i * 0.25), now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
      osc.connect(lp);
      lp.connect(g);
      this._route(g, 0.85, 0.65, 0);
      osc.start(now);
      osc.stop(now + 1.05);
      this._track(osc);
    });
  }

  playAincradArrivalChord(): void {
    if (!this._ready() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Warm Stereo Choir/String Pad (D3, A3, E4, F#4, G#4, A4, C#5)
    const padNotes = [146.83, 220.0, 329.63, 369.99, 440.0, 554.37, 659.25];
    padNotes.forEach((f, i) => {
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();

      oscA.type = "sawtooth";
      oscB.type = "triangle";
      oscA.frequency.setValueAtTime(f, now);
      oscB.frequency.setValueAtTime(f, now);
      oscA.detune.setValueAtTime(-6, now);
      oscB.detune.setValueAtTime(6, now);

      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1450, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(
        0.075 / (1 + i * 0.14),
        now + 0.28 + i * 0.04,
      );
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);

      oscA.connect(lp);
      oscB.connect(lp);
      lp.connect(g);
      this._route(g, 0.55, 0.85, (i % 2 === 0 ? 1 : -1) * i * 0.14);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + 2.4);
      oscB.stop(now + 2.4);
      this._track(oscA);
      this._track(oscB);
    });

    // 2. Sparkling Celesta / Harp Glissando across stereo field
    const harp = [
      587.33, 659.25, 739.99, 880.0, 1108.73, 1174.66, 1318.51, 1479.98, 1760.0,
      2217.46,
    ];
    harp.forEach((f, idx) => {
      this._playFmCrystalBell(
        f,
        now + 0.08 + idx * 0.045,
        0.75,
        0.095,
        2.0,
        1.4,
        0.72,
        -0.7 + (idx / harp.length) * 1.4,
      );
    });
  }

  playFloorClearedFanfare(): void {
    if (!this._ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const fanfare = [587.33, 739.99, 880.0, 1174.66, 1479.98, 1760.0, 2349.32];
    fanfare.forEach((f, idx) => {
      this._playFmCrystalBell(
        f,
        now + idx * 0.068,
        0.85,
        0.17,
        2.0,
        1.6,
        0.72,
        -0.5 + idx * 0.16,
      );
    });
    window.setTimeout(() => this.playAincradArrivalChord(), 360);
  }

  playHealCrystal(): void {
    if (!this._ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [659.25, 880.0, 1174.66, 1567.98, 2093.0];
    notes.forEach((f, idx) => {
      this._playFmCrystalBell(
        f,
        now + idx * 0.048,
        0.58,
        0.14,
        2.42,
        1.7,
        0.65,
        -0.4 + idx * 0.2,
      );
    });
  }

  playOverdriveAwaken(): void {
    if (!this._ready() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [293.66, 440.0, 587.33, 880.0, 1174.66, 1760.0].forEach((f, i) => {
      this._playFmCrystalBell(
        f,
        now + i * 0.032,
        0.78,
        0.15,
        2.75,
        2.1,
        0.68,
        (i % 2 === 0 ? -1 : 1) * 0.35,
      );
    });
    const sweep = ctx.createOscillator();
    const g = ctx.createGain();
    sweep.type = "triangle";
    sweep.frequency.setValueAtTime(180, now);
    sweep.frequency.exponentialRampToValueAtTime(920, now + 0.38);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    sweep.connect(g);
    this._route(g, 0.85, 0.6, 0);
    sweep.start(now);
    sweep.stop(now + 0.48);
    this._track(sweep);
  }

  playWeaponTemper(): void {
    if (!this._ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Lisbeth blacksmith anvil strike + crystalline temper resonance
    this._playFmCrystalBell(1318.51, now, 0.34, 0.19, 3.82, 3.1, 0.52, -0.15);
    this._playFmCrystalBell(1975.53, now + 0.09, 0.52, 0.16, 2.75, 1.9, 0.64, 0.2);
    this._playFmCrystalBell(2637.02, now + 0.18, 0.64, 0.14, 2.0, 1.5, 0.72, 0);
  }

  playBossEnrage(): void {
    if (!this._ready() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    [0, 0.18, 0.36].forEach((off, idx) => {
      this._playFmCrystalBell(
        987.77 + idx * 110,
        now + off,
        0.26,
        0.17,
        3.6,
        2.7,
        0.6,
        idx % 2 === 0 ? -0.4 : 0.4,
      );
    });
    [55.0, 82.41, 110.0].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f * 1.18, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.82, now + 0.9);
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(720, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.22 / (1 + i * 0.25), now + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      osc.connect(lp);
      lp.connect(g);
      this._route(g, 0.9, 0.68, 0);
      osc.start(now);
      osc.stop(now + 1.0);
      this._track(osc);
    });
  }

  // =========================================================================
  // 4. Aincrad Floor 74 High-Altitude Sky Breeze & Sanctum Crystal Ambience
  // =========================================================================

  startArenaAmbience(): void {
    if (
      this._ambienceRunning ||
      !this._ready() ||
      !this.ctx ||
      !this._noiseBuffer
    )
      return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    this._ambienceRunning = true;

    const ambBus = ctx.createGain();
    ambBus.gain.setValueAtTime(0.0001, now);
    ambBus.gain.linearRampToValueAtTime(0.085, now + 1.6);
    this._ambienceGain = ambBus;

    // Gentle high-altitude Aincrad sky breeze
    const wind = ctx.createBufferSource();
    wind.buffer = this._noiseBuffer;
    wind.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.setValueAtTime(1.8, now);
    bp.frequency.setValueAtTime(460, now);

    const windLfo = ctx.createOscillator();
    const windLfoG = ctx.createGain();
    windLfo.type = "sine";
    windLfo.frequency.setValueAtTime(0.16, now);
    windLfoG.gain.setValueAtTime(190, now);
    windLfo.connect(windLfoG);
    windLfoG.connect(bp.frequency);

    wind.connect(bp);
    bp.connect(ambBus);

    // Ethereal Floating-Castle Crystal Resonance Drone (D4 + A4 whisper harmonic)
    const padA = ctx.createOscillator();
    const padB = ctx.createOscillator();
    const padGain = ctx.createGain();
    padA.type = "sine";
    padB.type = "sine";
    padA.frequency.setValueAtTime(293.66, now);
    padB.frequency.setValueAtTime(440.0, now);
    padGain.gain.setValueAtTime(0.18, now);
    padA.connect(padGain);
    padB.connect(padGain);
    padGain.connect(ambBus);

    this._route(ambBus, 0.5, 0.85, 0);

    wind.start(now);
    windLfo.start(now);
    padA.start(now);
    padB.start(now);
    this._ambienceSources = [wind, windLfo, padA, padB];
  }

  stopArenaAmbience(): void {
    if (!this._ambienceRunning) return;
    this._ambienceRunning = false;
    const list = this._ambienceSources.splice(0);
    if (this._ambienceGain && this.ctx) {
      const now = this.ctx.currentTime;
      this._ambienceGain.gain.cancelScheduledValues(now);
      this._ambienceGain.gain.setTargetAtTime(0.0001, now, 0.08);
    }
    window.setTimeout(() => {
      for (const s of list) {
        try {
          s.stop();
        } catch {
          // Ignore
        }
      }
    }, 260);
    this._ambienceGain = null;
    this.stopDreamcoreBgm();
  }

  // =========================================================================
  // 5. Dreamcore & Millennium Y2K Procedural BGM Synthesizer + Windows XP SFX
  // =========================================================================

  /**
   * Lush Windows XP-inspired Ebmaj9 / Fmaj9 Glassy Dawn Startup Swell
   */
  playXpStartupChord(): void {
    if (!this._ready() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Iconic warm rising glassy Maj9 intervals (Bb3 -> F4 -> G4 -> C5 -> D5 -> F5 -> A5)
    const chord = [
      { f: 174.61, t: 0.0, d: 2.6, a: 0.16, pan: -0.2 },
      { f: 261.63, t: 0.06, d: 2.5, a: 0.15, pan: 0.2 },
      { f: 329.63, t: 0.14, d: 2.4, a: 0.14, pan: -0.35 },
      { f: 392.00, t: 0.22, d: 2.3, a: 0.15, pan: 0.35 },
      { f: 523.25, t: 0.32, d: 2.2, a: 0.13, pan: -0.15 },
      { f: 659.25, t: 0.44, d: 2.4, a: 0.12, pan: 0.18 },
    ];

    for (const n of chord) {
      // Warm Rhodes + Velvet Pad voice
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = "triangle";
      sub.type = "sine";
      osc.frequency.setValueAtTime(n.f, now + n.t);
      sub.frequency.setValueAtTime(n.f * 2, now + n.t);
      sub.detune.setValueAtTime(5, now + n.t);

      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1850, now + n.t);

      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.linearRampToValueAtTime(n.a, now + n.t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);

      const subG = ctx.createGain();
      subG.gain.value = 0.32;
      osc.connect(lp);
      sub.connect(subG);
      subG.connect(lp);
      lp.connect(g);
      this._route(g, 0.55, 0.85, n.pan);

      osc.start(now + n.t);
      sub.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.05);
      sub.stop(now + n.t + n.d + 0.05);
      this._track(osc);
      this._track(sub);
    }
  }

  /**
   * Diegetic Windows XP UI & Cute 3D Mascot Voice SFX
   */
  playXpSfx(
    kind:
      | "click"
      | "open"
      | "close"
      | "minimize"
      | "balloon"
      | "error"
      | "boing"
      | "bubble"
      | "victory",
  ): void {
    if (!this._ready() || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (kind === "click") {
      // Authentic crisp Windows XP Explorer navigation double-tick
      for (const [off, freq, amp] of [
        [0, 1750, 0.09],
        [0.014, 2450, 0.07],
      ]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "triangle";
        o.frequency.setValueAtTime(freq, now + off);
        g.gain.setValueAtTime(amp, now + off);
        g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.022);
        o.connect(g);
        this._route(g, 0.95, 0.08, 0);
        o.start(now + off);
        o.stop(now + off + 0.028);
      }
    } else if (kind === "balloon") {
      // Classic Windows XP soft bubble-pop tray notification
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(420, now);
      o.frequency.exponentialRampToValueAtTime(1120, now + 0.075);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      o.connect(g);
      this._route(g, 0.85, 0.3, 0.2);
      o.start(now);
      o.stop(now + 0.13);
    } else if (kind === "open" || kind === "minimize" || kind === "close") {
      const f0 = kind === "open" ? 440 : 660;
      const f1 = kind === "open" ? 660 : 392;
      this._playFmCrystalBell(f0, now, 0.14, 0.09, 2.0, 0.9, 0.32, -0.08);
      this._playFmCrystalBell(f1, now + 0.045, 0.18, 0.08, 2.0, 0.8, 0.38, 0.08);
    } else if (kind === "error") {
      // Classic Windows XP low chord thud
      for (const f of [196, 233.08]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sawtooth";
        o.frequency.setValueAtTime(f, now);
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 540;
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
        o.connect(lp);
        lp.connect(g);
        this._route(g, 0.9, 0.2, 0);
        o.start(now);
        o.stop(now + 0.26);
      }
    } else if (kind === "bubble") {
      // 大肥鱼 adorable "噗噜噗噜" water-bubble arpeggio!
      [0, 0.065, 0.13].forEach((off, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        const base = 520 + idx * 190;
        o.frequency.setValueAtTime(base, now + off);
        o.frequency.exponentialRampToValueAtTime(base * 1.65, now + off + 0.065);
        g.gain.setValueAtTime(0.001, now + off);
        g.gain.linearRampToValueAtTime(0.14, now + off + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.085);
        o.connect(g);
        this._route(g, 0.8, 0.48, (idx - 1) * 0.22);
        o.start(now + off);
        o.stop(now + off + 0.1);
      });
    } else if (kind === "boing") {
      // Cute chibi vinyl-toy hop & chime for Claude / GPT / Gemini!
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(340, now);
      o.frequency.exponentialRampToValueAtTime(790, now + 0.11);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      o.connect(g);
      this._route(g, 0.82, 0.42, 0);
      o.start(now);
      o.stop(now + 0.16);
      this._playFmCrystalBell(1046.5, now + 0.04, 0.22, 0.08, 2.0, 1.2, 0.5, 0.12);
    } else if (kind === "victory") {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this._playFmCrystalBell(f, now + i * 0.08, 0.45, 0.12, 2.0, 1.4, 0.55, (i - 1.5) * 0.18);
      });
    }
  }

  /**
   * Controls the 4-Track Procedural Dreamcore & Millennium Y2K BGM Engine:
   *  - Track 0: 千禧午后 · 梦核微风 (Dreamcore Poolroom Tape-Warble Rhodes & Music Box · 78 BPM)
   *  - Track 1: 果冻气泡 · 千禧开机 (Frutiger Aero / "Lease" Glassy Marimba Groove · 108 BPM)
   *  - Track 2: 旧梦回廊 · 阈限空间 (Liminal Space VHS Analog Drift & Distant Bells · 66 BPM)
   *  - Track 3: 微机室的晴天 · 2003 怀旧八音盒 (2003 Campus Sunset Celesta & Pluck · 74 BPM)
   */
  setDreamcoreBgm(playing: boolean, trackIdx = 0, volume = 0.78): void {
    const trackChanged = this._bgmTrackIdx !== trackIdx;
    this._bgmPlaying = playing;
    this._bgmTrackIdx = Math.max(0, Math.min(3, trackIdx));
    this._bgmVolume = Math.max(0, Math.min(1, volume));

    if (this._bgmGain && this.ctx) {
      this._bgmGain.gain.setTargetAtTime(
        this._bgmPlaying ? 0.34 * this._bgmVolume : 0.0001,
        this.ctx.currentTime,
        0.08,
      );
    }

    if (!playing) {
      this._pauseBgmSchedulerOnly();
      return;
    }

    if (trackChanged && this.ctx) {
      this._bgmStep = 0;
      this._bgmNextNoteTime = this.ctx.currentTime + 0.06;
    }

    this._ensureBgmScheduler();
  }

  stopDreamcoreBgm(): void {
    this._bgmPlaying = false;
    this._pauseBgmSchedulerOnly();
  }

  getDreamcoreBeat(): number {
    if (!this._bgmPlaying || !this.enabled || !this.ctx) return 0;
    const elapsed = Math.max(0, this.ctx.currentTime - this._lastBeatTime);
    return Math.exp(-elapsed * 5.2);
  }

  private _pauseBgmSchedulerOnly(): void {
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = 0;
    }
    if (this._bgmGain && this.ctx) {
      this._bgmGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
    }
  }

  private _ensureBgmScheduler(): void {
    if (typeof window === "undefined") return;
    if (!this._bgmPlaying || !this.enabled) return;
    this.init();
    if (!this.ctx || this.ctx.state !== "running") return;

    if (!this._bgmGain) {
      this._bgmGain = this.ctx.createGain();
      this._bgmGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this._route(this._bgmGain, 0.48, 0.86, 0);
    }
    this._bgmGain.gain.setTargetAtTime(
      0.34 * this._bgmVolume,
      this.ctx.currentTime,
      0.16,
    );

    if (this._bgmTimer) return;
    this._bgmNextNoteTime = Math.max(
      this.ctx.currentTime + 0.05,
      this._bgmNextNoteTime,
    );
    this._bgmTimer = window.setInterval(() => this._tickDreamcoreBgm(), 105);
  }

  private _tickDreamcoreBgm(): void {
    if (!this._bgmPlaying || !this._ready() || !this.ctx || !this._bgmGain) {
      return;
    }
    const ctx = this.ctx;
    const bpmList = [78, 108, 66, 74];
    const bpm = bpmList[this._bgmTrackIdx] ?? 78;
    const eighthSec = 60 / bpm / 2;

    if (this._bgmNextNoteTime < ctx.currentTime - 0.3) {
      this._bgmNextNoteTime = ctx.currentTime + 0.04;
    }

    while (this._bgmNextNoteTime < ctx.currentTime + 0.26) {
      this._scheduleDreamcoreStep(this._bgmStep, this._bgmNextNoteTime, eighthSec);
      this._bgmNextNoteTime += eighthSec;
      this._bgmStep = (this._bgmStep + 1) % 32;
    }
  }

  private _playTapeWarblePadNote(
    freq: number,
    when: number,
    dur: number,
    amp: number,
    warbleDepthHz: number,
    cutoffHz: number,
  ): void {
    if (!this.ctx || !this._bgmGain) return;
    const ctx = this.ctx;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const env = ctx.createGain();

    oscA.type = "triangle";
    oscB.type = "sine";
    oscA.frequency.setValueAtTime(freq, when);
    oscB.frequency.setValueAtTime(freq * 1.0035, when); // Nostalgic stereo tape chorus detune

    // Analog VHS / Cassette Wow & Flutter LFO!
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(0.65, when);
    lfoG.gain.setValueAtTime(warbleDepthHz, when);
    lfo.connect(lfoG);
    lfoG.connect(oscA.frequency);
    lfoG.connect(oscB.frequency);

    lp.type = "lowpass";
    lp.frequency.setValueAtTime(cutoffHz, when);
    lp.Q.setValueAtTime(0.9, when);

    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(amp, when + Math.min(0.28, dur * 0.22));
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    oscA.connect(lp);
    oscB.connect(lp);
    lp.connect(env);
    env.connect(this._bgmGain);

    lfo.start(when);
    oscA.start(when);
    oscB.start(when);
    lfo.stop(when + dur + 0.05);
    oscA.stop(when + dur + 0.05);
    oscB.stop(when + dur + 0.05);
  }

  private _playCelestaDroplet(
    freq: number,
    when: number,
    dur: number,
    amp: number,
  ): void {
    if (!this.ctx || !this._bgmGain) return;
    const ctx = this.ctx;

    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modG = ctx.createGain();
    const env = ctx.createGain();

    // Pure glassy music-box / Frutiger Aero marimba harmonic ratio (1 : 3.0)
    carrier.type = "sine";
    mod.type = "sine";
    carrier.frequency.setValueAtTime(freq, when);
    mod.frequency.setValueAtTime(freq * 3.0, when);

    modG.gain.setValueAtTime(freq * 0.65, when);
    modG.gain.exponentialRampToValueAtTime(0.01, when + 0.14);

    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(amp, when + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    mod.connect(modG);
    modG.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(this._bgmGain);

    mod.start(when);
    carrier.start(when);
    mod.stop(when + dur + 0.04);
    carrier.stop(when + dur + 0.04);
  }

  private _playSoftBrushPulse(when: number, accent: boolean): void {
    if (!this.ctx || !this._bgmGain || !this._noiseBuffer) return;
    const ctx = this.ctx;
    if (accent) {
      // Warm muffled lo-fi heart-beat sub thump
      const kick = ctx.createOscillator();
      const kg = ctx.createGain();
      kick.type = "sine";
      kick.frequency.setValueAtTime(108, when);
      kick.frequency.exponentialRampToValueAtTime(46, when + 0.12);
      kg.gain.setValueAtTime(0.18, when);
      kg.gain.exponentialRampToValueAtTime(0.0001, when + 0.18);
      kick.connect(kg);
      kg.connect(this._bgmGain);
      kick.start(when);
      kick.stop(when + 0.2);
      this._lastBeatTime = when;
    } else {
      // Gentle vinyl shaker brush
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(3800, when);
      bp.Q.setValueAtTime(2.2, when);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.028, when);
      ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.055);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this._bgmGain);
      src.start(when);
      src.stop(when + 0.07);
    }
  }

  private _scheduleDreamcoreStep(
    step: number,
    when: number,
    eighthSec: number,
  ): void {
    const bar = Math.floor(step / 8); // 0..3
    const sub = step % 8; // 0..7

    if (this._bgmTrackIdx === 0) {
      // =====================================================================
      // Track 0: 千禧午后 · 梦核微风 (Dreamcore Poolroom Rhodes & Music Box)
      // Fmaj9 -> Em7 -> Dm9 -> Cmaj9
      // =====================================================================
      const chords = [
        [87.31, 174.61, 261.63, 329.63, 392.00], // Fmaj9
        [82.41, 164.81, 246.94, 293.66, 392.00], // Em7add11
        [73.42, 146.83, 220.00, 261.63, 329.63], // Dm9
        [65.41, 130.81, 196.00, 246.94, 293.66], // Cmaj9
      ];
      if (sub === 0) {
        const c = chords[bar];
        c.forEach((f, idx) => {
          this._playTapeWarblePadNote(
            f,
            when + idx * 0.025,
            eighthSec * 7.8,
            idx === 0 ? 0.16 : 0.085,
            1.65,
            1150,
          );
        });
      }
      // Nostalgic floating porcelain music-box melody
      const melody: (number | null)[][] = [
        [659.25, null, 783.99, 880.00, null, 659.25, 523.25, null],
        [587.33, null, 659.25, 783.99, null, 587.33, 493.88, null],
        [523.25, null, 659.25, 880.00, null, 783.99, 659.25, 587.33],
        [523.25, 587.33, 659.25, null, 783.99, null, 587.33, null],
      ];
      const note = melody[bar][sub];
      if (note) {
        this._playCelestaDroplet(note, when, eighthSec * 3.4, 0.088);
      }
      if (sub === 0 || sub === 4) this._playSoftBrushPulse(when, true);
      else if (sub === 2 || sub === 6) this._playSoftBrushPulse(when, false);
    } else if (this._bgmTrackIdx === 1) {
      // =====================================================================
      // Track 1: 果冻气泡 · 千禧开机 (Frutiger Aero / "Lease" Y2K Menu Groove)
      // Cmaj9 -> E7sus4 -> Am9 -> Gm9/C
      // =====================================================================
      const chords = [
        [130.81, 246.94, 293.66, 392.00],
        [164.81, 293.66, 329.63, 440.00],
        [110.00, 261.63, 329.63, 392.00],
        [98.00, 220.00, 293.66, 349.23],
      ];
      if (sub === 0 || sub === 3 || sub === 6) {
        const c = chords[bar];
        c.forEach((f, idx) => {
          this._playCelestaDroplet(
            f * (sub === 3 ? 2 : 1),
            when + idx * 0.012,
            eighthSec * 2.2,
            idx === 0 ? 0.12 : 0.065,
          );
        });
      }
      const aeroLead: (number | null)[][] = [
        [1046.5, 987.77, 783.99, null, 880.0, 783.99, 659.25, null],
        [987.77, 880.0, 783.99, null, 659.25, 783.99, 880.0, null],
        [1046.5, null, 880.0, 783.99, 659.25, null, 587.33, 659.25],
        [783.99, 880.0, 783.99, 659.25, 587.33, null, 523.25, null],
      ];
      const n = aeroLead[bar][sub];
      if (n) this._playCelestaDroplet(n, when, eighthSec * 2.0, 0.075);
      if (sub % 4 === 0) this._playSoftBrushPulse(when, true);
      else this._playSoftBrushPulse(when, false);
    } else if (this._bgmTrackIdx === 2) {
      // =====================================================================
      // Track 2: 旧梦回廊 · 阈限空间 (Pure Liminal Dreamcore VHS Tape Drift)
      // Dmaj7 -> Bm9 -> Gmaj7 -> Asus4
      // =====================================================================
      const chords = [
        [73.42, 146.83, 220.00, 277.18, 329.63],
        [61.74, 123.47, 220.00, 277.18, 329.63],
        [98.00, 196.00, 246.94, 293.66, 369.99],
        [110.00, 220.00, 293.66, 329.63, 440.00],
      ];
      if (sub === 0) {
        this._lastBeatTime = when;
        chords[bar].forEach((f, idx) => {
          this._playTapeWarblePadNote(
            f,
            when + idx * 0.04,
            eighthSec * 8.4,
            idx === 0 ? 0.17 : 0.095,
            2.85, // Deep nostalgic VHS pitch warble!
            860,
          );
        });
      }
      const bells: (number | null)[][] = [
        [null, null, 554.37, null, 587.33, null, 440.00, null],
        [null, 554.37, null, 493.88, null, 440.00, null, null],
        [null, null, 739.99, null, 659.25, null, 587.33, null],
        [null, 659.25, null, 587.33, null, 440.00, null, null],
      ];
      const b = bells[bar][sub];
      if (b) this._playCelestaDroplet(b, when, eighthSec * 4.5, 0.072);
    } else {
      // =====================================================================
      // Track 3: 微机室的晴天 · 2003 怀旧八音盒 (2003 Campus Sunset Music Box)
      // Gadd9 -> Em7 -> Cadd9 -> Dsus4
      // =====================================================================
      const arp = [
        [196.00, 293.66, 392.00, 440.00, 493.88, 440.00, 392.00, 293.66],
        [164.81, 246.94, 329.63, 392.00, 493.88, 392.00, 329.63, 246.94],
        [130.81, 196.00, 293.66, 329.63, 392.00, 329.63, 293.66, 196.00],
        [146.83, 220.00, 293.66, 369.99, 392.00, 369.99, 293.66, 220.00],
      ];
      if (sub === 0) {
        this._lastBeatTime = when;
        this._playTapeWarblePadNote(arp[bar][0] * 0.5, when, eighthSec * 7.6, 0.16, 1.1, 950);
      }
      this._playCelestaDroplet(arp[bar][sub], when, eighthSec * 2.6, 0.072);
      const topMel: (number | null)[][] = [
        [783.99, null, 880.00, 987.77, null, 880.00, 783.99, 587.33],
        [659.25, null, 783.99, 987.77, null, 880.00, 783.99, null],
        [659.25, 783.99, 880.00, null, 783.99, null, 587.33, 659.25],
        [739.99, null, 659.25, 587.33, null, 587.33, null, null],
      ];
      const m = topMel[bar][sub];
      if (m) this._playCelestaDroplet(m, when, eighthSec * 3.2, 0.092);
    }
  }

  /**
   * SwitchLab × Clicks Multi-Switch Mechanical Keyboard Acoustic Synthesizer
   * Models bottom-out plate cavity resonance, PBT/ABS transient, two-stage MX Blue click jacket,
   * spacebar/enter lubed stabilizer hollow resonance, and distinct key-up top-out return ticks.
   */
  playMechSwitchSfx(
    profile: "oilking" | "mxblue" | "holypanda" = "oilking",
    keyKind: "alpha" | "mod" | "space" | "enter" = "alpha",
    isKeyUp = false,
    pitchSeed = 0.5,
  ): void {
    if (!this.enabled) return;
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    if (!this._ready() || !this._noiseBuffer) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const jitter = 0.91 + Math.max(0, Math.min(1, pitchSeed)) * 0.18;
    const pan = (Math.max(0, Math.min(1, pitchSeed)) - 0.5) * 0.36;
    const sizeMul =
      keyKind === "space"
        ? 0.72
        : keyKind === "enter"
          ? 0.82
          : keyKind === "mod"
            ? 0.89
            : 1.0;

    if (isKeyUp) {
      // Subtle top-housing stem return tick
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(
        (profile === "mxblue" ? 3200 : profile === "holypanda" ? 2150 : 1680) *
          jitter *
          sizeMul,
        now,
      );
      bp.Q.value = profile === "mxblue" ? 4.2 : 2.4;
      const g = ctx.createGain();
      const peak = profile === "mxblue" ? 0.11 : 0.075;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.0012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.013);
      src.connect(bp);
      bp.connect(g);
      this._route(g, 1.0, 0.08, pan);
      this._track(src);
      src.start(now, (pitchSeed * 1.37) % 1.8);
      src.stop(now + 0.018);
      return;
    }

    // 1. CNC Case & Plate Cavity Thud (Foam-damped low-end body)
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = "triangle";
    const fStart =
      (profile === "oilking" ? 235 : profile === "holypanda" ? 340 : 275) *
      sizeMul *
      jitter;
    const fEnd =
      (profile === "oilking" ? 78 : profile === "holypanda" ? 112 : 105) *
      sizeMul;
    bodyOsc.frequency.setValueAtTime(fStart, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(fEnd, now + 0.036);

    const bodyGain = ctx.createGain();
    const bodyAmp =
      (profile === "oilking" ? 0.30 : profile === "holypanda" ? 0.27 : 0.17) *
      (keyKind === "space" ? 1.25 : 1.0);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(bodyAmp, now + 0.0018);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
    bodyOsc.connect(bodyGain);
    this._route(bodyGain, 1.0, 0.10, pan);
    this._track(bodyOsc);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.046);

    // 2. Keycap & Stem Bottom-Out Transient (Creamy POM/PBT vs Crisp ABS vs Marble Tactile)
    const hitOffset = profile === "mxblue" ? 0.0045 : 0.0;
    const hitTime = now + hitOffset;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = this._noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    const centerHz =
      (profile === "oilking"
        ? 1280
        : profile === "holypanda"
          ? 2180
          : 2450) *
      jitter *
      sizeMul;
    bp.frequency.setValueAtTime(centerHz, hitTime);
    bp.Q.value =
      profile === "oilking" ? 2.1 : profile === "holypanda" ? 3.2 : 2.8;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(
      profile === "oilking" ? 2900 : profile === "holypanda" ? 4800 : 6800,
      hitTime,
    );

    const nGain = ctx.createGain();
    const nAmp =
      profile === "oilking" ? 0.24 : profile === "holypanda" ? 0.28 : 0.22;
    nGain.gain.setValueAtTime(0.0001, hitTime);
    nGain.gain.linearRampToValueAtTime(nAmp, hitTime + 0.0012);
    nGain.gain.exponentialRampToValueAtTime(
      0.0001,
      hitTime + (profile === "oilking" ? 0.022 : 0.018),
    );
    nSrc.connect(bp);
    bp.connect(lp);
    lp.connect(nGain);
    this._route(nGain, 1.0, 0.12, pan);
    this._track(nSrc);
    nSrc.start(hitTime, (pitchSeed * 0.91 + 0.2) % 1.8);
    nSrc.stop(hitTime + 0.028);

    // 3. MX Blue Click-Jacket Pre-Travel Metallic Snap (4.5ms ahead of bottom-out!)
    if (profile === "mxblue") {
      const cSrc = ctx.createBufferSource();
      cSrc.buffer = this._noiseBuffer;
      const cBp = ctx.createBiquadFilter();
      cBp.type = "bandpass";
      cBp.frequency.setValueAtTime(4250 * jitter, now);
      cBp.Q.value = 5.6;
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.0001, now);
      cGain.gain.linearRampToValueAtTime(0.26, now + 0.0007);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.0085);
      cSrc.connect(cBp);
      cBp.connect(cGain);
      this._route(cGain, 1.0, 0.09, pan);
      this._track(cSrc);
      cSrc.start(now, (pitchSeed * 1.63) % 1.8);
      cSrc.stop(now + 0.012);
    }

    // 4. Spacebar / Enter Lubed Stabilizer PBT Cavity Harmonic
    if (keyKind === "space" || keyKind === "enter") {
      const cavOsc = ctx.createOscillator();
      cavOsc.type = "sine";
      const cavHz = (keyKind === "space" ? 385 : 460) * jitter;
      cavOsc.frequency.setValueAtTime(cavHz, hitTime);
      cavOsc.frequency.exponentialRampToValueAtTime(cavHz * 0.76, hitTime + 0.028);
      const cavGain = ctx.createGain();
      cavGain.gain.setValueAtTime(0.0001, hitTime);
      cavGain.gain.linearRampToValueAtTime(0.11, hitTime + 0.0015);
      cavGain.gain.exponentialRampToValueAtTime(0.0001, hitTime + 0.030);
      cavOsc.connect(cavGain);
      this._route(cavGain, 1.0, 0.11, pan);
      this._track(cavOsc);
      cavOsc.start(hitTime);
      cavOsc.stop(hitTime + 0.034);
    }
  }
}

export const sharedSaoAudio = new SAOSoundEngine();
