import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type Modifier,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { ArrowLeft, Info } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ADD_STEP_LABEL,
  ADD_STEP_TITLE,
  COPIED_TEXT,
  COPY_MONDAY_LABEL,
  EDIT_STEP_TITLE,
  EMPTY_ROUTINE_TEXT,
  positionText,
  REMOVED_TEXT,
  ROUTINE_NAME,
  unfitDaysText,
} from '@/domain/copy'
import {
  addCatalogStep,
  addStep,
  canAddStep,
  moveStep,
  setDefaultTransport,
  setEndTime,
  setMorningTime,
  setWakeTime,
  stepsOf,
  toggleStepDay,
  updateStep,
} from '@/domain/edit'
import { unfitWeekdays } from '@/domain/fit'
import {
  MAX_STEPS,
  ROUTINE_KINDS,
  type PersonData,
  type RoutineKind,
  type Step,
} from '@/domain/model'
import { useSheetLayer } from '../layers'
import { Button } from '../primitives/button'
import { Sheet } from '../sheet/Sheet'
import { useToast } from '../toast-context'
import { AddStepSheet } from './AddStepSheet'
import { EndTimes, MorningTimes } from './EndTimes'
import { StepRow } from './StepRow'
import { StepSheet } from './StepSheet'

interface EditorProps {
  data: PersonData
  newId: () => string
  onChange: (update: (data: PersonData) => PersonData) => void
  /** Removes a step and returns its undo (null when the step was not there). */
  onRemoveStep: (kind: RoutineKind, stepId: string) => (() => void) | null
  /** Copies Monday's times to Tuesday–Friday and returns the undo. */
  onCopyMonday: (kind: RoutineKind) => () => void
}

/** Editing: steps and end times for the three routines, followed by `children` (the settings
 * section, the same on every tab). Every valid change is saved as it is made; there is no save
 * button. */
