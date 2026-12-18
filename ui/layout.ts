export const layouts = ['auto', 1, 2, 3, 4] as const
type Layout = (typeof layouts)[number]
export type Panel = 'sidebar' | 'summary'
const layoutKey = 'nvatop.hostLayout'
const orderKey = 'nvatop.hostOrder'

function readPreference(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function savePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // The in-memory preference still works when the webview blocks storage.
  }
}

export function readLayout(): Layout {
  const saved = readPreference(layoutKey)
  return layouts.find((layout) => String(layout) === saved) ?? 'auto'
}

export function saveLayout(layout: Layout) {
  savePreference(layoutKey, String(layout))
}

export function readPanelVisible(panel: Panel) {
  return readPreference(`nvatop.${panel}Visible`) !== 'false'
}

export function savePanelVisible(panel: Panel, visible: boolean) {
  savePreference(`nvatop.${panel}Visible`, String(visible))
}

export function readHostOrder(): string[] {
  try {
    const names: unknown = JSON.parse(readPreference(orderKey) ?? '[]')
    return Array.isArray(names) && names.every((name) => typeof name === 'string') ? names : []
  } catch {
    return []
  }
}

export function saveHostOrder(names: string[]) {
  savePreference(orderKey, JSON.stringify(names))
}

// Keep sample slots in configuration order. New hosts follow the ranked hosts.
export function orderHosts<T extends { name: string }>(hosts: T[], order: string[]) {
  if (!order.length) return hosts
  const rank = new Map(order.map((name, index) => [name, index]))
  return [...hosts].sort(
    (a, b) => (rank.get(a.name) ?? order.length) - (rank.get(b.name) ?? order.length),
  )
}

export function gridDimensions(layout: Layout, count: number) {
  if (layout === 'auto' || count < 2) return
  const columns = Math.min(layout, count)
  return { columns, rows: Math.min(layout, Math.ceil(count / columns)) }
}
