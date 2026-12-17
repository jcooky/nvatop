import { expect, test } from 'vitest'
import { applySample, emptyHosts, totals, type Gpu } from './data'

const gpu: Gpu = {
  index: 0,
  uuid: 'GPU-a',
  name: 'B200',
  util: 0,
  used: 0,
  total: 1024,
  watts: 87,
  temperature: 28,
  limit: 1000,
  processes: 0,
  status: 'idle',
}
const hosts = emptyHosts(['east', 'west'])
const initial = applySample(hosts, { slot: 0, error: null, gpus: [gpu] }, 1)

test('disconnected host immediately loses its idle count and history', () => {
  const result = applySample(initial, { slot: 0, error: 'offline', gpus: [] }, 2)
  expect(result[0].gpus).toEqual([])
  expect(result[1]).toBe(hosts[1])
  expect(totals(result[0].gpus).idle).toBe(0)
})

test('history follows UUID within one host and is bounded to 60 samples', () => {
  let result = initial
  for (let n = 0; n < 80; n++)
    result = applySample(result, { slot: 0, error: null, gpus: [{ ...gpu, util: n }] }, n)
  expect(result[0].gpus[0].history).toHaveLength(60)
  expect(result[0].gpus[0].history[0]).toBe(20)
  const changed = applySample(
    result,
    { slot: 0, error: null, gpus: [{ ...gpu, uuid: 'GPU-b' }] },
    100,
  )
  expect(changed[0].gpus[0].history).toEqual([0])
})

test('missing metrics never lower the average or present a partial total as complete', () => {
  const result = totals([
    { ...gpu, util: 80, status: 'busy' },
    { ...gpu, util: null, watts: null, status: 'unknown' },
  ])
  expect(result.average).toBe(80)
  expect(result.watts).toBeNull()
  expect(result.total).toBe(2048)
  expect(result.idle).toBe(0)
  expect(totals([]).average).toBeNull()
})
