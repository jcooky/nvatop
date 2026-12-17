import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import type { Config, Settings } from './data'

interface Props {
  settings: Settings
  onClose: () => void
  onSave: (config: Config) => Promise<unknown>
}

const fields = [
  ['interval', 'Refresh interval (s)', 86400],
  ['timeout', 'Timeout (s)', 86400],
  ['idle_util_below', 'Utilization threshold (%)', 100],
  ['idle_memory_below_mib', 'VRAM threshold (MiB)', Number.MAX_SAFE_INTEGER],
] as const

export default function SettingsDialog({ settings, onClose, onSave }: Props) {
  const modal = useRef<HTMLDialogElement>(null)
  const [hosts, setHosts] = useState([...settings.config.hosts, ''])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    modal.current?.showModal()
  }, [])
  return (
    <dialog ref={modal} onCancel={onClose} aria-label="Monitoring settings">
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          const config = { ...settings.config, hosts: hosts.map((s) => s.trim()).filter(Boolean) }
          for (const [key] of fields) config[key] = Number(form.get(key))
          setSaving(true)
          try {
            await onSave(config)
            onClose()
          } catch (err) {
            setError(String(err))
            setSaving(false)
          }
        }}
      >
        <div className="flex items-center justify-between">
          <h2>Monitoring settings</h2>
          <button type="button" className="icon" aria-label="Close" onClick={onClose}>
            <X size={19} />
          </button>
        </div>
        <h3>SSH hosts</h3>
        <p>Enter an alias from ~/.ssh/config or use user@host.</p>
        <div className="mt-3 grid gap-2">
          {hosts.map((host, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="text"
                className="grow"
                autoFocus={i === hosts.length - 1}
                aria-label={'Host ' + (i + 1)}
                placeholder="gpu-server"
                autoCapitalize="off"
                spellCheck={false}
                value={host}
                onChange={(e) => setHosts(hosts.map((s, j) => (i === j ? e.target.value : s)))}
              />
              <button
                type="button"
                aria-label="Remove host"
                className="icon"
                onClick={() => setHosts(hosts.filter((_, j) => j !== i))}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="link mt-3" onClick={() => setHosts([...hosts, ''])}>
          <Plus size={15} />
          Add host
        </button>
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 mt-6">
          {fields.map(([key, label, max]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                min={1}
                max={max}
                name={key}
                required
                defaultValue={settings.config[key]}
              />
            </label>
          ))}
        </div>
        <p className="mt-4">
          A GPU is idle when utilization and VRAM use are both below their thresholds and no compute
          processes are running.
        </p>
        <code className="block mt-2 text-xs text-muted select-text break-all">{settings.path}</code>
        {error && (
          <div className="mt-4 text-red-300" role="alert">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-2 mt-6">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button disabled={saving} className="btn primary">
            Save and apply
          </button>
        </div>
      </form>
    </dialog>
  )
}
