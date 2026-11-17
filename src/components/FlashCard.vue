<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Card, CardState } from '@/types'

const props = defineProps<{ card: Card; state?: CardState; flipped: boolean; sourcePage?: number | null }>()
const emit = defineEmits<{ flip: []; answer: [knew: boolean]; source: [] }>()

const SWIPE = 90
const dx = ref(0)
let startX: number | null = null
let moved = false

function down(e: PointerEvent) {
  if (!props.flipped) return
  startX = e.clientX
  moved = false
}
function move(e: PointerEvent) {
  if (startX === null) return
  dx.value = e.clientX - startX
  if (Math.abs(dx.value) > 6) moved = true
}
function up() {
  if (startX === null) return
  startX = null
  if (dx.value > SWIPE) emit('answer', true)
  else if (dx.value < -SWIPE) emit('answer', false)
  dx.value = 0
}
/** A tap turns the card over, either way (a swipe on the answer side doesn't). */
function click() {
  if (moved) return
  emit('flip')
}

const badge = computed(() => {
  const s = props.state
  if (!s) return { label: 'New', cls: 'text-accent bg-accent/10' }
  if (s.step >= 3) return { label: 'Mastered', cls: 'text-good bg-good/10' }
  if (s.step === 0) return { label: 'Learning', cls: 'text-bad bg-bad/10' }
  return { label: `Review ${s.step}`, cls: 'text-warn bg-warn/10' }
})
const swipeTint = computed(() =>
  dx.value > 20 ? `0 0 0 3px color-mix(in srgb, var(--good) ${Math.min(dx.value, SWIPE)}%, transparent)`
  : dx.value < -20 ? `0 0 0 3px color-mix(in srgb, var(--bad) ${Math.min(-dx.value, SWIPE)}%, transparent)`
  : '',
)
</script>

<template>
  <div
    class="relative w-full select-none touch-pan-y [perspective:1600px]"
    :style="{ transform: `translateX(${dx}px) rotate(${dx / 40}deg)`, transition: dx === 0 ? 'transform .25s' : 'none' }"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
    @click="click"
  >
    <div
      class="grid cursor-pointer grid-cols-[minmax(0,1fr)] transition-transform duration-500 [transform-style:preserve-3d] [transition-timing-function:cubic-bezier(.2,.8,.2,1)]"
      :class="flipped ? '[transform:rotateY(180deg)]' : ''"
    >
      <!-- front -->
      <section
        class="tile col-start-1 row-start-1 flex min-h-[320px] flex-col p-6 lg:min-h-[440px] lg:p-12 [backface-visibility:hidden] sm:min-h-[360px] sm:p-8"
        :style="{ boxShadow: swipeTint || undefined }"
      >
        <div class="flex items-center justify-between text-[12px] font-medium">
          <span class="text-ink-2">{{ card.topic }}</span>
          <span class="rounded-full px-2.5 py-1" :class="badge.cls">{{ badge.label }}</span>
        </div>
        <p class="my-auto py-6 text-center text-[22px] font-semibold leading-snug tracking-tight text-balance sm:text-[26px] lg:text-[32px]">
          {{ card.front }}
        </p>
        <p class="text-center text-[13px] text-ink-3">Tap or press <span class="kbd">Space</span> to reveal</p>
      </section>

      <!-- back -->
      <section
        class="tile col-start-1 row-start-1 flex min-h-[320px] flex-col p-6 lg:min-h-[440px] lg:p-12 [backface-visibility:hidden] [transform:rotateY(180deg)] sm:min-h-[360px] sm:p-8"
        :style="{ boxShadow: swipeTint || undefined }"
      >
        <div class="flex items-center justify-between gap-3 text-[12px] font-medium text-ink-2">
          <span class="min-w-0 truncate">{{ card.front }}</span>
          <span v-if="card.src && !sourcePage" class="shrink-0 text-ink-3">{{ card.src }}</span>
        </div>
        <p
          class="my-auto whitespace-pre-line text-center text-[20px] font-medium leading-relaxed text-balance sm:text-[22px] lg:text-[26px]"
          :class="card.why ? 'pt-6 pb-4' : 'py-6'"
        >
          {{ card.back }}
        </p>
        <p v-if="card.why" class="mb-3 text-[15px] leading-relaxed text-ink-2 lg:text-[16px]">
          <span class="font-semibold text-accent">Why · </span>{{ card.why }}
        </p>
        <p v-if="card.note" class="rounded-2xl bg-surface-2 px-4 py-3 text-[14px] leading-relaxed text-ink-2 lg:text-[15px]">
          <span class="font-semibold text-ink">Exam · </span>{{ card.note }}
        </p>
        <div v-if="card.tags.length || sourcePage" class="mt-3 flex items-center gap-1.5">
          <span v-for="t in card.tags" :key="t" class="rounded-full border border-line px-2 py-0.5 text-[11px] text-ink-3">{{ t }}</span>
          <button
            v-if="sourcePage"
            class="ml-auto inline-flex items-center gap-1.5 rounded-full bg-accent/10 px-3 py-1.5 text-[13px] font-medium text-accent transition hover:bg-accent/15"
            :tabindex="flipped ? 0 : -1"
            @pointerdown.stop
            @click.stop="emit('source')"
          >
            <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M10 5.5C8.5 4.3 6.3 3.8 3.5 4v11c2.8-.2 5 .3 6.5 1.5 1.5-1.2 3.7-1.7 6.5-1.5V4c-2.8-.2-5 .3-6.5 1.5Zm0 0v11"/></svg>
            {{ card.src }}
            <span class="kbd hidden border-accent/30 text-accent/80 sm:inline">G</span>
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
