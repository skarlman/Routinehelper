import { cn } from '@/lib/utils'
import { artUrl } from './art-context'

/** A picture from public/art/. Decorative: the name or text is always next to it. The fixed
 * size keeps the layout still while it loads. */
export function Picture({
  name,
  size,
  className,
}: {
  /** A file name from the art manifest. */
  name: string
  /** Width and height in CSS pixels. */
  size: number
  className?: string
}) {
  return (
    <img
      src={artUrl(name)}
      alt=""
      width={size}
      height={size}
      draggable={false}
      className={cn('shrink-0 select-none', className)}
    />
  )
}
