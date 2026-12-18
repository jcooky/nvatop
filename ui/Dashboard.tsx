import { useState } from 'react'
import {
  Activity,
  ChevronDown,
  Cpu,
  Gauge,
  MemoryStick,
  PlugZap,
  Server,
  TriangleAlert,
  Zap,
} from 'lucide-react'
import { totals, type Device, type Host, type Metric, type Status } from './data'
import { useSortableHost } from './HostOrder'

const state: Record<Status, [string, string]> = {
  idle: [
    'Idle',
    'Utilization and VRAM use are below the thresholds. No compute processes were detected.',
  ],
  busy: ['Busy', 'GPU utilization meets or exceeds the threshold.'],
  held: ['Held', 'VRAM use meets the threshold or a compute process is still running.'],
  unknown: ['Unknown', 'There is not enough data to determine the GPU state.'],
}

const gib = (mib: Metric) =>
  mib === null ? '–' : mib > 0 && mib < 51.2 ? '<0.1' : (mib / 1024).toFixed(1)
const percent = (value: Metric) => (value === null ? '–' : value + '%')
export const clock = (time: number) => new Date(time).toTimeString().slice(0, 8)

export function Summary({ hosts }: { hosts: Host[] }) {
  const devices = hosts.flatMap((h) => h.gpus)
  const { idle, average, used, total, watts } = totals(devices)
  const cells = [
    {
      title: 'Idle GPUs',
      icon: Cpu,
      value: devices.length ? idle : '–',
      unit: '/ ' + devices.length,
      tint: 'var(--mint)',
    },
    {
      title: 'Avg. utilization',
      icon: Gauge,
      value: average?.toFixed(1) ?? '–',
      unit: '%',
      tint: 'var(--blue)',
    },
    {
      title: 'VRAM used',
      icon: MemoryStick,
      value: gib(used),
      unit: '/ ' + gib(total) + ' GiB',
      tint: 'var(--lilac)',
    },
    {
      title: 'Total power',
      icon: Zap,
      value: watts === null ? '–' : watts >= 1000 ? (watts / 1000).toFixed(2) : watts,
      unit: watts !== null && watts >= 1000 ? 'kW' : 'W',
      tint: 'var(--gold)',
    },
  ]
  return (
    <div className="summary grid">
      {cells.map(({ title, icon: Icon, value, unit, tint }) => (
        <section key={title}>
          <div className="flex items-center gap-2 text-sm text-secondary">
            <Icon size={17} color={tint} />
            {title}
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 whitespace-nowrap">
            <b className="stat" style={{ color: title === 'Idle GPUs' ? tint : undefined }}>
              {value}
            </b>
            <span className="stat-unit">{unit}</span>
          </div>
        </section>
      ))}
    </div>
  )
}

