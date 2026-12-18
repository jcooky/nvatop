import { useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Activity,
  CircleHelp,
  LayoutGrid,
  PanelLeftClose,
  PanelTopClose,
  PanelTopOpen,
  Pause,
  Play,
  Plus,
  Server,
  Settings,
  SlidersHorizontal,
} from 'lucide-react'
import { HostTable, Summary } from './Dashboard'
import { HostLink, HostOrder } from './HostOrder'
import {
  gridDimensions,
  layouts,
  orderHosts,
  readHostOrder,
  readLayout,
  readPanelVisible,
  saveHostOrder,
  saveLayout,
  savePanelVisible,
  type Panel,
} from './layout'
import SettingsDialog from './SettingsDialog'
import { useMonitor } from './useMonitor'
import './style.css'

function usePanel(panel: Panel) {
  const [visible, setVisible] = useState(() => readPanelVisible(panel))
  function toggle() {
    setVisible(!visible)
    savePanelVisible(panel, !visible)
  }
  return [visible, toggle] as const
}

function App() {
  const [selection, select] = useState<string | null>(null)
  const [onlyIdle, filter] = useState(false)
  const [layout, setLayout] = useState(readLayout)
  const [order, setOrder] = useState(readHostOrder)
  const [sidebarVisible, toggleSidebar] = usePanel('sidebar')
  const [summaryVisible, toggleSummary] = usePanel('summary')
  const [editing, edit] = useState(false)
  const { hosts: samples, settings, save, paused, setPaused, failure } = useMonitor()
  const { config } = settings.data ?? {}
  const hosts = orderHosts(samples, order)
  const selected = hosts.find((host) => host.name === selection)
  const visible = selected ? [selected] : hosts
  const grid = gridDimensions(layout, visible.length)
  const online = hosts.filter((h) => h.at && !h.error).length
  const count = hosts.reduce((n, h) => n + h.gpus.length, 0)
  const title = selected?.name ?? 'All GPUs'
  const sidebarAction = sidebarVisible ? 'Collapse sidebar' : 'Expand sidebar'
  const summaryAction = summaryVisible ? 'Hide GPU summary' : 'Show GPU summary'
  const error = settings.error || failure
  const openSettings = () => edit(true)
  function reorder(names: string[]) {
    setOrder(names)
    saveHostOrder(names)
  }
  return (
    <div className="shell">
      <aside id="sidebar" hidden={!sidebarVisible}>
        <div className="brand">
          <Activity strokeWidth={2.7} size={28} className="text-mint" />
          nvatop
        </div>
        <button className={'nav ' + (!selected ? 'selected' : '')} onClick={() => select(null)}>
          <LayoutGrid size={17} />
          All GPUs<span className="count">{count}</span>
        </button>
        <div className="host-label flex items-center justify-between">
          <span>Hosts</span>
          {settings.data && (
            <button className="icon" onClick={openSettings} title="Add host" aria-label="Add host">
              <Plus size={17} />
            </button>
          )}
        </div>
        <HostOrder hosts={hosts} onReorder={reorder} sidebar>
          <nav className="flex-1 overflow-y-auto">
            {hosts.map((host) => (
              <HostLink
                key={host.name}
                host={host}
                paused={paused}
                selected={host === selected}
                onSelect={() => select(host.name)}
              />
            ))}
          </nav>
        </HostOrder>
        <div className="bottom">
          <button disabled={!settings.data} className="nav" onClick={openSettings}>
            <Settings size={17} />
            Settings
          </button>
        </div>
      </aside>
      <main
        data-columns={grid?.columns}
        style={grid && ({ '--columns': grid.columns, '--rows': grid.rows } as CSSProperties)}
      >
        <div className="toolbar flex items-center gap-3">
          <div className="panel-toggles" role="group" aria-label="Dashboard panels">
            <button
              className="icon"
              aria-controls="sidebar"
              aria-expanded={sidebarVisible}
              aria-label={sidebarAction}
              title={sidebarAction}
              onClick={toggleSidebar}
            >
              {sidebarVisible ? (
                <PanelLeftClose size={18} />
              ) : (
                <Activity strokeWidth={2.7} size={23} className="text-mint" />
              )}
            </button>
            {!error && !!config?.hosts.length && (
              <button
                className="icon"
                aria-controls="summary"
                aria-expanded={summaryVisible}
                aria-label={summaryAction}
                title={summaryAction}
                onClick={toggleSummary}
              >
                {summaryVisible ? <PanelTopClose size={18} /> : <PanelTopOpen size={18} />}
              </button>
            )}
          </div>
          <h1 className="truncate">{title}</h1>
          <div className="grow" />
          {config && hosts.length > 0 && (
            <>
              <span className="live">
                <span className={'dot ' + (paused ? '' : online ? 'idle' : '')} />
                {paused ? 'Paused' : 'Refreshing every ' + config.interval + ' s'}
              </span>
              <button className="btn" onClick={() => setPaused(!paused)}>
                {paused ? <Play size={14} /> : <Pause size={14} />}
                {paused ? 'Resume' : 'Pause'}
              </button>
            </>
          )}
        </div>
        {error ? (
          <div className="empty">
            <h2>Could not load settings</h2>
            <pre className="text-red-300 select-text whitespace-pre-wrap">{String(error)}</pre>
            <button className="btn" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        ) : !config ? (
          <div className="empty">Loading…</div>
        ) : !config.hosts.length ? (
          <div className="empty">
            <Server className="text-mint" size={40} strokeWidth={1.5} />
            <h2>Connect your first GPU server</h2>
            <p>Add your SSH hosts to monitor their GPUs in one window.</p>
            <button className="btn primary" onClick={openSettings}>
              <Plus size={16} />
              Add host
            </button>
          </div>
        ) : (
          <>
            <div id="summary" hidden={!summaryVisible}>
              {summaryVisible && <Summary hosts={visible} />}
            </div>
            <div className="table-actions flex items-center gap-5">
              <div className="mr-auto flex items-center gap-2.5">
                <h3>GPUs</h3>
                <span>
                  {paused
                    ? 'Last sample'
                    : !selected
                      ? online +
                        ' of ' +
                        hosts.length +
                        (hosts.length === 1 ? ' host online' : ' hosts online')
                      : selected.gpus.length +
                        (selected.gpus.length === 1 ? ' device' : ' devices')}
                </span>
              </div>
              {visible.length > 1 && (
                <div className="layout-picker" role="group" aria-label="Host layout">
                  {layouts.map((option) => (
                    <button
                      key={option}
                      aria-pressed={layout === option}
                      title={
                        option === 'auto'
                          ? 'Fit columns to the window'
                          : option === 1
                            ? 'One host per row'
                            : 'Up to ' + option + ' hosts per row'
                      }
                      onClick={() => {
                        setLayout(option)
                        saveLayout(option)
                      }}
                    >
                      {option === 'auto' ? 'Auto' : option + '×' + option}
                    </button>
                  ))}
                </div>
              )}
              <button
                aria-pressed={onlyIdle}
                onClick={() => filter(!onlyIdle)}
                className={'filter ' + (onlyIdle ? 'enabled' : '')}
              >
                <SlidersHorizontal size={14} />
                Idle only
                <span className="switch" />
              </button>
            </div>
            <div className="panels">
              <HostOrder hosts={visible} onReorder={reorder}>
                <div className="host-grid" data-dense={grid && grid.rows > 2 ? '' : undefined}>
                  {visible.map((h) => (
                    <HostTable key={h.name} host={h} onlyIdle={onlyIdle} paused={paused} />
                  ))}
                </div>
              </HostOrder>
              <div className="note flex gap-2 items-center">
                <CircleHelp size={14} />
                Idle requires utilization below {config.idle_util_below}%, VRAM use below{' '}
                {config.idle_memory_below_mib.toLocaleString('en-US')} MiB and no compute processes.
                Check reservations separately.
              </div>
            </div>
          </>
        )}
      </main>
      {editing && settings.data && (
        <SettingsDialog
          settings={settings.data}
          onClose={() => edit(false)}
          onSave={async (c) => {
            await save.mutateAsync(c)
            select(null)
          }}
        />
      )}
    </div>
  )
}

const client = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
})
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <App />
  </QueryClientProvider>,
)
