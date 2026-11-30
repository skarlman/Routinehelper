import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CATALOG } from '@/catalog'
import { textBesidePicture } from '@/domain/art'
import { AVATARS } from '@/domain/avatars'
import { ADD_STEP_TITLE, EDIT_STEP_TITLE, ONLY_TODAY_LABEL, TIME_UP_TEXT } from '@/domain/copy'
import { createMemoryStorage } from '@/ports/storage-fake'
import { aPerson, aPersonData, aSession, aStep, at, sessionKey } from '@/test/builders'
import {
  restoreEnvironment,
  snapshot,
  startApp,
  stubReducedMotion,
  type StartOptions,
} from '@/test/render-app'

afterEach(restoreEnvironment)

// Criteria 70-74: pictures from public/art/, looked up through the manifest only. Every test
// that wants pictures passes the manifest as `art`; the default is empty, so the emoji show.

/** The file name of an art URL: "<base>art/<name>" -> "<name>". */
const artName = (url: string | null): string | null => /art\/([^/]+)$/.exec(url ?? '')?.[1] ?? null
/** The art pictures (img elements) under `root`. They are decorative (alt=""), so they have no
 * role to query by. */
const images = (root: ParentNode = document.body) => Array.from(root.querySelectorAll('img'))
const imageNames = (root: ParentNode = document.body) =>
  images(root).map((image) => artName(image.getAttribute('src')))

const nuCard = () => screen.getByRole('region', { name: 'Nu' })
const addSheet = () => screen.getByRole('dialog', { name: ADD_STEP_TITLE })
const listRow = (text: string): HTMLElement => {
  const row = screen.getByRole('checkbox', { name: new RegExp(text) }).closest('li')
  if (row === null) throw new Error(`"${text}" is not in a list item`)
  return row
}
const buttonWith = (root: HTMLElement, text: string): HTMLElement => {
  const [button] = within(root).getAllByRole('button', { name: (name) => name.includes(text) })
  if (button === undefined) throw new Error(`No button with "${text}"`)
  return button
}

const entry = (id: string) => {
  const found = CATALOG.find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`No catalog entry ${id}`)
  return found
}

/** A step copied from the catalog, the way adding a suggestion makes it. */
const fromCatalog = (id: string, stepId: string) =>
  aStep().withId(stepId).withEmoji(entry(id).emoji).withText(entry(id).text).withCatalogId(id)

const mondayMorning = () => aPersonData().withEndTime('morning', 'mon', '07:30')

describe('the welcome screen (115)', () => {
  it('shows the welcome picture when it is in the manifest', () => {
    startApp({ now: at('mon', '07:07'), storage: createMemoryStorage(), art: ['welcome.webp'] })

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(imageNames()).toEqual(['welcome.webp'])
  })

  it('shows no picture when the welcome picture is not in the manifest', () => {
    startApp({ now: at('mon', '07:07'), storage: createMemoryStorage(), art: [] })

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(images()).toEqual([])
  })
})

