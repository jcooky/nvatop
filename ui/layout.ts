export const layouts = ['auto', 1, 2, 3, 4] as const
type Layout = (typeof layouts)[number]
const key = 'nvatop.hostLayout'

export function readLayout(): Layout {
  try {
    const saved = localStorage.getItem(key)
    return layouts.find((layout) => String(layout) === saved) ?? 'auto'
  } catch {
    return 'auto'
  }
}

export function saveLayout(layout: Layout) {
  try {
    localStorage.setItem(key, String(layout))
  } catch {
    // The in-memory preference still works when the webview blocks storage.
  }
}

export function gridDimensions(layout: Layout, count: number) {
  if (layout === 'auto' || count < 2) return
  const columns = Math.min(layout, count)
  return { columns, rows: Math.min(layout, Math.ceil(count / columns)) }
}
