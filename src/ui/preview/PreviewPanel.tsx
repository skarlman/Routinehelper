import { useState } from 'react'
import { ROUTINE_NAME, WEEKDAY_NAME } from '@/domain/copy'
import {
  personDataSchema,
  ROUTINE_KINDS,
  settingsSchema,
  type PersonData,
  type RoutineKind,
  type Weekday,
} from '@/domain/model'
import { formatHHMM, parseHHMM, weekdayOf } from '@/domain/time'
import type { Clock } from '@/ports/clock'
import { KEYS, type StoragePort } from '@/ports/storage'
import { Button } from '../primitives/button'
import { useMinuteTick } from '../use-minute-tick'
import { jumpTarget, momentInWeek } from './jumps'
import type { PreviewState } from './preview-state'

const fieldClass =
  'min-h-touch rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

/** The routines the app is showing, read fresh so that jumps follow edits. Never backs up:
 * the app itself owns that. */
function readPersonData(storage: StoragePort): PersonData | null {
  const settings = storage.read(KEYS.settings, settingsSchema, { backup: false })
  if (!settings?.currentPersonId) return null
  return storage.read(KEYS.person(settings.currentPersonId), personDataSchema, { backup: false })
}

/** Development and e2e scaffolding: moves the app's clock and erases stored data. Inline and
 * non-modal; not part of production builds. */
export function PreviewPanel({
  storage,
  baseClock,
  clock,
  preview,
  onChange,
  onStartOver,
}: {
  storage: StoragePort
  baseClock: Clock
  /** The app's clock: `baseClock` plus the offset. */
  clock: Clock
  preview: PreviewState
  onChange: (next: PreviewState) => void
  onStartOver: () => void
}) {
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  useMinuteTick(clock)

  const now = clock.now()
  const data = open ? readPersonData(storage) : null

  const moveTo = (moment: Date) => {
    onChange({ ...preview, offsetMs: moment.getTime() - baseClock.now().getTime() })
  }
  const moveToWeekdayAndTime = (weekday: Weekday, time: string) => {
    if (parseHHMM(time) === null) return
    moveTo(momentInWeek(baseClock.now(), weekday, time))
  }
  const target = (kind: RoutineKind | 'rest') =>
    data === null ? null : jumpTarget(data, kind, clock.now())

  return (
    <aside
      aria-label="Förhandsvisning"
      className="mx-auto max-w-md bg-secondary text-secondary-foreground"
    >
      <Button
        variant="ghost"
        size="touch"
        aria-expanded={open}
        className="w-full justify-start text-sm"
        onClick={() => {
          setOpen(!open)
          setConfirming(false)
        }}
      >
        Förhandsvisning
      </Button>
      {open && (
        <div className="flex flex-col gap-4 p-4 pt-0 text-sm">
          <div className="flex gap-3">
            <label className="flex flex-1 flex-col gap-1">
              Veckodag
              <select
                className={fieldClass}
                value={weekdayOf(now)}
                onChange={(event) => {
                  moveToWeekdayAndTime(Number(event.target.value) as Weekday, formatHHMM(now))
                }}
              >
                {WEEKDAY_NAME.map((name, index) => (
                  <option key={name} value={index}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-1 flex-col gap-1">
              Klockslag
              <input
                type="time"
                className={fieldClass}
                value={formatHHMM(now)}
                onChange={(event) => {
                  moveToWeekdayAndTime(weekdayOf(now), event.target.value)
                }}
              />
            </label>
          </div>

          <Button
            variant="outline"
            size="touch"
            onClick={() => {
              onChange({ ...preview, offsetMs: 0 })
            }}
          >
            Följ riktig tid
          </Button>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1">Hoppa till</legend>
            <div className="flex flex-wrap gap-2">
              {[...ROUTINE_KINDS, 'rest' as const].map((kind) => {
                const moment = target(kind)
                return (
                  <Button
                    key={kind}
                    variant="outline"
                    size="touch"
                    disabled={moment === null}
                    onClick={() => {
                      if (moment !== null) moveTo(moment)
                    }}
                  >
                    {kind === 'rest' ? 'Vila' : ROUTINE_NAME[kind]}
                  </Button>
                )
              })}
            </div>
          </fieldset>

          {confirming ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="w-full">Radera allt?</p>
              <Button
                variant="destructive"
                size="touch"
                onClick={() => {
                  setConfirming(false)
                  onStartOver()
                }}
              >
                Ja, radera
              </Button>
              <Button
                variant="outline"
                size="touch"
                onClick={() => {
                  setConfirming(false)
                }}
              >
                Avbryt
              </Button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="touch"
              className="self-start"
              onClick={() => {
                setConfirming(true)
              }}
            >
              Börja om
            </Button>
          )}
        </div>
      )}
    </aside>
  )
}