describe('avatars (115)', () => {
  const allAvatars = AVATARS.map((avatar) => `avatar-${avatar.id}.webp`)

  it('shows each avatar picture in the picker instead of its emoji', () => {
    startApp({ now: at('mon', '07:07'), storage: createMemoryStorage(), art: allAvatars })

    for (const avatar of AVATARS) {
      const radio = screen.getByRole('radio', { name: avatar.name })
      expect(imageNames(radio)).toEqual([`avatar-${avatar.id}.webp`])
      expect(within(radio).queryByText(avatar.emoji)).not.toBeInTheDocument()
    }
  })

  it('shows the emoji in the picker for an avatar whose picture is not in the manifest', () => {
    startApp({ now: at('mon', '07:07'), storage: createMemoryStorage(), art: ['avatar-fox.webp'] })

    const fox = AVATARS.find((avatar) => avatar.id === 'fox')
    const bear = AVATARS.find((avatar) => avatar.id === 'bear')
    if (fox === undefined || bear === undefined) throw new Error('Avatars changed')
    expect(imageNames(screen.getByRole('radio', { name: fox.name }))).toEqual(['avatar-fox.webp'])
    const bearRadio = screen.getByRole('radio', { name: bear.name })
    expect(images(bearRadio)).toEqual([])
    expect(within(bearRadio).getByText(bear.emoji)).toBeInTheDocument()
  })

  it('shows the picture of the current person in the person row instead of the emoji', () => {
    startApp({
      now: at('mon', '12:00'),
      people: [{ person: aPerson().withAvatar('bear').build(), data: aPersonData().build() }],
      art: ['avatar-bear.webp'],
    })

    const row = screen.getByText('Alex', { selector: 'p' }).parentElement
    if (row === null) throw new Error('The person row has no parent')
    expect(imageNames(row)).toEqual(['avatar-bear.webp'])
    expect(within(row).queryByText('🐻')).not.toBeInTheDocument()
  })

  it('shows the emoji in the person row when the picture is not in the manifest', () => {
    startApp({
      now: at('mon', '12:00'),
      people: [{ person: aPerson().withAvatar('bear').build(), data: aPersonData().build() }],
      art: [],
    })

    expect(images()).toEqual([])
    expect(screen.getByText('🐻')).toBeInTheDocument()
  })

  it('shows the pictures of everybody in the list of people in the settings', async () => {
    const data = aPersonData().build()
    const { user } = startApp({
      now: at('mon', '12:00'),
      people: [
        { person: aPerson().withAvatar('fox').build(), data },
        { person: aPerson().withId('person-2').withName('Sam').withAvatar('bear').build(), data },
      ],
      art: ['avatar-fox.webp', 'avatar-bear.webp'],
    })

    await user.click(screen.getByRole('button', { name: 'Inställningar' }))

    const sam = buttonWith(document.body, 'Sam')
    expect(imageNames(sam)).toEqual(['avatar-bear.webp'])
    expect(within(sam).queryByText('🐻')).not.toBeInTheDocument()
  })
})

describe('step pictures on the Nu card and in the list (116)', () => {
  const art = [
    'step-morning-get-up.webp',
    'step-morning-toilet.webp',
    'step-morning-get-dressed.webp',
  ]
  const data = () =>
    mondayMorning()
      .withSteps('morning', [
        fromCatalog('morning-get-up', 'c1').build(),
        fromCatalog('morning-toilet', 'c2').build(),
        // The emoji was edited after the step was copied: the emoji shows, not the picture.
        fromCatalog('morning-get-dressed', 'c3').withEmoji('🎩').build(),
        // Not from the catalog at all.
        aStep().withId('c4').withEmoji('🧸').withText('Gosedjuret').build(),
      ])
      .build()
  const start = (overrides: Partial<StartOptions> = {}) =>
    startApp({ now: at('mon', '07:00'), data: data(), art, ...overrides })

  it('shows the picture of a catalog step with an unchanged emoji on the Nu card', () => {
    start()

    expect(imageNames(nuCard())).toEqual(['step-morning-get-up.webp'])
    expect(within(nuCard()).queryByText(entry('morning-get-up').emoji)).not.toBeInTheDocument()
  })

  it('shows the picture in the list row of a catalog step with an unchanged emoji', () => {
    start()

    const row = listRow(entry('morning-toilet').text)
    expect(imageNames(row)).toEqual(['step-morning-toilet.webp'])
    expect(within(row).queryByText(entry('morning-toilet').emoji)).not.toBeInTheDocument()
  })

  it('shows the emoji for a catalog step whose emoji was edited', () => {
    start()

    const row = listRow(entry('morning-get-dressed').text)
    expect(images(row)).toEqual([])
    expect(within(row).getByText('🎩')).toBeInTheDocument()
  })

  it('shows the emoji for a step that has no catalogId', () => {
    start()

    const row = listRow('Gosedjuret')
    expect(images(row)).toEqual([])
    expect(within(row).getByText('🧸')).toBeInTheDocument()
  })

  it('shows the emoji when the picture of a catalog step is not in the manifest', () => {
    start({ art: [] })

    expect(images()).toEqual([])
    expect(within(nuCard()).getByText(entry('morning-get-up').emoji)).toBeInTheDocument()
    expect(
      within(listRow(entry('morning-toilet').text)).getByText(entry('morning-toilet').emoji),
    ).toBeInTheDocument()
  })

  it('shows the picture of a temporary catalog step in the list', () => {
    const extra = fromCatalog('morning-toilet', 'x1').build()
    startApp({
      now: at('mon', '07:00'),
      data: mondayMorning().build(),
      session: { ...aSession(sessionKey('mon', 'morning'), []), extraSteps: [extra] },
      art: ['step-morning-toilet.webp'],
    })

    expect(imageNames(listRow(entry('morning-toilet').text))).toEqual(['step-morning-toilet.webp'])
  })
})

