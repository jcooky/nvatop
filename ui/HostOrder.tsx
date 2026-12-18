import type { PointerEvent, ReactNode } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  pointerWithin,
  PointerSensor,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
} from '@dnd-kit/core'
import {
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import type { Host } from './data'

interface Props {
  hosts: Host[]
  onReorder: (names: string[]) => void
  children: ReactNode
  sidebar?: boolean
}

const findTarget: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) return closestCenter(args)
  const hits = pointerWithin(args)
  // Use overlap when the pointer lands in a gap between hosts.
  return hits.length ? hits : rectIntersection(args)
}

export function HostOrder({ hosts, onReorder, children, sidebar }: Props) {
  const names = hosts.map((host) => host.name)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={findTarget}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return
        const from = names.indexOf(String(active.id))
        const to = names.indexOf(String(over.id))
        if (from >= 0 && to >= 0) onReorder(arrayMove(names, from, to))
      }}
    >
      <SortableContext
        items={names}
        disabled={names.length < 2}
        strategy={sidebar ? verticalListSortingStrategy : rectSortingStrategy}
      >
        {children}
      </SortableContext>
    </DndContext>
  )
}

export function useSortableHost(name: string) {
  const {
    attributes,
    listeners,
    isDragging,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
  } = useSortable({ id: name })
  return {
    item: {
      ref: setNodeRef,
      style: { transform: CSS.Translate.toString(transform), transition },
      'data-dragging': isDragging || undefined,
    },
    onPointerDown: listeners && ((event: PointerEvent) => listeners.onPointerDown(event)),
    grip: listeners && (
      <button
        ref={setActivatorNodeRef}
        className="host-grip"
        {...attributes}
        onKeyDown={(event) => listeners.onKeyDown(event)}
        aria-label={'Reorder ' + name}
        title="Drag to reorder hosts"
      >
        <GripVertical size={16} />
      </button>
    ),
  }
}

export function HostLink({
  host,
  paused,
  selected,
  onSelect,
}: {
  host: Host
  paused: boolean
  selected: boolean
  onSelect: () => void
}) {
  const { item, grip, onPointerDown } = useSortableHost(host.name)
  return (
    <div className="host-link" {...item} onPointerDown={onPointerDown}>
      <button
        className={'nav ' + (selected ? 'selected' : '')}
        onClick={onSelect}
        title={host.name}
      >
        <span className={'dot ' + (paused ? '' : host.error ? 'error' : host.at ? 'idle' : '')} />
        <span className="truncate" dir="rtl">
          <bdi dir="ltr">{host.name}</bdi>
        </span>
        <span className="count">{host.error ? '!' : host.at ? host.gpus.length : '…'}</span>
      </button>
      {grip}
    </div>
  )
}
