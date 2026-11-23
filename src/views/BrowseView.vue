<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Card, CardState } from '@/types'
import { cards, deck, filter, masteredStep, progress, showsTranslation } from '@/lib/app'
import { isWeak } from '@/lib/scheduler'
import { sourcePage } from '@/lib/source'
import { go } from '@/lib/router'
import SourceSheet from '@/components/SourceSheet.vue'
import SpeakButton from '@/components/SpeakButton.vue'
import FlagSheet from '@/components/FlagSheet.vue'
import Headword from '@/components/Headword.vue'
import TagSheet from '@/components/TagSheet.vue'

// Read every card of a topic, like a cheat sheet: question, answer, and on tap the Why and the guide page.
type Status = 'all' | 'new' | 'learning' | 'mastered' | 'weak' | 'flagged'
const ALL_STATUSES: { id: Status; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'Not seen' },
  { id: 'learning', label: 'Learning' },
  { id: 'mastered', label: 'Mastered' },
  { id: 'weak', label: 'Weak' },
  { id: 'flagged', label: 'Flagged' },
]
const KEY = 'flashcards:browse'

function readSaved(): { topic?: string; answers?: boolean; tags?: Record<string, string[]> } {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}
const saved = readSaved()
const topics = computed(() => deck.value?.topics ?? [])
/** The topic (or level) shown; '' is all of them. */
const topic = ref<string>(
  filter.topics.length === 1 ? filter.topics[0] : saved.topic !== undefined && (saved.topic === '' || topics.value.includes(saved.topic)) ? saved.topic : '',
)
/** Tags picked here (any of them), kept per deck; separate from the study filter. */
const savedTags = saved.tags ?? {}
const deckTagIds = computed(() => new Set((deck.value?.tags ?? []).map((t) => t.id)))
const tags = ref<string[]>((savedTags[deck.value?.id ?? ''] ?? []).filter((t) => deckTagIds.value.has(t)))
const tagsOpen = ref(false)
const hasTag = (c: Card) => !tags.value.length || c.tags.some((t) => tags.value.includes(t))
const status = ref<Status>('all')
const query = ref('')
const showAnswers = ref(saved.answers ?? true)
const open = ref<Set<string>>(new Set())
const sourceFor = ref<Card | null>(null)

watch([topic, showAnswers, tags], () => {
  try {
    const allTags = { ...savedTags, [deck.value?.id ?? '']: tags.value }
    localStorage.setItem(KEY, JSON.stringify({ topic: topic.value, answers: showAnswers.value, tags: allTags }))
  } catch {
    /* ignore */
  }
  open.value = new Set()
  scrollTo({ top: 0 })
})

const stateOf = (c: Card): CardState | undefined => progress.value.cards[c.id]
const vocab = computed(() => deck.value?.kind === 'vocab')
const flagOf = (c: Card) => (progress.value.flags?.[c.id]?.on ? progress.value.flags[c.id] : undefined)
const flaggedCards = computed(() => cards.value.filter((c) => flagOf(c)))
const flaggedShown = computed(() => flaggedCards.value.filter(hasTag))
// "Flagged" is offered on vocabulary decks, or wherever something is flagged.
const STATUSES = computed(() => ALL_STATUSES.filter((s) => s.id !== 'flagged' || vocab.value || flaggedCards.value.length))
const tagLabel = (id: string) => deck.value?.tags?.find((t) => t.id === id)?.label ?? id
const flagFor = ref<Card | null>(null)
const copied = ref(false)

/** Copies the flagged cards as JSON, ready to paste to Claude to fix the deck files. */
async function copyFlagged() {
  const list = flaggedShown.value.map((c) => ({
    id: c.id,
    topic: c.topic,
    word: c.front,
    ...(c.definition ? { definition: c.definition } : {}),
    ...(c.translation ? { translation: c.translation } : {}),
    ...(c.ipa ? { ipa: c.ipa } : {}),
    note: flagOf(c)?.note ?? '',
  }))
  try {
    await navigator.clipboard.writeText(JSON.stringify({ deck: deck.value?.id, flagged: list }, null, 2))
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    alert('Copy failed: the browser blocked the clipboard.')
  }
}
function statusOf(c: Card): Exclude<Status, 'all' | 'weak'> {
  const s = stateOf(c)
  if (!s) return 'new'
  return s.step >= masteredStep.value ? 'mastered' : 'learning'
}

const withTags = computed(() => cards.value.filter(hasTag))
const inTopic = computed(() => withTags.value.filter((c) => !topic.value || c.topic === topic.value))
const countBy = computed(() => {
  const n = { all: inTopic.value.length, new: 0, learning: 0, mastered: 0, weak: 0, flagged: flaggedShown.value.length }
  for (const c of inTopic.value) {
    n[statusOf(c)]++
    if (isWeak(stateOf(c))) n.weak++
  }
  return n
})
const topicCount = (t: string) => withTags.value.filter((c) => c.topic === t).length

