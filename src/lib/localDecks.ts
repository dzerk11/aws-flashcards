import type { ChapterFile, DeckBundle, DeckMeta, PracticeFile } from '@/types'

/** Reads the decks straight from src/data (local dev without sign-in). */
export async function loadLocal(): Promise<DeckBundle[]> {
  const metas = import.meta.glob<DeckMeta>('../data/decks/*/deck.json', { import: 'default' })
  const chapters = import.meta.glob<ChapterFile>(['../data/decks/*/*.json', '!../data/decks/*/deck.json'], { import: 'default' })
  const practice = import.meta.glob<PracticeFile>('../data/decks/*/practice/*.json', { import: 'default' })
  const bundles: DeckBundle[] = []
  for (const [path, loadMeta] of Object.entries(metas)) {
    const dir = path.slice(0, path.lastIndexOf('/') + 1)
    const files = Object.entries(chapters).filter(([p]) => p.startsWith(dir))
    const practiceFiles = Object.entries(practice).filter(([p]) => p.startsWith(dir))
    bundles.push({
      meta: await loadMeta(),
      chapters: await Promise.all(files.map(([, load]) => load())),
      practice: await Promise.all(practiceFiles.map(([, load]) => load())),
    })
  }
  return bundles
}
