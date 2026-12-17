import { useEffect, useState } from 'react'
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { Channel, invoke } from '@tauri-apps/api/core'
import { applySample, emptyHosts, type Config, type Settings, type Host, type Sample } from './data'

const settingsKey = ['settings'] as const
const samplesKey = ['samples'] as const

export function useMonitor() {
  const client = useQueryClient()
  const [paused, setPaused] = useState(false)
  const [failure, setFailure] = useState('')
  const settings = useQuery({
    queryKey: settingsKey,
    queryFn: () => invoke<Settings>('load_settings'),
    staleTime: Infinity,
  })
  const save = useMutation({
    mutationFn: (config: Config) => invoke<Settings>('save_settings', { config }),
    onSuccess: (data) => {
      client.setQueryData(settingsKey, data)
      setPaused(false)
    },
  })
  const { data: hosts } = useQuery<Host[]>({
    queryKey: samplesKey,
    enabled: false,
    initialData: [],
    staleTime: Infinity,
  })
  const config = settings.data?.config
  useEffect(() => {
    if (!config || paused) return
    let active = true
    const channel = new Channel<Sample>()
    client.setQueryData(samplesKey, emptyHosts(config.hosts))
    setFailure('')
    channel.onmessage = (sample) => {
      if (active)
        client.setQueryData<Host[]>(samplesKey, (prev) =>
          applySample(prev ?? [], sample, Date.now()),
        )
    }
    invoke('start_monitor', { expected: config, updates: channel }).catch((e) => {
      if (active) setFailure(String(e))
    })
    return () => {
      active = false
      void invoke('stop_monitor')
    }
  }, [client, config, paused])
  return { settings, save, hosts, paused, setPaused, failure }
}
