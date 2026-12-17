import { afterEach, expect, test, vi } from 'vitest'
import { gridDimensions, readLayout, saveLayout } from './layout'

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

test('the app remembers the selected layout and ignores invalid stored values', () => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  })
  expect(readLayout()).toBe('auto')
  saveLayout(3)
  expect(readLayout()).toBe(3)
  saveLayout('auto')
  expect(readLayout()).toBe('auto')
  store.forEach((_, key) => store.set(key, '5'))
  expect(readLayout()).toBe('auto')
})

test('unavailable storage does not prevent layout changes', () => {
  vi.stubGlobal('localStorage', undefined)
  expect(readLayout()).toBe('auto')
  expect(() => saveLayout(4)).not.toThrow()
})
