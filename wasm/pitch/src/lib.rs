//! Rilevamento della frequenza fondamentale con l'algoritmo YIN
//! (de Cheveigné & Kawahara, 2002), pensato per l'accordatura di strumenti
//! a corda: dal Si basso del basso a 5 corde (~31 Hz) al Mi cantino del violino (~660 Hz).

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct PitchDetector {
    sample_rate: f32,
    min_freq: f32,
    max_freq: f32,
    threshold: f32,
    silence_rms: f32,
    diff: Vec<f32>,
    clarity: f32,
    rms: f32,
}

#[wasm_bindgen]
impl PitchDetector {
    /// Crea un rilevatore per il sample rate dato e l'intervallo di frequenze da cercare.
    #[wasm_bindgen(constructor)]
    pub fn new(sample_rate: f32, min_freq: f32, max_freq: f32) -> PitchDetector {
        PitchDetector {
            sample_rate,
            min_freq,
            max_freq,
            threshold: 0.12,
            silence_rms: 0.004,
            diff: Vec::new(),
            clarity: 0.0,
            rms: 0.0,
        }
    }

    pub fn set_range(&mut self, min_freq: f32, max_freq: f32) {
        self.min_freq = min_freq;
        self.max_freq = max_freq;
    }

    /// Soglia YIN (tipicamente 0.10–0.20): più bassa = più selettiva.
    pub fn set_threshold(&mut self, threshold: f32) {
        self.threshold = threshold;
    }

    /// Livello RMS sotto il quale il segnale è considerato silenzio.
    pub fn set_silence_rms(&mut self, rms: f32) {
        self.silence_rms = rms;
    }

    /// Numero minimo di campioni necessari per coprire `min_freq`.
    pub fn min_buffer_len(&self) -> usize {
        let tau_max = (self.sample_rate / self.min_freq).ceil() as usize;
        tau_max * 2 + 2
    }

    /// Confidenza dell'ultima stima, in [0, 1].
    pub fn clarity(&self) -> f32 {
        self.clarity
    }

    /// Livello RMS dell'ultimo buffer analizzato.
    pub fn rms(&self) -> f32 {
        self.rms
    }

    /// Restituisce la frequenza fondamentale in Hz, oppure -1 se non rilevabile.
    pub fn detect(&mut self, buf: &[f32]) -> f32 {
        self.clarity = 0.0;
        let n = buf.len();

        // Livello del segnale (e rimozione della componente continua).
        let mean = buf.iter().sum::<f32>() / n.max(1) as f32;
        let energy: f32 = buf.iter().map(|s| (s - mean) * (s - mean)).sum();
        self.rms = (energy / n.max(1) as f32).sqrt();
        if self.rms < self.silence_rms {
            return -1.0;
        }

        let tau_min = ((self.sample_rate / self.max_freq).floor() as usize).max(2);
        let mut tau_max = (self.sample_rate / self.min_freq).ceil() as usize;
        // Servono almeno W = tau_max campioni di finestra oltre al ritardo massimo.
        if tau_max * 2 + 2 > n {
            tau_max = n / 2 - 1;
        }
        if tau_max <= tau_min + 2 {
            return -1.0;
        }
        let w = n - tau_max;

        // 1) Funzione differenza d(tau).
        self.diff.clear();
        self.diff.resize(tau_max + 1, 0.0);
        for tau in 1..=tau_max {
            self.diff[tau] = sq_diff(&buf[..w], &buf[tau..tau + w]);
        }

        // 2) Differenza media cumulativa normalizzata d'(tau).
        self.diff[0] = 1.0;
        let mut running = 0.0f32;
        for tau in 1..=tau_max {
            running += self.diff[tau];
            self.diff[tau] = if running > 0.0 {
                self.diff[tau] * tau as f32 / running
            } else {
                1.0
            };
        }

        // 3) Primo minimo sotto soglia (evita gli errori d'ottava).
        let mut best: Option<usize> = None;
        let mut tau = tau_min;
        while tau < tau_max {
            if self.diff[tau] < self.threshold {
                while tau + 1 < tau_max && self.diff[tau + 1] < self.diff[tau] {
                    tau += 1;
                }
                best = Some(tau);
                break;
            }
            tau += 1;
        }

        // Nessun minimo sotto soglia: usa il minimo globale se abbastanza netto.
        let tau = match best {
            Some(t) => t,
            None => {
                let (t, v) = (tau_min..tau_max)
                    .map(|t| (t, self.diff[t]))
                    .fold((0, f32::MAX), |acc, x| if x.1 < acc.1 { x } else { acc });
                if v > 0.35 || t == 0 {
                    return -1.0;
                }
                t
            }
        };

        // 3b) Correzione d'ottava: con una fondamentale debole (corde basse,
        // microfono del telefono) il primo minimo può cadere su un'armonica.
        // Se a 2× o 3× il periodo c'è un minimo nettamente più profondo, la
        // fondamentale vera è quella.
        let tau = self.prefer_subharmonic(tau, tau_max);

        // 4) Interpolazione parabolica per una stima sub-campione.
        let refined = if tau > 1 && tau < tau_max {
            let s0 = self.diff[tau - 1];
            let s1 = self.diff[tau];
            let s2 = self.diff[tau + 1];
            let denom = s0 + s2 - 2.0 * s1;
            if denom.abs() > f32::EPSILON {
                tau as f32 + 0.5 * (s0 - s2) / denom
            } else {
                tau as f32
            }
        } else {
            tau as f32
        };

        self.clarity = (1.0 - self.diff[tau]).clamp(0.0, 1.0);
        self.sample_rate / refined
    }
}

