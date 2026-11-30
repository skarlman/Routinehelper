import { avatarArt } from '@/domain/art'
import { avatarOf } from '@/domain/avatars'
import { cn } from '@/lib/utils'
import { useArt } from '../art-context'
import { Picture } from '../Picture'

/** A person's picture. Decorative: the name is always next to it. */
export function Avatar({ id, className }: { id: string; className?: string }) {
  const art = avatarArt(id, useArt())
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-touch shrink-0 place-items-center rounded-full bg-accent text-2xl',
        className,
      )}
    >
      {art === null ? avatarOf(id).emoji : <Picture name={art} size={40} />}
    </span>
  )
}
