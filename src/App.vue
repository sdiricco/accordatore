<script setup lang="ts">
import { computed, onMounted, ref, watch, watchEffect } from 'vue'
import Button from 'primevue/button'
import SelectButton from 'primevue/selectbutton'
import Drawer from 'primevue/drawer'
import InputNumber from 'primevue/inputnumber'
import ToggleSwitch from 'primevue/toggleswitch'
import Message from 'primevue/message'
import Toast from 'primevue/toast'
import { useToast } from 'primevue/usetoast'
import { useRegisterSW } from 'virtual:pwa-register/vue'

import LedMeter from './components/LedMeter.vue'
import NoteRuler from './components/NoteRuler.vue'
import NoteLabel from './components/NoteLabel.vue'
import InstrumentIcon from './components/InstrumentIcon.vue'
import IconChevronDown from '~icons/lucide/chevron-down'
import IconChevronRight from '~icons/lucide/chevron-right'
import IconMic from '~icons/lucide/mic'
import IconLoader from '~icons/lucide/loader-circle'
import IconSliders from '~icons/lucide/sliders-horizontal'
import IconVolume from '~icons/lucide/volume-2'
import StringRow, { type StringInfo } from './components/StringRow.vue'
import { useTuner } from './composables/useTuner'
import { useReferenceTone } from './composables/useReferenceTone'
import { usePersistentRef } from './composables/usePersistentRef'
import { TuneStatusTracker, type StringStatus } from './lib/tuneStatus'
import {
  INSTRUMENTS,
  detectionRange,
  freqToMidi,
  midiToFreq,
  noteName,
  noteOctave,
  parseNote,
  type Notation,
} from './lib/music'

// ---- Preferenze ----------------------------------------------------------
const instrumentId = usePersistentRef('tuner.instrument', 'guitar')
const tuningId = usePersistentRef('tuner.tuning', 'standard')
const a4 = usePersistentRef('tuner.a4', 440)
const notation = usePersistentRef<Notation>('tuner.notation', 'it')
const mode = usePersistentRef<'auto' | 'manual'>('tuner.mode', 'auto')
const dark = usePersistentRef('tuner.dark', matchMedia('(prefers-color-scheme: dark)').matches)
watchEffect(() => document.documentElement.classList.toggle('app-dark', dark.value))

const settingsOpen = ref(false)
const instrumentOpen = ref(false)

// ---- Strumento e accordatura --------------------------------------------
const instrument = computed(() => INSTRUMENTS.find((i) => i.id === instrumentId.value) ?? INSTRUMENTS[0]!)
const tuningOptions = computed(() =>
  instrument.value.tunings.map((t) => ({
    label: t.label,
    value: t.id,
    notes: t.notes.map((n) => noteName(parseNote(n), notation.value)).join(' '),
  })),
)
const tuning = computed(
  () => instrument.value.tunings.find((t) => t.id === tuningId.value) ?? instrument.value.tunings[0] ?? null,
)
const isChromatic = computed(() => tuning.value === null)

const strings = computed<(StringInfo & { midi: number })[]>(() =>
  (tuning.value?.notes ?? []).map((n, index) => {
    const midi = parseNote(n)
    return {
      index,
      midi,
      name: noteName(midi, notation.value),
      octave: noteOctave(midi),
      frequency: midiToFreq(midi, a4.value),
    }
  }),
)

const selectedString = ref(0)
const tuneTracker = new TuneStatusTracker()
const stringStatus = ref<Record<number, StringStatus>>({})

watch(instrumentId, () => {
  tuningId.value = instrument.value.tunings[0]?.id ?? ''
})
watch([instrumentId, tuningId, a4], () => {
  selectedString.value = 0
  resetTuned()
})

// ---- Rilevamento ----------------------------------------------------------
const tuner = useTuner()
const tone = useReferenceTone()

watchEffect(() => {
  const [min, max] = detectionRange(strings.value.map((s) => s.midi), a4.value)
  tuner.setRange(min, max)
})

const detectedMidi = computed(() => (tuner.frequency.value ? freqToMidi(tuner.frequency.value, a4.value) : null))