describe('step pictures in the suggestion grid (116)', () => {
  const openSheet = async (art: readonly string[]) => {
    const started = startApp({ now: at('mon', '07:00'), data: mondayMorning().build(), art })
    await started.user.click(screen.getByRole('button', { name: ONLY_TODAY_LABEL }))
    return started
  }

  it('shows the picture of a suggestion that is in the manifest instead of its emoji', async () => {
    await openSheet(['step-morning-get-up.webp'])

    const button = buttonWith(addSheet(), entry('morning-get-up').text)
    expect(imageNames(button)).toEqual(['step-morning-get-up.webp'])
    expect(within(button).queryByText(entry('morning-get-up').emoji)).not.toBeInTheDocument()
  })

  it('shows the emoji for a suggestion whose picture is not in the manifest', async () => {
    await openSheet(['step-morning-get-up.webp'])

    const button = buttonWith(addSheet(), entry('morning-toilet').text)
    expect(images(button)).toEqual([])
    expect(within(button).getByText(entry('morning-toilet').emoji)).toBeInTheDocument()
  })

  it('shows only emoji in the grid when the manifest is empty', async () => {
    await openSheet([])

    expect(images(addSheet())).toEqual([])
    expect(
      within(buttonWith(addSheet(), entry('morning-get-up').text)).getByText(
        entry('morning-get-up').emoji,
      ),
    ).toBeInTheDocument()
  })
})

describe('the emoji field and stored data (116)', () => {
  it('always holds the emoji in "Ändra steg", also for a step that shows a picture', async () => {
    const data = mondayMorning()
      .withSteps('morning', [fromCatalog('morning-get-up', 'c1').build()])
      .build()
    const { user } = startApp({ now: at('mon', '12:00'), data, art: ['step-morning-get-up.webp'] })
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))

    await user.click(buttonWith(document.body, entry('morning-get-up').text))

    const sheet = screen.getByRole('dialog', { name: EDIT_STEP_TITLE })
    expect(within(sheet).getByRole('textbox', { name: 'Emoji' })).toHaveValue(
      entry('morning-get-up').emoji,
    )
  })

  it('stores exactly the same data with art as without', async () => {
    const run = async (art: readonly string[]) => {
      let count = 0
      const { user, storage } = startApp({
        now: at('mon', '07:00'),
        data: mondayMorning()
          .withSteps('morning', [
            fromCatalog('morning-get-up', 'c1').build(),
            fromCatalog('morning-toilet', 'c2').build(),
          ])
          .build(),
        art,
        newId: () => {
          count += 1
          return `new-${String(count)}`
        },
      })
      await user.click(screen.getByRole('button', { name: ONLY_TODAY_LABEL }))
      await user.click(buttonWith(addSheet(), entry('morning-brush-teeth').text))
      await user.click(within(nuCard()).getByRole('button'))
      const stored = snapshot(storage)
      cleanup()
      return stored
    }

    const without = await run([])
    const withArt = await run(['step-morning-get-up.webp', 'step-morning-brush-teeth.webp'])

    expect(withArt).toEqual(without)
  })
})

