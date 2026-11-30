import { CATALOG } from '@/catalog'
import { suggestionArt } from '@/domain/art'
import { OWN_STEP_LABEL } from '@/domain/copy'
import { suggestionsFor, type Suggestion } from '@/domain/edit'
import type { RoutineKind } from '@/domain/model'
import { useArt } from '../art-context'
import { Picture } from '../Picture'
import { Button } from '../primitives/button'

/** The content of the sheet "Lägg till steg": an own step first, then the catalog's
 * suggestions with the routine's own kind first. */
export function AddStepSheet({
  kind,
  onOwn,
  onPick,
}: {
  kind: RoutineKind
  onOwn: () => void
  onPick: (suggestion: Suggestion) => void
}) {
  const has = useArt()
  return (
    <>
      <Button variant="secondary" size="touch" className="justify-start" onClick={onOwn}>
        {OWN_STEP_LABEL}
      </Button>
      <ul className="grid grid-cols-2 gap-2">
        {suggestionsFor(CATALOG, kind).map((suggestion) => {
          const art = suggestionArt(suggestion, has)
          return (
            <li key={suggestion.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(suggestion)
                }}
                className="flex min-h-touch w-full items-center gap-2 rounded-xl bg-card px-3 py-2 text-left text-card-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                {art === null ? (
                  <span aria-hidden="true" className="text-2xl">
                    {suggestion.emoji}
                  </span>
                ) : (
                  <Picture name={art} size={32} />
                )}
                <span className="flex-1">{suggestion.text}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}
