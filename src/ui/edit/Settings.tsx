import { Check } from 'lucide-react'
import { RadioGroup, Switch } from 'radix-ui'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  MAX_PEOPLE,
  THEMES,
  type Person,
  type PersonId,
  type PersonPatch,
  type Theme,
} from '@/domain/model'
import { canAddPerson, validateName } from '@/domain/people'
import { THEME_NAME } from '@/domain/themes'
import { Avatar } from '../people/Avatar'
import { AvatarPicker } from '../people/AvatarPicker'
import { Button } from '../primitives/button'
import { Field } from './Field'
import { useDraftField } from './use-draft-field'

/** "Inställningar": the toned-down last section of the editing screen, the same on every tab.
 * Holds "Du", "Ljud" and "Byt person", followed by `children` ("Säkerhetskopia"). */
export function Settings({
  people,
  current,
  soundOn,
  focusAddPerson = false,
  onSoundChange,
  onUpdate,
  onSwitch,
  onRemove,
  onAddPerson,
  children,
}: {
  people: Person[]
  current: Person
  soundOn: boolean
  /** Put focus on "+ Ny person": the user is back from the new-person screen. */
  focusAddPerson?: boolean
  onSoundChange: (on: boolean) => void
  onUpdate: (patch: PersonPatch) => void
  onSwitch: (id: PersonId) => void
  onRemove: (id: PersonId) => void
  onAddPerson: () => void
  children?: ReactNode
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="mt-4 flex flex-col gap-section border-t border-border pt-6"
    >
      <h2 id={headingId} className="text-sm font-bold text-muted-foreground">
        Inställningar
      </h2>
      <You person={current} onUpdate={onUpdate} />
      <SoundSwitch on={soundOn} onChange={onSoundChange} />
      <SwitchPerson
        people={people}
        currentId={current.id}
        focusAddPerson={focusAddPerson}
        onSwitch={onSwitch}
        onRemove={onRemove}
        onAddPerson={onAddPerson}
      />
      {children}
    </section>
  )
}

function You({ person, onUpdate }: { person: Person; onUpdate: (patch: PersonPatch) => void }) {
  const name = useDraftField(person.name, validateName, (value) => {
    onUpdate({ name: value })
  })
  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-lg font-bold">Du</h3>
      <Field label="Namn" field={name} type="text" autoComplete="off" autoCapitalize="words" />
      <AvatarPicker
        value={person.avatar}
        onChange={(avatar) => {
          onUpdate({ avatar })
        }}
      />
      <ThemePicker
        value={person.theme}
        onChange={(theme) => {
          onUpdate({ theme })
        }}
      />
    </div>
  )
}

/** "Ljud": one switch for both chimes. The whole row is the switch, so it is easy to hit. */
function SoundSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Switch.Root
      checked={on}
      onCheckedChange={onChange}
      className="group flex min-h-touch items-center justify-between gap-3 rounded-xl text-left text-lg font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      Ljud
      <span
        aria-hidden="true"
        className="flex h-8 w-14 shrink-0 items-center rounded-full border-2 border-input bg-muted p-0.5 group-data-[state=checked]:border-primary group-data-[state=checked]:bg-primary"
      >
        <Switch.Thumb className="size-6 rounded-full bg-card shadow-card transition-transform data-[state=checked]:translate-x-6 motion-reduce:transition-none" />
      </span>
    </Switch.Root>
  )
}

function isTheme(value: string): value is Theme {
  return (THEMES as readonly string[]).includes(value)
}

