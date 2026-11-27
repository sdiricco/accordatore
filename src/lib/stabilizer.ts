/**
 * Stabilizza le letture grezze del rilevatore:
 * - finché la nota resta la stessa (entro `sameNoteCents`) usa la mediana delle
 *   ultime letture e poi uno smorzamento esponenziale, così l'ago non scatta;
 * - un cambio di nota viene accettato solo dopo `confirm` letture coerenti;
 * - un salto d'ottava (o di dodicesima, tipico della 3ª armonica) richiede
 *   `octaveConfirm` letture: è quasi sempre un'armonica, non una nota nuova.
 */
export interface StabilizerOptions {
  historySize: number
  confirm: number
  octaveConfirm: number
  sameNoteCents: number
  /** 0..1: quanto la lettura nuova pesa sul valore mostrato. */
  alpha: number
}

const DEFAULTS: StabilizerOptions = {
  historySize: 5,
  confirm: 3,
  octaveConfirm: 8,
  sameNoteCents: 60,
  alpha: 0.35,
}

export const cents = (a: number, b: number) => 1200 * Math.log2(a / b)

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]!
}

/** Intervalli generati dalle armoniche: ottava, dodicesima, doppia ottava. */
function isHarmonicJump(c: number): boolean {
  const a = Math.abs(c)
  return [1200, 1902, 2400].some((h) => Math.abs(a - h) < 80)
}

export class PitchStabilizer {
  private readonly o: StabilizerOptions
  private history: number[] = []
  private candidate: number[] = []
  private shown: number | null = null

  constructor(options: Partial<StabilizerOptions> = {}) {
    this.o = { ...DEFAULTS, ...options }
  }

  reset() {
    this.history = []
    this.candidate = []
    this.shown = null
  }

  /** Aggiunge una lettura valida e restituisce la frequenza da mostrare. */
  push(f: number): number | null {
    if (this.history.length === 0) {
      // Prima nota: basta una conferma minima.
      if (this.addCandidate(f) >= Math.min(2, this.o.confirm)) this.adoptCandidate()
      return this.shown
    }

    const stable = median(this.history)
    const d = cents(f, stable)

    if (Math.abs(d) <= this.o.sameNoteCents) {
      this.candidate = []
      this.history.push(f)
      if (this.history.length > this.o.historySize) this.history.shift()
      const target = median(this.history)
      // Smorzamento nel dominio logaritmico (cent), non in Hz.
      this.shown = this.shown === null ? target : this.shown * (target / this.shown) ** this.o.alpha
      return this.shown
    }

    const needed = isHarmonicJump(d) ? this.o.octaveConfirm : this.o.confirm
    if (this.addCandidate(f) >= needed) this.adoptCandidate()
    return this.shown
  }

  private addCandidate(f: number): number {
    const ref = this.candidate.length ? median(this.candidate) : null
    if (ref !== null && Math.abs(cents(f, ref)) > this.o.sameNoteCents) this.candidate = []
    this.candidate.push(f)
    return this.candidate.length
  }

  private adoptCandidate() {
    this.history = this.candidate.slice(-this.o.historySize)
    this.candidate = []
    this.shown = median(this.history)
  }
}
