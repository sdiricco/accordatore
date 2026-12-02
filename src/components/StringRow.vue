<script setup lang="ts">
import type { StringStatus } from '../lib/tuneStatus'

export interface StringInfo {
  index: number
  name: string
  octave: number
  frequency: number
}

const props = defineProps<{
  strings: StringInfo[]
  active: number | null
  status: Record<number, StringStatus>
  /** true mentre la corda attiva sta suonando. */
  live: boolean
}>()

const emit = defineEmits<{ select: [index: number] }>()

function centsLabel(i: number): string {
  const s = props.status[i]
  if (!s) return '·'
  if (s.tuned && Math.abs(s.cents) <= 5) return 'ok'
  const v = Math.round(s.cents)
  return `${v > 0 ? '+' : ''}${v}`
}

function centsClass(i: number): string {
  const s = props.status[i]
  if (!s) return 'opacity-40'
  const a = Math.abs(s.cents)
  return a <= 5 ? 'text-emerald-500' : a <= 15 ? 'text-amber-500' : 'text-rose-500'
}
</script>

<template>
  <div
    class="mx-auto grid w-full max-w-md gap-1.5"
    :style="{ gridTemplateColumns: `repeat(${strings.length}, minmax(0, 1fr))` }"
  >
    <button
      v-for="s in strings"
      :key="s.index"
      type="button"
      class="relative flex h-[4.5rem] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-1 transition-all active:scale-95"
      :class="[
        active === s.index
          ? 'border-primary bg-primary/10 text-primary shadow-lg shadow-primary/20'
          : status[s.index]?.tuned
            ? 'border-emerald-500/50 bg-surface-0 text-surface-700 dark:bg-surface-900 dark:text-surface-200'
            : 'border-surface-200 bg-surface-0 text-surface-700 hover:border-surface-300 dark:border-surface-800 dark:bg-surface-900 dark:text-surface-200 dark:hover:border-surface-700',
        active === s.index && live ? 'scale-105' : '',
      ]"
      :aria-pressed="active === s.index"
      :title="`${s.name}${s.octave} · ${s.frequency.toFixed(2)} Hz`"
      @click="emit('select', s.index)"
    >
      <span class="text-lg leading-none font-bold">
        {{ s.name }}<sub class="ml-0.5 text-[10px] font-medium opacity-60">{{ s.octave }}</sub>
      </span>
      <span class="text-[11px] leading-none font-semibold tabular-nums" :class="centsClass(s.index)">
        {{ centsLabel(s.index) }}
      </span>
      <i
        v-if="status[s.index]?.tuned"
        class="pi pi-check absolute -top-1.5 -right-1.5 rounded-full bg-emerald-500 p-1 text-[9px] text-white"
      />
    </button>
  </div>
</template>
