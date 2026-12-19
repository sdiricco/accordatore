<script setup lang="ts">
import { computed } from 'vue'
import { noteName, noteOctave, type Notation } from '../lib/music'

/**
 * Righello cromatico che scorre sotto una linea fissa: la posizione è il
 * numero MIDI frazionario della nota suonata (tacche ogni 10 cent).
 */
const props = defineProps<{
  position: number
  notation: Notation
  /** Note delle corde dello strumento, evidenziate sul righello. */
  marks: number[]
  dim: boolean
}>()

const MIN = 21 // La0
const MAX = 108 // Do8
const STEP = 40 // px per semitono

const notes = Array.from({ length: MAX - MIN + 1 }, (_, i) => MIN + i)
const offset = computed(() => -(Math.max(MIN, Math.min(MAX, props.position)) - MIN) * STEP)
const markSet = computed(() => new Set(props.marks))
</script>

<template>
  <div
    class="relative h-20 w-full overflow-hidden select-none [mask-image:linear-gradient(to_right,transparent,black_18%,black_82%,transparent)]"
    aria-hidden="true"
  >
    <div
      class="absolute top-0 left-1/2 h-full transition-transform duration-200 ease-out"
      :style="{ width: `${(MAX - MIN) * STEP}px`, transform: `translateX(${offset}px)` }"
    >
      <!-- tacche minori ogni 10 cent -->
      <div
        class="absolute inset-x-0 bottom-0 h-7"
        :style="{
          backgroundImage: `repeating-linear-gradient(to right, var(--tn-tick) 0 1px, transparent 1px ${STEP / 10}px)`,
          opacity: 0.55,
        }"
      />
      <template v-for="m in notes" :key="m">
        <span class="absolute bottom-0 h-10 w-px bg-[var(--tn-tick)]" :style="{ left: `${(m - MIN) * STEP}px` }" />
        <span
          class="absolute top-1 -translate-x-1/2 text-[11px] leading-none font-medium whitespace-nowrap"
          :class="markSet.has(m) ? 'text-[var(--tn-text)]' : 'text-[var(--tn-muted)]'"
          :style="{ left: `${(m - MIN) * STEP}px` }"
        >
          {{ noteName(m, notation) }}<sub v-if="m % 12 === 0 || markSet.has(m)" class="text-[8px] opacity-70">{{ noteOctave(m) }}</sub>
        </span>
        <span
          v-if="markSet.has(m)"
          class="absolute top-[18px] size-1 -translate-x-1/2 rounded-full bg-[var(--tn-green)]"
          :style="{ left: `${(m - MIN) * STEP}px` }"
        />
      </template>
    </div>
    <!-- linea fissa -->
    <span
      class="absolute bottom-0 left-1/2 h-12 w-[2px] -translate-x-1/2 rounded-full bg-[var(--tn-line)] transition-opacity"
      :class="{ 'opacity-40': dim }"
    />
  </div>
</template>
