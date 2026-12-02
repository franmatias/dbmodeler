
import { ref, watch } from 'vue'

export type Theme = 'system' | 'light' | 'dark'
const theme = ref<Theme>('system')

export function initializeTheme() {
  const query = matchMedia('(prefers-color-scheme: dark)')
  try {
    const cached = localStorage.getItem('dbm:theme')
    if (cached === 'light' || cached === 'dark') theme.value = cached
  } catch { /* The preference remains usable in this tab. */ }
  function apply() {
    document.documentElement.classList.toggle('dark', theme.value === 'dark' || (theme.value === 'system' && query.matches))
  }
  query.addEventListener('change', apply)
  watch(theme, (value) => {
    apply()
    try { localStorage.setItem('dbm:theme', value) } catch { /* Storage may be disabled. */ }
  }, { immediate: true })
}

export function useTheme() { return theme }
