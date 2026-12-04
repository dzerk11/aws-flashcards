<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { route, go } from '@/lib/router'
import { deck, devMode, errorMessage, init, pendingCount, sayAvailable, status, syncNow, syncState, timeOffset } from '@/lib/app'
import { authEnabled, login, logout, userEmail } from '@/lib/auth'
import { HOUR, MINUTE } from '@/lib/scheduler'
import HomeView from '@/views/HomeView.vue'
import StudyView from '@/views/StudyView.vue'
import StatsView from '@/views/StatsView.vue'
import PracticeView from '@/views/PracticeView.vue'
import BrowseView from '@/views/BrowseView.vue'
import VerbsView from '@/views/VerbsView.vue'
import ConjugateView from '@/views/ConjugateView.vue'
import SayView from '@/views/SayView.vue'
import { hasVerbs } from '@/lib/verbDeck'
import DeckMenu from '@/components/DeckMenu.vue'

/**
 * The places, plus Verbs on vocabulary decks; studying, random, practice and conjugation practice
 * are full-screen sessions without the tab bar.
 */
const ALL_TABS = [
  { id: 'home', label: 'Study', icon: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 14.5v-8ZM8 20h8' },
  { id: 'browse', label: 'Browse', icon: 'M5 5h14M5 10h14M5 15h9M5 20h6' },
  { id: 'verbs', label: 'Verbs', icon: 'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5v-7ZM8.5 8.5h7M8.5 12h4' },
  { id: 'stats', label: 'Stats', icon: 'M5 20V11M12 20V5M19 20v-6' },
] as const
const TABS = computed(() => ALL_TABS.filter((t) => t.id !== 'verbs' || hasVerbs.value))
/** The Verbs pages on a deck without verbs (after switching decks) show Home instead. */
const verbsGone = computed(() => (route.value === 'verbs' || route.value === 'conjugate') && !hasVerbs.value)
const tab = computed(() => (verbsGone.value ? 'home' : (TABS.value.find((t) => t.id === route.value)?.id ?? null)))
const inSession = computed(() => tab.value === null)
const offsetLabel = computed(() => `${Math.round(timeOffset.value / MINUTE)} min`)
const menuOpen = ref(false)
const accountRoot = ref<HTMLElement>()
// The account menu closes on a click anywhere else.
function onDoc(e: Event) {
  if (menuOpen.value && accountRoot.value && !accountRoot.value.contains(e.target as Node)) menuOpen.value = false
}
onMounted(() => document.addEventListener('pointerdown', onDoc))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDoc))
const syncTitle = computed(() =>
  syncState.value === 'synced'
    ? 'All answers saved to your account'
    : syncState.value === 'syncing'
      ? 'Saving to your account…'
      : `${pendingCount.value} answer${pendingCount.value === 1 ? '' : 's'} not saved yet. They are kept in this browser and resent automatically; click to retry now.`,
)
const denied = ref(false)