function ThemePicker({ value, onChange }: { value: Theme; onChange: (theme: Theme) => void }) {
  const labelId = useId()
  return (
    <div className="flex flex-col gap-2">
      <p id={labelId} className="text-sm text-muted-foreground">
        Tema
      </p>
      <RadioGroup.Root
        value={value}
        onValueChange={(next) => {
          if (isTheme(next)) onChange(next)
        }}
        aria-labelledby={labelId}
        className="grid grid-cols-3 gap-2"
      >
        {THEMES.map((theme) => (
          <RadioGroup.Item
            key={theme}
            value={theme}
            className="flex min-h-touch flex-col items-stretch gap-2 rounded-xl border-2 border-border bg-card p-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=checked]:border-primary data-[state=checked]:font-bold"
          >
            {/* The swatch carries the theme's own tokens: background, primary and timer. */}
            <span
              aria-hidden="true"
              data-direction={theme}
              className="flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-background"
            >
              <span className="size-5 rounded-full bg-primary" />
              <span className="size-5 rounded-full bg-timer" />
            </span>
            {THEME_NAME[theme]}
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  )
}

/** Where focus goes once the list has re-rendered, so it is never left on a removed control. */
type PendingFocus = { cancel: PersonId } | { remove: PersonId } | 'add' | null

function SwitchPerson({
  people,
  currentId,
  focusAddPerson,
  onSwitch,
  onRemove,
  onAddPerson,
}: {
  people: Person[]
  currentId: PersonId
  focusAddPerson: boolean
  onSwitch: (id: PersonId) => void
  onRemove: (id: PersonId) => void
  onAddPerson: () => void
}) {
  const [confirming, setConfirming] = useState<PersonId | null>(null)
  const pendingFocus = useRef<PendingFocus>(focusAddPerson ? 'add' : null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const removeButtons = useRef(new Map<PersonId, HTMLButtonElement>())
  const addButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const pending = pendingFocus.current
    if (pending === null) return
    pendingFocus.current = null
    if (pending === 'add') addButton.current?.focus()
    else if ('cancel' in pending) cancelButton.current?.focus()
    else removeButtons.current.get(pending.remove)?.focus()
  })

  const full = !canAddPerson(people)
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-lg font-bold">Byt person</h3>
      <ul className="flex flex-col gap-2">
        {people.map((person) => (
          <li
            key={person.id}
            className="flex flex-wrap items-center gap-2 rounded-xl bg-card p-2 shadow-card"
          >
            {confirming === person.id ? (
              <>
                <p className="w-full px-2 py-1">Ta bort {person.name}? Rutinerna försvinner.</p>
                <Button
                  variant="destructive"
                  size="touch"
                  // Solid: the tinted variant reads as disabled on the pale themes.
                  className="bg-destructive text-card hover:bg-destructive/90"
                  onClick={() => {
                    setConfirming(null)
                    pendingFocus.current = 'add'
                    onRemove(person.id)
                  }}
                >
                  Ja, ta bort
                </Button>
                <Button
                  ref={cancelButton}
                  variant="outline"
                  size="touch"
                  onClick={() => {
                    setConfirming(null)
                    pendingFocus.current = { remove: person.id }
                  }}
                >
                  Avbryt
                </Button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-current={person.id === currentId ? 'true' : undefined}
                  onClick={() => {
                    onSwitch(person.id)
                  }}
                  className="flex min-h-touch min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current]:font-bold"
                >
                  <Avatar id={person.avatar} />
                  <span className="min-w-0 flex-1 truncate">{person.name}</span>
                  {person.id === currentId && (
                    <Check aria-hidden="true" className="size-5 shrink-0 text-primary" />
                  )}
                </button>
                {people.length > 1 && (
                  <Button
                    ref={(element) => {
                      if (element) removeButtons.current.set(person.id, element)
                      else removeButtons.current.delete(person.id)
                    }}
                    variant="ghost"
                    size="touch"
                    className="text-destructive"
                    aria-label={`Ta bort ${person.name}`}
                    onClick={() => {
                      setConfirming(person.id)
                      pendingFocus.current = { cancel: person.id }
                    }}
                  >
                    Ta bort
                  </Button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-3">
        <Button
          ref={addButton}
          variant="secondary"
          size="touch"
          disabled={full}
          onClick={onAddPerson}
        >
          + Ny person
        </Button>
        {full && <p className="text-sm text-muted-foreground">Max {MAX_PEOPLE} personer</p>}
      </div>
    </div>
  )
}
