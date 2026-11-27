/* tslint:disable */
/* eslint-disable */

export class PitchDetector {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Confidenza dell'ultima stima, in [0, 1].
     */
    clarity(): number;
    /**
     * Restituisce la frequenza fondamentale in Hz, oppure -1 se non rilevabile.
     */
    detect(buf: Float32Array | number[]): number;
    /**
     * Numero minimo di campioni necessari per coprire `min_freq`.
     */
    min_buffer_len(): number;
    /**
     * Crea un rilevatore per il sample rate dato e l'intervallo di frequenze da cercare.
     */
    constructor(sample_rate: number, min_freq: number, max_freq: number);
    /**
     * Livello RMS dell'ultimo buffer analizzato.
     */
    rms(): number;
    set_range(min_freq: number, max_freq: number): void;
    /**
     * Livello RMS sotto il quale il segnale è considerato silenzio.
     */
    set_silence_rms(rms: number): void;
    /**
     * Soglia YIN (tipicamente 0.10–0.20): più bassa = più selettiva.
     */
    set_threshold(threshold: number): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_pitchdetector_free: (a: number, b: number) => void;
    readonly pitchdetector_clarity: (a: number) => number;
    readonly pitchdetector_detect: (a: number, b: number, c: number) => number;
    readonly pitchdetector_min_buffer_len: (a: number) => number;
    readonly pitchdetector_new: (a: number, b: number, c: number) => number;
    readonly pitchdetector_rms: (a: number) => number;
    readonly pitchdetector_set_range: (a: number, b: number, c: number) => void;
    readonly pitchdetector_set_silence_rms: (a: number, b: number) => void;
    readonly pitchdetector_set_threshold: (a: number, b: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
