import { restArt, textBesidePicture } from '@/domain/art'
import { NO_ROUTINE_TEXT } from '@/domain/copy'
import type { Person } from '@/domain/model'
import type { ScreenState } from '@/domain/screen'
import { useArt } from '../art-context'
import { Picture } from '../Picture'
import { PersonRow } from './PersonRow'

/** No window is open: a greeting by name and when the next routine starts. */
export function RestView({
  person,
  screen,
  minuteOfDay,
  onOpenSettings,
}: {
  person: Person
  screen: Extract<ScreenState, { view: 'rest' }>
  /** Minutes since midnight: the picture is the day's or the night's. */
  minuteOfDay: number
  onOpenSettings: () => void
}) {
  const art = restArt(minuteOfDay, useArt())
  // Under a picture the texts stand without their emoji.
  const text = (value: string) => (art === null ? value : textBesidePicture(value))
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col p-4">
      <PersonRow person={person} onOpenSettings={onOpenSettings} />
      <div className="flex flex-1 flex-col items-center justify-center gap-4 pb-touch text-center">
        {art !== null && <Picture name={art} size={160} />}
        <h1 className="max-w-full text-nu leading-tight font-bold text-balance wrap-anywhere">
          {text(screen.greeting)}
        </h1>
        <p className="text-lg">{text(NO_ROUTINE_TEXT)}</p>
        {screen.next !== null && <p className="text-muted-foreground">{screen.next}</p>}
      </div>
    </main>
  )
}
