import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react'
import { welcomeArt } from '@/domain/art'
import { FIRST_AVATAR_ID } from '@/domain/avatars'
import { validateName } from '@/domain/people'
import { useArt } from '../art-context'
import { Field } from '../edit/Field'
import { Picture } from '../Picture'
import { AvatarPicker } from '../people/AvatarPicker'
import { Button } from '../primitives/button'

/** The first screen of a new person: name and picture. Nothing is stored until "Börja".
 * With `onCancel` (a new person added from the settings) the heading is "Ny person" and there
 * is also "Avbryt". */
export function WelcomeScreen({
  onStart,
  onCancel,
}: {
  /** Called with the validated (trimmed) name and the chosen avatar id. */
  onStart: (name: string, avatarId: string) => void
  onCancel?: () => void
}) {
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState(FIRST_AVATAR_ID)
  const [error, setError] = useState<string | null>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const formId = useId()
  const art = welcomeArt(useArt())
  // Opened from the settings, the screen replaces the one that had focus: move it to the
  // heading, so that it is announced. (Not the field: that would raise the keyboard at once.)
  const openedFromSettings = onCancel !== undefined
  useEffect(() => {
    if (openedFromSettings) heading.current?.focus()
  }, [openedFromSettings])

  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    const result = validateName(name)
    if (result.ok) {
      onStart(result.value, avatar)
      return
    }
    setError(result.message)
    nameInput.current?.focus()
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-section p-4 pt-8">
      {art !== null && !openedFromSettings && (
        <Picture name={art} size={96} className="self-center" />
      )}
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-center text-nu leading-tight font-bold outline-none"
      >
        {openedFromSettings ? 'Ny person' : 'Välkommen! 🌿'}
      </h1>
      {/* The form holds only the name field, so that Enter in it starts; the button below
          belongs to it through the `form` attribute. */}
      <form id={formId} noValidate onSubmit={submit}>
        <Field
          ref={nameInput}
          label="Vad heter du?"
          prominent
          field={{
            value: name,
            error,
            change: (input) => {
              setName(input)
              // Once the message is showing it follows the typing; it first appears on "Börja".
              if (error !== null) {
                const result = validateName(input)
                setError(result.ok ? null : result.message)
              }
            },
            blur: () => undefined,
          }}
          type="text"
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
        />
      </form>
      <AvatarPicker value={avatar} onChange={setAvatar} />
      <div className="mt-auto flex flex-col gap-2 pb-4">
        <Button type="submit" form={formId} size="primary" className="w-full">
          Börja
        </Button>
        {onCancel && (
          <Button variant="ghost" size="touch" className="w-full" onClick={onCancel}>
            Avbryt
          </Button>
        )}
      </div>
    </main>
  )
}
