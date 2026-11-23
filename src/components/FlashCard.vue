<script setup lang="ts">
import { toRef } from 'vue'
import type { Card, CardState } from '@/types'
import { useSwipe } from '@/lib/useSwipe'
import CardMeter from './CardMeter.vue'

const props = defineProps<{ card: Card; state?: CardState; flipped: boolean; sourcePage?: number | null }>()
const emit = defineEmits<{ flip: []; answer: [knew: boolean]; source: [] }>()

const { down, move, up, click, tint: swipeTint, style } = useSwipe(toRef(props, 'flipped'), {
  answer: (knew) => emit('answer', knew),
  flip: () => emit('flip'),
})
</script>

<template>
  <div
    class="relative w-full select-none touch-pan-y [perspective:1600px]"
    :style="style"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
    @click="click"
  >
    <div
      class="relative cursor-pointer transition-transform duration-500 [transform-style:preserve-3d] [transition-timing-function:cubic-bezier(.2,.8,.2,1)]"
      :class="flipped ? '[transform:rotateY(180deg)]' : ''"
    >
      <!-- front -->
      <section
        class="tile flex min-h-[320px] flex-col p-6 lg:min-h-[440px] lg:p-12 [backface-visibility:hidden] sm:min-h-[360px] sm:p-8"
        :class="flipped ? 'absolute inset-0 overflow-hidden' : 'relative'"
        :style="{ boxShadow: swipeTint || undefined }"
      >
        <div class="flex items-start justify-between gap-3 text-[13px] font-medium">
          <span class="text-ink-2">{{ card.topic }}</span>
          <CardMeter :state="state" detail />
        </div>
        <p class="my-auto py-6 text-center text-[24px] font-semibold leading-snug tracking-tight text-balance sm:text-[28px] lg:text-[34px]">
          {{ card.front }}
        </p>
        <p class="text-center text-[14px] text-ink-3">Tap or press <span class="kbd">Space</span> to reveal</p>
      </section>

      <!-- back -->
      <section
        class="tile flex min-h-[320px] flex-col p-6 lg:min-h-[440px] lg:p-12 [backface-visibility:hidden] [transform:rotateY(180deg)] sm:min-h-[360px] sm:p-8"
        :class="flipped ? 'relative' : 'absolute inset-0 overflow-hidden'"
        :style="{ boxShadow: swipeTint || undefined }"
      >
        <div class="flex items-center justify-between gap-3 text-[13px] font-medium text-ink-2">
          <span class="min-w-0 truncate">{{ card.front }}</span>
          <span v-if="card.src && !sourcePage" class="shrink-0 text-ink-3">{{ card.src }}</span>
        </div>
        <p
          class="my-auto whitespace-pre-line text-center text-[22px] font-medium leading-relaxed text-balance sm:text-[24px] lg:text-[28px]"
          :class="card.why ? 'pt-6 pb-4' : 'py-6'"
        >
          {{ card.back }}
        </p>
        <p v-if="card.why" class="mb-3 text-[16px] leading-relaxed text-ink-2 lg:text-[17px]">
          <span class="font-semibold text-accent">Why · </span>{{ card.why }}
        </p>
        <p v-if="card.note" class="rounded-2xl bg-surface-2 px-4 py-3 text-[15px] leading-relaxed text-ink-2 lg:text-[16px]">
          <span class="font-semibold text-ink">Exam · </span>{{ card.note }}
        </p>
        <div v-if="card.tags.length || sourcePage" class="mt-3 flex items-center gap-1.5">
          <span v-for="t in card.tags" :key="t" class="pill border border-line font-normal text-ink-3">{{ t }}</span>
          <button
            v-if="sourcePage"
            class="btn-tinted btn-sm ml-auto"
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
