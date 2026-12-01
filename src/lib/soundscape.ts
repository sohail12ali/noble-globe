import { PERIODS, type PeriodId } from './periods'

/**
 * Noble Salah soundscape.
 *  - Ambience: a slow, period-tuned chord (detuned voice pairs) breathing through a lowpass,
 *    over a faint band of "desert air", all sent into a generated reverb hall.
 *  - Adhan chimes: a bell (inharmonic partials) when a great city begins its adhan, panned
 *    by where that city lies relative to the listener.
 *  - Athan: the real recordings (Noble Salah assets) for preview and the masjid display.
 */

/** Chord shape per period, as ratios over the root: a mood for each part of the day. */
const CHORDS: Record<PeriodId, number[]> = {
  fajr: [1, 1.5, 2, 2.25], // open fifth + ninth, dawn stillness
  sunrise: [1, 1.25, 1.5, 2], // bright major
  dhuhr: [1, 1.5, 2, 3], // pure, open midday
  asr: [1, 1.2, 1.5, 2], // warm minor
  maghrib: [1, 1.2, 1.5, 1.8], // dusk minor seventh
  isha: [0.5, 1, 1.5, 2.25], // deep, wide night
}

type Voice = { a: OscillatorNode; b: OscillatorNode; gain: GainNode }

class NobleSoundscape {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private fxBus: GainNode | null = null
  private filter: BiquadFilterNode | null = null
  private voices: Voice[] = []
  private noise: AudioBufferSourceNode | null = null
  private lfos: OscillatorNode[] = []
  private active = false
  private volume = 0.7
  private currentPeriod: PeriodId = 'isha'
  private lastChimeAt = 0
  private athan: HTMLAudioElement | null = null
  private athanListeners = new Set<(playing: boolean) => void>()

  public isEnabled() {
    return this.active
  }

  public toggle(period: PeriodId): boolean {
    if (this.active) {
      this.disable()
      return false
    }
    this.enable(period)
    return true
  }

  private ensureContext() {
    if (typeof window === 'undefined') return null
    if (this.ctx) return this.ctx
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    const ctx = new AudioCtx()
    this.ctx = ctx

    const master = ctx.createGain()
    master.gain.value = 0.0001
    master.connect(ctx.destination)
    this.master = master

    // Reverb hall from a generated impulse: decaying stereo noise, ~4.5 s
    const reverb = ctx.createConvolver()
    reverb.buffer = this.makeImpulse(ctx, 4.5, 2.6)
    const wet = ctx.createGain()
    wet.gain.value = 0.55
    reverb.connect(wet).connect(master)

    const pad = ctx.createGain()
    pad.gain.value = 1
    pad.connect(master)
    pad.connect(reverb)


    // Effects (chimes) bypass the ambience fade so they can ring even when the pad is low
    const fx = ctx.createGain()
    fx.gain.value = 0.9
    fx.connect(ctx.destination)
    const fxVerb = ctx.createGain()
    fxVerb.gain.value = 0.7
    fx.connect(fxVerb).connect(reverb)
    this.fxBus = fx

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 900
    filter.Q.value = 0.7
    filter.connect(pad)
    this.filter = filter

    // Slow breathing of the filter (~11 s)
    const lfo = ctx.createOscillator()
    const lfoGain = ctx.createGain()
    lfo.frequency.value = 0.09
    lfoGain.gain.value = 380
    lfo.connect(lfoGain).connect(filter.frequency)
    lfo.start()
    this.lfos.push(lfo)

    // Voices: two slightly detuned oscillators each, for a slow chorus shimmer
    for (let i = 0; i < 4; i++) {
      const gain = ctx.createGain()
      gain.gain.value = [0.3, 0.17, 0.12, 0.07][i]
      gain.connect(filter)
      const a = ctx.createOscillator()
      const b = ctx.createOscillator()
      a.type = i === 0 ? 'sine' : 'triangle'
      b.type = 'sine'
      b.detune.value = 7 + i * 2
      a.connect(gain)
      b.connect(gain)
      a.start()
      b.start()
      // Each voice swells on its own slow cycle
      const swell = ctx.createOscillator()
      const swellGain = ctx.createGain()
      swell.frequency.value = 0.031 + i * 0.017
      swellGain.gain.value = gain.gain.value * 0.45
      swell.connect(swellGain).connect(gain.gain)
      swell.start()
      this.lfos.push(swell)
      this.voices.push({ a, b, gain })
    }

    // Desert air: looping noise through a wandering bandpass
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const data = noiseBuf.getChannelData(0)
    let last = 0
    for (let i = 0; i < data.length; i++) {
      // brown-ish noise: gentle, low and soft
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
      data[i] = last * 3.5
    }
    const noise = ctx.createBufferSource()
    noise.buffer = noiseBuf
    noise.loop = true
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 520
    band.Q.value = 0.6
    const air = ctx.createGain()
    air.gain.value = 0.05
    noise.connect(band).connect(air).connect(pad)
    noise.start()
    this.noise = noise
    const windLfo = ctx.createOscillator()
    const windDepth = ctx.createGain()
    windLfo.frequency.value = 0.05
    windDepth.gain.value = 260
    windLfo.connect(windDepth).connect(band.frequency)
    windLfo.start()
    this.lfos.push(windLfo)

    this.tune(this.currentPeriod, 0.01)
    return ctx
  }

