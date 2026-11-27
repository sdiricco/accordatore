export type Notation = 'it' | 'en'

const EN = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const IT = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si']
const PITCH_CLASS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** "E2", "F#3", "Bb1" → numero MIDI. */
export function parseNote(note: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(note)
  if (!m) throw new Error(`Nota non valida: ${note}`)
  const [, letter, accidental, octave] = m
  const acc = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0
  return (Number(octave) + 1) * 12 + PITCH_CLASS[letter!]! + acc
}

export function midiToFreq(midi: number, a4: number): number {
  return a4 * 2 ** ((midi - 69) / 12)
}

/** MIDI frazionario (es. 40.12) per una frequenza. */
export function freqToMidi(freq: number, a4: number): number {
  return 69 + 12 * Math.log2(freq / a4)
}

export function noteName(midi: number, notation: Notation): string {
  const pc = ((Math.round(midi) % 12) + 12) % 12
  return (notation === 'it' ? IT : EN)[pc]!
}

export function noteOctave(midi: number): number {
  return Math.floor(Math.round(midi) / 12) - 1
}

export interface Tuning {
  id: string
  label: string
  notes: string[]
}

export interface Instrument {
  id: string
  label: string
  icon: string
  /** Vuoto = modalità cromatica (nessuna corda di riferimento). */
  tunings: Tuning[]
}

export const INSTRUMENTS: Instrument[] = [
  {
    id: 'guitar',
    label: 'Chitarra',
    icon: '🎸',
    tunings: [
      { id: 'standard', label: 'Standard', notes: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
      { id: 'drop-d', label: 'Drop D', notes: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
      { id: 'half-down', label: 'Mezzo tono sotto', notes: ['D#2', 'G#2', 'C#3', 'F#3', 'A#3', 'D#4'] },
      { id: 'full-down', label: 'Un tono sotto', notes: ['D2', 'G2', 'C3', 'F3', 'A3', 'D4'] },
      { id: 'drop-c', label: 'Drop C', notes: ['C2', 'G2', 'C3', 'F3', 'A3', 'D4'] },
      { id: 'dadgad', label: 'DADGAD', notes: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'] },
      { id: 'open-g', label: 'Open G', notes: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'] },
      { id: 'open-d', label: 'Open D', notes: ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4'] },
      { id: 'open-e', label: 'Open E', notes: ['E2', 'B2', 'E3', 'G#3', 'B3', 'E4'] },
    ],
  },
  {
    id: 'guitar7',
    label: 'Chitarra 7 corde',
    icon: '🎸',
    tunings: [{ id: 'standard', label: 'Standard', notes: ['B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4'] }],
  },
  {
    id: 'bass',
    label: 'Basso 4 corde',
    icon: '🎸',
    tunings: [
      { id: 'standard', label: 'Standard', notes: ['E1', 'A1', 'D2', 'G2'] },
      { id: 'drop-d', label: 'Drop D', notes: ['D1', 'A1', 'D2', 'G2'] },
      { id: 'half-down', label: 'Mezzo tono sotto', notes: ['D#1', 'G#1', 'C#2', 'F#2'] },
    ],
  },
  {
    id: 'bass5',
    label: 'Basso 5 corde',
    icon: '🎸',
    tunings: [
      { id: 'standard', label: 'Standard (Si basso)', notes: ['B0', 'E1', 'A1', 'D2', 'G2'] },
      { id: 'high-c', label: 'Do acuto', notes: ['E1', 'A1', 'D2', 'G2', 'C3'] },
    ],
  },
  {
    id: 'ukulele',
    label: 'Ukulele',
    icon: '🪕',
    tunings: [
      { id: 'standard', label: 'Standard (Sol acuto)', notes: ['G4', 'C4', 'E4', 'A4'] },
      { id: 'low-g', label: 'Sol basso', notes: ['G3', 'C4', 'E4', 'A4'] },
      { id: 'd-tuning', label: 'Re (D6)', notes: ['A4', 'D4', 'F#4', 'B4'] },
      { id: 'baritone', label: 'Baritono', notes: ['D3', 'G3', 'B3', 'E4'] },
    ],
  },
  {
    id: 'violin',
    label: 'Violino',
    icon: '🎻',
    tunings: [{ id: 'standard', label: 'Standard', notes: ['G3', 'D4', 'A4', 'E5'] }],
  },
  {
    id: 'mandolin',
    label: 'Mandolino',
    icon: '🪕',
    tunings: [{ id: 'standard', label: 'Standard', notes: ['G3', 'D4', 'A4', 'E5'] }],
  },
  {
    id: 'banjo',
    label: 'Banjo 5 corde',
    icon: '🪕',
    tunings: [
      { id: 'open-g', label: 'Open G', notes: ['G4', 'D3', 'G3', 'B3', 'D4'] },
      { id: 'double-c', label: 'Double C', notes: ['G4', 'C3', 'G3', 'C4', 'D4'] },
    ],
  },
  { id: 'chromatic', label: 'Cromatico', icon: '🎵', tunings: [] },
]

/** Intervallo di ricerca del rilevatore per un insieme di corde. */
export function detectionRange(midis: number[], a4: number): [number, number] {
  if (midis.length === 0) return [28, 1400]
  const lo = midiToFreq(Math.min(...midis), a4)
  const hi = midiToFreq(Math.max(...midis), a4)
  return [Math.max(25, lo * 0.7), Math.min(2000, hi * 1.5)]
}