/** Corda di riferimento: scelta dall'utente o la più vicina alla nota suonata. */
const lastAutoString = ref<number | null>(null)
const activeString = computed<number | null>(() => {
  if (isChromatic.value) return null
  if (mode.value === 'manual') return selectedString.value
  const m = detectedMidi.value
  if (m === null) return lastAutoString.value
  let best = 0
  strings.value.forEach((s, i) => {
    if (Math.abs(s.midi - m) < Math.abs(strings.value[best]!.midi - m)) best = i
  })
  // Isteresi: resta sulla corda attuale finché un'altra non è più vicina di mezzo semitono.
  const cur = lastAutoString.value !== null ? strings.value[lastAutoString.value] : undefined
  if (cur && Math.abs(cur.midi - m) <= Math.abs(strings.value[best]!.midi - m) + 0.5) {
    return lastAutoString.value
  }
  return best
})
watch(activeString, (v) => {
  if (mode.value === 'auto' && v !== null) lastAutoString.value = v
})

const targetMidi = computed<number | null>(() => {
  if (activeString.value !== null) return strings.value[activeString.value]?.midi ?? null
  return detectedMidi.value === null ? null : Math.round(detectedMidi.value)
})

const cents = computed(() =>
  detectedMidi.value === null || targetMidi.value === null ? null : (detectedMidi.value - targetMidi.value) * 100,
)

const displayNote = computed(() => (targetMidi.value === null ? null : noteName(targetMidi.value, notation.value)))
const displayOctave = computed(() => (targetMidi.value === null ? null : noteOctave(targetMidi.value)))
const targetFrequency = computed(() => (targetMidi.value === null ? null : midiToFreq(targetMidi.value, a4.value)))

// ---- Presentazione -------------------------------------------------------
const stale = computed(() => cents.value !== null && !tuner.fresh.value)
const prevNote = computed(() => (targetMidi.value === null ? null : noteName(targetMidi.value - 1, notation.value)))
const nextNote = computed(() => (targetMidi.value === null ? null : noteName(targetMidi.value + 1, notation.value)))

/** Cent come sul display di un accordatore: +06, -12, 00. */
const centsText = computed(() => {
  if (cents.value === null) return '--'
  const v = Math.round(cents.value)
  return `${v > 0 ? '+' : v < 0 ? '-' : ''}${String(Math.abs(v)).padStart(2, '0')}`
})

const hint = computed(() => {
  if (!tuner.listening.value) return 'Tocca il microfono per iniziare'
  if (cents.value === null) return 'Suona una corda'
  if (stale.value) return 'Ultima lettura · suona di nuovo'
  if (Math.abs(cents.value) <= 5) return 'Intonata'
  return cents.value < 0 ? 'Troppo bassa · tendi' : 'Troppo alta · allenta'
})

// Il righello resta sull'ultima nota letta, o sulla corda scelta.
const rulerRest = ref(57)
watch(detectedMidi, (m) => {
  if (m !== null) rulerRest.value = m
})
watch(
  () => (mode.value === 'manual' ? strings.value[selectedString.value]?.midi : undefined),
  (m) => {
    if (m !== undefined && detectedMidi.value === null) rulerRest.value = m
  },
  { immediate: true },
)
const rulerPos = computed(() => detectedMidi.value ?? rulerRest.value)

function chooseInstrument(id: string) {
  instrumentId.value = id
  if (instrument.value.tunings.length <= 1) instrumentOpen.value = false
}
function chooseTuning(id: string) {
  tuningId.value = id
  instrumentOpen.value = false
}
function toggleListening() {
  if (tuner.listening.value) tuner.stop()
  else tuner.start()
}

// Stato di intonazione aggiornato a ogni analisi (non solo quando cambia il valore).
// In cromatico la chiave è la nota, così il timer riparte a ogni nota nuova.
const statusKey = computed(() =>
  activeString.value !== null ? activeString.value : targetMidi.value !== null ? 1000 + targetMidi.value : null,
)
const inTune = ref(false)
watch(tuner.frame, () => {
  const key = statusKey.value
  const c = cents.value
  if (key === null || c === null || !tuner.fresh.value) {
    tuneTracker.interrupt()
    inTune.value = tuneTracker.isTuned(key) && c !== null
    return
  }
  if (tuneTracker.update(key, c, performance.now()) && activeString.value !== null) navigator.vibrate?.(40)
  stringStatus.value = tuneTracker.status
  inTune.value = tuneTracker.isTuned(key)
})

