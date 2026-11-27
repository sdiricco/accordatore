import { onBeforeUnmount, ref, shallowRef } from 'vue'
import init, { PitchDetector } from '../wasm/pitch/pitch'
import { NoteTracker } from '../lib/tracker'

/** Analisi ~30 volte al secondo: abbastanza fluida, leggera sulla batteria. */
const ANALYSIS_INTERVAL_MS = 33

let wasmReady: Promise<unknown> | null = null
const loadWasm = () => (wasmReady ??= init())

function nextPow2(n: number): number {
  return 2 ** Math.ceil(Math.log2(n))
}

export function useTuner() {
  const listening = ref(false)
  const starting = ref(false)
  const error = ref<string | null>(null)
  /** Frequenza stabilizzata in Hz, null se non c'è una nota. */
  const frequency = ref<number | null>(null)
  const clarity = ref(0)
  /** Livello d'ingresso normalizzato 0..1 (per il VU meter). */
  const level = ref(0)
  /** false quando la nota non suona più e si mostra l'ultima lettura. */
  const fresh = ref(false)
  /** Contatore delle analisi: cambia a ogni lettura, anche se il valore è identico. */
  const frame = ref(0)

  const ctx = shallowRef<AudioContext | null>(null)
  let stream: MediaStream | null = null
  let analyser: AnalyserNode | null = null
  let detector: PitchDetector | null = null
  let buf = new Float32Array(0)
  let raf = 0
  let lastRun = 0
  const tracker = new NoteTracker()
  let highpass: BiquadFilterNode | null = null
  let lowpass: BiquadFilterNode | null = null
  let wakeLock: WakeLockSentinel | null = null
  let range: [number, number] = [28, 1400]

  function resizeBuffer() {
    if (!analyser || !detector) return
    const size = Math.min(32768, Math.max(2048, nextPow2(detector.min_buffer_len())))
    if (analyser.fftSize !== size) analyser.fftSize = size
    buf = new Float32Array(analyser.fftSize)
  }

  /** Passa-banda sull'intervallo dello strumento: toglie rombo e armoniche alte. */
  function updateFilters() {
    const t = ctx.value?.currentTime ?? 0
    highpass?.frequency.setValueAtTime(range[0] * 0.85, t)
    lowpass?.frequency.setValueAtTime(range[1], t)
  }

  function setRange(min: number, max: number) {
    range = [min, max]
    detector?.set_range(min, max)
    resizeBuffer()
    updateFilters()
    tracker.reset()
  }

  function tick(now: number) {
    raf = requestAnimationFrame(tick)
    if (!analyser || !detector || now - lastRun < ANALYSIS_INTERVAL_MS) return
    lastRun = now

    analyser.getFloatTimeDomainData(buf)
    const f = detector.detect(buf)
    const rms = detector.rms()
    // Scala in dB (da -70 a -10 dBFS): col microfono senza AGC i livelli sono bassi.
    level.value = Math.min(1, Math.max(0, (20 * Math.log10(rms + 1e-9) + 70) / 60))

    tracker.update(f, detector.clarity(), rms, now)
    frequency.value = tracker.frequency
    clarity.value = tracker.clarity
    fresh.value = tracker.fresh
    frame.value++
  }

  async function requestWakeLock() {
    try {
      wakeLock = (await navigator.wakeLock?.request('screen')) ?? null
    } catch {
      wakeLock = null
    }
  }

  function onVisibility() {
    if (document.visibilityState === 'visible' && listening.value) requestWakeLock()
  }

  async function start() {
    if (listening.value || starting.value) return
    starting.value = true
    error.value = null
    try {
      await loadWasm()
      stream = await navigator.mediaDevices.getUserMedia({
        // L'elaborazione vocale del browser falsa l'intonazione: va disattivata.
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
      const audioCtx = new AudioContext()
      await audioCtx.resume()
      const source = audioCtx.createMediaStreamSource(stream)
      analyser = audioCtx.createAnalyser()
      analyser.smoothingTimeConstant = 0
      highpass = audioCtx.createBiquadFilter()
      highpass.type = 'highpass'
      lowpass = audioCtx.createBiquadFilter()
      lowpass.type = 'lowpass'
      source.connect(highpass).connect(lowpass).connect(analyser)

      detector = new PitchDetector(audioCtx.sampleRate, range[0], range[1])
      // Il controllo di livello lo fa NoteTracker, adattandosi al rumore di fondo.
      detector.set_silence_rms(0.0001)
      resizeBuffer()
      ctx.value = audioCtx
      updateFilters()
      listening.value = true
      raf = requestAnimationFrame(tick)
      requestWakeLock()
      document.addEventListener('visibilitychange', onVisibility)
    } catch (e) {
      const name = e instanceof DOMException ? e.name : ''
      error.value =
        name === 'NotAllowedError'
          ? 'Accesso al microfono negato. Abilitalo nelle impostazioni del browser.'
          : name === 'NotFoundError'
            ? 'Nessun microfono trovato.'
            : `Impossibile avviare l'accordatore: ${e instanceof Error ? e.message : String(e)}`
      stop()
    } finally {
      starting.value = false
    }
  }

  function stop() {
    cancelAnimationFrame(raf)
    stream?.getTracks().forEach((t) => t.stop())
    ctx.value?.close()
    detector?.free()
    wakeLock?.release().catch(() => {})
    document.removeEventListener('visibilitychange', onVisibility)
    stream = null
    analyser = null
    highpass = null
    lowpass = null
    detector = null
    wakeLock = null
    ctx.value = null
    tracker.reset()
    fresh.value = false
    listening.value = false
    frequency.value = null
    clarity.value = 0
    level.value = 0
  }

  onBeforeUnmount(stop)

  return { listening, starting, error, frequency, clarity, level, fresh, frame, start, stop, setRange }
}
