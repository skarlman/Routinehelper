import { Check, Info } from 'lucide-react'
import { RadioGroup } from 'radix-ui'
import { useId, type ReactNode, type Ref } from 'react'
import {
  END_WORD,
  fitLineText,
  TRANSPORT_FIELD,
  unfitText,
  WAKE_FIELD,
  WEEKDAY_NAME,
} from '@/domain/copy'
import { validateEndTime, validateWakeTime } from '@/domain/edit'
import { fitOf, noticedTransport } from '@/domain/fit'
import {
  TRANSPORTS,
  WEEKDAYS,
  type HHMM,
  type PersonData,
  type RoutineKind,
  type Transport,
  type Weekday,
} from '@/domain/model'
import { endTimeOn } from '@/domain/windows'
import { Field } from './Field'
import { useDraftField } from './use-draft-field'

/** The heading can take focus: the notice at the top of the tab leads here. */
const legendClass =
  'mb-3 rounded-sm text-lg font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

/** Under a set end time: how long the weekday's steps take and when to start at the latest,
 * or, when they do not fit between start and end, a calm notice with what can be changed.
 * With `quiet` the line is shown also for a time that does not fit: a morning shows the
 * notice once per weekday. Null for an empty time or a weekday without active steps, so the
 * field describes nothing. */
function fitNote(
  data: PersonData,
  kind: RoutineKind,
  weekday: Weekday,
  end: HHMM | null,
  quiet = false,
) {
  const fit = end === null ? null : fitOf(data, kind, weekday, end)
  if (fit === null || end === null) return null
  if (quiet || fit.fits || fit.start === null || fit.available === null) {
    return <p className="text-sm text-muted-foreground">{fitLineText(fit.work, fit.latestStart)}</p>
  }
  return (
    <p className="flex items-start gap-2 rounded-lg bg-accent p-2 text-sm text-accent-foreground">
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>
        {unfitText({ kind, work: fit.work, start: fit.start, end, available: fit.available })}
      </span>
    </p>
  )
}

/** One end time per weekday. An empty field means no routine that day. */
export function EndTimes({
  data,
  kind,
  onChange,
  ref,
}: {
  data: PersonData
  kind: RoutineKind
  onChange: (weekday: Weekday, value: HHMM | null) => void
  ref?: Ref<HTMLLegendElement>
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend ref={ref} tabIndex={-1} className={legendClass}>
        Tider
      </legend>
      <h3 className="text-sm text-muted-foreground">{END_WORD[kind]}</h3>
      {WEEKDAYS.map((weekday) => {
        const stored = endTimeOn(data, kind, weekday)
        return (
          <EndTimeField
            key={weekday}
            kind={kind}
            label={WEEKDAY_NAME[weekday]}
            stored={stored}
            description={fitNote(data, kind, weekday, stored)}
            onChange={(value) => {
              onChange(weekday, value)
            }}
          />
        )
      })}
    </fieldset>
  )
}

function EndTimeField({
  kind,
  label,
  stored,
  description,
  onChange,
}: {
  kind: RoutineKind
  label: string
  stored: HHMM | null
  description: ReactNode
  onChange: (value: HHMM | null) => void
}) {
  const field = useDraftField(stored ?? '', (input) => validateEndTime(kind, input), onChange)
  return <Field label={label} field={field} type="time" inline description={description} />
}

/** The morning's times: per weekday when the day starts, one leaving time for walking and one
 * for a ride, and, when both are set, which of them applies by default. No leaving time means
 * no morning routine that day. */
export function MorningTimes({
  data,
  onWakeChange,
  onTimeChange,
  onDefaultChange,
  ref,
}: {
  data: PersonData
  onWakeChange: (weekday: Weekday, value: HHMM | null) => void
  onTimeChange: (weekday: Weekday, transport: Transport, value: HHMM | null) => void
  onDefaultChange: (weekday: Weekday, transport: Transport) => void
  ref?: Ref<HTMLLegendElement>
}) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend ref={ref} tabIndex={-1} className={legendClass}>
        Tider
      </legend>
      <h3 className="text-sm text-muted-foreground">{END_WORD.morning}</h3>
      {WEEKDAYS.map((weekday) => {
        const day = data.morning.days[weekday]
        if (day === undefined) return null
        return (
          <fieldset key={weekday} className="flex flex-col gap-2 rounded-xl bg-card p-3">
            <legend className="float-left mb-2 w-full font-bold">{WEEKDAY_NAME[weekday]}</legend>
            <WakeField
              stored={day.wake}
              onChange={(value) => {
                onWakeChange(weekday, value)
              }}
            />
            {TRANSPORTS.map((transport) => (
              <MorningTimeField
                key={transport}
                transport={transport}
                stored={day[transport]}
                description={fitNote(
                  data,
                  'morning',
                  weekday,
                  day[transport],
                  transport !== noticedTransport(data, weekday),
                )}
                onChange={(value) => {
                  onTimeChange(weekday, transport, value)
                }}
              />
            ))}
            {day.walk !== null && day.drive !== null && (
              <DefaultTransport
                value={day.defaultTransport}
                onChange={(transport) => {
                  onDefaultChange(weekday, transport)
                }}
              />
            )}
          </fieldset>
        )
      })}
    </fieldset>
  )
}

function EmojiLabel({ emoji, label }: { emoji: string; label: string }) {
  return (
    <>
      <span aria-hidden="true">{emoji}</span> {label}
    </>
  )
}

function WakeField({
  stored,
  onChange,
}: {
  stored: HHMM | null
  onChange: (value: HHMM | null) => void
}) {
  const field = useDraftField(stored ?? '', validateWakeTime, onChange)
  return <Field label={<EmojiLabel {...WAKE_FIELD} />} field={field} type="time" inline />
}

function MorningTimeField({
  transport,
  stored,
  description,
  onChange,
}: {
  transport: Transport
  stored: HHMM | null
  description: ReactNode
  onChange: (value: HHMM | null) => void
}) {
  const field = useDraftField(stored ?? '', (input) => validateEndTime('morning', input), onChange)
  return (
    <Field
      label={<EmojiLabel {...TRANSPORT_FIELD[transport]} />}
      field={field}
      type="time"
      inline
      description={description}
    />
  )
}

function isTransport(value: string): value is Transport {
  return (TRANSPORTS as readonly string[]).includes(value)
}

function DefaultTransport({
  value,
  onChange,
}: {
  value: Transport
  onChange: (transport: Transport) => void
}) {
  const labelId = useId()
  return (
    <div className="grid grid-cols-2 items-center gap-x-3">
      <p id={labelId}>Standard</p>
      <RadioGroup.Root
        value={value}
        onValueChange={(next) => {
          if (isTransport(next)) onChange(next)
        }}
        aria-labelledby={labelId}
        className="grid grid-cols-2 gap-2"
      >
        {TRANSPORTS.map((transport) => (
          <RadioGroup.Item
            key={transport}
            value={transport}
            aria-label={TRANSPORT_FIELD[transport].label}
            className="flex min-h-touch min-w-touch items-center justify-center gap-1 rounded-lg border-2 border-border bg-background text-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=checked]:border-primary data-[state=checked]:bg-secondary"
          >
            <RadioGroup.Indicator>
              <Check aria-hidden="true" className="size-4 text-primary" />
            </RadioGroup.Indicator>
            <span aria-hidden="true">{TRANSPORT_FIELD[transport].emoji}</span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  )
}