function resetTuned() {
  tuneTracker.reset()
  stringStatus.value = {}
  inTune.value = false
}

function selectString(i: number) {
  mode.value = 'manual'
  selectedString.value = i
  if (!tuner.listening.value) playReference()
}

function playReference() {
  if (targetFrequency.value) tone.play(targetFrequency.value)
  else if (strings.value[selectedString.value]) tone.play(strings.value[selectedString.value]!.frequency)
}

const modeOptions = [
  { label: 'Auto', value: 'auto', icon: 'pi pi-sparkles' },
  { label: 'Manuale', value: 'manual', icon: 'pi pi-hand-pointer' },
]

// ---- PWA ------------------------------------------------------------------
const toast = useToast()
const { needRefresh, offlineReady, updateServiceWorker } = useRegisterSW({ immediate: true })
watch(offlineReady, (ready) => {
  if (ready) toast.add({ severity: 'success', summary: 'Pronto offline', detail: "L'accordatore funziona anche senza rete.", life: 4000 })
})

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
const installEvent = ref<InstallPrompt | null>(null)
onMounted(() => {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installEvent.value = e as InstallPrompt
  })
  window.addEventListener('appinstalled', () => (installEvent.value = null))
})
async function install() {
  await installEvent.value?.prompt()
  installEvent.value = null
}
</script>

