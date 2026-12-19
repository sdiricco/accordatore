<script setup lang="ts">
import { computed, type Component } from 'vue'
// Palette degli strumenti (qlementine-icons): si riconoscono dalla disposizione delle meccaniche.
import Guitar from '~icons/qlementine-icons/guitar-24'
import Bass from '~icons/qlementine-icons/bass-24'
import Ukulele from '~icons/qlementine-icons/ukulele-24'
import Violin from '~icons/qlementine-icons/violin-24'
import Mandolin from '~icons/qlementine-icons/mandolin-24'
import Banjo from '~icons/qlementine-icons/banjo-24'
import TuningFork from '~icons/iconoven/tuning-fork'

const props = defineProps<{ instrument: string }>()

const ICONS: Record<string, Component> = {
  guitar: Guitar,
  guitar7: Guitar,
  bass: Bass,
  bass5: Bass,
  ukulele: Ukulele,
  violin: Violin,
  mandolin: Mandolin,
  banjo: Banjo,
  chromatic: TuningFork,
}

const icon = computed(() => ICONS[props.instrument] ?? TuningFork)
</script>

<template>
  <component :is="icon" aria-hidden="true" />
</template>
