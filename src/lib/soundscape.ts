import { PERIODS, type PeriodId } from './periods'

class NobleSoundscape {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private oscRoot: OscillatorNode | null = null
  private oscFifth: OscillatorNode | null = null
  private oscOctave: OscillatorNode | null = null
  private lfo: OscillatorNode | null = null
  private active = false
  private currentPeriod: PeriodId = 'isha'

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

  public enable(period: PeriodId) {
    this.currentPeriod = period
    if (typeof window === 'undefined') return
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return

    if (!this.ctx) {
      const ctx = new AudioCtx()
      this.ctx = ctx

      const master = ctx.createGain()
      master.gain.value = 0.0001
      master.connect(ctx.destination)
      this.master = master

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 520
      filter.Q.value = 0.9
      filter.connect(master)

      // Slow breathing modulation on lowpass cutoff
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.type = 'sine'
      lfo.frequency.value = 0.09
      lfoGain.gain.value = 140
      lfo.connect(lfoGain)
      lfoGain.connect(filter.frequency)
      lfo.start()
      this.lfo = lfo

      const hz = PERIODS[period].rootHz

      const root = ctx.createOscillator()
      const rootGain = ctx.createGain()
      root.type = 'sine'
      root.frequency.value = hz
      rootGain.gain.value = 0.42
      root.connect(rootGain)
      rootGain.connect(filter)
      root.start()
      this.oscRoot = root

      const fifth = ctx.createOscillator()
      const fifthGain = ctx.createGain()
      fifth.type = 'triangle'
      fifth.frequency.value = hz * 1.4983 // Warm pure-ish fifth
      fifthGain.gain.value = 0.16
      fifth.connect(fifthGain)
      fifthGain.connect(filter)
      fifth.start()
      this.oscFifth = fifth

      const octave = ctx.createOscillator()
      const octGain = ctx.createGain()
      octave.type = 'sine'
      octave.frequency.value = hz * 2
      octGain.gain.value = 0.12
      octave.connect(octGain)
      octGain.connect(filter)
      octave.start()
      this.oscOctave = octave
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }

    const now = this.ctx.currentTime
    this.setHarmony(period)
    if (this.master) {
      this.master.gain.cancelScheduledValues(now)
      this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now)
      this.master.gain.exponentialRampToValueAtTime(0.055, now + 1.4)
    }
    this.active = true
    this.chime(period)
  }

  public disable() {
    this.active = false
    if (!this.ctx || !this.master) return
    const now = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), now)
    this.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.8)
    window.setTimeout(() => {
      if (!this.active && this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend()
      }
    }, 900)
  }

  public setHarmony(period: PeriodId) {
    const changed = period !== this.currentPeriod
    this.currentPeriod = period
    if (!this.ctx || !this.active) return
    const now = this.ctx.currentTime
    const hz = PERIODS[period].rootHz

    if (this.oscRoot && this.oscFifth && this.oscOctave) {
      this.oscRoot.frequency.cancelScheduledValues(now)
      this.oscRoot.frequency.setTargetAtTime(hz, now, 0.65)

      this.oscFifth.frequency.cancelScheduledValues(now)
      this.oscFifth.frequency.setTargetAtTime(hz * 1.4983, now, 0.65)

      this.oscOctave.frequency.cancelScheduledValues(now)
      this.oscOctave.frequency.setTargetAtTime(hz * 2, now, 0.65)
    }

    if (changed) {
      this.chime(period)
    }
  }

  /** Delicate harmonic bell chime when selecting a place or entering a prayer window */
  public chime(period: PeriodId) {
    if (!this.ctx || !this.active || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const base = PERIODS[period].rootHz * 2

    const ratios = [1, 1.5, 2]
    ratios.forEach((ratio, idx) => {
      if (!this.ctx) return
      const osc = this.ctx.createOscillator()
      const env = this.ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(base * ratio, now + idx * 0.055)

      const start = now + idx * 0.055
      env.gain.setValueAtTime(0.0001, start)
      env.gain.exponentialRampToValueAtTime(0.026 / (idx + 1), start + 0.03)
      env.gain.exponentialRampToValueAtTime(0.0001, start + 2.1)

      osc.connect(env)
      env.connect(this.ctx.destination)
      osc.start(start)
      osc.stop(start + 2.2)
    })
  }

  public dispose() {
    this.active = false
    this.lfo?.stop()
    this.oscRoot?.stop()
    this.oscFifth?.stop()
    this.oscOctave?.stop()
    void this.ctx?.close()
    this.ctx = null
  }
}

export const soundscape = new NobleSoundscape()