impl PitchDetector {
    fn prefer_subharmonic(&self, tau: usize, tau_max: usize) -> usize {
        let base = self.diff[tau];
        let mut best = (tau, base);
        for k in 2..=3 {
            let center = tau * k;
            let lo = center.saturating_sub(k + 1);
            let hi = (center + k + 1).min(tau_max - 1);
            if lo >= hi {
                break;
            }
            let (t, v) = (lo..=hi)
                .map(|t| (t, self.diff[t]))
                .fold((0, f32::MAX), |acc, x| if x.1 < acc.1 { x } else { acc });
            // Serve un minimo almeno dimezzato e più basso di un margine assoluto:
            // per una nota vera d'(2τ) ≈ d'(τ), quindi non scatta.
            if v < base * 0.5 && base - v > 0.008 && v < best.1 {
                best = (t, v);
            }
        }
        best.0
    }
}

/// Somma dei quadrati delle differenze, con 4 accumulatori indipendenti
/// così che LLVM possa vettorizzare il ciclo (SIMD 128 bit in WebAssembly).
#[inline]
fn sq_diff(a: &[f32], b: &[f32]) -> f32 {
    let mut acc = [0.0f32; 4];
    let (ac, ar) = (a.chunks_exact(4), a.chunks_exact(4).remainder());
    let (bc, br) = (b.chunks_exact(4), b.chunks_exact(4).remainder());
    for (x, y) in ac.zip(bc) {
        for i in 0..4 {
            let d = x[i] - y[i];
            acc[i] += d * d;
        }
    }
    let mut sum = acc[0] + acc[1] + acc[2] + acc[3];
    for (x, y) in ar.iter().zip(br) {
        let d = x - y;
        sum += d * d;
    }
    sum
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f32::consts::PI;

    const SR: f32 = 48_000.0;

    /// Segnale "da corda": fondamentale + armoniche decrescenti.
    fn string_like(freq: f32, len: usize) -> Vec<f32> {
        (0..len)
            .map(|i| {
                let t = i as f32 / SR;
                (1..=6)
                    .map(|h| (2.0 * PI * freq * h as f32 * t).sin() * 0.4 / h as f32)
                    .sum()
            })
            .collect()
    }

    fn cents(a: f32, b: f32) -> f32 {
        1200.0 * (a / b).log2()
    }

    #[test]
    fn detects_instrument_range_within_one_cent() {
        let mut det = PitchDetector::new(SR, 28.0, 1200.0);
        let len = det.min_buffer_len().max(4096);
        for &f in &[30.87, 41.2, 55.0, 82.41, 110.0, 196.0, 261.63, 329.63, 440.0, 659.26] {
            let got = det.detect(&string_like(f, len));
            assert!(cents(got, f).abs() < 1.0, "atteso {f} Hz, ottenuto {got} Hz");
            assert!(det.clarity() > 0.8);
        }
    }

    /// Corda bassa ripresa da un microfono piccolo: fondamentale quasi assente,
    /// seconda armonica dominante, armoniche dispari deboli, un po' di rumore.
    fn weak_fundamental(freq: f32, len: usize, seed: u32) -> Vec<f32> {
        let amps = [0.05, 1.0, 0.1, 0.35, 0.05, 0.12];
        let mut s = seed;
        (0..len)
            .map(|i| {
                let t = i as f32 / SR;
                let tone: f32 = amps
                    .iter()
                    .enumerate()
                    .map(|(h, a)| a * (2.0 * PI * freq * (h + 1) as f32 * t + h as f32).sin())
                    .sum();
                s = s.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                let noise = (s >> 8) as f32 / (1u32 << 24) as f32 - 0.5;
                0.3 * tone + 0.02 * noise
            })
            .collect()
    }

    #[test]
    fn weak_fundamental_is_not_reported_an_octave_up() {
        // (frequenza, intervallo dello strumento)
        let cases = [
            (82.41, 57.0, 495.0),  // Mi2 chitarra
            (110.0, 57.0, 495.0),  // La2 chitarra
            (146.83, 57.0, 495.0), // Re3 chitarra
            (41.2, 25.0, 300.0),   // Mi1 basso
            (55.0, 25.0, 300.0),   // La1 basso
            (30.87, 25.0, 300.0),  // Si0 basso 5 corde
            (196.0, 137.0, 660.0), // Sol3 ukulele
        ];
        for (seed, &(f, lo, hi)) in cases.iter().enumerate() {
            let mut det = PitchDetector::new(SR, lo, hi);
            let len = det.min_buffer_len().next_power_of_two().max(2048);
            let got = det.detect(&weak_fundamental(f, len, seed as u32 + 1));
            assert!(cents(got, f).abs() < 3.0, "atteso {f} Hz, ottenuto {got} Hz");
        }
    }

    #[test]
    fn true_notes_with_noise_are_not_pushed_an_octave_down() {
        let mut det = PitchDetector::new(SR, 57.0, 495.0); // chitarra
        let len = det.min_buffer_len().next_power_of_two();
        for (seed, &f) in [82.41f32, 110.0, 146.83, 164.81, 196.0, 246.94, 329.63].iter().enumerate() {
            let mut s = seed as u32 + 7;
            let buf: Vec<f32> = string_like(f, len)
                .into_iter()
                .map(|x| {
                    s = s.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                    x + 0.05 * ((s >> 8) as f32 / (1u32 << 24) as f32 - 0.5)
                })
                .collect();
            let got = det.detect(&buf);
            assert!(cents(got, f).abs() < 3.0, "atteso {f} Hz, ottenuto {got} Hz");
        }
    }

    #[test]
    fn silence_returns_minus_one() {
        let mut det = PitchDetector::new(SR, 28.0, 1200.0);
        assert_eq!(det.detect(&vec![0.0; 4096]), -1.0);
    }
}