describe('the celebration (115, 117)', () => {
  const key = sessionKey('mon', 'morning')
  const STILL = 'celebrate-morning.webp'
  const VIDEO = 'celebrate-morning.webm'
  const both = [STILL, VIDEO]
  const startAllButLast = (overrides: Partial<StartOptions> = {}) =>
    startApp({
      now: at('mon', '07:07'),
      data: mondayMorning().build(),
      session: aSession(key, ['m1']),
      ...overrides,
    })
  const startAllDone = (overrides: Partial<StartOptions> = {}) =>
    startApp({
      now: at('mon', '07:07'),
      data: mondayMorning().build(),
      session: aSession(key, ['m1', 'm2']),
      ...overrides,
    })
  const video = () => document.querySelector('video')

  it('shows the still instead of the large emoji', () => {
    stubReducedMotion(false)
    startAllDone({ art: both })

    expect(imageNames()).toEqual([STILL])
    expect(screen.queryByText('🎉')).not.toBeInTheDocument()
  })

  it('shows the large emoji when the still is not in the manifest', () => {
    stubReducedMotion(false)
    startAllDone({ art: [] })

    expect(images()).toEqual([])
    expect(video()).toBeNull()
    expect(screen.getByText('🎉')).toBeInTheDocument()
  })

  it('plays the video, muted and inline, right after the last check-off', async () => {
    stubReducedMotion(false)
    const { user } = startAllButLast({ art: both })

    await user.click(within(nuCard()).getByRole('button'))

    const playing = video()
    expect(playing).not.toBeNull()
    expect(playing?.muted).toBe(true)
    expect(playing?.hasAttribute('playsinline')).toBe(true)
    expect(playing?.hasAttribute('controls')).toBe(false)
    expect(playing?.hasAttribute('loop')).toBe(false)
    expect(artName(playing?.getAttribute('poster') ?? null)).toBe(STILL)
  })

  it('plays the celebration video of the routine', async () => {
    stubReducedMotion(false)
    const { user } = startAllButLast({ art: both })

    await user.click(within(nuCard()).getByRole('button'))

    const sources = [
      video()?.getAttribute('src') ?? null,
      ...Array.from(video()?.querySelectorAll('source') ?? []).map((source) =>
        source.getAttribute('src'),
      ),
    ].map(artName)
    expect(sources).toContain(VIDEO)
  })

  it('shows only the still right after the last check-off when the video is not in the manifest', async () => {
    stubReducedMotion(false)
    const { user } = startAllButLast({ art: [STILL] })

    await user.click(within(nuCard()).getByRole('button'))

    expect(video()).toBeNull()
    expect(imageNames()).toEqual([STILL])
  })

  it('shows only the still when the celebration is loaded again with every step checked', () => {
    stubReducedMotion(false)
    startAllDone({ art: both })

    expect(video()).toBeNull()
    expect(imageNames()).toEqual([STILL])
  })

  it('shows only the still when the app is reloaded right after the last check-off', async () => {
    stubReducedMotion(false)
    const { user, reload } = startAllButLast({ art: both })
    await user.click(within(nuCard()).getByRole('button'))

    reload()

    expect(video()).toBeNull()
    expect(imageNames()).toEqual([STILL])
  })

  it('shows only the still when the user prefers reduced motion', async () => {
    stubReducedMotion(true)
    const { user } = startAllButLast({ art: both })

    await user.click(within(nuCard()).getByRole('button'))

    expect(video()).toBeNull()
    expect(imageNames()).toEqual([STILL])
  })

  it('uses the picture of the routine that was finished', () => {
    startApp({
      now: at('mon', '20:00'),
      data: aPersonData().withEndTime('evening', 'mon', '20:30').build(),
      session: aSession(sessionKey('mon', 'evening'), ['e1', 'e2']),
      art: ['celebrate-morning.webp', 'celebrate-evening.webp'],
    })

    expect(imageNames()).toEqual(['celebrate-evening.webp'])
  })
})

describe('the rest view (115)', () => {
  const art = ['rest-day.webp', 'rest-night.webp']
  const cases = [
    { time: '04:59', file: 'rest-night.webp' },
    { time: '05:00', file: 'rest-day.webp' },
    { time: '12:00', file: 'rest-day.webp' },
    { time: '17:59', file: 'rest-day.webp' },
    { time: '18:00', file: 'rest-night.webp' },
    { time: '22:00', file: 'rest-night.webp' },
  ] as const

  it.each(cases)('shows $file at $time', ({ time, file }) => {
    startApp({ now: at('mon', time), art })

    expect(imageNames()).toEqual([file])
  })

  it('shows no picture when the picture for the hour is not in the manifest', () => {
    startApp({ now: at('mon', '12:00'), art: ['rest-night.webp'] })

    expect(images()).toEqual([])
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })
})

describe('the time-up state (115)', () => {
  const art = ['timeup-morning.webp', 'timeup-afternoon.webp', 'timeup-evening.webp']

  it('shows the morning picture next to the text', () => {
    startApp({ now: at('mon', '07:45'), data: mondayMorning().build(), art })

    expect(screen.getByText(textBesidePicture(TIME_UP_TEXT.morning))).toBeInTheDocument()
    expect(imageNames()).toEqual(['timeup-morning.webp'])
  })

  it('shows the evening picture next to the text', () => {
    startApp({
      now: at('mon', '20:45'),
      data: aPersonData().withEndTime('evening', 'mon', '20:30').build(),
      art,
    })

    expect(screen.getByText(textBesidePicture(TIME_UP_TEXT.evening))).toBeInTheDocument()
    expect(imageNames()).toEqual(['timeup-evening.webp'])
  })

  it('shows no picture for the afternoon', () => {
    startApp({
      now: at('mon', '17:15'),
      data: aPersonData().withEndTime('afternoon', 'mon', '17:00').build(),
      art,
    })

    expect(screen.getByText(TIME_UP_TEXT.afternoon)).toBeInTheDocument()
    expect(images()).toEqual([])
  })

  it('shows only the text when the picture is not in the manifest', () => {
    startApp({ now: at('mon', '07:45'), data: mondayMorning().build(), art: [] })

    expect(screen.getByText(TIME_UP_TEXT.morning)).toBeInTheDocument()
    expect(images()).toEqual([])
  })
})