<template>
  <Toast position="top-center" />

  <div class="flex h-dvh flex-col">
    <div class="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col overflow-y-auto">
    <!-- Barra superiore -->
    <header class="flex shrink-0 items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <button
        type="button"
        class="flex min-w-0 items-center gap-2 rounded-2xl border border-[var(--tn-chip-line)] bg-[var(--tn-chip)] py-1.5 pr-3 pl-2.5"
        @click="instrumentOpen = true"
      >
        <InstrumentIcon :instrument="instrument.id" class="size-7 shrink-0" />
        <span class="flex min-w-0 flex-col text-left leading-tight">
          <span class="truncate text-sm font-semibold">{{ instrument.label }}</span>
          <span class="truncate text-[11px] text-[var(--tn-muted)]">{{ tuning?.label ?? 'Tutte le note' }}</span>
        </span>
        <IconChevronDown class="ml-1 size-4 shrink-0 text-[var(--tn-muted)]" aria-hidden="true" />
      </button>
      <div class="flex shrink-0 items-center gap-1">
        <Button
          v-if="installEvent"
          icon="pi pi-download"
          text
          rounded
          size="small"
          aria-label="Installa app"
          v-tooltip.bottom="'Installa app'"
          @click="install"
        />
        <button
          type="button"
          class="font-readout flex items-center gap-1 text-[11px] font-medium tracking-[0.12em] text-[var(--tn-text)] uppercase"
          aria-label="Calibrazione e impostazioni"
          @click="settingsOpen = true"
        >
          La {{ a4 }} <IconChevronRight class="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </header>

    <!-- Display -->
    <main
      class="flex min-h-56 flex-1 flex-col justify-center px-4"
      :class="{ 'cursor-pointer': !tuner.listening.value }"
      @click="!tuner.listening.value && tuner.start()"
    >
      <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-2 transition-opacity" :class="{ 'opacity-40': stale }">
        <span class="justify-self-center text-[1.9rem] font-medium text-[var(--tn-muted)]">
          <NoteLabel v-if="prevNote" :name="prevNote" />
        </span>
        <span class="note-embossed text-[clamp(4rem,13dvh,6.5rem)] leading-none font-bold tracking-tight">
          <NoteLabel :name="displayNote ?? '–'" :octave="displayOctave" />
        </span>
        <span class="justify-self-center text-[1.9rem] font-medium text-[var(--tn-muted)]">
          <NoteLabel v-if="nextNote" :name="nextNote" />
        </span>
      </div>

      <LedMeter class="mt-5" :cents="cents" :in-tune="inTune || (cents !== null && Math.abs(cents) <= 5 && !stale)" :stale="stale" />

      <div class="mt-3 text-center">
        <div
          class="font-readout text-[4.2rem] leading-none transition-colors"
          :class="cents === null ? 'text-[var(--tn-muted)]' : stale ? 'text-[var(--tn-muted)]' : ''"
        >
          {{ centsText }}
        </div>
        <div
          class="mt-2 text-sm font-medium"
          :class="
            cents === null || stale
              ? 'text-[var(--tn-muted)]'
              : Math.abs(cents) <= 5
                ? 'text-[var(--tn-green)]'
                : 'text-[var(--tn-needle)]'
          "
        >
          <i v-if="inTune && !stale" class="pi pi-check-circle mr-1 text-xs" />{{ hint }}
        </div>
        <div class="font-readout mt-1.5 h-4 text-[11px] text-[var(--tn-muted)]">
          <template v-if="tuner.frequency.value && targetFrequency">
            {{ tuner.frequency.value.toFixed(1) }} Hz → {{ targetFrequency.toFixed(1) }} Hz
          </template>
        </div>
      </div>
    </main>

    <NoteRuler class="shrink-0" :position="rulerPos" :notation="notation" :marks="strings.map((s) => s.midi)" :dim="cents === null || stale" />

    <Message v-if="tuner.error.value" severity="error" closable class="mx-4 mt-2 shrink-0" @close="tuner.error.value = null">
      {{ tuner.error.value }}
    </Message>

    <!-- Corde -->
    <section v-if="!isChromatic" class="flex shrink-0 flex-col gap-2 px-4 pt-3 pb-8">
      <div class="flex items-center justify-between gap-2">
        <SelectButton
          v-model="mode"
          :options="modeOptions"
          option-label="label"
          option-value="value"
          :allow-empty="false"
          size="small"
        >
          <template #option="{ option }">
            <i :class="option.icon" />
            <span>{{ option.label }}</span>
          </template>
        </SelectButton>
        <Button label="Ascolta" size="small" severity="secondary" text @click="playReference">
          <template #icon><IconVolume class="size-4" aria-hidden="true" /></template>
        </Button>
      </div>
      <StringRow
        :strings="strings"
        :active="activeString"
        :status="stringStatus"
        :live="tuner.fresh.value"
        @select="selectString"
      />
    </section>
    <p v-else class="shrink-0 px-4 pt-3 pb-8 text-center text-xs text-[var(--tn-muted)]">
      Modalità cromatica: mostra la nota più vicina a quella suonata.
    </p>
    </div>

    <!-- Barra inferiore: sfondo a tutta larghezza, comandi centrati -->
    <nav
      class="shrink-0 border-t border-[var(--tn-chip-line)] bg-[var(--tn-bar)] pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      aria-label="Comandi"
    >
      <div class="mx-auto grid max-w-md grid-cols-3 items-end px-2">
      <button type="button" class="flex flex-col items-center gap-1 py-1 text-[11px] text-[var(--tn-muted)]" @click="instrumentOpen = true">
        <InstrumentIcon :instrument="instrument.id" class="size-6" />
        Strumento
      </button>
      <button
        type="button"
        class="flex flex-col items-center gap-1 text-[11px] font-medium"
        :aria-label="tuner.listening.value ? 'Ferma accordatore' : 'Avvia accordatore'"
        @click="toggleListening"
      >
        <span
          class="-mt-7 flex size-14 items-center justify-center rounded-full border-4 border-[var(--tn-bar)] text-xl transition-all"
          :class="tuner.listening.value ? 'bg-[var(--tn-green)] text-black' : 'bg-[var(--tn-text)] text-[var(--tn-bg)]'"
          :style="
            tuner.listening.value
              ? { boxShadow: `0 0 0 ${2 + Math.round(tuner.level.value * 10)}px var(--tn-green-dim)` }
              : undefined
          "
        >
          <IconLoader v-if="tuner.starting.value" class="size-6 animate-spin" aria-hidden="true" />
          <IconMic v-else class="size-6" aria-hidden="true" />
        </span>
        <span :class="tuner.listening.value ? 'text-[var(--tn-green)]' : 'text-[var(--tn-text)]'">
          {{ tuner.listening.value ? 'In ascolto' : 'Accorda' }}
        </span>
      </button>
      <button type="button" class="flex flex-col items-center gap-1 py-1 text-[11px] text-[var(--tn-muted)]" @click="settingsOpen = true">
        <IconSliders class="size-6" aria-hidden="true" />
        Impostazioni
      </button>
      </div>
    </nav>
  </div>

  <!-- Strumento e accordatura -->
  <Drawer v-model:visible="instrumentOpen" header="Strumento" position="bottom" class="!h-auto max-h-[85dvh]">
    <div class="mx-auto flex max-w-md flex-col gap-5 pb-4">
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="i in INSTRUMENTS"
          :key="i.id"
          type="button"
          class="flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs transition-colors"
          :class="
            i.id === instrumentId
              ? 'border-[var(--tn-text)] bg-[var(--tn-chip)] font-semibold'
              : 'border-[var(--tn-chip-line)] text-[var(--tn-muted)]'
          "
          @click="chooseInstrument(i.id)"
        >
          <InstrumentIcon :instrument="i.id" class="size-9" />
          {{ i.label }}
        </button>
      </div>

      <div v-if="tuningOptions.length" class="flex flex-col gap-1">
        <span class="mb-1 text-sm font-medium">Accordatura</span>
        <button
          v-for="t in tuningOptions"
          :key="t.value"
          type="button"
          class="flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-colors"
          :class="t.value === tuning?.id ? 'border-[var(--tn-text)] bg-[var(--tn-chip)]' : 'border-[var(--tn-chip-line)]'"
          @click="chooseTuning(t.value)"
        >
          <span class="flex flex-col">
            <span class="text-sm font-medium">{{ t.label }}</span>
            <span class="font-readout text-[11px] text-[var(--tn-muted)]">{{ t.notes }}</span>
          </span>
          <i v-if="t.value === tuning?.id" class="pi pi-check text-[var(--tn-green)]" />
        </button>
      </div>
    </div>
  </Drawer>

  <!-- Impostazioni -->
  <Drawer v-model:visible="settingsOpen" header="Impostazioni" position="bottom" class="!h-auto">
    <div class="mx-auto flex max-w-md flex-col gap-5 pb-4">
      <div class="flex flex-col gap-2">
        <label for="a4" class="text-sm font-medium">Calibrazione La (A4)</label>
        <InputNumber
          v-model="a4"
          input-id="a4"
          :min="415"
          :max="466"
          suffix=" Hz"
          show-buttons
          button-layout="horizontal"
          fluid
        >
          <template #incrementicon><i class="pi pi-plus" /></template>
          <template #decrementicon><i class="pi pi-minus" /></template>
        </InputNumber>
        <div class="flex gap-2">
          <Button v-for="f in [432, 440, 442]" :key="f" :label="`${f}`" size="small" severity="secondary" outlined @click="a4 = f" />
        </div>
      </div>

      <div class="flex flex-col gap-2">
        <span class="text-sm font-medium">Nomi delle note</span>
        <SelectButton
          v-model="notation"
          :options="[
            { label: 'Do Re Mi', value: 'it' },
            { label: 'C D E', value: 'en' },
          ]"
          option-label="label"
          option-value="value"
          :allow-empty="false"
        />
      </div>

      <div class="flex items-center justify-between">
        <label for="dark" class="text-sm font-medium">Tema scuro</label>
        <ToggleSwitch v-model="dark" input-id="dark" />
      </div>

      <Button label="Azzera corde accordate" icon="pi pi-refresh" severity="secondary" outlined @click="resetTuned" />
    </div>
  </Drawer>

  <!-- Aggiornamento PWA -->
  <div
    v-if="needRefresh"
    class="fixed inset-x-4 bottom-[max(5.5rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-[var(--tn-chip-line)] bg-[var(--tn-chip)] p-3 shadow-xl"
  >
    <span class="text-sm">È disponibile una nuova versione.</span>
    <div class="flex gap-1">
      <Button label="Dopo" size="small" text severity="secondary" @click="needRefresh = false" />
      <Button label="Aggiorna" size="small" @click="updateServiceWorker(true)" />
    </div>
  </div>
</template>
