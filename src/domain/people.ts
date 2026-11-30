import type { Validation } from './edit'
import {
  cleanName,
  MAX_PEOPLE,
  NAME_MAX,
  type Person,
  type PersonId,
  type PersonPatch,
} from './model'
import { DEFAULT_THEME } from './themes'

/** 1–20 characters after cleaning (see `cleanName`). Message: "Skriv 1–20 tecken". */
export function validateName(input: string): Validation<string> {
  const value = cleanName(input)
  if (value.length < 1 || value.length > NAME_MAX) {
    return { ok: false, message: `Skriv 1–${String(NAME_MAX)} tecken` }
  }
  return { ok: true, value }
}

/** A new person in the default theme. `name` is a value `validateName` accepted. */
export function createPerson(id: PersonId, name: string, avatar: string): Person {
  return { id, name, avatar, theme: DEFAULT_THEME }
}

export function canAddPerson(people: Person[]): boolean {
  return people.length < MAX_PEOPLE
}

export function updatePerson(people: Person[], id: PersonId, patch: PersonPatch): Person[] {
  return people.map((person) => (person.id === id ? { ...person, ...patch } : person))
}

/** Removes a person. When the current person is removed, the first remaining one becomes
 * current. The last remaining person cannot be removed. */
export function removePerson(
  people: Person[],
  currentId: PersonId,
  id: PersonId,
): { people: Person[]; currentId: PersonId } {
  const remaining = people.filter((person) => person.id !== id)
  const first = remaining[0]
  if (first === undefined) return { people, currentId }
  return { people: remaining, currentId: currentId === id ? first.id : currentId }
}
