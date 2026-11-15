<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { PracticeQuestion, PracticeState } from '@/types'
import { answerPractice, deck, filter, progress } from '@/lib/app'
import { isCorrect, nextPractice, practiceScore, shuffledOrder } from '@/lib/practice'
import { go } from '@/lib/router'
import { sourcePage } from '@/lib/source'
import SourceSheet from '@/components/SourceSheet.vue'

// Exam-style practice: a scenario, 4–5 options, check, then why each option is right or wrong.
const LETTERS = 'ABCDE'

const pool = computed(() => {
  const all = deck.value?.practice ?? []
  return filter.topics.length ? all.filter((q) => filter.topics.includes(q.topic)) : all
})
const score = computed(() => practiceScore(pool.value, progress.value.practice))

const current = ref<PracticeQuestion | null>(null)
/** Display order: position → option index. */
const order = ref<number[]>([])
/** Chosen option indexes. */
const chosen = ref<number[]>([])
const checked = ref(false)
const session = ref({ done: 0, right: 0 })
const sourceOpen = ref(false)
const recent: string[] = []

const need = computed(() => current.value?.answer.length ?? 1)
const correct = computed(() => !!current.value && isCorrect(current.value, chosen.value))
const page = computed(() => (current.value ? sourcePage(current.value, deck.value) : null))
/** The question's results before this attempt (for the New / Missed last time badge). */
const history = ref<PracticeState | undefined>()
const rightLetters = computed(() =>
  order.value
    .map((opt, pos) => (current.value?.answer.includes(opt) ? LETTERS[pos] : ''))
    .filter(Boolean)
    .join(' and '),
)

function pick() {
  const q = nextPractice(pool.value, progress.value.practice, recent)
  current.value = q
  history.value = q ? progress.value.practice?.[q.id] : undefined
  order.value = q ? shuffledOrder(q.options.length) : []
  chosen.value = []
  checked.value = false
  scrollTo({ top: 0 })
}

function toggle(opt: number) {
  if (checked.value) return
  if (need.value === 1) chosen.value = [opt]
  else if (chosen.value.includes(opt)) chosen.value = chosen.value.filter((o) => o !== opt)
  else chosen.value = [...chosen.value, opt].slice(-need.value)
}

function check() {
  const q = current.value
  if (!q || checked.value || chosen.value.length !== need.value) return
  checked.value = true
  const ok = isCorrect(q, chosen.value)
  answerPractice(q.id, ok)
  session.value = { done: session.value.done + 1, right: session.value.right + (ok ? 1 : 0) }
  recent.push(q.id)
  if (recent.length > 15) recent.shift()
}

function optionClass(opt: number) {
  const q = current.value
  if (!q) return ''
  if (!checked.value) {
    return chosen.value.includes(opt) ? 'border-accent bg-accent/8 ring-1 ring-accent' : 'border-line hover:border-ink-3'
  }
  if (q.answer.includes(opt)) return 'border-good bg-good/10'
  if (chosen.value.includes(opt)) return 'border-bad bg-bad/10'
  return 'border-line opacity-75'
}

function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey || sourceOpen.value) return
  const k = e.key.toLowerCase()
  const pos = '12345'.includes(k) ? Number(k) - 1 : 'abcde'.indexOf(k)
  if (k.length === 1 && pos >= 0 && pos < order.value.length) {
    toggle(order.value[pos])
  } else if (k === 'enter' || k === ' ') {
    e.preventDefault()
    if (checked.value) pick()
    else check()
  } else if (k === 'g' && checked.value && page.value) {
    sourceOpen.value = true
  } else if (k === 'escape') {
    go('home')
  }
}

onMounted(() => {
  addEventListener('keydown', onKey)
  pick()
})
onBeforeUnmount(() => removeEventListener('keydown', onKey))
</script>

