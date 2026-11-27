<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  /** Scostamento in cent dalla nota di riferimento, null = nessun segnale. */
  cents: number | null
  note: string | null
  octave: number | null
  frequency: number | null
  targetFrequency: number | null
  inTune: boolean
  /** La nota non suona più: si mostra l'ultima lettura, attenuata. */
  stale?: boolean
}>()

const RANGE = 50
const SWEEP = 62 // gradi per lato
const CX = 160
const CY = 170
const R = 140

function polar(deg: number, r: number) {
  const a = (deg * Math.PI) / 180
  return { x: CX + r * Math.sin(a), y: CY - r * Math.cos(a) }
}

function arc(fromDeg: number, toDeg: number, r: number) {
  const a = polar(fromDeg, r)
  const b = polar(toDeg, r)
  return `M ${a.x} ${a.y} A ${r} ${r} 0 0 1 ${b.x} ${b.y}`
}

const ticks = Array.from({ length: 21 }, (_, i) => {
  const c = -RANGE + i * 5
  const deg = (c / RANGE) * SWEEP
  const major = c % 25 === 0
  const p1 = polar(deg, R - 4)
  const p2 = polar(deg, R - (major ? 22 : 12))
  const label = polar(deg, R - 36)
  return { c, major, p1, p2, label }
})

const clamped = computed(() =>
  props.cents === null ? 0 : Math.max(-RANGE, Math.min(RANGE, props.cents)),
)
const needleDeg = computed(() => (clamped.value / RANGE) * SWEEP)

const tone = computed(() => {
  if (props.cents === null) return 'idle'
  const a = Math.abs(props.cents)
  return a <= 5 ? 'good' : a <= 15 ? 'close' : 'far'
})

const toneClass = computed(
  () =>
    ({
      idle: 'text-surface-400 dark:text-surface-500',
      good: 'text-emerald-500',
      close: 'text-amber-500',
      far: 'text-rose-500',
    })[tone.value],
)

const hint = computed(() => {
  if (props.cents === null) return 'Suona una corda'
  if (props.stale) return 'Ultima lettura · suona di nuovo'
  if (Math.abs(props.cents) <= 5) return 'Intonata'
  return props.cents < 0 ? 'Troppo bassa · tendi' : 'Troppo alta · allenta'
})

const centsLabel = computed(() => {
  if (props.cents === null) return '—'
  const v = Math.round(props.cents)
  return `${v > 0 ? '+' : ''}${v}`
})
</script>

<template>
  <div class="flex flex-col items-center transition-opacity duration-500 select-none" :class="{ 'opacity-45': stale }">
    <svg viewBox="0 0 320 190" class="w-full max-w-sm" role="img" :aria-label="`Scostamento ${centsLabel} cent`">
      <path :d="arc(-SWEEP, SWEEP, R)" class="stroke-surface-200 dark:stroke-surface-800" stroke-width="10" fill="none" stroke-linecap="round" />
      <path :d="arc(-SWEEP * 0.3, SWEEP * 0.3, R)" class="stroke-amber-400/40" stroke-width="10" fill="none" />
      <path :d="arc(-SWEEP * 0.1, SWEEP * 0.1, R)" class="stroke-emerald-500" stroke-width="10" fill="none" />

      <g v-for="t in ticks" :key="t.c">
        <line
          :x1="t.p1.x" :y1="t.p1.y" :x2="t.p2.x" :y2="t.p2.y"
          class="stroke-surface-400 dark:stroke-surface-500"
          :stroke-width="t.major ? 2.5 : 1.2"
          stroke-linecap="round"
        />
        <text
          v-if="t.major"
          :x="t.label.x" :y="t.label.y"
          text-anchor="middle" dominant-baseline="middle"
          class="fill-surface-500 text-[11px] font-medium"
        >{{ t.c > 0 ? `+${t.c}` : t.c }}</text>
      </g>

      <g
        class="transition-transform duration-200 ease-out"
        :class="toneClass"
        :style="{ transform: `rotate(${needleDeg}deg)`, transformOrigin: `${CX}px ${CY}px` }"
      >
        <line :x1="CX" :y1="CY" :x2="CX" :y2="CY - R + 10" stroke="currentColor" stroke-width="4" stroke-linecap="round" />
      </g>
      <circle :cx="CX" :cy="CY" r="10" class="transition-colors" :class="toneClass" fill="currentColor" />
    </svg>

    <div class="-mt-2 flex items-baseline gap-1 transition-colors" :class="toneClass">
      <span class="text-7xl font-bold tracking-tight tabular-nums">{{ note ?? '–' }}</span>
      <span v-if="octave !== null" class="text-2xl font-semibold opacity-70">{{ octave }}</span>
    </div>

    <div class="mt-1 flex items-center gap-2 text-sm font-medium" :class="toneClass">
      <i v-if="inTune" class="pi pi-check-circle" />
      <span>{{ hint }}</span>
    </div>

    <div class="mt-3 grid w-full max-w-xs grid-cols-3 text-center text-xs text-surface-500">
      <div>
        <div class="text-base font-semibold text-surface-800 tabular-nums dark:text-surface-100">{{ centsLabel }}</div>
        cent
      </div>
      <div>
        <div class="text-base font-semibold text-surface-800 tabular-nums dark:text-surface-100">
          {{ frequency ? frequency.toFixed(1) : '—' }}
        </div>
        Hz rilevati
      </div>
      <div>
        <div class="text-base font-semibold text-surface-800 tabular-nums dark:text-surface-100">
          {{ targetFrequency ? targetFrequency.toFixed(1) : '—' }}
        </div>
        Hz obiettivo
      </div>
    </div>
  </div>
</template>