function Sparkline({ history, large = false }: { history: Metric[]; large?: boolean }) {
  const count = large ? 60 : 24
  const height = large ? 80 : 28
  const series = history.slice(-count)
  const last = series.at(-1)
  const y = (value: number) => height - 3 - ((height - 6) * value) / 100
  let line = '',
    area = '',
    start = 0
  series.forEach((v, i) => {
    if (v === null) return
    const x = count - series.length + i
    if (series[i - 1] == null) {
      start = x
      line += 'M' + x + ',' + y(v)
      area += 'M' + x + ',' + (height - 1) + 'L' + x + ',' + y(v)
    } else {
      const p = 'L' + x + ',' + y(v)
      line += p
      area += p
    }
    if (series[i + 1] == null)
      area += 'L' + x + ',' + (height - 1) + 'L' + start + ',' + (height - 1) + 'Z'
  })
  return (
    <svg
      className="sparkline"
      viewBox={'0 0 ' + (count - 1) + ' ' + height}
      preserveAspectRatio="none"
      aria-label="Recent GPU utilization"
    >
      {[0, 50, 100].map((level) => (
        <path
          key={level}
          d={'M0 ' + y(level) + 'H' + count}
          stroke="currentColor"
          opacity=".14"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <path d={area} fill="currentColor" opacity=".12" />
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {last != null && (
        <path
          d={'M' + (count - 1) + ' ' + y(last) + 'h.001'}
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  )
}

function DeviceRow({ gpu: g }: { gpu: Device }) {
  const [open, setOpen] = useState(false)
  const ratio = g.used !== null && g.total ? (g.used * 100) / g.total : null
  return (
    <div className="device">
      <button
        className="gpu-row w-full"
        title={g.name}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="flex items-center gap-2 font-semibold">
          <ChevronDown size={14} className={'chevron ' + (open ? '' : '-rotate-90')} />
          {g.index}
        </span>
        <span className={'pill ' + g.status} title={state[g.status][1]}>
          <i />
          {g.status === 'unknown' ? (
            <>
              <span className="full-label">{state[g.status][0]}</span>
              <span className="short-label" aria-label="Unknown">
                N/A
              </span>
            </>
          ) : (
            state[g.status][0]
          )}
        </span>
        <span className="usage flex items-center gap-3">
          <b>{percent(g.util)}</b>
          <Sparkline history={g.history} />
        </span>
        <span className="memory" title={(g.used ?? '–') + ' / ' + (g.total ?? '–') + ' MiB'}>
          <span>
            {gib(g.used)} <span className="capacity text-muted">/ {gib(g.total)}</span>
          </span>
          <span className="track">
            <span style={{ width: (ratio ?? 0) + '%' }} />
          </span>
        </span>
        <span
          className={'sensor ' + (g.temperature !== null && g.temperature > 80 ? 'text-gold' : '')}
        >
          {g.temperature ?? '–'}
          <small> °C</small>
        </span>
        <span className="sensor">
          {g.watts ?? '–'}{' '}
          <small>
            <span className="power-limit">/ {g.limit ?? '–'} </span>W
          </small>
        </span>
        <span className="sensor text-right">{g.processes ?? '–'}</span>
      </button>
      {open && (
        <div className="detail">
          <div className="flex items-center justify-between">
            <strong>
              {g.name} / GPU {g.index}
            </strong>
            <span>
              {g.history.length} {g.history.length === 1 ? 'sample' : 'samples'}
            </span>
          </div>
          <div className="chart">
            <Sparkline history={g.history} large />
          </div>
          <div className="compact-metrics">
            <span>Temperature {g.temperature ?? '–'} °C</span>
            <span>
              Power {g.watts ?? '–'} / {g.limit ?? '–'} W
            </span>
            <span>Processes {g.processes ?? '–'}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <code className="select-text">{g.uuid}</code>
            <span>
              {g.used ?? '–'} / {g.total ?? '–'} MiB
            </span>
          </div>
          <p className="mt-2 text-secondary">{state[g.status][1]}</p>
        </div>
      )}
    </div>
  )
}

export function HostTable({
  host,
  onlyIdle,
  paused,
}: {
  host: Host
  onlyIdle: boolean
  paused: boolean
}) {
  const { item, grip, onPointerDown } = useSortableHost(host.name)
  const devices = host.gpus.filter((g) => !onlyIdle || g.status === 'idle')
  const models = [...new Set(host.gpus.map((g) => g.name))]
    .map((model) => model + ' × ' + host.gpus.filter((g) => g.name === model).length)
    .join(', ')
  return (
    <section className="host-panel" {...item}>
      <header className="flex items-center gap-2.5" onPointerDown={onPointerDown}>
        {grip ?? <Server size={17} className="shrink-0 text-secondary" />}
        <h2 className="truncate" title={host.name} dir="rtl">
          <bdi dir="ltr">{host.name}</bdi>
        </h2>
        {models && (
          <span className="model truncate text-secondary" title={models}>
            {models}
          </span>
        )}
        <span className="ml-auto" />
        {host.at && <span className="sample-time text-muted">{clock(host.at)}</span>}
        <span
          title={host.at ? clock(host.at) : undefined}
          className={'connection ' + (paused ? '' : host.error ? 'error' : host.at ? 'idle' : '')}
        >
          <i />
          {paused ? 'Paused' : host.error ? 'Offline' : host.at ? 'Online' : 'Connecting'}
        </span>
      </header>
      {host.error ? (
        <div className="problem">
          <TriangleAlert size={17} className="shrink-0" />
          <div>
            <p className="break-all select-text">{host.error}</p>
            <p className="mt-1 text-muted">
              {paused ? 'Monitoring is paused.' : 'Reconnecting automatically…'}
            </p>
          </div>
        </div>
      ) : !host.at ? (
        <div className="quiet">
          <PlugZap size={18} />
          {paused ? 'Monitoring paused' : 'Loading GPU data…'}
        </div>
      ) : devices.length === 0 ? (
        <div className="quiet">
          <Activity size={18} />
          No idle GPUs.
        </div>
      ) : (
        <>
          <div className="gpu-row column-head">
            <span>GPU</span>
            <span>State</span>
            <span title="GPU utilization">
              Util<span className="full-label">ization</span>
            </span>
            <span title="VRAM (GiB)">
              VRAM<span className="capacity"> (GiB)</span>
            </span>
            <span className="sensor">Temp</span>
            <span className="sensor">Power</span>
            <span className="sensor text-right" title="Compute processes">
              <span className="full-label">Processes</span>
              <span className="short-label">Procs</span>
            </span>
          </div>
          {devices.map((g) => (
            <DeviceRow key={g.uuid} gpu={g} />
          ))}
        </>
      )}
    </section>
  )
}
