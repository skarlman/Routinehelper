import { RadioGroup } from 'radix-ui'
import { useId } from 'react'
import { avatarArt } from '@/domain/art'
import { AVATARS } from '@/domain/avatars'
import { useArt } from '../art-context'
import { Picture } from '../Picture'

/** "Välj en bild": the avatars as one radio group. `value` is an avatar id. */
export function AvatarPicker({
  value,
  onChange,
}: {
  value: string
  onChange: (avatarId: string) => void
}) {
  const labelId = useId()
  const has = useArt()
  return (
    <div className="flex flex-col gap-2">
      <p id={labelId} className="text-sm text-muted-foreground">
        Välj en bild
      </p>
      <RadioGroup.Root
        value={value}
        onValueChange={onChange}
        aria-labelledby={labelId}
        className="grid grid-cols-4 gap-2"
      >
        {AVATARS.map((avatar) => {
          const art = avatarArt(avatar.id, has)
          return (
            <RadioGroup.Item
              key={avatar.id}
              value={avatar.id}
              aria-label={avatar.name}
              className="grid min-h-touch place-items-center rounded-xl border-2 border-border bg-card py-2 text-3xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=checked]:border-primary data-[state=checked]:bg-accent"
            >
              {art === null ? (
                <span aria-hidden="true">{avatar.emoji}</span>
              ) : (
                <Picture name={art} size={48} />
              )}
            </RadioGroup.Item>
          )
        })}
      </RadioGroup.Root>
    </div>
  )
}