const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  // A search, and the flagged list, look across all topics.
  const base = q || status.value === 'flagged' ? withTags.value : inTopic.value
  return base.filter((c) => {
    if (status.value === 'flagged') {
      if (!flagOf(c)) return false
    } else if (status.value === 'weak' ? !isWeak(stateOf(c)) : status.value !== 'all' && statusOf(c) !== status.value) return false
    const text = `${c.front} ${c.back} ${c.why ?? ''} ${c.translation ?? ''} ${(c.examples ?? []).join(' ')}`
    return !q || text.toLowerCase().includes(q)
  })
})

function toggle(id: string) {
  const next = new Set(open.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  open.value = next
}

const badge = (c: Card) => {
  const s = statusOf(c)
  if (isWeak(stateOf(c))) return { label: 'Weak', cls: 'bg-bad/10 text-bad-ink' }
  if (s === 'mastered') return { label: 'Mastered', cls: 'bg-good/10 text-good-ink' }
  if (s === 'learning') return { label: 'Learning', cls: 'bg-warn/10 text-warn-ink' }
  return { label: 'Not seen', cls: 'bg-surface-2 text-ink-3' }
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !sourceFor.value && !flagFor.value && document.activeElement?.tagName !== 'INPUT') go('home')
}
onMounted(() => addEventListener('keydown', onKey))
onBeforeUnmount(() => removeEventListener('keydown', onKey))
</script>

