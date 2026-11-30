import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { aPersonData, aSession, at, sessionKey } from '@/test/builders'
import { restoreEnvironment, startApp, stubReducedMotion } from '@/test/render-app'

afterEach(restoreEnvironment)

// Review findings for criterion 117: the video always gives way to the still.

const STILL = 'celebrate-morning.webp'
const VIDEO = 'celebrate-morning.webm'
const artName = (url: string | null): string | null => /art\/([^/]+)$/.exec(url ?? '')?.[1] ?? null
const imageNames = () =>
  Array.from(document.body.querySelectorAll('img')).map((image) =>
    artName(image.getAttribute('src')),
  )
const video = () => document.querySelector('video')

async function finishTheMorning() {
  stubReducedMotion(false)
  const { user } = startApp({
    now: at('mon', '07:07'),
    data: aPersonData().withEndTime('morning', 'mon', '07:30').build(),
    session: aSession(sessionKey('mon', 'morning'), ['m1']),
    art: [STILL, VIDEO],
  })
  await user.click(within(screen.getByRole('region', { name: 'Nu' })).getByRole('button'))
  const playing = video()
  if (playing === null) throw new Error('No video after the last check-off')
  return playing
}

describe('the celebration video gives way to the still (117)', () => {
  it('shows the still when the video has ended', async () => {
    const playing = await finishTheMorning()

    fireEvent.ended(playing)

    expect(video()).toBeNull()
    expect(imageNames()).toEqual([STILL])
  })

  it('shows the still when the video cannot be played', async () => {
    const playing = await finishTheMorning()

    fireEvent.error(playing)

    expect(video()).toBeNull()
    expect(imageNames()).toEqual([STILL])
  })
})
