<script setup lang="ts">
import { ref, watch } from 'vue'

// A modal built on <dialog>: centred on larger screens, a bottom sheet on phones.
// Esc, the Done button and a click on the backdrop all close it.
const props = withDefaults(defineProps<{ open: boolean; title: string; subtitle?: string; wide?: boolean }>(), {
  subtitle: '',
  wide: false,
})
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const titleId = `sheet-${Math.random().toString(36).slice(2)}`

watch(
  () => props.open,
  (open) => {
    const d = dialog.value
    if (!d) return
    if (open && !d.open) d.showModal()
    else if (!open && d.open) d.close()
  },
  { flush: 'post' },
)

function onBackdrop(e: MouseEvent) {
  if (e.target === dialog.value) emit('close')
}
</script>

<template>
  <dialog
    ref="dialog"
    class="sheet m-0 mt-auto w-full max-w-none bg-bg p-0 text-ink sm:m-auto sm:rounded-[24px]"
    :class="wide ? 'sm:w-[min(1040px,calc(100vw-48px))]' : 'sm:w-[min(520px,calc(100vw-48px))]'"
    :aria-labelledby="titleId"
    @close="emit('close')"
    @click="onBackdrop"
  >
    <div class="flex max-h-[88dvh] flex-col sm:max-h-[85vh]">
      <header class="flex items-start justify-between gap-3 border-b border-line px-5 pt-5 pb-4 sm:px-7">
        <div class="min-w-0">
          <h2 :id="titleId" class="text-[22px] font-semibold tracking-tight">{{ title }}</h2>
          <p v-if="subtitle" class="text-[13px] text-ink-2">{{ subtitle }}</p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <slot name="actions" />
          <button class="rounded-full bg-accent px-4 py-1.5 text-[13px] font-semibold text-white hover:brightness-110" @click="emit('close')">
            Done
          </button>
        </div>
      </header>
      <div class="overflow-y-auto px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-7">
        <slot />
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.sheet::backdrop {
  background: rgb(0 0 0 / 0.35);
  backdrop-filter: blur(4px);
}
.sheet[open] {
  animation: sheet-in 0.28s cubic-bezier(0.2, 0.8, 0.2, 1);
}
@media (max-width: 639px) {
  .sheet {
    border-radius: 24px 24px 0 0;
  }
}
@keyframes sheet-in {
  from {
    opacity: 0;
    transform: translateY(24px);
  }
}
</style>
