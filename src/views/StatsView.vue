<script setup lang="ts">
import { computed, ref } from 'vue'
import Headword from '@/components/Headword.vue'
import { cards, deck, filter, importProgress as importInto, masteredStep, now, progress, resetProgress, sayAvailable, tick } from '@/lib/app'
import { go } from '@/lib/router'
import { sayMode } from '@/lib/pronounce'
import { soundInfo } from '@/lib/sounds'
import { DAY, dayKey, streak } from '@/lib/scheduler'
import { downloadProgress, parseProgress } from '@/lib/store'

const message = ref('')
const fileInput = ref<HTMLInputElement>()

const totals = computed(() => {
  let right = 0, wrong = 0, seen = 0, mastered = 0
  for (const c of cards.value) {
    const s = progress.value.cards[c.id]
    if (!s) continue
    seen++
    right += s.right
    wrong += s.wrong
    if (s.step >= masteredStep.value) mastered++
  }
  const answers = right + wrong
  return { answers, seen, mastered, accuracy: answers ? Math.round((right / answers) * 100) : 0 }
})

const todayCount = computed(() => {
  void tick.value
  const d = progress.value.days[dayKey(now())]
  return d ? d.right + d.wrong : 0
})

const week = computed(() => {
  void tick.value
  const out: { label: string; right: number; wrong: number }[] = []
  for (let i = 6; i >= 0; i--) {
    const t = now() - i * DAY
    const d = progress.value.days[dayKey(t)] ?? { right: 0, wrong: 0 }
    out.push({ label: new Date(t).toLocaleDateString(undefined, { weekday: 'narrow' }), ...d })
  }
  return out
})
const weekMax = computed(() => Math.max(1, ...week.value.map((d) => d.right + d.wrong)))

const byTopic = computed(() =>
  (deck.value?.topics ?? []).map((topic) => {
    const topicCards = cards.value.filter((c) => c.topic === topic)
    let right = 0, wrong = 0, seen = 0, mastered = 0
    for (const c of topicCards) {
      const s = progress.value.cards[c.id]
      if (!s) continue
      seen++
      right += s.right
      wrong += s.wrong
      if (s.step >= masteredStep.value) mastered++
    }
    const n = right + wrong
    return {
      topic,
      total: topicCards.length,
      masteredPct: (mastered / topicCards.length) * 100,
      learningPct: ((seen - mastered) / topicCards.length) * 100,
      accuracy: n ? Math.round((right / n) * 100) : null,
    }
  }),
)

const weakest = computed(() =>
  cards.value.map((c) => ({ card: c, s: progress.value.cards[c.id] }))
    .filter((x) => x.s && x.s.wrong > 0)
    .sort((a, b) => b.s!.wrong - b.s!.right - (a.s!.wrong - a.s!.right) || b.s!.wrong - a.s!.wrong)
    .slice(0, 20),
)
const open = ref<string | null>(null)

/** Sounds with at least 3 scores, weakest first (Say it). */
const weakSounds = computed(() =>
  Object.entries(progress.value.sounds ?? {})
    .filter(([, s]) => s.n >= 3)
    .sort((a, b) => a[1].avg - b[1].avg)
    .slice(0, 5)
    .map(([ipa, s]) => ({ ipa, avg: Math.round(s.avg), n: s.n, info: soundInfo(ipa) })),
)
const soundTags = computed(() => new Set((deck.value?.tags ?? []).map((t) => t.id)))

/** Say it with only the words tagged with this sound. */
function drill(tag: string) {
  filter.tags.splice(0, filter.tags.length, tag)
  sayMode.value = 'word'
  go('say')
}

function exportProgress() {
  downloadProgress(deck.value?.id ?? 'deck', progress.value)
  message.value = 'Progress exported.'
}

async function importProgress(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    await importInto(parseProgress(await file.text()))
    message.value = `Imported progress for ${Object.keys(progress.value.cards).length} cards.`
  } catch (err) {
    message.value = `Import failed: ${(err as Error).message}`
  }
  if (fileInput.value) fileInput.value.value = ''
}

function reset() {
  if (!confirm('Reset all progress? Export first if you want a backup. This cannot be undone.')) return
  resetProgress()
  message.value = 'Progress reset.'
}

function accColor(a: number | null) {
  if (a === null) return 'text-ink-3'
  return a >= 80 ? 'text-good-ink' : a >= 60 ? 'text-warn-ink' : 'text-bad-ink'
}
</script>

