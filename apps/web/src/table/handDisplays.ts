export const HAND_DISPLAYS = [
  { id: 'classic', name: 'Classic', description: 'Full rail with sorting always visible' },
  { id: 'sidecar', name: 'Sidecar', description: 'Slim rail with a Sort pill' },
  { id: 'island', name: 'Island', description: 'A floating tray around your cards' },
  { id: 'index', name: 'Index', description: 'Compact ranks and suits' },
  { id: 'fan', name: 'Fan', description: 'A gentle arc across the table' },
] as const

export type HandDisplay = (typeof HAND_DISPLAYS)[number]['id']
const STORAGE_KEY = 'thodjod.handDisplay'

export function readHandDisplay(): HandDisplay {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return HAND_DISPLAYS.find(({ id }) => id === saved)?.id ?? 'classic'
  } catch {
    return 'classic'
  }
}

export function saveHandDisplay(display: HandDisplay) {
  try {
    localStorage.setItem(STORAGE_KEY, display)
  } catch {
    // The current table still uses the chosen display when storage is blocked.
  }
}
