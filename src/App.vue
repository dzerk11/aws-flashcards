<script setup lang="ts">
import { computed } from 'vue'
import { route, go } from '@/lib/router'
import { devMode, timeOffset } from '@/lib/app'
import { HOUR, MINUTE } from '@/lib/scheduler'
import HomeView from '@/views/HomeView.vue'
import StudyView from '@/views/StudyView.vue'
import StatsView from '@/views/StatsView.vue'

const tab = computed(() => (route.value === 'stats' ? 'stats' : 'home'))
const offsetLabel = computed(() => `${Math.round(timeOffset.value / MINUTE)} min`)
</script>

<template>
  <div class="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-10">
    <header class="sticky top-0 z-20 -mx-4 flex items-center justify-between bg-bg/80 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
      <button class="flex items-center gap-2 text-[17px] font-semibold tracking-tight" @click="go('home')">
        <img src="/favicon.svg" alt="" class="h-6 w-6" />
        SAA Cards
      </button>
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
    </header>

    <div v-if="devMode" class="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-warn px-3 py-2 text-xs text-ink-2">
      <span class="font-semibold text-warn">Dev clock</span> offset {{ offsetLabel }}
      <button class="kbd" @click="timeOffset += 10 * MINUTE">+10 min</button>
      <button class="kbd" @click="timeOffset += HOUR">+1 h</button>
      <button class="kbd" @click="timeOffset += 24 * HOUR">+1 day</button>
      <button class="kbd" @click="timeOffset = 0">reset</button>
    </div>

    <main class="flex flex-1 flex-col">
      <HomeView v-if="route === 'home'" />
      <StudyView v-else-if="route === 'study'" :key="'srs'" mode="srs" />
      <StudyView v-else-if="route === 'random'" :key="'random'" mode="random" />
      <StatsView v-else />
    </main>
  </div>
</template>
