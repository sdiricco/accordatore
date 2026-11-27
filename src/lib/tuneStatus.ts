/**
 * Stato di intonazione per corda, aggiornato a ogni analisi:
 * - una corda diventa "accordata" se resta entro ±inCents per confirmMs;
 * - torna "da accordare" se esce oltre ±outCents per confirmMs
 *   (la fascia intermedia evita che la spunta lampeggi);
 * - ogni corda ha il suo timer: passare a un'altra corda riparte da zero.
 */
export interface StringStatus {
  cents: number
  tuned: boolean
}

export interface TuneStatusOptions {
  inCents: number
  outCents: number
  confirmMs: number
}

const DEFAULTS: TuneStatusOptions = { inCents: 5, outCents: 9, confirmMs: 150 }

export class TuneStatusTracker {
  readonly o: TuneStatusOptions
  status: Record<number, StringStatus> = {}
  private key: number | null = null
  private inSince = 0
  private outSince = 0

  constructor(options: Partial<TuneStatusOptions> = {}) {
    this.o = { ...DEFAULTS, ...options }
  }

  reset() {
    this.status = {}
    this.interrupt()
  }

  /** Nessuna lettura fresca: i timer ripartono alla prossima nota. */
  interrupt() {
    this.key = null
    this.inSince = 0
    this.outSince = 0
  }

  /** Restituisce true se la corda è appena diventata accordata. */
  update(key: number, cents: number, now: number): boolean {
    if (key !== this.key) {
      this.key = key
      this.inSince = 0
      this.outSince = 0
    }
    const prev = this.status[key]
    let tuned = prev?.tuned ?? false
    let justTuned = false
    const a = Math.abs(cents)

    if (a <= this.o.inCents) {
      this.outSince = 0
      this.inSince ||= now
      if (!tuned && now - this.inSince >= this.o.confirmMs) {
        tuned = true
        justTuned = true
      }
    } else if (a > this.o.outCents) {
      this.inSince = 0
      this.outSince ||= now
      if (tuned && now - this.outSince >= this.o.confirmMs) tuned = false
    } else {
      this.inSince = 0
      this.outSince = 0
    }

    this.status = { ...this.status, [key]: { cents, tuned } }
    return justTuned
  }

  isTuned(key: number | null): boolean {
    return key !== null && (this.status[key]?.tuned ?? false)
  }
}