<template>
  <div class="mx-auto flex w-full max-w-3xl flex-1 flex-col lg:pt-6">
    <div class="mb-4 flex items-center justify-between gap-3 pt-2 text-[13px] text-ink-2">
      <button class="flex items-center gap-1 font-medium text-accent" @click="go('home')">
        <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2"><path d="M12.5 4.5 7 10l5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        Done
      </button>
      <span class="font-medium">Exam practice</span>
      <span class="tabular-nums">
        {{ score.answered }} / {{ score.total }} answered<template v-if="score.answered"> · {{ Math.round((score.right / score.answered) * 100) }}% right</template>
      </span>
    </div>

    <template v-if="current">
      <section class="tile flex flex-col gap-5 p-5 sm:p-8">
        <div class="flex items-center justify-between gap-3 text-[12px] font-medium">
          <span class="text-ink-2">{{ current.topic }}</span>
          <span v-if="!history" class="rounded-full bg-accent/10 px-2.5 py-1 text-accent">New</span>
          <span v-else-if="history.last" class="rounded-full bg-good/10 px-2.5 py-1 text-good">Right last time</span>
          <span v-else class="rounded-full bg-bad/10 px-2.5 py-1 text-bad">Missed last time</span>
        </div>

        <p class="whitespace-pre-line text-[17px] leading-relaxed sm:text-[19px]">
          {{ current.q }}
          <span v-if="need > 1" class="font-semibold">(Select TWO.)</span>
        </p>

        <div class="flex flex-col gap-2.5" role="group" :aria-label="need > 1 ? 'Choose two options' : 'Choose one option'">
          <button
            v-for="(opt, pos) in order"
            :key="opt"
            class="flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left transition"
            :class="optionClass(opt)"
            :aria-pressed="chosen.includes(opt)"
            :disabled="checked"
            @click="toggle(opt)"
          >
            <span
              class="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold"
              :class="
                checked && current.answer.includes(opt) ? 'bg-good text-white'
                : checked && chosen.includes(opt) ? 'bg-bad text-white'
                : chosen.includes(opt) ? 'bg-accent text-white'
                : 'bg-surface-2 text-ink-2'
              "
            >
              {{ checked && current.answer.includes(opt) ? '✓' : checked && chosen.includes(opt) ? '✕' : LETTERS[pos] }}
            </span>
            <span class="min-w-0 flex-1">
              <span class="block text-[15px] leading-relaxed sm:text-[16px]">{{ current.options[opt].text }}</span>
              <span v-if="checked" class="mt-1 block text-[14px] leading-relaxed text-ink-2">{{ current.options[opt].why }}</span>
            </span>
          </button>
        </div>

        <p
          v-if="checked"
          class="rounded-2xl px-4 py-3 text-[15px] font-medium"
          :class="correct ? 'bg-good/12 text-good' : 'bg-bad/12 text-bad'"
          role="status"
        >
          {{ correct ? 'Correct.' : `Not quite. The right answer is ${rightLetters}.` }}
        </p>
      </section>

      <div class="mt-5 flex gap-3">
        <template v-if="checked">
          <button v-if="page" class="btn-soft h-14 shrink-0 px-5" @click="sourceOpen = true">
            {{ current.src }} <span class="kbd hidden sm:inline">G</span>
          </button>
          <button class="btn-primary h-14 flex-1 text-[17px]" @click="pick">
            Next question <span class="kbd hidden border-white/40 text-white/80 sm:inline">Enter</span>
          </button>
        </template>
        <button v-else class="btn-primary h-14 flex-1 text-[17px]" :disabled="chosen.length !== need" @click="check">
          {{ chosen.length === need ? 'Check answer' : need > 1 ? `Choose ${need - chosen.length} more` : 'Choose an answer' }}
        </button>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-3">
        <span class="tabular-nums">This session: {{ session.right }} / {{ session.done }} right</span>
        <span class="hidden sm:inline"><span class="kbd">1</span>–<span class="kbd">{{ order.length }}</span> choose · <span class="kbd">Enter</span> check / next</span>
      </div>
    </template>

    <div v-else class="m-auto flex flex-col items-center gap-3 py-16 text-center">
      <h2 class="text-[22px] font-semibold">No practice questions here yet</h2>
      <p class="text-ink-2">{{ filter.topics.length ? 'None match the topics you picked.' : 'This deck has no practice questions.' }}</p>
      <button class="btn-soft mt-2" @click="go('home')">Back</button>
    </div>

    <SourceSheet :open="sourceOpen" :page="page" @close="sourceOpen = false" />
  </div>
</template>
