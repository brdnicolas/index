/*
 * The sound of /brain, generated live with the Web Audio API (no file to download):
 * - a drone: a few detuned oscillators through a breathing low-pass filter, plus a faint noise "hum".
 *   Each region has its own chord; moving between them glides from one to the other.
 * - ticks (terminal lines, hover), a blip (opening), a whoosh (dives and warps).
 * It can only start after a click (browsers' autoplay rule): `start()` is called by the Enter button.
 */

type Voice = { oscillator: OscillatorNode; detuned: OscillatorNode; gain: GainNode }

export const createBrainAudio = () => {
  let context: AudioContext | null = null
  let master: GainNode | null = null
  let filter: BiquadFilterNode | null = null
  let noise: AudioBuffer | null = null
  let voices: Voice[] = []
  let enabled = false
  let chord: number[] = []

  const volume = 0.5

  const createNoise = (ctx: AudioContext) => {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const channel = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < channel.length; i++) {
      // brown-ish noise: softer than white
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
      channel[i] = last * 3.5
    }
    return buffer
  }

  const setup = () => {
    const ctx = new AudioContext()
    context = ctx
    master = ctx.createGain()
    master.gain.value = 0
    const compressor = ctx.createDynamicsCompressor()
    master.connect(compressor).connect(ctx.destination)

    // the drone goes through a slowly breathing low-pass filter
    filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 520
    filter.Q.value = 2
    const lfo = ctx.createOscillator()
    const lfoGain = ctx.createGain()
    lfo.frequency.value = 0.07
    lfoGain.gain.value = 260
    lfo.connect(lfoGain).connect(filter.frequency)
    lfo.start()
    const droneGain = ctx.createGain()
    droneGain.gain.value = 0.16
    filter.connect(droneGain).connect(master)

    voices = [0, 1, 2, 3].map((index) => {
      const gain = ctx.createGain()
      gain.gain.value = index === 3 ? 0.18 : 0.32
      const oscillator = ctx.createOscillator()
      const detuned = ctx.createOscillator()
      oscillator.type = index === 0 ? 'sine' : 'triangle'
      detuned.type = 'sine'
      detuned.detune.value = 7 + index * 3
      oscillator.connect(gain)
      detuned.connect(gain)
      gain.connect(filter!)
      oscillator.start()
      detuned.start()
      return { oscillator, detuned, gain }
    })

    // the hum: filtered noise, very low
    noise = createNoise(ctx)
    const hum = ctx.createBufferSource()
    hum.buffer = noise
    hum.loop = true
    const humFilter = ctx.createBiquadFilter()
    humFilter.type = 'bandpass'
    humFilter.frequency.value = 180
    humFilter.Q.value = 0.7
    const humGain = ctx.createGain()
    humGain.gain.value = 0.05
    hum.connect(humFilter).connect(humGain).connect(master)
    hum.start()

    if (chord.length) applyChord(0.01)
  }

  const applyChord = (glide: number) => {
    if (!context) return
    const now = context.currentTime
    voices.forEach((voice, index) => {
      const frequency = chord[index] ?? chord[0]
      voice.oscillator.frequency.setTargetAtTime(frequency, now, glide)
      voice.detuned.frequency.setTargetAtTime(frequency, now, glide)
    })
  }

  const fadeMaster = (value: number, time = 1.2) => {
    if (!context || !master) return
    const now = context.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setTargetAtTime(value, now, time / 3)
  }

  /** a short burst of noise through a filter: a click, a whoosh… */
  const burst = (duration: number, from: number, to: number, gain: number, q = 1) => {
    if (!enabled || !context || !master || !noise) return
    const now = context.currentTime
    const source = context.createBufferSource()
    source.buffer = noise
    source.playbackRate.value = 1 + Math.random() * 0.3
    const band = context.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = q
    band.frequency.setValueAtTime(from, now)
    band.frequency.exponentialRampToValueAtTime(to, now + duration)
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0.0001, now)
    envelope.gain.exponentialRampToValueAtTime(gain, now + Math.min(0.02, duration / 3))
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    source.connect(band).connect(envelope).connect(master)
    source.start(now, Math.random())
    source.stop(now + duration + 0.05)
  }

  return {
    get enabled() {
      return enabled
    },

    /** turn the sound on or off (the first time, from a click) */
    setEnabled: (value: boolean) => {
      enabled = value
      if (value) {
        if (!context) setup()
        context?.resume()
        fadeMaster(volume)
      } else {
        fadeMaster(0, 0.6)
      }
    },

    /** glide to another chord (a region, or the overview) */
    setChord: (frequencies: number[], glide = 1.2) => {
      chord = frequencies
      applyChord(glide / 3)
    },

    /** open the filter while moving fast (warps, scrolling) */
    setEnergy: (value: number) => {
      if (!context || !filter) return
      filter.frequency.setTargetAtTime(520 + value * 1800, context.currentTime, 0.15)
    },

    tick: () => burst(0.04, 3200 + Math.random() * 2000, 2400, 0.25, 6),

    blip: () => {
      if (!enabled || !context || !master) return
      const now = context.currentTime
      const oscillator = context.createOscillator()
      const envelope = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(660, now)
      oscillator.frequency.exponentialRampToValueAtTime(1320, now + 0.12)
      envelope.gain.setValueAtTime(0.0001, now)
      envelope.gain.exponentialRampToValueAtTime(0.12, now + 0.01)
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.25)
      oscillator.connect(envelope).connect(master)
      oscillator.start(now)
      oscillator.stop(now + 0.3)
    },

    whoosh: (duration = 1.6) => burst(duration, 180, 3600, 0.5, 0.8),

    dispose: () => {
      context?.close()
      context = null
    }
  }
}

export type BrainAudio = ReturnType<typeof createBrainAudio>
