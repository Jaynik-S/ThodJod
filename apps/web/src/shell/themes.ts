export const THEME_STORAGE_KEY = 'thodjod.theme'

export const THEMES = [
  { id: 'sandalwood', name: 'Sandalwood' },
  { id: 'honeycomb', name: 'Honeycomb' },
  { id: 'sea-glass', name: 'Sea Glass' },
  { id: 'olive-grove', name: 'Olive Grove' },
  { id: 'rosewater', name: 'Rosewater' },
  { id: 'peony', name: 'Peony' },
  { id: 'blue-hour', name: 'Blue Hour' },
  { id: 'fig', name: 'Fig' },
  { id: 'flax', name: 'Flax' },
  { id: 'limoncello', name: 'Limoncello' },
  { id: 'celadon', name: 'Celadon' },
  { id: 'iris', name: 'Iris' },
  { id: 'persimmon', name: 'Persimmon' },
  { id: 'fjord', name: 'Fjord' },
  { id: 'redwood', name: 'Redwood' },
  { id: 'juniper', name: 'Juniper' },
  { id: 'nocturne', name: 'Nocturne' },
  { id: 'graphite', name: 'Graphite' },
] as const

export type ThemePreview = (typeof THEMES)[number]
export type ThemeId = ThemePreview['id']
export const DEFAULT_THEME_ID = THEMES[0].id

const THEME_ID_SET = new Set<string>(THEMES.map((theme) => theme.id))

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_ID_SET.has(value)
}

export function resolveThemeId(value: unknown): ThemeId {
  return isThemeId(value) ? value : DEFAULT_THEME_ID
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function readSavedTheme(
  storage: Pick<Storage, 'getItem'> | null = defaultStorage(),
): ThemeId {
  if (!storage) return DEFAULT_THEME_ID
  try {
    return resolveThemeId(storage.getItem(THEME_STORAGE_KEY))
  } catch {
    return DEFAULT_THEME_ID
  }
}

export function saveTheme(
  id: ThemeId,
  storage: Pick<Storage, 'setItem'> | null = defaultStorage(),
): boolean {
  if (!storage || !isThemeId(id)) return false
  try {
    storage.setItem(THEME_STORAGE_KEY, id)
    return true
  } catch {
    return false
  }
}

export function applyTheme(
  id: unknown,
  root: Pick<HTMLElement, 'dataset'> | null = typeof document === 'undefined'
    ? null
    : document.documentElement,
): ThemeId {
  const valid = resolveThemeId(id)
  if (root) root.dataset.theme = valid
  return valid
}
