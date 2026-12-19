<script setup lang="ts">
import { computed } from 'vue'

/**
 * Barra a LED da -50 a +50 cent: una fila di segmenti, il centro verde e un
 * indicatore verticale con una "scia" più lenta che mostra da dove arriva.
 */
const props = defineProps<{
  cents: number | null
  inTune: boolean
  stale: boolean
}>()

const SIDE = 11 // segmenti per lato
const COUNT = SIDE * 2 + 1
const RANGE = 50

const clamped = computed(() => (props.cents === null ? 0 : Math.max(-RANGE, Math.min(RANGE, props.cents))))
/** Posizione in segmenti (0..COUNT-1, frazionaria). */
const slot = computed(() => SIDE + (clamped.value / RANGE) * SIDE)
const lit = computed(() => (props.cents === null ? -1 : Math.round(slot.value)))
const left = computed(() => `${((slot.value + 0.5) / COUNT) * 100}%`)

function segmentClass(i: number): string {
  if (i === SIDE) return props.inTune ? 'bg-[var(--tn-green)] shadow-[0_0_14px_var(--tn-green)]' : 'bg-[var(--tn-green-dim)]'
  if (i === lit.value && !props.inTune) return 'bg-[var(--tn-needle)]'
  return 'bg-[var(--tn-seg)]'
}
</script>

<template>
  <div
    class="relative h-28 w-full transition-opacity duration-500"
    :class="{ 'opacity-40': stale }"
    role="meter"
    :aria-valuemin="-50"
    :aria-valuemax="50"
    :aria-valuenow="cents === null ? undefined : Math.round(cents)"
    aria-label="Scostamento in cent"
  >
    <div class="absolute inset-x-0 top-1/2 grid -translate-y-1/2 gap-[3px]" :style="{ gridTemplateColumns: `repeat(${COUNT}, minmax(0, 1fr))` }">
      <span
        v-for="i in COUNT"
        :key="i"
        class="h-3.5 rounded-[3px] transition-colors duration-150"
        :class="segmentClass(i - 1)"
      />
    </div>

    <template v-if="cents !== null">
      <!-- scia: stessa posizione, transizione più lenta -->
      <span
        class="absolute top-1/2 h-16 w-3 -translate-x-1/2 -translate-y-[38%] rounded-[3px] bg-[var(--tn-ghost)] transition-[left] duration-700 ease-out"
        :style="{ left }"
      />
      <span
        class="absolute top-1/2 h-24 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-[3px] transition-[left,background-color] duration-150 ease-out"
        :class="inTune ? 'bg-[var(--tn-green)] shadow-[0_0_18px_var(--tn-green)]' : 'bg-[var(--tn-needle)]'"
        :style="{ left }"
      />
    </template>
  </div>
</template>
