<script setup lang="ts">
import { computed } from 'vue'

/** Nome di nota con l'alterazione in apice (Fa♯ → Fa + ♯ piccolo). */
const props = defineProps<{ name: string; octave?: number | null }>()

const base = computed(() => props.name.replace('♯', ''))
const sharp = computed(() => props.name.includes('♯'))
</script>

<template>
  <span class="inline-flex items-start leading-none">
    <span>{{ base }}</span>
    <span v-if="sharp" class="ml-[0.04em] text-[0.45em] leading-none">♯</span>
    <span v-if="octave !== undefined && octave !== null" class="ml-[0.06em] self-end text-[0.32em] leading-none opacity-55">
      {{ octave }}
    </span>
  </span>
</template>
