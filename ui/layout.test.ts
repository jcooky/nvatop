import { afterEach, expect, test, vi } from 'vitest'
import {
  gridDimensions,
  orderHosts,
  readHostOrder,
  readLayout,
  readPanelVisible,
  saveHostOrder,
  saveLayout,
  savePanelVisible,
} from './layout'

afterEach(() => vi.unstubAllGlobals())

test('automatic mode and single-host views use the responsive table', () => {
  expect(gridDimensions('auto', 4)).toBeUndefined()
  expect(gridDimensions(4, 1)).toBeUndefined()
  expect(gridDimensions(2, 0)).toBeUndefined()
})

test('presets fill populated rows and size for at most one square of hosts', () => {
  expect(gridDimensions(1, 4)).toEqual({ columns: 1, rows: 1 })
  expect(gridDimensions(2, 4)).toEqual({ columns: 2, rows: 2 })
  expect(gridDimensions(3, 4)).toEqual({ columns: 3, rows: 2 })
  expect(gridDimensions(4, 4)).toEqual({ columns: 4, rows: 1 })
  expect(gridDimensions(4, 2)).toEqual({ columns: 2, rows: 1 })
  expect(gridDimensions(3, 9)).toEqual({ columns: 3, rows: 3 })
  expect(gridDimensions(4, 17)).toEqual({ columns: 4, rows: 4 })
})

function mockStorage() {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  })
  return store
}

test('the app remembers the selected layout and ignores invalid stored values', () => {
  const store = mockStorage()
  expect(readLayout()).toBe('auto')
  saveLayout(3)
  expect(readLayout()).toBe(3)
  saveLayout('auto')
  expect(readLayout()).toBe('auto')
  store.forEach((_, key) => store.set(key, '5'))
  expect(readLayout()).toBe('auto')
})

test('the sidebar and summary start visible and persist independently of the grid', () => {
  const store = mockStorage()
  expect(readPanelVisible('sidebar')).toBe(true)
  expect(readPanelVisible('summary')).toBe(true)
  saveLayout(3)
  savePanelVisible('sidebar', false)
  expect(readPanelVisible('sidebar')).toBe(false)
  expect(readPanelVisible('summary')).toBe(true)
  savePanelVisible('summary', false)
  expect(readPanelVisible('sidebar')).toBe(false)
  expect(readPanelVisible('summary')).toBe(false)
  savePanelVisible('sidebar', true)
  expect(readPanelVisible('sidebar')).toBe(true)
  expect(readPanelVisible('summary')).toBe(false)
  expect(readLayout()).toBe(3)
  store.forEach((_, key) => store.set(key, 'invalid'))
  expect(readPanelVisible('summary')).toBe(true)
})

test('host priority follows names without changing monitor slots or duplicating hosts', () => {
  const hosts = ['north', 'east', 'west', 'south'].map((name) => ({ name }))
  expect(orderHosts(hosts, [])).toEqual(hosts)
  const ordered = orderHosts(hosts, ['west', 'removed', 'west', 'east'])
  expect(ordered.map((h) => h.name)).toEqual(['west', 'east', 'north', 'south'])
  expect(ordered[0]).toBe(hosts[2])
  expect(hosts.map((h) => h.name)).toEqual(['north', 'east', 'west', 'south'])
})

test('host priority survives a reload and ignores malformed saved data', () => {
  const store = mockStorage()
  expect(readHostOrder()).toEqual([])
  saveHostOrder(['west', 'east'])
  expect(readHostOrder()).toEqual(['west', 'east'])
  for (const bad of ['broken', '{}', '["west",1]']) {
    store.forEach((_, key) => store.set(key, bad))
    expect(readHostOrder()).toEqual([])
  }
})

test('unavailable storage does not prevent layout changes', () => {
  vi.stubGlobal('localStorage', undefined)
  expect(readLayout()).toBe('auto')
  expect(() => saveLayout(4)).not.toThrow()
  expect(readPanelVisible('sidebar')).toBe(true)
  expect(() => savePanelVisible('summary', false)).not.toThrow()
  expect(readHostOrder()).toEqual([])
  expect(() => saveHostOrder(['east', 'west'])).not.toThrow()
})
