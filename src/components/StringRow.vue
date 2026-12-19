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
  return a <= 5 ? 'text-[var(--tn-green)]' : 'text-[var(--tn-needle)]'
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
      class="relative flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1 transition-all active:scale-95"
      :class="[
        active === s.index
          ? 'border-[var(--tn-text)] bg-[var(--tn-chip)] text-[var(--tn-text)]'
          : 'border-[var(--tn-chip-line)] bg-[var(--tn-chip)] text-[var(--tn-muted)]',
        active === s.index && live ? 'ring-2 ring-[var(--tn-needle)]/40' : '',
      ]"
      :aria-pressed="active === s.index"
      :title="`${s.name}${s.octave} · ${s.frequency.toFixed(2)} Hz`"
      @click="emit('select', s.index)"
    >
      <span class="text-base leading-none font-semibold">
        {{ s.name }}<sub class="ml-0.5 text-[10px] font-medium opacity-60">{{ s.octave }}</sub>
      </span>
      <span class="font-readout text-[10px] leading-none" :class="centsClass(s.index)">
        {{ centsLabel(s.index) }}
      </span>
      <i
        v-if="status[s.index]?.tuned"
        class="pi pi-check absolute -top-1.5 -right-1.5 rounded-full bg-[var(--tn-green)] p-1 text-[8px] text-black"
      />
    </button>
  </div>
</template>
