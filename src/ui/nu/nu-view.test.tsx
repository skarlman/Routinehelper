import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import {
  aPerson,
  aPersonData,
  aSession,
  at,
  sessionKey,
  steps,
  type DayName,
} from '@/test/builders'
import {
  advance,
  becomeVisibleAt,
  follows,
  nth,
  readSession,
  restoreEnvironment,
  startApp,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const mondayMorning = () => aPersonData().withEndTime('morning', 'mon', '07:30')

function nuCard() {
  return screen.getByRole('region', { name: 'Nu' })
}

describe('header (25)', () => {
  const cases = [
    {
      header: 'Morgon · Iväg 07:30',
      data: () => mondayMorning().build(),
      now: at('mon', '07:07'),
    },
    {
      header: 'Eftermiddag · Klart 17:00',
      data: () => aPersonData().withEndTime('afternoon', 'mon', '17:00').build(),
      now: at('mon', '16:00'),
    },
    {
      header: 'Kväll · Släck 20:30',
      data: () => aPersonData().withEndTime('evening', 'mon', '20:30').build(),
      now: at('mon', '20:00'),
    },
  ]

  it.each(cases)('shows "$header" as the level 1 heading inside the main landmark', (c) => {
    startApp({ now: c.now, data: c.data() })

    const main = screen.getByRole('main')
    expect(within(main).getByRole('heading', { level: 1, name: c.header })).toBeInTheDocument()
  })

  it('offers the settings gear button', () => {
    startApp({ now: at('mon', '07:07'), data: mondayMorning().build() })

    expect(screen.getByRole('button', { name: 'Inställningar' })).toBeInTheDocument()
  })
})

describe('person row in the Nu view (13, 14)', () => {
  it("shows the current person's avatar and name before the header title", () => {
    startApp({ now: at('mon', '07:07'), data: mondayMorning().build() })

    const title = screen.getByRole('heading', { level: 1, name: 'Morgon · Iväg 07:30' })
    expect(follows(screen.getByText('🦊'), title)).toBe(true)
    expect(follows(screen.getByText('Alex', { exact: true }), title)).toBe(true)
  })

  it('shows the person of the current settings, not a fixed one', () => {
    const sam = aPerson().withId('person-2').withName('Sam').withAvatar('whale').build()

    startApp({
      now: at('mon', '07:07'),
      people: [{ person: sam, data: mondayMorning().build() }],
    })

    expect(screen.getByText('Sam', { exact: true })).toBeInTheDocument()
    expect(screen.getByText('🐳')).toBeInTheDocument()
    expect(screen.queryByText('Alex', { exact: true })).not.toBeInTheDocument()
  })

  it('keeps the settings gear in the row, after the name', () => {
    startApp({ now: at('mon', '07:07'), data: mondayMorning().build() })

    const gear = screen.getByRole('button', { name: 'Inställningar' })
    expect(follows(screen.getByText('Alex', { exact: true }), gear)).toBe(true)
  })

  it('shows 🙂 for a person whose avatar id the app does not know', () => {
    const odd = aPerson().withAvatar('dragon').build()

    startApp({ now: at('mon', '07:07'), people: [{ person: odd, data: mondayMorning().build() }] })

    expect(screen.getByText('🙂')).toBeInTheDocument()
  })
})

describe('remaining time (27)', () => {
  const inSeconds = (moment: Date, seconds: number) => new Date(moment.getTime() + seconds * 1000)
  const cases = [
    { label: 'minutes only', now: at('mon', '07:07'), text: '23 min kvar' },
    { label: 'exactly 60 minutes', now: at('mon', '06:30'), text: '60 min kvar' },
    {
      label: 'one minute (rounded up)',
      now: inSeconds(at('mon', '07:29'), 30),
      text: '1 min kvar',
    },
    { label: 'more than 60 minutes', now: at('mon', '06:29'), text: '1 tim 1 min kvar' },
    { label: 'hours and minutes', now: at('mon', '05:10'), text: '2 tim 20 min kvar' },
    { label: 'whole hours', now: at('mon', '05:30'), text: '2 tim kvar' },
  ]

  it.each(cases)('shows $text as text and as image alternative ($label)', (c) => {
    startApp({ now: c.now, data: mondayMorning().build() })

    expect(screen.getByRole('img', { name: c.text })).toBeInTheDocument()
    expect(screen.getByText(c.text)).toBeInTheDocument()
  })
})

describe('time passing (9)', () => {
  it('counts one minute down when the minute boundary passes', () => {
    startApp({ now: at('mon', '07:07'), data: mondayMorning().build() })
    expect(screen.getByText('23 min kvar')).toBeInTheDocument()

    advance(60_000)

    expect(screen.getByText('22 min kvar')).toBeInTheDocument()
    expect(screen.queryByText('23 min kvar')).not.toBeInTheDocument()
  })

  it('switches to the rest view when the window closes while the app is open', () => {
    startApp({
      now: new Date(at('mon', '08:29').getTime() + 30_000),
      data: mondayMorning().build(),
    })
    expect(screen.getByText('Dags att gå 🎒')).toBeInTheDocument()

    advance(60_000)

    expect(screen.getByText('Ingen rutin just nu 🌿')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
  })

  it('updates the remaining time when the tab becomes visible again', () => {
    startApp({ now: at('mon', '07:07'), data: mondayMorning().build() })

    becomeVisibleAt(at('mon', '07:20'))

    expect(screen.getByText('10 min kvar')).toBeInTheDocument()
  })

  it('switches view when the tab becomes visible after the window has closed', () => {
    startApp({ now: at('mon', '08:00'), data: mondayMorning().build() })
    expect(screen.getByRole('heading', { level: 1, name: 'Morgon · Iväg 07:30' })).toBeVisible()

    becomeVisibleAt(at('mon', '12:00'))

    expect(screen.getByRole('heading', { level: 1, name: 'Hej, Alex 🌿' })).toBeInTheDocument()
  })
})

describe('Nu card and list (29–31)', () => {
  it('shows the first unchecked step in the Nu card with its Klart button', () => {
    startApp({ now: at('mon', '07:07'), data: mondayMorning().build() })

    const card = nuCard()
    expect(card).toHaveTextContent('Klä på dig')
    expect(within(card).getByRole('button', { name: 'Klart ✓' })).toBeInTheDocument()
  })

  it('makes the next unchecked step the Nu card when Klart is pressed', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), data: mondayMorning().build() })

    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    expect(nuCard()).toHaveTextContent('Ät frukost')
    expect(nuCard()).not.toHaveTextContent('Klä på dig')
  })

  it('lists every other step as an unchecked checkbox with its minutes, not the Nu step', () => {
    startApp({ now: at('mon', '07:07'), data: mondayMorning().build() })

    expect(screen.getByRole('checkbox', { name: 'Ät frukost' })).not.toBeChecked()
    expect(screen.getByText('15 min')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Klä på dig' })).not.toBeInTheDocument()
  })

  it('lets a step in the list be checked out of order without changing the Nu card', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), data: mondayMorning().build() })

    await user.click(screen.getByRole('checkbox', { name: 'Ät frukost' }))

    expect(screen.getByRole('checkbox', { name: 'Ät frukost' })).toBeChecked()
    expect(nuCard()).toHaveTextContent('Klä på dig')
  })

  it('unchecks a checked step when its row is pressed again', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), data: mondayMorning().build() })

    await user.click(screen.getByRole('checkbox', { name: 'Ät frukost' }))
    await user.click(screen.getByRole('checkbox', { name: 'Ät frukost' }))

    expect(screen.getByRole('checkbox', { name: 'Ät frukost' })).not.toBeChecked()
  })

  it('keeps a step checked from the Nu card in the list at its stored position', async () => {
    const { user } = startApp({
      now: at('mon', '07:07'),
      data: mondayMorning().withSteps('morning', steps(3)).build(),
    })

    await user.click(screen.getByRole('checkbox', { name: 'steg 3' }))
    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    const rows = screen.getAllByRole('checkbox')
    expect(rows).toHaveLength(2)
    expect(nth(rows, 0)).toHaveAccessibleName('steg 1')
    expect(nth(rows, 0)).toBeChecked()
    expect(nth(rows, 1)).toHaveAccessibleName('steg 3')
    expect(nth(rows, 1)).toBeChecked()
    expect(nuCard()).toHaveTextContent('steg 2')
  })
})