export function EditScreen({
  initialKind,
  onBack,
  children,
  ...editor
}: EditorProps & {
  initialKind: RoutineKind
  onBack: () => void
  children?: ReactNode
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-4">
      <header className="flex items-center gap-2">
        <Button variant="ghost" size="touch" onClick={onBack}>
          <ArrowLeft aria-hidden="true" className="size-5" />
          Tillbaka
        </Button>
        <h1 className="sr-only">Ändra rutiner</h1>
      </header>
      <Tabs.Root defaultValue={initialKind} className="flex flex-col gap-4">
        <Tabs.List className="flex gap-1 rounded-xl bg-muted p-1">
          {ROUTINE_KINDS.map((kind) => (
            <Tabs.Trigger
              key={kind}
              value={kind}
              className="min-h-touch flex-1 rounded-lg px-2 text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring data-[state=active]:bg-card data-[state=active]:font-bold data-[state=active]:text-card-foreground"
            >
              {ROUTINE_NAME[kind]}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {ROUTINE_KINDS.map((kind) => (
          <Tabs.Content key={kind} value={kind} className="flex flex-col gap-section outline-none">
            <RoutineEditor kind={kind} {...editor} />
          </Tabs.Content>
        ))}
      </Tabs.Root>
      {children}
    </main>
  )
}

/** Where focus goes after a step was removed: the following step, or the add button. */
type PendingFocus = { stepId: string } | 'add' | null

/** What the sheet shows. `isNew`: a step that "Eget steg" just added. */
type SheetContent = { type: 'add' } | { type: 'edit'; stepId: string; isNew: boolean } | null

function RoutineEditor({
  data,
  kind,
  newId,
  onChange,
  onRemoveStep,
  onCopyMonday,
}: EditorProps & { kind: RoutineKind }) {
  const steps = stepsOf(data, kind)
  const layer = useSheetLayer()
  const showToast = useToast()
  const [content, setContent] = useState<SheetContent>(null)
  const pendingFocus = useRef<PendingFocus>(null)
  const rowButtons = useRef(new Map<string, HTMLButtonElement>())
  const addButton = useRef<HTMLButtonElement>(null)
  const times = useRef<HTMLLegendElement>(null)
  const unfit = unfitWeekdays(data, kind)

  const editing =
    content?.type === 'edit' ? steps.find((step) => step.id === content.stepId) : undefined
  // Nothing to show while the layer is closed (the back button) or the step is gone.
  const sheet = !layer.open || (content?.type === 'edit' && editing === undefined) ? null : content

  useEffect(() => {
    // A sheet layer without content (its step was removed elsewhere) is closed again.
    if (layer.open && sheet === null) layer.hide()
    // After a removal has rendered, move focus to where the user's place in the list now is.
    const pending = pendingFocus.current
    if (pending === null) return
    pendingFocus.current = null
    const target = pending === 'add' ? addButton.current : rowButtons.current.get(pending.stepId)
    target?.focus()
  })

  const show = (next: SheetContent) => {
    setContent(next)
    if (!layer.open) layer.show()
  }

  const remove = (stepId: string) => {
    const following = steps[steps.findIndex((step) => step.id === stepId) + 1]
    const undo = onRemoveStep(kind, stepId)
    layer.hide()
    pendingFocus.current = following ? { stepId: following.id } : 'add'
    if (undo !== null) showToast(REMOVED_TEXT, undo)
  }

  const copy = () => {
    showToast(COPIED_TEXT, onCopyMonday(kind))
  }

  const full = !canAddStep(data, kind)
  return (
    <>
      {unfit.length > 0 && (
        <Button
          variant="outline"
          size="touch"
          className="h-auto justify-start gap-2 bg-accent py-2 text-left whitespace-normal text-accent-foreground"
          onClick={() => {
            times.current?.focus()
          }}
        >
          <Info aria-hidden="true" className="size-5 shrink-0" />
          {unfitDaysText(unfit)}
        </Button>
      )}
      <section className="flex flex-col gap-2">
        <h2 className="sr-only">Steg</h2>
        {steps.length === 0 ? (
          <p className="rounded-xl bg-muted p-4 text-muted-foreground">{EMPTY_ROUTINE_TEXT}</p>
        ) : (
          <SortableSteps
            steps={steps}
            onMove={(stepId, overId) => {
              onChange((current) => {
                const list = stepsOf(current, kind)
                const index = (id: string) => list.findIndex((step) => step.id === id)
                return moveStep(current, kind, index(stepId), index(overId))
              })
            }}
          >
            {steps.map((step) => (
              <StepRow
                key={step.id}
                step={step}
                buttonRef={(element) => {
                  if (element) rowButtons.current.set(step.id, element)
                  else rowButtons.current.delete(step.id)
                }}
                onOpen={() => {
                  show({ type: 'edit', stepId: step.id, isNew: false })
                }}
              />
            ))}
          </SortableSteps>
        )}
        <div className="flex items-center gap-3">
          <Button
            ref={addButton}
            variant="secondary"
            size="touch"
            disabled={full}
            onClick={() => {
              show({ type: 'add' })
            }}
          >
            {ADD_STEP_LABEL}
          </Button>
          {full && <p className="text-sm text-muted-foreground">Max {MAX_STEPS} steg</p>}
        </div>
      </section>
      {kind === 'morning' ? (
        <MorningTimes
          ref={times}
          data={data}
          onWakeChange={(weekday, value) => {
            onChange((current) => setWakeTime(current, weekday, value))
          }}
          onTimeChange={(weekday, transport, value) => {
            onChange((current) => setMorningTime(current, weekday, transport, value))
          }}
          onDefaultChange={(weekday, transport) => {
            onChange((current) => setDefaultTransport(current, weekday, transport))
          }}
        />
      ) : (
        <EndTimes
          ref={times}
          data={data}
          kind={kind}
          onChange={(weekday, value) => {
            onChange((current) => setEndTime(current, kind, weekday, value))
          }}
        />
      )}
      <Button
        variant="secondary"
        size="touch"
        className="self-start whitespace-normal"
        onClick={copy}
      >
        {COPY_MONDAY_LABEL}
      </Button>
      {sheet !== null && (
        <Sheet title={sheet.type === 'add' ? ADD_STEP_TITLE : EDIT_STEP_TITLE} onClose={layer.hide}>
          {sheet.type === 'add' && (
            <AddStepSheet
              kind={kind}
              onOwn={() => {
                const id = newId()
                onChange((current) => addStep(current, kind, id))
                setContent({ type: 'edit', stepId: id, isNew: true })
              }}
              onPick={(suggestion) => {
                const id = newId()
                onChange((current) => addCatalogStep(current, kind, id, suggestion))
                layer.hide()
              }}
            />
          )}
          {sheet.type === 'edit' && editing !== undefined && (
            <StepSheet
              key={editing.id}
              step={editing}
              focusText={sheet.isNew}
              onChange={(patch) => {
                onChange((current) => updateStep(current, kind, editing.id, patch))
              }}
              onToggleDay={(weekday) => {
                const result = toggleStepDay(data, kind, editing.id, weekday)
                if (!result.ok) return result.message
                onChange((current) => {
                  const next = toggleStepDay(current, kind, editing.id, weekday)
                  return next.ok ? next.value : current
                })
                return null
              }}
              onRemove={() => {
                remove(editing.id)
              }}
              onDone={layer.hide}
            />
          )}
        </Sheet>
      )}
    </>
  )
}

/** Keeps a dragged row in its column. */
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 })

/** The step list with drag-and-drop: pointer and touch on a row's handle, or the keyboard
 * (Space or Enter picks up and drops, the arrow keys move, Escape cancels). Every move is
 * announced in Swedish. */
function SortableSteps({
  steps,
  onMove,
  children,
}: {
  steps: Step[]
  /** The step `stepId` was dropped on the place of `overId`. */
  onMove: (stepId: string, overId: string) => void
  children: ReactNode
}) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const place = (id: string | number, at: string | number | undefined = id): string => {
    const text = steps.find((step) => step.id === id)?.text ?? ''
    const found = steps.findIndex((step) => step.id === at)
    // Dropped outside the list: the step is where it was.
    const position = (found === -1 ? steps.findIndex((step) => step.id === id) : found) + 1
    return positionText(text, position, steps.length)
  }
  const announcements: Announcements = {
    onDragStart: ({ active }) => place(active.id),
    onDragOver: ({ active, over }) => place(active.id, over?.id),
    onDragEnd: ({ active, over }) => place(active.id, over?.id),
    onDragCancel: ({ active }) => place(active.id),
  }
  const drop = ({ active, over }: DragEndEvent) => {
    if (over !== null && active.id !== over.id) onMove(String(active.id), String(over.id))
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[verticalOnly]}
      onDragEnd={drop}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'Tryck på mellanslag eller Enter för att lyfta steget. Flytta med piltangenterna. Tryck igen för att släppa, eller Escape för att avbryta.',
        },
      }}
    >
      <SortableContext items={steps.map((step) => step.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-2">{children}</ul>
      </SortableContext>
    </DndContext>
  )
}