<template>
  <div class="mx-auto flex w-full max-w-4xl flex-1 flex-col lg:pt-6">
    <div class="mb-3 flex h-11 items-center justify-between gap-3 pt-1 text-[14px] text-ink-2">
      <button class="btn-plain btn-sm -ml-2 pl-1.5" @click="go('home')">
        <svg viewBox="0 0 20 20" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2"><path d="M12.5 4.5 7 10l5.5 5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        Done
      </button>
      <span class="font-medium">Browse cards</span>
      <span class="tabular-nums">{{ shown.length }} shown</span>
    </div>

    <!-- Topic picker: a scrollable row of chips -->
    <div class="-mx-4 mb-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div class="flex w-max gap-2 pb-1 sm:w-auto sm:flex-wrap">
        <button class="chip" :aria-pressed="topic === '' && !query" @click="(topic = ''), (query = '')">
          All<span class="tabular-nums opacity-60">{{ withTags.length }}</span>
        </button>
        <button v-for="t in topics" v-show="!tags.length || topicCount(t) || t === topic" :key="t" class="chip" :aria-pressed="t === topic && !query" @click="(topic = t), (query = '')">
          {{ t }}<span class="tabular-nums opacity-60">{{ topicCount(t) }}</span>
        </button>
      </div>
    </div>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <input
        v-model="query"
        type="search"
        placeholder="Search all cards…"
        class="h-11 min-w-0 flex-1 basis-56 rounded-full border border-line bg-surface px-4 text-[15px] outline-none transition focus:border-accent"
      />
      <button v-if="deck?.tags?.length" class="btn-soft" :class="tags.length ? 'text-accent' : ''" @click="tagsOpen = true">
        <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9-8-8Z"/><circle cx="8.5" cy="8.5" r="1.5"/></svg>
        Tags<span v-if="tags.length" class="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[12px] text-white tabular-nums">{{ tags.length }}</span>
      </button>
      <div class="segmented max-w-full overflow-x-auto" role="group" aria-label="Status">
        <button v-for="s in STATUSES" :key="s.id" class="segment h-8 flex-none px-3 text-[13px]" :aria-pressed="status === s.id" @click="status = s.id">
          {{ s.label }}<span v-if="!query" class="tabular-nums opacity-60">{{ countBy[s.id] }}</span>
        </button>
      </div>
      <label class="flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
        <input v-model="showAnswers" type="checkbox" class="switch" />
        Answers
      </label>
    </div>

    <div v-if="tags.length" class="mb-4 flex flex-wrap items-center gap-2">
      <button v-for="t in tags" :key="t" class="chip" aria-pressed="true" :aria-label="`Remove ${tagLabel(t)}`" @click="tags = tags.filter((x) => x !== t)">
        {{ tagLabel(t) }}
        <svg viewBox="0 0 20 20" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m6 6 8 8M14 6l-8 8" /></svg>
      </button>
      <button class="btn-plain btn-xs" @click="tags = []">Clear</button>
    </div>

    <p v-if="query" class="mb-3 px-1 text-[13px] text-ink-3">Searching every topic for “{{ query }}”.</p>
    <div v-if="status === 'flagged'" class="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-warn/10 px-4 py-3 text-[13px]">
      <span class="text-ink-2">{{ flaggedShown.length }} flagged across every topic. Copy them and paste to Claude to fix the cards.</span>
      <button class="btn-soft btn-sm" :disabled="!flaggedShown.length" @click="copyFlagged">{{ copied ? 'Copied ✓' : 'Copy flagged' }}</button>
    </div>

    <ol class="flex flex-col gap-2.5">
      <li v-for="c in shown" :key="c.id">
        <div
          role="button"
          tabindex="0"
          class="tile block w-full cursor-pointer p-4 text-left transition hover:brightness-[.98] sm:p-5"
          :aria-expanded="open.has(c.id)"
          @click="toggle(c.id)"
          @keydown.enter.self="toggle(c.id)"
        >
          <span class="flex items-start justify-between gap-3">
            <span class="min-w-0">
              <span v-if="query || !topic || status === 'flagged'" class="mb-1 block text-[12px] font-medium text-ink-3">{{ c.topic }}</span>
              <span class="flex items-center gap-2">
                <span class="block font-semibold leading-snug whitespace-pre-line"><Headword :text="c.front" /></span>
                <span v-if="c.gender" class="pill bg-surface-2 text-ink-2">{{ c.gender }}</span>
                <span v-if="vocab && open.has(c.id) && c.ipa" class="font-mono text-[13px] font-normal text-ink-2">{{ c.ipa }}</span>
                <SpeakButton v-if="vocab && open.has(c.id)" :text="c.front" word />
              </span>
            </span>
            <span class="flex shrink-0 items-center gap-1.5">
              <span v-if="flagOf(c)" class="pill bg-warn/15 text-warn-ink">Flagged</span>
              <span class="pill" :class="badge(c).cls">{{ badge(c).label }}</span>
            </span>
          </span>
          <span v-if="showAnswers || open.has(c.id)" class="mt-2 block whitespace-pre-line text-[15px] leading-relaxed text-ink">{{ c.back }}</span>
          <span v-if="(showAnswers || open.has(c.id)) && c.definition && showsTranslation(c)" class="mt-1 block text-[14px] italic text-ink-2">{{ c.translation }}</span>
          <span v-if="flagOf(c)?.note" class="mt-2 block text-[13px] text-warn-ink">⚑ {{ flagOf(c)?.note }}</span>
          <span v-else class="mt-2 block text-[13px] text-ink-3">Tap to show the answer</span>
          <span v-if="open.has(c.id)" class="mt-3 flex flex-col gap-2">
            <span v-if="c.why" class="block text-[14px] leading-relaxed text-ink-2"><span class="font-semibold text-accent">Why · </span>{{ c.why }}</span>
            <span v-for="(n, i) in c.notes ?? []" :key="`n${i}`" class="block text-[14px] leading-relaxed text-ink-2">{{ n }}</span>
            <span v-for="(ex, i) in c.examples ?? []" :key="`e${i}`" class="flex items-center gap-2 text-[14px] italic">
              <span class="flex-1">“{{ ex }}”</span>
              <SpeakButton :text="ex" />
            </span>
            <span class="flex flex-wrap items-center gap-1.5">
              <span v-for="t in c.tags" :key="t" class="pill border border-line font-normal text-ink-3">{{ tagLabel(t) }}</span>
              <span
                v-if="vocab"
                role="button"
                tabindex="0"
                class="btn-soft btn-xs ml-auto"
                @click.stop="flagFor = c"
                @keydown.enter.stop="flagFor = c"
              >
                ⚑ {{ flagOf(c) ? 'Edit flag' : 'Flag' }}
              </span>
              <span
                v-if="sourcePage(c, deck)"
                role="button"
                tabindex="0"
                class="btn-tinted btn-xs ml-auto"
                @click.stop="sourceFor = c"
                @keydown.enter.stop="sourceFor = c"
              >
                {{ c.src }}
              </span>
              <span v-else-if="c.src" class="ml-auto text-[12px] text-ink-3">{{ c.src }}</span>
            </span>
          </span>
        </div>
      </li>
    </ol>

    <p v-if="!shown.length" class="m-auto py-16 text-center text-ink-2">No cards match.</p>

    <TagSheet v-model="tags" :open="tagsOpen" subtitle="Show only cards with these tags" @close="tagsOpen = false" />
    <FlagSheet :open="!!flagFor" :card="flagFor" @close="flagFor = null" />
    <SourceSheet :open="!!sourceFor" :page="sourceFor ? sourcePage(sourceFor, deck) : null" @close="sourceFor = null" />
  </div>
</template>
