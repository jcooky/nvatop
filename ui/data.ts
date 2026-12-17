export type Metric = number | null
export type Status = 'idle' | 'held' | 'busy' | 'unknown'
export type Gpu = {
  index: number
  uuid: string
  name: string
  status: Status
  util: Metric
  used: Metric
  total: Metric
  temperature: Metric
  watts: Metric
  limit: Metric
  processes: Metric
}
export type Config = {
  hosts: string[]
  interval: number
  timeout: number
  idle_util_below: number
  idle_memory_below_mib: number
}
export type Settings = { config: Config; path: string }
export type Sample = { slot: number; error: string | null; gpus: Gpu[] }
export type Device = Gpu & { history: Metric[] }
export type Host = { name: string; at: number | null; error: string | null; gpus: Device[] }

export const emptyHosts = (names: string[]): Host[] =>
  names.map((name) => ({ name, at: null, error: null, gpus: [] }))

export function applySample(hosts: Host[], sample: Sample, at: number): Host[] {
  return hosts.map((host, i) => {
    if (i !== sample.slot) return host
    const gpus = sample.error
      ? []
      : sample.gpus.map((gpu) => {
          const previous = host.gpus.find((g) => g.uuid === gpu.uuid)?.history ?? []
          return { ...gpu, history: [...previous.slice(-59), gpu.util] }
        })
    return { name: host.name, at, error: sample.error, gpus }
  })
}

export function totals(devices: Gpu[]) {
  const idle = devices.filter((g) => g.status === 'idle').length
  const utils = devices.flatMap((g) => (g.util === null ? [] : [g.util]))
  const average = utils.length ? utils.reduce((a, b) => a + b, 0) / utils.length : null
  const sum = (field: 'used' | 'total' | 'watts') =>
    devices.length && devices.every((g) => g[field] !== null)
      ? devices.reduce((s, g) => s + (g[field] ?? 0), 0)
      : null
  return { idle, average, used: sum('used'), total: sum('total'), watts: sum('watts') }
}
