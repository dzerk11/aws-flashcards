<script setup lang="ts">
import { computed, ref } from 'vue'
import { deck } from '@/lib/app'
import { go } from '@/lib/router'
import { deckVerbs, practiceMode, practiceVerb, type PracticeMode } from '@/lib/verbDeck'
import type { VerbEntry } from '@/lib/verbs'
import VerbSheet from '@/components/VerbSheet.vue'

// The deck's verbs, and practice on their forms. Tapping a verb opens its forms (VerbSheet).
const french = computed(() => deck.value?.lang?.startsWith('fr') ?? false)
const query = ref('')
type Show = 'all' | 'irregular' | 'etre'
const show = ref<Show>('all')
const SHOWS = computed(() => [
  { id: 'all' as const, label: 'All', n: deckVerbs.value.length },
  { id: 'irregular' as const, label: french.value ? '3e groupe' : 'Irregular', n: deckVerbs.value.filter((v) => v.irregular).length },
  ...(french.value ? [{ id: 'etre' as const, label: 'With être', n: deckVerbs.value.filter((v) => v.fr?.aux === 'être').length }] : []),
])
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const shown = computed(() => {
  const q = fold(query.value.trim())
  return deckVerbs.value.filter((v) => {
    if (show.value === 'irregular' && !v.irregular) return false
    if (show.value === 'etre' && v.fr?.aux !== 'être') return false
    return !q || fold(`${v.name} ${v.translation ?? ''} ${v.en ? `${v.en.past.join(' ')} ${v.en.participle.join(' ')}` : ''}`).includes(q)
  })
})

/* ---------- one verb: VerbSheet ---------- */
const open = ref<VerbEntry | null>(null)
const openList = computed(() => (open.value ? [open.value] : []))

function practice(mode: PracticeMode, verb: string | null = null) {
  practiceMode.value = mode
  practiceVerb.value = verb
  open.value = null
  go('conjugate')
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-4xl flex-1 flex-col lg:pt-6">
    <header class="mb-4 flex items-baseline justify-between gap-3 pt-4 lg:pt-2">
      <h1 class="text-[34px] font-bold leading-tight tracking-tight lg:text-[44px]">Verbs</h1>
      <span class="text-[14px] text-ink-2 tabular-nums">{{ deckVerbs.length }} from your cards</span>
    </header>

    <!-- Practice: write the form you're asked for, or the one you hear. -->
    <section class="tile mb-5 flex flex-col gap-3 p-4 sm:p-5">
      <div>
        <h2 class="text-[17px] font-semibold tracking-tight">Practice the forms</h2>
        <p class="text-[14px] text-ink-2">
          {{ french ? 'A verb, a tense and a person: write the form. Or listen to it and write what you hear.' : 'A verb and a form (past, participle…): write it. Or listen and write what you hear.' }}
        </p>
      </div>
      <div class="grid grid-cols-2 gap-3">
        <button class="btn-primary btn-lg [--btn-px:0.75rem]" @click="practice('write')">
          <svg viewBox="0 0 24 24" class="h-5 w-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>
          Write
        </button>
        <button class="btn-tinted btn-lg [--btn-px:0.75rem]" @click="practice('listen')">
          <svg viewBox="0 0 24 24" class="h-5 w-5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><path d="M4 15a2 2 0 0 1 2-2h1v7H6a2 2 0 0 1-2-2v-3ZM20 15a2 2 0 0 0-2-2h-1v7h1a2 2 0 0 0 2-2v-3Z"/></svg>
          Listen
        </button>
      </div>
    </section>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <input
        v-model="query"
        type="search"
        :placeholder="french ? 'Search verbs…' : 'Search verbs or forms…'"
        :lang="deck?.lang"
        class="h-11 min-w-0 flex-1 basis-56 rounded-full border border-line bg-surface px-4 text-[15px] outline-none transition focus:border-accent"
      />
      <div class="segmented max-w-full overflow-x-auto" role="group" aria-label="Which verbs">
        <button v-for="s in SHOWS" :key="s.id" class="segment h-8 flex-none px-3 text-[13px]" :aria-pressed="show === s.id" @click="show = s.id">
          {{ s.label }}<span class="tabular-nums opacity-60">{{ s.n }}</span>
        </button>
      </div>
    </div>

    <p v-if="!shown.length" class="py-10 text-center text-ink-2">No verb matches “{{ query }}”.</p>
    <ul v-else class="list-group">
      <li v-for="v in shown" :key="v.name">
        <button class="list-row-btn" @click="open = v">
          <span class="min-w-0 flex-1">
            <span class="block text-[17px] font-medium" :lang="deck?.lang">{{ v.name }}</span>
            <span v-if="v.en" class="block truncate text-[14px] text-ink-2" :lang="deck?.lang">{{ v.en.past.join(' / ') }} · {{ v.en.participle.join(' / ') }}</span>
            <span v-else-if="v.translation" class="block truncate text-[14px] text-ink-2">{{ v.translation }}</span>
          </span>
          <span v-if="v.irregular" class="pill bg-warn/12 text-warn-ink">{{ french ? '3e gr.' : 'Irregular' }}</span>
          <svg viewBox="0 0 20 20" class="h-4 w-4 shrink-0 text-ink-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7.5 4.5 5.5 5.5-5.5 5.5"/></svg>
        </button>
      </li>
    </ul>

    <VerbSheet :open="!!open" :verbs="openList" @close="open = null" @practice="practice" />
  </div>
</template>