  private makeImpulse(ctx: AudioContext, seconds: number, decay: number) {
    const length = Math.floor(ctx.sampleRate * seconds)
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const ch = impulse.getChannelData(c)
      for (let i = 0; i < length; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay)
      }
    }
    return impulse
  }

  private tune(period: PeriodId, glide = 1.2) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    const root = PERIODS[period].rootHz
    const chord = CHORDS[period]
    this.voices.forEach((v, i) => {
      const hz = root * chord[i]
      v.a.frequency.cancelScheduledValues(now)
      v.b.frequency.cancelScheduledValues(now)
      v.a.frequency.setTargetAtTime(hz, now, glide)
      v.b.frequency.setTargetAtTime(hz, now, glide)
    })
    if (this.filter) {
      // Brighter by day, darker by night
      const bright = period === 'dhuhr' || period === 'sunrise' ? 1300 : period === 'isha' || period === 'fajr' ? 700 : 950
      this.filter.frequency.setTargetAtTime(bright, now, 2)
    }
  }

  public enable(period: PeriodId) {
    this.currentPeriod = period
    const ctx = this.ensureContext()
    if (!ctx || !this.master) return
    if (ctx.state === 'suspended') void ctx.resume()
    const now = ctx.currentTime
    this.tune(period)
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now)
    this.master.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.09 * this.volume), now + 2.4)
    this.active = true
    this.chime(period)
  }

  public disable() {
    this.active = false
    if (!this.ctx || !this.master) return
    const now = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now)
    this.master.gain.exponentialRampToValueAtTime(0.0001, now + 1.2)
    window.setTimeout(() => {
      if (!this.active && !this.athan && this.ctx && this.ctx.state === 'running') void this.ctx.suspend()
    }, 1400)
  }

  public getVolume() {
    return this.volume
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v))
    if (this.athan) this.athan.volume = this.volume
    if (!this.ctx || !this.master || !this.active) return
    const now = this.ctx.currentTime
    this.master.gain.setTargetAtTime(Math.max(0.0002, 0.09 * this.volume), now, 0.3)
  }

  public setHarmony(period: PeriodId) {
    const changed = period !== this.currentPeriod
    this.currentPeriod = period
    if (!this.ctx || !this.active) return
    this.tune(period)
    if (changed) this.chime(period)
  }

  /** A soft bell in the period's key (selection, period change). */
  public chime(period: PeriodId, pan = 0, strength = 1) {
    if (!this.ctx || !this.active || this.ctx.state !== 'running' || !this.fxBus) return
    this.bell(PERIODS[period].rootHz * 2, pan, 0.05 * strength * this.volume)
  }

  /**
   * A great city has just begun its adhan. `pan` is -1 (west of the listener) .. 1 (east).
   * Throttled so a busy wavefront never becomes noise.
   */
  public adhanChime(period: PeriodId, pan: number, strength = 1) {
    if (!this.active || !this.ctx) return
    const t = performance.now()
    if (t - this.lastChimeAt < 3500) return
    this.lastChimeAt = t
    this.chime(period, pan, 0.8 + 0.6 * strength)
  }

  private bell(freq: number, pan: number, peak: number) {
    const ctx = this.ctx
    if (!ctx || !this.fxBus) return
    const now = ctx.currentTime
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-1, Math.min(1, pan))
    panner.connect(this.fxBus)
    // Inharmonic bell partials with shorter decays for the higher ones
    const partials: [number, number, number][] = [
      [1, 1, 3.6],
      [2.76, 0.45, 2.2],
      [5.4, 0.22, 1.3],
      [8.93, 0.1, 0.8],
    ]
    for (const [ratio, amp, decay] of partials) {
      const osc = ctx.createOscillator()
      const env = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq * ratio
      env.gain.setValueAtTime(0.0001, now)
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * amp), now + 0.012)
      env.gain.exponentialRampToValueAtTime(0.0001, now + decay)
      osc.connect(env).connect(panner)
      osc.start(now)
      osc.stop(now + decay + 0.1)
    }
  }

  // ---- Real athan ---------------------------------------------------------------------------

  public isAthanPlaying() {
    return this.athan != null && !this.athan.paused
  }

  public onAthanChange(fn: (playing: boolean) => void) {
    this.athanListeners.add(fn)
    return () => {
      this.athanListeners.delete(fn)
    }
  }

  private emitAthan() {
    const playing = this.isAthanPlaying()
    this.athanListeners.forEach((fn) => fn(playing))
  }

  /** Play the full athan (the Fajr recording for Fajr). Resolves false if autoplay is blocked. */
  public async playAthan(fajr = false): Promise<boolean> {
    this.stopAthan()
    const audio = new Audio(`${import.meta.env.BASE_URL}audio/${fajr ? 'athan-fajr' : 'athan'}.mp3`)
    audio.volume = this.volume
    audio.preload = 'auto'
    this.athan = audio
    // Duck the ambience under the athan
    if (this.ctx && this.master && this.active) {
      this.master.gain.setTargetAtTime(0.0003, this.ctx.currentTime, 0.6)
    }
    audio.addEventListener('ended', () => this.stopAthan())
    audio.addEventListener('play', () => this.emitAthan())
    audio.addEventListener('pause', () => this.emitAthan())
    try {
      await audio.play()
      return true
    } catch {
      this.stopAthan()
      return false
    }
  }

  public stopAthan() {
    const audio = this.athan
    this.athan = null
    if (audio) {
      audio.pause()
      audio.src = ''
    }
    if (this.ctx && this.master && this.active) {
      this.master.gain.setTargetAtTime(Math.max(0.0002, 0.09 * this.volume), this.ctx.currentTime, 1.2)
    }
    this.emitAthan()
  }

  public dispose() {
    this.active = false
    this.stopAthan()
    this.lfos.forEach((o) => o.stop())
    this.voices.forEach((v) => {
      v.a.stop()
      v.b.stop()
    })
    this.noise?.stop()
    this.lfos = []
    this.voices = []
    void this.ctx?.close()
    this.ctx = null
  }
}

export const soundscape = new NobleSoundscape()
