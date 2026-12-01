// Relative imports here and in model, time and pace carry ".ts": the e2e specs import this file
// under the Node tsconfig, which needs explicit extensions.
import type { HHMM, RoutineKind, Transport, Weekday } from './model.ts'
import type { Pace } from './pace.ts'

/** Swedish copy shared by the domain's texts and the views. Short and shame-free. */
export const ROUTINE_NAME: Record<RoutineKind, string> = {
  morning: 'Morgon',
  afternoon: 'Eftermiddag',
  evening: 'Kväll',
}

/** What the end time means for each routine: "Iväg 07:30", "Klart 17:00", "Släck 20:30". */
export const END_WORD: Record<RoutineKind, string> = {
  morning: 'Iväg',
  afternoon: 'Klart',
  evening: 'Släck',
}

/** Shown instead of the timer once the end time has passed and steps remain. */
export const TIME_UP_TEXT: Record<RoutineKind, string> = {
  morning: 'Dags att gå 🎒',
  afternoon: 'Snart kvällsdags 🌤️',
  evening: 'Dags att sova 🌙',
}

/** Index = Weekday (0 = Monday). */
export const WEEKDAY_NAME = [
  'Måndag',
  'Tisdag',
  'Onsdag',
  'Torsdag',
  'Fredag',
  'Lördag',
  'Söndag',
] as const

/** The weekday toggles in editing: "M T O T F L S". */
export const WEEKDAY_LETTER = ['M', 'T', 'O', 'T', 'F', 'L', 'S'] as const

const WEEKDAY_SHORT = ['mån', 'tis', 'ons', 'tors', 'fre', 'lör', 'sön'] as const

/** "Alla dagar", or the active days as short names: "mån, tis". */
export function activeDaysText(days: boolean[]): string {
  const active = WEEKDAY_SHORT.filter((_, index) => days[index] === true)
  return active.length === WEEKDAY_SHORT.length ? 'Alla dagar' : active.join(', ')
}

/** How the morning's transport is shown in the Nu view. */
export const TRANSPORT_TEXT: Record<Transport, string> = {
  walk: '🚶 Du går',
  drive: '🚗 Skjuts',
}

/** The accessible name of the button that switches away from each transport. */
export const TRANSPORT_SWITCH_LABEL: Record<Transport, string> = {
  walk: 'Du går. Byt till skjuts',
  drive: 'Skjuts. Byt till att gå',
}

/** The two morning time fields in editing. */
export const TRANSPORT_FIELD: Record<Transport, { emoji: string; label: string }> = {
  walk: { emoji: '🚶', label: 'Går själv' },
  drive: { emoji: '🚗', label: 'Skjuts' },
}

/** The wake-up field of a morning weekday in editing. */
export const WAKE_FIELD = { emoji: '⏰', label: 'Vaknar' }

/** The pace row under the timer: forward-looking, two friendly states, no numbers. */
export const PACE_TEXT: Record<Pace, string> = {
  onTrack: 'Du är på god väg 🌿',
  tight: 'Bra läge att gå vidare 🍃',
}
/** The accessible name of the pace row. */
export const PACE_LABEL = 'Takt'

/** Before the Nu card's time line when there is less time than the step takes: the leaf of
 * the pace row, never a warning sign. */
export const NU_SHORT_MARK = '🍃'
/** The Nu card's time line once the step's latest finish time has come: forward-looking, no
 * clock time and no minutes behind. */
export const NU_MOVE_ON_TEXT = 'Dags för nästa steg snart'

/** Under an end time in editing: "Stegen tar 41 min · börja senast 06:49". Only the work
 * when there is no latest start that day. */
export function fitLineText(work: number, latestStart: HHMM | null): string {
  const takes = `Stegen tar ${String(work)} min`
  return latestStart === null ? takes : `${takes} · börja senast ${latestStart}`
}

/** What can be changed when the steps do not fit. A morning starts at the wake-up time, which
 * can move; an afternoon and an evening start when they appear. */
const UNFIT_ADVICE: Record<RoutineKind, string> = {
  morning: 'Du kan vakna tidigare, gå senare eller ta bort ett steg.',
  afternoon: 'Du kan sluta senare eller ta bort ett steg.',
  evening: 'Du kan sluta senare eller ta bort ett steg.',
}