<template>
  <div class="flex flex-col gap-6 pt-4 lg:pt-8">
    <h1 class="text-[34px] font-bold leading-tight tracking-tight lg:text-[44px]">Stats</h1>

    <section class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div class="tile px-5 py-4">
        <div class="text-[30px] font-semibold tabular-nums tracking-tight" :class="accColor(totals.answers ? totals.accuracy : null)">{{ totals.accuracy }}%</div>
        <div class="text-[13px] text-ink-2">Accuracy</div>
      </div>
      <div class="tile px-5 py-4">
        <div class="text-[30px] font-semibold tabular-nums tracking-tight">{{ todayCount }}</div>
        <div class="text-[13px] text-ink-2">Answers today</div>
      </div>
      <div class="tile px-5 py-4">
        <div class="text-[30px] font-semibold tabular-nums tracking-tight">{{ totals.seen }}<span class="text-[17px] text-ink-3">/{{ cards.length }}</span></div>
        <div class="text-[13px] text-ink-2">Cards seen</div>
      </div>
      <div class="tile px-5 py-4">
        <div class="text-[30px] font-semibold tabular-nums tracking-tight text-good-ink">{{ totals.mastered }}</div>
        <div class="text-[13px] text-ink-2">Mastered · 🔥 {{ streak(progress, now()) }}d</div>
      </div>
    </section>

    <div class="grid gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
    <div class="flex flex-col gap-6">
    <section class="tile px-5 py-5">
      <div class="mb-4 flex items-baseline justify-between">
        <h2 class="text-[17px] font-semibold">Last 7 days</h2>
        <span class="flex gap-3 text-[12px] text-ink-2">
          <span class="flex items-center gap-1"><i class="h-2 w-2 rounded-full bg-good" />Knew</span>
          <span class="flex items-center gap-1"><i class="h-2 w-2 rounded-full bg-bad" />Didn't</span>
        </span>
      </div>
      <div class="flex h-32 items-end gap-2">
        <div v-for="(d, i) in week" :key="i" class="flex flex-1 flex-col items-center gap-1.5">
          <div class="flex h-24 w-full max-w-10 flex-col justify-end gap-[2px]" :title="`${d.right} knew, ${d.wrong} didn't`">
            <div class="rounded-t-md bg-bad/80" :style="{ height: `${(d.wrong / weekMax) * 100}%` }" />
            <div class="rounded-b-md bg-good" :class="{ 'rounded-t-md': !d.wrong }" :style="{ height: `${(d.right / weekMax) * 100}%` }" />
          </div>
          <span class="text-[11px] text-ink-3">{{ d.label }}</span>
        </div>
      </div>
    </section>

    <section>
      <h2 class="mb-3 text-[20px] font-semibold tracking-tight">By topic</h2>
      <div class="tile divide-y divide-line">
        <div v-for="t in byTopic" :key="t.topic" class="flex items-center gap-4 px-5 py-3">
          <div class="w-28 shrink-0 truncate text-[15px] font-medium sm:w-40">{{ t.topic }}</div>
          <div class="flex h-2 flex-1 overflow-hidden rounded-full bg-surface-2" :title="`${Math.round(t.masteredPct)}% mastered, ${Math.round(t.learningPct)}% learning`">
            <div class="h-full bg-good" :style="{ width: `${t.masteredPct}%` }" />
            <div class="h-full bg-warn" :style="{ width: `${t.learningPct}%` }" />
          </div>
          <div class="w-12 text-right text-[13px] font-semibold tabular-nums" :class="accColor(t.accuracy)">
            {{ t.accuracy === null ? '—' : `${t.accuracy}%` }}
          </div>
        </div>
      </div>
      <p class="mt-2 text-[12px] text-ink-3">Bar: green = mastered, yellow = learning. Right: accuracy.</p>
    </section>
    </div>

    <div class="flex flex-col gap-6">
    <section>
      <h2 class="mb-3 text-[20px] font-semibold tracking-tight">Weakest cards</h2>
      <div v-if="weakest.length" class="tile divide-y divide-line">
        <button
          v-for="w in weakest"
          :key="w.card.id"
          class="list-row-btn block py-3"
          @click="open = open === w.card.id ? null : w.card.id"
        >
          <div class="flex items-center justify-between gap-3">
            <span class="text-[15px]"><Headword :text="w.card.front" /></span>
            <span class="shrink-0 text-[12px] tabular-nums text-ink-3">
              <span class="text-bad-ink">{{ w.s!.wrong }}✗</span> <span class="text-good-ink">{{ w.s!.right }}✓</span>
            </span>
          </div>
          <p v-if="open === w.card.id" class="mt-2 text-[14px] text-ink-2">{{ w.card.back }}</p>
        </button>
      </div>
      <p v-else class="tile px-5 py-4 text-ink-2">No misses yet.</p>
    </section>

    <section v-if="sayAvailable">
      <h2 class="mb-3 text-[20px] font-semibold tracking-tight">Weakest sounds</h2>
      <div v-if="weakSounds.length" class="tile divide-y divide-line">
        <div v-for="s in weakSounds" :key="s.ipa" class="flex items-center gap-3 px-5 py-3">
          <span class="w-12 shrink-0 font-mono text-[18px] font-semibold" :class="accColor(s.avg)">/{{ s.ipa }}/</span>
          <span class="min-w-0 flex-1 text-[14px]">
            <span class="block font-medium">{{ s.info ? `as in ${s.info.example}` : 'Sound' }}</span>
            <span class="block text-[12px] text-ink-3 tabular-nums">average {{ s.avg }} · {{ s.n }} times</span>
          </span>
          <button v-if="s.info?.tag && soundTags.has(s.info.tag)" class="btn-tinted btn-sm" @click="drill(s.info.tag)">Drill</button>
        </div>
      </div>
      <p v-else class="tile px-5 py-4 text-ink-2">Use Say it a few times and your weakest sounds show up here.</p>
    </section>

    <section class="flex flex-col gap-3 pb-4">
      <h2 class="text-[20px] font-semibold tracking-tight">Your data</h2>
      <p class="text-[13px] text-ink-2">Progress is saved in this browser. Export it as a backup or to move to another browser.</p>
      <div class="flex flex-wrap gap-3">
        <button class="btn-soft" @click="exportProgress">Export</button>
        <button class="btn-soft" @click="fileInput?.click()">Import</button>
        <button class="btn-bad" @click="reset">Reset</button>
        <input ref="fileInput" type="file" accept="application/json" class="hidden" @change="importProgress" />
      </div>
      <p v-if="message" class="text-[13px] text-ink-2">{{ message }}</p>
    </section>
    </div>
    </div>
  </div>
</template>
