import { ref } from 'vue'

export type Route = 'home' | 'study' | 'random' | 'practice' | 'browse' | 'stats'
const ROUTES: Route[] = ['home', 'study', 'random', 'practice', 'browse', 'stats']

function parse(): Route {
  const r = location.hash.replace(/^#\/?/, '') as Route
  return ROUTES.includes(r) ? r : 'home'
}

export const route = ref<Route>(parse())
addEventListener('hashchange', () => {
  route.value = parse()
  scrollTo(0, 0)
})

export function go(r: Route) {
  location.hash = r === 'home' ? '/' : `/${r}`
}
