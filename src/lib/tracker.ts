import { PitchStabilizer, cents } from './stabilizer'

/**
 * Decide quali letture del rilevatore accettare, con soglie diverse per
 * l'attacco di una nota e per il suo decadimento:
 * - per agganciare una nota nuova servono segnale forte e alta confidenza;
 * - una volta agganciata, la si segue finché la corda suona, anche quando il
 *   volume cala e la confidenza scende (le letture coerenti con la nota
 *   attuale sono affidabili anche se "sporche");
 * - il livello minimo segue il rumore di fondo dell'ambiente.
 */
export interface TrackerOptions {
  onsetClarity: number
  sustainClarity: number
  /** Moltiplicatori del rumore di fondo per attacco e sostegno. */
  onsetFactor: number
  sustainFactor: number
  minOnsetRms: number
  minSustainRms: number
  /** Tempo per cui l'ultima lettura resta visibile dopo che il segnale si perde. */
  holdMs: number
  /** Oltre questo tempo senza letture la lettura è "congelata" (mostrata attenuata). */
  freshMs: number
}

const DEFAULTS: TrackerOptions = {
  onsetClarity: 0.8,
  sustainClarity: 0.45,
  onsetFactor: 4,
  sustainFactor: 1.5,
  minOnsetRms: 0.0015,
  minSustainRms: 0.0002,
  holdMs: 3000,
  freshMs: 250,
}

const SAME_NOTE_CENTS = 60

export class NoteTracker {
  readonly o: TrackerOptions
  private stabilizer = new PitchStabilizer()
  /** Parte basso: si alza da solo in un ambiente rumoroso. */
  private noiseFloor = 0.0001
  private lastValid = -Infinity
  frequency: number | null = null
  clarity = 0
  fresh = false

  constructor(options: Partial<TrackerOptions> = {}) {
    this.o = { ...DEFAULTS, ...options }
  }

  reset() {
    this.stabilizer.reset()
    this.lastValid = -Infinity
    this.frequency = null
    this.clarity = 0
    this.fresh = false
  }

  update(f: number, clarity: number, rms: number, now: number) {
    const locked = this.frequency !== null
    const sameNote = locked && f > 0 && Math.abs(cents(f, this.frequency!)) <= SAME_NOTE_CENTS

    // Rumore di fondo: si aggiorna solo quando non c'è una nota in corso.
    if (!locked || clarity < 0.3) {
      this.noiseFloor = rms < this.noiseFloor ? this.noiseFloor * 0.7 + rms * 0.3 : this.noiseFloor * 1.003
      this.noiseFloor = Math.max(1e-5, this.noiseFloor)
    }

    const accepted =
      f > 0 &&
      (sameNote
        ? clarity >= this.o.sustainClarity && rms >= Math.max(this.o.minSustainRms, this.noiseFloor * this.o.sustainFactor)
        : clarity >= this.o.onsetClarity && rms >= Math.max(this.o.minOnsetRms, this.noiseFloor * this.o.onsetFactor))

    if (accepted) {
      const shown = this.stabilizer.push(f)
      if (shown !== null) {
        this.frequency = shown
        this.clarity = clarity
        this.lastValid = now
      }
    } else if (now - this.lastValid > this.o.holdMs) {
      this.reset()
    }
    this.fresh = this.frequency !== null && now - this.lastValid <= this.o.freshMs
  }
}
