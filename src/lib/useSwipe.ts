import { computed, ref, type Ref } from 'vue'

/** How far (px) a revealed card must be dragged to count as an answer. */
export const SWIPE = 90

/**
 * Swipe-to-answer and tap-to-flip for a card: drag the revealed side right for "knew it",
 * left for "didn't know"; a tap (not a drag) flips it either way.
 */
export function useSwipe(flipped: Ref<boolean>, emit: { answer: (knew: boolean) => void; flip: () => void }) {
  const dx = ref(0)
  let startX: number | null = null
  let moved = false

  function down(e: PointerEvent) {
    if (!flipped.value) return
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
    if (dx.value > SWIPE) emit.answer(true)
    else if (dx.value < -SWIPE) emit.answer(false)
    dx.value = 0
  }
  function click() {
    if (moved) return
    emit.flip()
  }
  const tint = computed(() =>
    dx.value > 20 ? `0 0 0 3px color-mix(in srgb, var(--good) ${Math.min(dx.value, SWIPE)}%, transparent)`
    : dx.value < -20 ? `0 0 0 3px color-mix(in srgb, var(--bad) ${Math.min(-dx.value, SWIPE)}%, transparent)`
    : '',
  )
  const style = computed(() => ({ transform: `translateX(${dx.value}px) rotate(${dx.value / 40}deg)`, transition: dx.value === 0 ? 'transform .25s' : 'none' }))
  return { down, move, up, click, tint, style }
}