/** Instead of the line when the steps do not fit between start and end. */
export function unfitText(fit: {
  kind: RoutineKind
  work: number
  start: HHMM
  end: HHMM
  available: number
}): string {
  return (
    `Stegen tar ${String(fit.work)} min. Mellan ${fit.start} och ${fit.end} finns ` +
    `${String(fit.available)} min. ${UNFIT_ADVICE[fit.kind]}`
  )
}

/** The notice at the top of a tab, the weekdays as a short list of labels:
 * "Tisdag · Torsdag: stegen ryms inte riktigt. Titta under Tider." */
export function unfitDaysText(weekdays: Weekday[]): string {
  const names = weekdays.map((weekday) => WEEKDAY_NAME[weekday]).join(' · ')
  return `${names}: stegen ryms inte riktigt. Titta under Tider.`
}

export const NO_ROUTINE_TEXT = 'Ingen rutin just nu 🌿'
export const ALL_DONE_TEXT = 'Allt klart! Bra jobbat 🌟'

/** Shown once when stored routines could not be read and the defaults took their place. */
export const DATA_NOTICE_TEXT =
  'Något gick snett med dina rutiner. Vi har börjat om med standardrutinerna.'
/** Shown once per session when storage rejects a write. */
export const SAVE_NOTICE_TEXT =
  'Det går inte att spara just nu. Dina ändringar finns kvar tills du stänger appen.'

/** Shown instead of everything else when the stored routines come from a newer version of
 * the app than the one that is running (an old tab, or a phone that has not updated yet). */
export const UPDATE_NEEDED_TEXT = 'Appen har fått en ny version. Ladda om för att fortsätta.'
export const RELOAD_LABEL = 'Ladda om'

/** "Säkerhetskopia" in the settings: export and import of the current person's routines. */
export const BACKUP_TITLE = 'Säkerhetskopia'
export const EXPORT_LABEL = 'Exportera'
export const IMPORT_LABEL = 'Importera'
export const EXPORTED_TEXT = 'Exporterat ✓'
export const IMPORTED_TEXT = 'Importerat ✓'
export const IMPORT_TOO_LARGE_TEXT = 'Filen är för stor.'
export const IMPORT_UNREADABLE_TEXT = 'Det gick inte att läsa filen.'
export const IMPORT_NEWER_TEXT = 'Filen kommer från en nyare version av appen.'
export const IMPORT_CONFIRM_TEXT = 'Byt ut dina rutiner mot filens?'
export const IMPORT_CONFIRM_YES = 'Ja, byt ut'
export const IMPORT_CONFIRM_NO = 'Avbryt'

/** Editing: the sheets, the list and the toast. */
export const EDIT_STEP_TITLE = 'Ändra steg'
export const ADD_STEP_TITLE = 'Lägg till steg'
export const OWN_STEP_LABEL = '✏️ Eget steg'
export const ADD_STEP_LABEL = '+ Lägg till'
export const DONE_LABEL = 'Klar'
export const REMOVE_LABEL = 'Ta bort'
export const EMPTY_ROUTINE_TEXT = 'Inga steg än. Lägg till ett så visas rutinen 🌱'
export const REMOVED_TEXT = 'Borttaget'
export const COPIED_TEXT = 'Kopierat'
export const UNDO_LABEL = 'Ångra'
export const COPY_MONDAY_LABEL = 'Kopiera måndag till alla vardagar'

/** Temporary steps in the Nu view. */
export const ONLY_TODAY_LABEL = '+ Bara idag'
export const ONLY_TODAY_TAG = 'bara idag'
export const MAX_EXTRA_TEXT = 'Max 10 extra steg'

/** The accessible name of a step's drag handle. */
export function moveLabel(text: string): string {
  return `Flytta ${text}`
}

/** The accessible name of the button that removes a temporary step. */
export function removeLabel(text: string): string {
  return `Ta bort ${text}`
}

/** How a move in the list is announced: "Klä på dig, plats 3 av 10". */
export function positionText(text: string, position: number, total: number): string {
  return `${text}, plats ${String(position)} av ${String(total)}`
}
