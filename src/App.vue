<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { route, go } from '@/lib/router'
import { deck, devMode, errorMessage, init, pendingCount, status, syncNow, syncState, timeOffset } from '@/lib/app'
import { authEnabled, login, logout, userEmail } from '@/lib/auth'
import { HOUR, MINUTE } from '@/lib/scheduler'
import HomeView from '@/views/HomeView.vue'
import StudyView from '@/views/StudyView.vue'
import StatsView from '@/views/StatsView.vue'
import PracticeView from '@/views/PracticeView.vue'
import BrowseView from '@/views/BrowseView.vue'

const tab = computed(() => (route.value === 'stats' ? 'stats' : 'home'))
const offsetLabel = computed(() => `${Math.round(timeOffset.value / MINUTE)} min`)
const menuOpen = ref(false)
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
    <header class="sticky top-0 z-20 -mx-4 flex items-center justify-between gap-3 bg-bg/80 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
      <button class="flex min-w-0 items-center gap-2 text-[17px] font-semibold tracking-tight" @click="go('home')">
        <img src="/favicon.svg" alt="" class="h-6 w-6" />
        <span class="truncate">Flashcards</span>
      </button>
      <div v-if="status === 'ready'" class="flex items-center gap-2">
        <nav class="flex rounded-full bg-surface-2 p-1 text-[13px] font-medium">
          <button
            v-for="t in (['home', 'stats'] as const)"
            :key="t"
            class="rounded-full px-4 py-1.5 transition"
            :class="tab === t ? 'bg-surface text-ink card-shadow' : 'text-ink-2'"
            @click="go(t)"
          >
            {{ t === 'home' ? 'Study' : 'Stats' }}
          </button>
        </nav>
        <button
          v-if="authEnabled"
          class="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium transition"
          :class="syncState === 'error' ? 'bg-warn/15 text-warn' : 'text-ink-3 hover:text-ink-2'"
          :title="syncTitle"
          :aria-label="syncTitle"
          @click="syncNow"
        >
          <span
            class="h-2 w-2 rounded-full"
            :class="syncState === 'synced' ? 'bg-good' : syncState === 'syncing' ? 'animate-pulse bg-accent' : 'bg-warn'"
          />
          <span :class="syncState === 'error' ? '' : 'hidden sm:inline'">
            {{ syncState === 'synced' ? 'Saved' : syncState === 'syncing' ? 'Saving…' : `${pendingCount} not saved` }}
          </span>
        </button>
        <div v-if="authEnabled" class="relative">
          <button
            class="grid h-8 w-8 place-items-center rounded-full bg-surface-2 text-[13px] font-semibold uppercase text-ink-2 hover:text-ink"
            :aria-label="`Account: ${userEmail}`"
            :aria-expanded="menuOpen"
            @click="menuOpen = !menuOpen"
          >
            {{ userEmail.slice(0, 1) || '?' }}
          </button>
          <div v-if="menuOpen" class="tile absolute right-0 mt-2 w-64 p-2 text-[14px]" @click="menuOpen = false">
            <p class="truncate px-3 py-2 text-[13px] text-ink-2">{{ userEmail }}</p>
            <button class="w-full rounded-xl px-3 py-2 text-left text-bad hover:bg-surface-2" @click="logout">Sign out</button>
          </div>
        </div>
      </div>
    </header>

    <div v-if="devMode" class="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-warn px-3 py-2 text-xs text-ink-2">
      <span class="font-semibold text-warn">Dev clock</span> offset {{ offsetLabel }}
      <button class="kbd" @click="timeOffset += 10 * MINUTE">+10 min</button>
      <button class="kbd" @click="timeOffset += HOUR">+1 h</button>
      <button class="kbd" @click="timeOffset += 24 * HOUR">+1 day</button>
      <button class="kbd" @click="timeOffset = 0">reset</button>
    </div>

    <main class="flex flex-1 flex-col">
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
        <button class="btn-primary h-12 w-full" @click="login">
          <svg viewBox="0 0 24 24" class="h-5 w-5" aria-hidden="true"><path fill="#fff" d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1a5.94 5.94 0 0 1 0-11.88c1.84 0 3.07.78 3.78 1.46l2.58-2.49C16.73 3.74 14.6 2.8 12 2.8a9.2 9.2 0 1 0 0 18.4c5.31 0 8.83-3.73 8.83-8.99 0-.6-.07-1.06-.15-1.51Z"/></svg>
          Sign in with Google
        </button>
        <p v-if="denied" class="rounded-2xl bg-bad/10 px-4 py-3 text-[14px] text-bad">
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
        <HomeView v-if="route === 'home'" />
        <StudyView v-else-if="route === 'study'" :key="`srs-${deck.id}`" mode="srs" />
        <StudyView v-else-if="route === 'random'" :key="`random-${deck.id}`" mode="random" />
        <PracticeView v-else-if="route === 'practice'" :key="`practice-${deck.id}`" />
        <BrowseView v-else-if="route === 'browse'" :key="`browse-${deck.id}`" />
        <StatsView v-else />
      </template>
    </main>
  </div>
</template>