describe('persistence of check-offs (32)', () => {
  it('keeps check-offs after a reload within the same window', async () => {
    const { user, reload, storage } = startApp({
      now: at('mon', '07:07'),
      data: mondayMorning().build(),
    })
    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))
    expect(readSession(storage)).toEqual(aSession(sessionKey('mon', 'morning'), ['m1']))

    reload()

    expect(screen.getByRole('checkbox', { name: 'Klä på dig' })).toBeChecked()
    expect(nuCard()).toHaveTextContent('Ät frukost')
  })

  it('keeps check-offs made from the list after a reload', async () => {
    const { user, reload } = startApp({
      now: at('mon', '07:07'),
      data: mondayMorning().build(),
    })
    await user.click(screen.getByRole('checkbox', { name: 'Ät frukost' }))

    reload()

    expect(screen.getByRole('checkbox', { name: 'Ät frukost' })).toBeChecked()
  })
})

describe('accessibility of the Nu card (34)', () => {
  it('announces the next step politely through a live region', () => {
    startApp({ now: at('mon', '07:07'), data: mondayMorning().build() })

    expect(nuCard()).toHaveAttribute('aria-live', 'polite')
  })

  it('exposes each list row as a checkbox named by the step text', () => {
    startApp({
      now: at('mon', '07:07'),
      data: mondayMorning().withSteps('morning', steps(3)).build(),
    })

    expect(screen.getByRole('checkbox', { name: 'steg 2' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'steg 3' })).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
  })

  it('keeps focus on the new Nu card Klart button after Klart is pressed', async () => {
    const { user } = startApp({
      now: at('mon', '07:07'),
      data: mondayMorning().withSteps('morning', steps(3)).build(),
    })

    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    expect(nuCard()).toHaveTextContent('steg 2')
    expect(screen.getByRole('button', { name: 'Klart ✓' })).toHaveFocus()
  })
})

