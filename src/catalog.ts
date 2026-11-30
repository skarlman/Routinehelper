import type { Suggestion } from './domain/edit'
import type { HHMM, RoutineKind } from './domain/model'

/** A suggestion in the catalog. Copied into user data, never referenced from it. */
export type CatalogStep = Suggestion

export interface DefaultRoutines {
  /** Index = Weekday (0 = Monday). */
  morning: {
    stepIds: string[]
    wake: (HHMM | null)[]
    walk: (HHMM | null)[]
    drive: (HHMM | null)[]
  }
  afternoon: { stepIds: string[]; endTimes: (HHMM | null)[] }
  evening: { stepIds: string[]; endTimes: (HHMM | null)[] }
}

function entry(
  kind: RoutineKind,
  id: string,
  emoji: string,
  text: string,
  minutes: number,
): CatalogStep {
  return { id: `${kind}-${id}`, emoji, text, minutes, kind }
}

/** Generic suggestions for an ordinary school family. Free to change in any deploy: stored
 * routines hold copies. */
export const CATALOG: CatalogStep[] = [
  entry('morning', 'get-up', '⏰', 'Upp ur sängen', 2),
  entry('morning', 'toilet', '🚽', 'Gå på toaletten', 3),
  entry('morning', 'get-dressed', '👕', 'Klä på dig', 5),
  entry('morning', 'breakfast', '🥣', 'Ät frukost', 15),
  entry('morning', 'medicine', '💊', 'Ta medicin', 1),
  entry('morning', 'clear-dishes', '🍽️', 'Ta undan disken', 2),
  entry('morning', 'brush-teeth', '🪥', 'Borsta tänderna', 3),
  entry('morning', 'brush-hair', '💇', 'Borsta håret', 2),
  entry('morning', 'check-bag', '🎒', 'Kolla skolväskan', 3),
  entry('morning', 'shoes-and-jacket', '🧥', 'Skor och jacka på och gå', 5),

  entry('afternoon', 'hang-up-jacket', '🧥', 'Häng av jacka och skor', 2),
  entry('afternoon', 'unpack-bag', '🎒', 'Packa upp skolväskan', 3),
  entry('afternoon', 'hand-over-notes', '📝', 'Lämna lappar till en vuxen', 2),
  entry('afternoon', 'snack', '🍎', 'Ät mellanmål', 15),
  entry('afternoon', 'homework', '📚', 'Gör läxan', 20),

  entry('evening', 'supper', '🥪', 'Ät kvällsmat', 15),
  entry('evening', 'medicine', '💊', 'Ta medicin', 1),
  entry('evening', 'pack-bag', '🎒', 'Packa skolväskan', 5),
  entry('evening', 'clothes-for-tomorrow', '👖', 'Ta fram kläder till imorgon', 5),
  entry('evening', 'charge-phone', '🔌', 'Ladda mobilen', 2),
  entry('evening', 'pyjamas', '🩳', 'Pyjamas på', 5),
  entry('evening', 'brush-teeth', '🪥', 'Borsta tänderna', 3),
  entry('evening', 'wind-down', '📖', 'Varva ner', 10),
  entry('evening', 'go-to-bed', '🛏️', 'Gå och lägg dig', 5),

  // Extras to add yourself.
  entry('evening', 'gym-bag', '👟', 'Gympapåse', 3),
  entry('afternoon', 'practice-instrument', '🎵', 'Öva instrument', 15),
  entry('evening', 'shower', '🚿', 'Duscha', 10),
  entry('morning', 'bring-fruit', '🍎', 'Ta med frukt', 1),
  entry('evening', 'library-book', '📕', 'Biblioteksbok', 2),
  entry('morning', 'mittens-and-hat', '🧤', 'Vantar och mössa', 2),
  entry('morning', 'key', '🔑', 'Nyckel', 1),
  entry('morning', 'phone-in-pocket', '📱', 'Mobilen i fickan', 1),
]

const WEEKDAYS_ONLY = (time: HHMM): (HHMM | null)[] => [time, time, time, time, time, null, null]

/** Placeholder times: each person sets their own. */
export const DEFAULT_ROUTINES: DefaultRoutines = {
  morning: {
    stepIds: [
      'morning-get-up',
      'morning-toilet',
      'morning-get-dressed',
      'morning-breakfast',
      'morning-medicine',
      'morning-clear-dishes',
      'morning-brush-teeth',
      'morning-brush-hair',
      'morning-check-bag',
      'morning-shoes-and-jacket',
    ],
    // Weekends have a wake-up time but no leaving time, so no morning routine.
    wake: ['06:50', '06:50', '06:50', '06:50', '06:50', '07:30', '07:30'],
    walk: WEEKDAYS_ONLY('08:00'),
    drive: WEEKDAYS_ONLY('08:15'),
  },
  afternoon: {
    stepIds: [
      'afternoon-hang-up-jacket',
      'afternoon-unpack-bag',
      'afternoon-hand-over-notes',
      'afternoon-snack',
      'afternoon-homework',
    ],
    endTimes: WEEKDAYS_ONLY('17:00'),
  },
  evening: {
    stepIds: [
      'evening-supper',
      'evening-medicine',
      'evening-pack-bag',
      'evening-clothes-for-tomorrow',
      'evening-charge-phone',
      'evening-pyjamas',
      'evening-brush-teeth',
      'evening-wind-down',
      'evening-go-to-bed',
    ],
    // Sunday–Thursday: the evenings before a school day.
    endTimes: ['20:30', '20:30', '20:30', '20:30', null, null, '20:30'],
  },
}
