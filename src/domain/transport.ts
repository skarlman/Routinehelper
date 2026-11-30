import type { HHMM, MorningDay, Transport } from './model'

export interface MorningEnd {
  endTime: HHMM
  transport: Transport
  /** True when both times are set, so the transport can be switched for today. */
  canSwitch: boolean
}

/** The morning's end time on one day. Both times empty: none. Exactly one set: that one, whatever
 * the default or an override says. Both set: the override's time, otherwise the default's. */
export function morningEnd(day: MorningDay, override?: Transport): MorningEnd | null {
  const { walk, drive } = day
  if (walk !== null && drive !== null) {
    const transport = override ?? day.defaultTransport
    return { endTime: transport === 'walk' ? walk : drive, transport, canSwitch: true }
  }
  if (walk !== null) return { endTime: walk, transport: 'walk', canSwitch: false }
  if (drive !== null) return { endTime: drive, transport: 'drive', canSwitch: false }
  return null
}
