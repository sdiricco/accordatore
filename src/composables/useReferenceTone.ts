import { onBeforeUnmount } from 'vue'

/** Suona una nota di riferimento con un timbro "pizzicato" sintetizzato. */
export function useReferenceTone() {
  let ctx: AudioContext | null = null
  let current: { osc: OscillatorNode[]; gain: GainNode } | null = null

  function stopTone() {
    if (!current || !ctx) return
    const t = ctx.currentTime
    current.gain.gain.cancelScheduledValues(t)
    current.gain.gain.setTargetAtTime(0, t, 0.02)
    current.osc.forEach((o) => o.stop(t + 0.1))
    current = null
  }

  async function play(freq: number, seconds = 2.5) {
    ctx ??= new AudioContext()
    await ctx.resume()
    stopTone()

    const t = ctx.currentTime
    const gain = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(Math.min(8000, freq * 8), t)
    filter.frequency.exponentialRampToValueAtTime(Math.max(200, freq * 2), t + seconds)
    gain.connect(filter).connect(ctx.destination)

    // Fondamentale + ottava leggera: più facile da sentire sulle note basse.
    const osc = [
      { type: 'sawtooth' as const, mult: 1, vol: 0.18 },
      { type: 'sine' as const, mult: 2, vol: 0.12 },
    ].map(({ type, mult, vol }) => {
      const o = ctx!.createOscillator()
      const g = ctx!.createGain()
      o.type = type
      o.frequency.value = freq * mult
      g.gain.value = vol
      o.connect(g).connect(gain)
      o.start(t)
      o.stop(t + seconds + 0.1)
      return o
    })

    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(1, t + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds)
    current = { osc, gain }
  }

  onBeforeUnmount(() => {
    stopTone()
    ctx?.close()
  })

  return { play, stop: stopTone }
}