describe('end time passed (53)', () => {
  const cases: {
    text: string
    data: () => ReturnType<typeof mondayMorning>
    day: DayName
    time: string
  }[] = [
    { text: 'Dags att gå 🎒', data: mondayMorning, day: 'mon', time: '07:45' },
    {
      text: 'Snart kvällsdags 🌤️',
      data: () => aPersonData().withEndTime('afternoon', 'mon', '17:00'),
      day: 'mon',
      time: '17:30',
    },
    {
      text: 'Dags att sova 🌙',
      data: () => aPersonData().withEndTime('evening', 'mon', '20:30'),
      day: 'mon',
      time: '21:00',
    },
  ]

  it.each(cases)('replaces the timer with "$text"', (c) => {
    startApp({ now: at(c.day, c.time), data: c.data().build() })

    expect(screen.getByText(c.text)).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /kvar/ })).not.toBeInTheDocument()
  })

  it('keeps the Nu card and the list working after the end time', async () => {
    const { user } = startApp({ now: at('mon', '07:45'), data: mondayMorning().build() })

    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    expect(screen.getByRole('checkbox', { name: 'Klä på dig' })).toBeChecked()
    expect(nuCard()).toHaveTextContent('Ät frukost')
    expect(screen.getByText('Dags att gå 🎒')).toBeInTheDocument()
  })
})
