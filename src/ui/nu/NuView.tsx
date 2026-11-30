import { useEffect, useRef, useState } from 'react'
import { ADD_STEP_TITLE, EDIT_STEP_TITLE, MAX_EXTRA_TEXT, ONLY_TODAY_LABEL } from '@/domain/copy'
import { textBesidePicture, timeUpArt } from '@/domain/art'
import { newStep, stepFromSuggestion } from '@/domain/edit'
import {
  MAX_EXTRA_STEPS,
  type Person,
  type Step,
  type StepPatch,
  type Transport,
} from '@/domain/model'
import type { ScreenState } from '@/domain/screen'
import { useArt } from '../art-context'
import { AddStepSheet } from '../edit/AddStepSheet'
import { StepSheet } from '../edit/StepSheet'
import { useSheetLayer } from '../layers'
import { Picture } from '../Picture'
import { Button } from '../primitives/button'
import { Sheet } from '../sheet/Sheet'
import { Celebration } from './Celebration'
import { Header } from './Header'
import { NuCard } from './NuCard'
import { PaceRow } from './PaceRow'
import { PersonRow } from './PersonRow'
import { StepList } from './StepList'
import { TimerDisc } from './TimerDisc'

type RoutineScreen = Exclude<ScreenState, { view: 'rest' }>

/** What the sheet shows: the suggestions, or the temporary step that "Eget steg" just added. */
type SheetContent = { type: 'add' } | { type: 'edit'; stepId: string } | null

/** The routine that is open now: timer (or the calm time-up text), the Nu card and the list;
 * or the celebration when everything is checked. Below the list, "+ Bara idag" adds a
 * temporary step. Renders the domain's value, no time logic. */
export function NuView({
  person,
  screen,
  newId,
  onToggle,
  onSwitchTransport,
  onOpenSettings,
  onAddExtra,
  onUpdateExtra,
  onRemoveExtra,
}: {
  person: Person
  screen: RoutineScreen
  newId: () => string
  onToggle: (stepId: string) => void
  /** Switches today's transport (mornings with both times). */
  onSwitchTransport: (transport: Transport) => void
  onOpenSettings: () => void
  /** Adds a temporary step to this occurrence. */
  onAddExtra: (step: Step) => void
  onUpdateExtra: (stepId: string, patch: StepPatch) => void
  onRemoveExtra: (stepId: string) => void
}) {
  // The session key of the occurrence whose last step was checked here, in this view. Confetti
  // and the focus move happen only then: not after a reload or on the way back from editing.
  const [finishedHere, setFinishedHere] = useState<string | null>(null)
  const [content, setContent] = useState<SheetContent>(null)
  const layer = useSheetLayer()
  const has = useArt()
  const timeUpPicture = screen.view === 'timeUp' ? timeUpArt(screen.occurrence.kind, has) : null
  const addButton = useRef<HTMLButtonElement>(null)
  const { sessionKey, kind } = screen.occurrence

  const toggle = (stepId: string) => {
    const target = screen.steps.find((entry) => entry.step.id === stepId)
    const others = screen.steps.filter((entry) => entry.step.id !== stepId)
    const finishes =
      target !== undefined && !target.checked && others.every((entry) => entry.checked)
    setFinishedHere(finishes ? sessionKey : null)
    onToggle(stepId)
  }

  const currentId = screen.view === 'allDone' ? null : screen.current.id
  const listed = screen.steps.filter((entry) => entry.step.id !== currentId)
  const temporary = screen.steps.filter((entry) => entry.temporary)
  const full = temporary.length >= MAX_EXTRA_STEPS

  const editing =
    content?.type === 'edit'
      ? temporary.find((entry) => entry.step.id === content.stepId)?.step
      : undefined
  // Nothing to show while the layer is closed (the back button) or the step is gone.
  const sheet = !layer.open || (content?.type === 'edit' && editing === undefined) ? null : content
  useEffect(() => {
    if (layer.open && sheet === null) layer.hide()
  })

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-section p-4">
      <div className="flex flex-col gap-2">
        <PersonRow person={person} onOpenSettings={onOpenSettings} />
        <Header
          title={screen.header}
          transport={screen.transport}
          onSwitchTransport={onSwitchTransport}
        />
      </div>
      {screen.view === 'active' && (
        <div className="flex flex-col gap-1">
          <TimerDisc fraction={screen.remaining.fraction} text={screen.remaining.text} />
          <PaceRow pace={screen.pace} />
        </div>
      )}
      {screen.view === 'timeUp' && (
        <div className="flex flex-col items-center gap-2 py-6">
          {timeUpPicture !== null && <Picture name={timeUpPicture} size={96} />}
          <p className="text-center text-2xl font-bold">
            {timeUpPicture === null ? screen.message : textBesidePicture(screen.message)}
          </p>
        </div>
      )}
      {screen.view === 'allDone' ? (
        <Celebration kind={screen.occurrence.kind} justFinished={finishedHere === sessionKey} />
      ) : (
        <NuCard
          step={screen.current}
          temporary={temporary.some((entry) => entry.step.id === screen.current.id)}
          time={screen.nuTime}
          onDone={() => {
            toggle(screen.current.id)
          }}
        />
      )}
      <StepList
        steps={listed}
        onToggle={toggle}
        onRemove={(stepId) => {
          onRemoveExtra(stepId)
          // The row and its button are gone: keep the user's place below the list.
          addButton.current?.focus()
        }}
      />
      <div className="flex items-center gap-3">
        <Button
          ref={addButton}
          variant="ghost"
          size="touch"
          disabled={full}
          onClick={() => {
            setContent({ type: 'add' })
            layer.show()
          }}
        >
          {ONLY_TODAY_LABEL}
        </Button>
        {full && <p className="text-sm text-muted-foreground">{MAX_EXTRA_TEXT}</p>}
      </div>
      {sheet !== null && (
        <Sheet title={sheet.type === 'add' ? ADD_STEP_TITLE : EDIT_STEP_TITLE} onClose={layer.hide}>
          {sheet.type === 'add' && (
            <AddStepSheet
              kind={kind}
              onOwn={() => {
                const step = newStep(newId())
                onAddExtra(step)
                setContent({ type: 'edit', stepId: step.id })
              }}
              onPick={(suggestion) => {
                onAddExtra(stepFromSuggestion(newId(), suggestion))
                layer.hide()
              }}
            />
          )}
          {sheet.type === 'edit' && editing !== undefined && (
            <StepSheet
              key={editing.id}
              step={editing}
              focusText
              onChange={(patch) => {
                onUpdateExtra(editing.id, patch)
              }}
              onRemove={() => {
                layer.hide()
                onRemoveExtra(editing.id)
              }}
              onDone={layer.hide}
            />
          )}
        </Sheet>
      )}
    </main>
  )
}
