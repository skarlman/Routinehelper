import { Settings } from 'lucide-react'
import type { Person } from '@/domain/model'
import { Avatar } from '../people/Avatar'
import { Button } from '../primitives/button'

/** Who is using the app, and the gear that opens editing. One line: a long name is cut. */
export function PersonRow({
  person,
  onOpenSettings,
}: {
  person: Person
  onOpenSettings: () => void
}) {
  return (
    <div className="flex items-center gap-3">
      <Avatar id={person.avatar} />
      <p className="min-w-0 flex-1 truncate">{person.name}</p>
      <Button variant="ghost" size="icon-touch" aria-label="Inställningar" onClick={onOpenSettings}>
        <Settings aria-hidden="true" className="size-6" />
      </Button>
    </div>
  )
}
