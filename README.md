# Accordatore

Accordatore PWA per chitarra, basso, ukulele, violino, mandolino, banjo, con in più una modalità cromatica.
Vue 3 + PrimeVue 4 + Tailwind CSS 4; il rilevamento della nota è un modulo **Rust → WebAssembly**.
Funziona offline e si può installare come app.

## Requisiti

- Node 20+ e pnpm
- Rust con il target `wasm32-unknown-unknown` (`rustup target add wasm32-unknown-unknown`)
- `wasm-pack` (`cargo install wasm-pack`)

## Comandi

```bash
pnpm install
pnpm dev          # avvia Vite con il WASM già compilato
pnpm dev:wasm     # ricompila il WASM e avvia Vite
pnpm build        # WASM + type-check + build di produzione in dist/
pnpm build:web    # solo type-check + build (usato da Vercel, senza Rust)
pnpm preview      # serve dist/ (per provare service worker e installazione)
pnpm wasm:test    # test di accuratezza del rilevatore (Rust)
pnpm icons        # rigenera le icone PWA da public/logo.svg
```

Il microfono richiede un contesto sicuro: `localhost` o HTTPS. Per provarlo dal telefono in LAN
serve HTTPS (per esempio con un tunnel o un certificato locale).

## Struttura

```
wasm/pitch/              crate Rust: algoritmo YIN + interpolazione parabolica, SIMD 128
src/wasm/pitch/          output di wasm-pack (versionato: Vercel non ha Rust)
src/lib/music.ts         note, frequenze, strumenti e accordature
src/composables/
  useTuner.ts            microfono → AnalyserNode → WASM, mediana e tenuta del valore
  useReferenceTone.ts    nota di riferimento sintetizzata
src/components/
  TunerGauge.vue         quadrante ±50 cent
  StringRow.vue          selezione delle corde
```

## Note tecniche

- L'elaborazione vocale del browser (echo cancellation, noise suppression, AGC) è disattivata:
  altera l'intonazione.
- L'intervallo di ricerca segue lo strumento (dalla nota più bassa × 0,7 alla più alta × 1,5): evita gli
  errori d'ottava. La dimensione del buffer si adatta, per esempio 4096 campioni per il Si0 del basso a 5 corde.
- Analisi a circa 30 Hz: ~0,6 ms per analisi sul basso, ~0,12 ms sulla chitarra.
- Una corda risulta accordata quando resta entro ±4 cent per 700 ms; il telefono vibra brevemente.
- Durante l'accordatura lo schermo resta acceso (Wake Lock API).

## Deploy

Vercel (`vercel.json`) esegue solo `pnpm build:web`, usando il modulo WASM già compilato in
`src/wasm/pitch/`. Dopo una modifica a `wasm/pitch/src/lib.rs` lancia `pnpm wasm` e committa
anche i file generati. Il service worker (`sw.js`) e il manifest non vengono messi in cache dal
CDN, così gli aggiornamenti della PWA arrivano subito.