onMounted(async () => {
  try {
    await init()
  } catch (e) {
    // A sign-in that Cognito refused (e.g. an email not on the allowlist) lands here.
    denied.value = true
    status.value = 'signed-out'
    console.error(e)
  }
})
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-10">
    <!-- A study session gets the whole screen: no app header. -->
    <header :class="inSession && status === 'ready' ? 'hidden' : ''" class="sticky top-0 z-20 -mx-4 flex h-[60px] items-center justify-between gap-3 border-b border-transparent bg-bg/80 px-4 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
      <div class="flex min-w-0 items-center gap-1.5">
        <button v-if="status !== 'ready'" class="btn-ghost gap-2 pl-1.5 text-[17px] text-ink" @click="go('home')">
          <img src="/favicon.svg" alt="" class="h-6 w-6" />
          Flashcards
        </button>
        <DeckMenu v-else />
      </div>
      <div v-if="status === 'ready'" class="flex shrink-0 items-center gap-2">
        <nav class="segmented hidden sm:flex" aria-label="Sections">
          <button v-for="t in TABS" :key="t.id" class="segment h-8 px-4" :aria-current="tab === t.id ? 'page' : undefined" @click="go(t.id)">
            {{ t.label }}
          </button>
        </nav>
        <button
          v-if="authEnabled"
          class="btn-ghost btn-sm px-3"
          :class="syncState === 'error' ? 'bg-warn/15 text-warn-ink' : 'text-ink-3'"
          :title="syncTitle"
          :aria-label="syncTitle"
          @click="syncNow"
        >
          <span
            class="h-2 w-2 rounded-full"
            :class="syncState === 'synced' ? 'bg-good' : syncState === 'syncing' ? 'animate-pulse bg-accent' : 'bg-warn'"
          />
          <span class="text-[13px] font-medium" :class="syncState === 'error' ? '' : 'hidden sm:inline'">
            {{ syncState === 'synced' ? 'Saved' : syncState === 'syncing' ? 'Saving…' : `${pendingCount} not saved` }}
          </span>
        </button>
        <div v-if="authEnabled" ref="accountRoot" class="relative">
          <button
            class="btn-soft btn-sm btn-icon text-[14px] uppercase"
            :aria-label="`Account: ${userEmail}`"
            :aria-expanded="menuOpen"
            aria-haspopup="menu"
            @click="menuOpen = !menuOpen"
          >
            {{ userEmail.slice(0, 1) || '?' }}
          </button>
          <div v-if="menuOpen" role="menu" class="popover right-0 w-64" @click="menuOpen = false">
            <p class="section-label px-3 pt-2 pb-1">Signed in as</p>
            <p class="truncate px-3 pb-2 text-[14px] text-ink-2">{{ userEmail }}</p>
            <div class="mx-1.5 mb-1 border-t border-line" />
            <button role="menuitem" class="menu-item text-bad-ink" @click="logout">Sign out</button>
          </div>
        </div>
      </div>
    </header>

    <div v-if="devMode" class="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-warn px-3 py-2 text-xs text-ink-2">
      <span class="font-semibold text-warn-ink">Dev clock</span> offset {{ offsetLabel }}
      <button class="kbd" @click="timeOffset += 10 * MINUTE">+10 min</button>
      <button class="kbd" @click="timeOffset += HOUR">+1 h</button>
      <button class="kbd" @click="timeOffset += 24 * HOUR">+1 day</button>
      <button class="kbd" @click="timeOffset = 0">reset</button>
    </div>

    <main class="flex flex-1 flex-col" :class="status === 'ready' && !inSession ? 'pb-[calc(3rem+env(safe-area-inset-bottom))] sm:pb-0' : ''">
      <div v-if="status === 'loading'" class="m-auto flex flex-col items-center gap-3 text-ink-2">
        <span class="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-accent" />
        Loading your decks…
      </div>

      <section v-else-if="status === 'signed-out'" class="m-auto flex w-full max-w-sm flex-col items-center gap-5 py-16 text-center">
        <img src="/favicon.svg" alt="" class="h-16 w-16" />
        <div>
          <h1 class="text-[32px] font-bold tracking-tight">Flashcards</h1>
          <p class="mt-1 text-ink-2">Spaced repetition for everything you’re learning.</p>
        </div>
        <button class="btn-primary btn-lg w-full" @click="login">
          <svg viewBox="0 0 24 24" class="h-5 w-5" aria-hidden="true"><path fill="#fff" d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1a5.94 5.94 0 0 1 0-11.88c1.84 0 3.07.78 3.78 1.46l2.58-2.49C16.73 3.74 14.6 2.8 12 2.8a9.2 9.2 0 1 0 0 18.4c5.31 0 8.83-3.73 8.83-8.99 0-.6-.07-1.06-.15-1.51Z"/></svg>
          Sign in with Google
        </button>
        <p v-if="denied" class="rounded-2xl bg-bad/10 px-4 py-3 text-[14px] text-bad-ink">
          That Google account isn’t allowed to use this app.
        </p>
        <p class="text-[12px] text-ink-3">Private app: only invited accounts can sign in.</p>
      </section>

      <div v-else-if="status === 'error'" class="m-auto flex max-w-sm flex-col items-center gap-3 text-center">
        <p class="text-[17px] font-semibold">Something went wrong</p>
        <p class="text-ink-2">{{ errorMessage }}</p>
        <button class="btn-soft" @click="init">Try again</button>
      </div>

      <template v-else-if="deck">
        <HomeView v-if="route === 'home' || verbsGone || (route === 'say' && !sayAvailable)" />
        <StudyView v-else-if="route === 'study'" :key="`srs-${deck.id}`" mode="srs" />
        <StudyView v-else-if="route === 'random'" :key="`random-${deck.id}`" mode="random" />
        <PracticeView v-else-if="route === 'practice'" :key="`practice-${deck.id}`" />
        <BrowseView v-else-if="route === 'browse'" :key="`browse-${deck.id}`" />
        <VerbsView v-else-if="route === 'verbs'" :key="`verbs-${deck.id}`" />
        <ConjugateView v-else-if="route === 'conjugate'" :key="`conjugate-${deck.id}`" />
        <SayView v-else-if="route === 'say' && sayAvailable" :key="`say-${deck.id}`" />
        <StatsView v-else />
      </template>
    </main>

    <!-- Phone: the sections as a tab bar at the bottom, out of the way while studying. -->
    <nav
      v-if="status === 'ready' && !inSession"
      class="fixed inset-x-0 bottom-0 z-20 grid border-t border-line bg-bg/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl sm:hidden"
      :class="TABS.length === 4 ? 'grid-cols-4' : 'grid-cols-3'"
      aria-label="Sections"
    >
      <button
        v-for="t in TABS"
        :key="t.id"
        class="flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium transition outline-none focus-visible:text-ink"
        :class="tab === t.id ? 'text-accent' : 'text-ink-3'"
        :aria-current="tab === t.id ? 'page' : undefined"
        @click="go(t.id)"
      >
        <svg viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="t.icon" /></svg>
        {{ t.label }}
      </button>
    </nav>
  </div>
</template>
