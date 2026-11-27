<script setup lang="ts">
import { computed, onMounted, ref, watch, watchEffect } from 'vue'
import Button from 'primevue/button'
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import Drawer from 'primevue/drawer'
import InputNumber from 'primevue/inputnumber'
import ToggleSwitch from 'primevue/toggleswitch'
import Message from 'primevue/message'
import Toast from 'primevue/toast'
import ProgressBar from 'primevue/progressbar'
import { useToast } from 'primevue/usetoast'
import { useRegisterSW } from 'virtual:pwa-register/vue'

import TunerGauge from './components/TunerGauge.vue'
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

// ---- Strumento e accordatura --------------------------------------------
const instrumentOptions = INSTRUMENTS.map((i) => ({ label: `${i.icon}  ${i.label}`, value: i.id }))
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
  { label: 'Automatico', value: 'auto', icon: 'pi pi-sparkles' },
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

  <div
    class="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]"
  >
    <!-- Intestazione -->
    <header class="flex items-center justify-between">
      <div class="flex items-center gap-2.5">
        <img src="/logo.svg" alt="" class="size-9" />
        <div>
          <h1 class="text-lg leading-tight font-bold">Accordatore</h1>
          <p class="text-xs text-surface-500">La = {{ a4 }} Hz</p>
        </div>
      </div>
      <div class="flex items-center gap-1">
        <Button
          v-if="installEvent"
          icon="pi pi-download"
          text
          rounded
          aria-label="Installa app"
          v-tooltip.bottom="'Installa app'"
          @click="install"
        />
        <Button icon="pi pi-cog" text rounded aria-label="Impostazioni" @click="settingsOpen = true" />
      </div>
    </header>

    <!-- Strumento -->
    <section class="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
      <Select
        v-model="instrumentId"
        :options="instrumentOptions"
        option-label="label"
        option-value="value"
        aria-label="Strumento"
        fluid
      />
      <Select
        v-model="tuningId"
        :options="tuningOptions"
        option-label="label"
        option-value="value"
        :disabled="isChromatic"
        :placeholder="isChromatic ? 'Tutte le note' : 'Accordatura'"
        aria-label="Accordatura"
        fluid
      >
        <template #option="{ option }">
          <div class="flex flex-col">
            <span>{{ option.label }}</span>
            <span class="text-xs text-surface-500">{{ option.notes }}</span>
          </div>
        </template>
      </Select>
    </section>

    <!-- Quadrante -->
    <section
      class="relative rounded-3xl border border-surface-200 bg-surface-50 px-4 pt-4 pb-5 dark:border-surface-800 dark:bg-surface-900"
    >
      <TunerGauge
        :cents="cents"
        :note="displayNote"
        :octave="displayOctave"
        :frequency="tuner.frequency.value"
        :target-frequency="targetFrequency"
        :in-tune="inTune"
        :stale="cents !== null && !tuner.fresh.value"
      />
      <ProgressBar
        v-if="tuner.listening.value"
        :value="Math.round(tuner.level.value * 100)"
        :show-value="false"
        class="mx-auto mt-4 !h-1 max-w-48"
        aria-label="Livello microfono"
      />

      <div
        v-if="!tuner.listening.value"
        class="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-3xl bg-surface-50/80 backdrop-blur-sm dark:bg-surface-900/80"
      >
        <Button
          label="Avvia accordatore"
          icon="pi pi-microphone"
          size="large"
          rounded
          :loading="tuner.starting.value"
          @click="tuner.start"
        />
        <p class="max-w-60 text-center text-xs text-surface-500">
          Serve il microfono. L'audio viene analizzato solo sul dispositivo.
        </p>
      </div>
    </section>

    <Message v-if="tuner.error.value" severity="error" closable @close="tuner.error.value = null">
      {{ tuner.error.value }}
    </Message>

    <!-- Corde -->
    <section v-if="!isChromatic" class="flex flex-col gap-3">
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
        <Button
          icon="pi pi-volume-up"
          label="Ascolta"
          size="small"
          severity="secondary"
          text
          @click="playReference"
        />
      </div>
      <StringRow :strings="strings" :active="activeString" :status="stringStatus" :live="tuner.fresh.value" @select="selectString" />
      <p class="text-center text-xs text-surface-500">
        {{
          mode === 'auto'
            ? 'Riconosce da solo la corda che suoni. Tocca una corda per bloccarla.'
            : 'Accorda la corda selezionata. Tocca "Ascolta" per sentire la nota.'
        }}
      </p>
    </section>
    <p v-else class="text-center text-xs text-surface-500">
      Modalità cromatica: mostra la nota più vicina a quella suonata.
    </p>

    <div class="mt-auto flex justify-center">
      <Button
        v-if="tuner.listening.value"
        label="Ferma"
        icon="pi pi-stop-circle"
        severity="secondary"
        text
        @click="tuner.stop"
      />
    </div>
  </div>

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

      <Button
        label="Azzera corde accordate"
        icon="pi pi-refresh"
        severity="secondary"
        outlined
        @click="resetTuned"
      />
    </div>
  </Drawer>

  <!-- Aggiornamento PWA -->
  <div
    v-if="needRefresh"
    class="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-surface-200 bg-surface-0 p-3 shadow-xl dark:border-surface-700 dark:bg-surface-800"
  >
    <span class="text-sm">È disponibile una nuova versione.</span>
    <div class="flex gap-1">
      <Button label="Dopo" size="small" text severity="secondary" @click="needRefresh = false" />
      <Button label="Aggiorna" size="small" @click="updateServiceWorker(true)" />
    </div>
  </div>
</template>