describe('every picture is decorative and has a fixed size (118)', () => {
  const everything = [
    'welcome.webp',
    'rest-day.webp',
    'rest-night.webp',
    'timeup-morning.webp',
    'celebrate-morning.webp',
    'celebrate-morning.webm',
    ...AVATARS.map((avatar) => `avatar-${avatar.id}.webp`),
    ...CATALOG.map((step) => `step-${step.id}.webp`),
  ]

  function expectDecorativeAndSized() {
    const shown = images()
    expect(shown.length).toBeGreaterThan(0)
    for (const image of shown) {
      expect(image.getAttribute('alt')).toBe('')
      expect(image.getAttribute('width')).toMatch(/^\d+$/)
      expect(image.getAttribute('height')).toMatch(/^\d+$/)
      expect(artName(image.getAttribute('src'))).not.toBeNull()
    }
  }

  it('holds on the welcome screen', () => {
    startApp({ now: at('mon', '07:07'), storage: createMemoryStorage(), art: everything })

    expectDecorativeAndSized()
  })

  it('holds on the Nu view, with the card, the list and the add sheet', async () => {
    const { user } = startApp({
      now: at('mon', '07:00'),
      data: mondayMorning().build(),
      art: everything,
    })
    expectDecorativeAndSized()

    await user.click(screen.getByRole('button', { name: ONLY_TODAY_LABEL }))

    expectDecorativeAndSized()
  })

  it('holds on the celebration', () => {
    stubReducedMotion(false)
    startApp({
      now: at('mon', '07:07'),
      data: mondayMorning().build(),
      session: aSession(sessionKey('mon', 'morning'), ['m1', 'm2']),
      art: everything,
    })

    expectDecorativeAndSized()
  })

  it('holds in the rest view and in the time-up state', () => {
    startApp({ now: at('mon', '12:00'), art: everything })
    expectDecorativeAndSized()
    cleanup()

    startApp({ now: at('mon', '07:45'), data: mondayMorning().build(), art: everything })
    expectDecorativeAndSized()
  })

  it('gives the celebration video fixed dimensions too', async () => {
    stubReducedMotion(false)
    const { user } = startApp({
      now: at('mon', '07:07'),
      data: mondayMorning().build(),
      session: aSession(sessionKey('mon', 'morning'), ['m1']),
      art: everything,
    })

    await user.click(within(nuCard()).getByRole('button'))

    const playing = document.querySelector('video')
    expect(playing).not.toBeNull()
    expect(playing?.getAttribute('width')).toMatch(/^\d+$/)
    expect(playing?.getAttribute('height')).toMatch(/^\d+$/)
  })
})

describe('a missing picture never causes a request (114)', () => {
  const views: [string, Partial<StartOptions>][] = [
    ['the welcome screen', { storage: createMemoryStorage() }],
    ['the rest view', {}],
    ['the Nu view', { now: at('mon', '07:00'), data: mondayMorning().build() }],
    [
      'the celebration',
      {
        now: at('mon', '07:07'),
        data: mondayMorning().build(),
        session: aSession(sessionKey('mon', 'morning'), ['m1', 'm2']),
      },
    ],
  ]

  it.each(views)('renders no img and no video on %s when the manifest is empty', (_, options) => {
    startApp({ now: at('mon', '12:00'), ...options, art: [] })

    expect(images()).toEqual([])
    expect(document.querySelector('video')).toBeNull()
  })

  it.each(views)('renders no img and no video on %s without a manifest', (_, options) => {
    startApp({ now: at('mon', '12:00'), ...options })

    expect(images()).toEqual([])
    expect(document.querySelector('video')).toBeNull()
  })
})
