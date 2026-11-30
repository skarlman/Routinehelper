import {
  useMemo,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { screenState } from '@/domain/screen'
import { DEFAULT_THEME } from '@/domain/themes'
import { activeOccurrence, sessionIsStale } from '@/domain/windows'
import { DATA_NOTICE_TEXT, REMOVED_TEXT, SAVE_NOTICE_TEXT } from '@/domain/copy'
import type { Clock } from '@/ports/clock'
import type { FilePort } from '@/ports/files'
import { noHistory, type HistoryPort } from '@/ports/history'
import type { SoundPort } from '@/ports/sound'
import type { StoragePort } from '@/ports/storage'
import type { WakeLockPort } from '@/ports/wake-lock'
import { createAppStore } from './app-store'
import { Backup } from './edit/Backup'
import { EditScreen } from './edit/EditScreen'
import { Settings } from './edit/Settings'
import { ErrorBoundary } from './ErrorBoundary'
import { SheetLayerContext, useLayers, type SheetLayer } from './layers'
import { NuView } from './nu/NuView'
import { ArtContext } from './art-context'
import { RestView } from './nu/RestView'
import { Notice } from './Notice'
import { Toast } from './Toast'
import { UpdateNeeded } from './UpdateNeeded'
import { ToastContext, type ShowToast, type ToastMessage } from './toast-context'
import { useChimes, useUnlockSound } from './use-chimes'
import { useMinuteTick } from './use-minute-tick'
import { useTheme } from './use-theme'
import { useWakeLock } from './use-wake-lock'
import { WelcomeScreen } from './welcome/WelcomeScreen'

export interface AppProps {
  storage: StoragePort
  clock: Clock
  sound: SoundPort
  wakeLock: WakeLockPort
  files: FilePort
  /** Defaults to no history: layers then close only from the UI. */
  history?: HistoryPort
  /** Id generator for people and steps; defaults to crypto.randomUUID. */
  newId?: () => string
  /** The art files that exist (the manifest). Defaults to none: the emoji are shown. */
  art?: readonly string[]
}

const NO_ART: readonly string[] = []

const randomId = () => crypto.randomUUID()

/** The whole app without the preview panel: welcome screen, Nu view or rest view, and the
 * editing screen with the settings. */
export function App({ art = NO_ART, ...props }: AppProps) {
  const has = useMemo(() => {
    const names = new Set(art)
    return (name: string) => names.has(name)
  }, [art])
  return (
    <ErrorBoundary>
      <ArtContext value={has}>
        <Screens {...props} />
      </ArtContext>
    </ErrorBoundary>
  )
}

/** The toast with "Ångra". It belongs to the person it was shown for: after a switch its undo
 * is not offered. */
function usePersonToast(personId: string | null) {
  const [shown, setShown] = useState<(ToastMessage & { personId: string | null }) | null>(null)
  const lastId = useRef(0)
  const showToast = useCallback<ShowToast>(
    (text, undo) => {
      lastId.current += 1
      setShown({ id: lastId.current, text, undo, personId })
    },
    [personId],
  )
  const dismissToast = useCallback(() => {
    setShown(null)
  }, [])
  return { toast: shown?.personId === personId ? shown : null, showToast, dismissToast }
}

function Screens({
  storage,
  clock,
  sound,
  wakeLock,
  files,
  history = noHistory,
  newId = randomId,
}: Omit<AppProps, 'art'>) {
  const [store] = useState(() => createAppStore(storage, newId, clock.now()))
  const { people, current, soundOn, storageNotice, dataNotice } = useSyncExternalStore(
    store.subscribe,
    store.getState,
  )
  const layers = useLayers(history)
  const sheetOpen = layers.stack.at(-1)?.screen === 'sheet'
  // The screen that is showing: the top layer that is not a sheet.
  const layer = layers.stack.findLast((entry) => entry.screen !== 'sheet')
  const sheetLayer: SheetLayer = {
    open: sheetOpen,
    show: () => {
      if (!sheetOpen) layers.open({ screen: 'sheet' })
    },
    hide: () => {
      if (sheetOpen) layers.close()
    },
  }

  const { toast, showToast, dismissToast } = usePersonToast(current?.person.id ?? null)
  useMinuteTick(clock)
  useTheme(current?.person.theme ?? DEFAULT_THEME)

  // The clock is read on every render: renders happen on each minute tick, on visibility
  // change and on every change of data, so the screen always reflects the current moment.
  const now = clock.now()
  // Routines from a newer version are not this version's to show or judge.
  const usable = current !== null && !current.newer ? current : null
  const data = usable?.data ?? null
  const session = usable?.session ?? null
  const occurrence = data === null ? null : activeOccurrence(data, now, session)
  const screen =
    usable === null ? null : screenState(usable.data, usable.session, now, usable.person.name)

  // Not while a layer is open: a half-finished edit (an emptied time field) must not throw
  // away the check-offs. The session is judged against the final data once the user is back.
  // Nor while an undo is offered: it may bring back the step that keeps the routine open.
  const stale =
    layers.stack.length === 0 &&
    toast === null &&
    data !== null &&
    sessionIsStale(data, session, now)
  useEffect(() => {
    if (stale) store.dropStaleSession(clock.now())
  }, [stale, store, clock])

  // A sheet belongs to the editing screen or the Nu view. When its screen is gone (the window
  // closed under "Bara idag"), its layer goes too; and no layer outlives the last person.
  const sheetHasOwner =
    layer?.screen === 'edit' || (layer === undefined && screen !== null && screen.view !== 'rest')
  const orphans = current === null ? layers.stack.length : sheetOpen && !sheetHasOwner ? 1 : 0
  const closeLayers = layers.close
  useEffect(() => {
    if (orphans > 0) closeLayers(orphans)
  }, [orphans, closeLayers])

  useUnlockSound(sound)
  useChimes(store, clock, sound)
  // The screen stays on while steps remain, also behind the editing screen; the minute tick
  // re-renders when the page is hidden or shown.
  const stepsRemain = screen?.view === 'active' || screen?.view === 'timeUp'
  useWakeLock(wakeLock, stepsRemain && document.visibilityState === 'visible')

  // One notice at a time in one live region; the next one shows after "OK".
  const notice = dataNotice ? (
    <Notice text={DATA_NOTICE_TEXT} onDismiss={store.dismissDataNotice} />
  ) : (
    <Notice text={storageNotice ? SAVE_NOTICE_TEXT : ''} onDismiss={store.dismissStorageNotice} />
  )

  /** Every screen: the notice above it, the toast below, and the sheet layer and toast for
   * the views to use. */
  const frame = (content: ReactNode) => (
    <SheetLayerContext value={sheetLayer}>
      <ToastContext value={showToast}>
        {notice}
        {content}
        {/* Room to scroll the lowest controls clear of the toast while it is showing. */}
        {toast !== null && <div aria-hidden="true" className="h-24" />}
        <Toast toast={toast} onDismiss={dismissToast} />
      </ToastContext>
    </SheetLayerContext>
  )

  const addPerson = (name: string, avatar: string) => {
    store.addPerson(name, avatar, clock.now())
  }

  if (current === null) return frame(<WelcomeScreen onStart={addPerson} />)
  if (current.newer) return frame(<UpdateNeeded />)

  if (layer?.screen === 'newPerson') {
    return frame(
      <WelcomeScreen
        onStart={(name, avatar) => {
          addPerson(name, avatar)
          layers.closeAll()
        }}
        onCancel={() => {
          layers.close()
        }}
      />,
    )
  }

  if (layer?.screen === 'edit') {
    return frame(
      <EditScreen
        // Another tab can switch person: half-typed fields and a pending import question
        // belong to the person they were opened for.
        key={current.person.id}
        data={current.data}
        initialKind={layer.kind}
        newId={newId}
        onChange={store.updateData}
        onRemoveStep={store.removeStep}
        onCopyMonday={store.copyMonday}
        onBack={() => {
          layers.closeAll()
        }}
      >
        <Settings
          people={people}
          current={current.person}
          focusAddPerson={layer.fromNewPerson === true}
          soundOn={soundOn}
          onSoundChange={(on) => {
            store.setSoundOn(on)
            // Switching the sound on lets it be heard once. This press is a user gesture:
            // unlock first, the document's listener only hears it afterwards.
            if (on) {
              void sound.unlock().then(() => {
                sound.play('step')
              })
            }
          }}
          onUpdate={store.updatePerson}
          onSwitch={(id) => {
            if (id === current.person.id) return
            store.switchPerson(id, clock.now())
            layers.closeAll()
          }}
          onRemove={(id) => {
            store.removePerson(id, clock.now())
            // Their routines are gone: show the person who is current now.
            if (id === current.person.id) layers.closeAll()
          }}
          onAddPerson={() => {
            layers.open({ screen: 'newPerson', kind: layer.kind })
          }}
        >
          <Backup data={current.data} clock={clock} files={files} onImport={store.importData} />
        </Settings>
      </EditScreen>,
    )
  }

  const openSettings = () => {
    layers.open({ screen: 'edit', kind: occurrence?.kind ?? 'morning' })
  }
  if (screen === null) return null
  return frame(
    screen.view === 'rest' ? (
      <RestView
        person={current.person}
        screen={screen}
        minuteOfDay={now.getHours() * 60 + now.getMinutes()}
        onOpenSettings={openSettings}
      />
    ) : (
      <NuView
        person={current.person}
        screen={screen}
        onToggle={(stepId) => {
          store.toggleStep(screen.occurrence, stepId)
        }}
        onSwitchTransport={(transport) => {
          store.setTransport(screen.occurrence, transport)
        }}
        onOpenSettings={openSettings}
        newId={newId}
        onAddExtra={(step) => {
          store.addExtraStep(screen.occurrence, step, clock.now())
        }}
        onUpdateExtra={(stepId, patch) => {
          store.updateExtraStep(screen.occurrence, stepId, patch)
        }}
        onRemoveExtra={(stepId) => {
          const undo = store.removeExtraStep(screen.occurrence, stepId)
          if (undo !== null) showToast(REMOVED_TEXT, undo)
        }}
      />
    ),
  )
}
