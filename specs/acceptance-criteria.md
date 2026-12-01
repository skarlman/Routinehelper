# Rutinappen – acceptance criteria

What the app does today, as numbered, testable criteria. The product spec,
[routinehelper-spec-1.md](routinehelper-spec-1.md), describes the same app in prose (principles,
screens, data model, default routines). Tests and code refer to the numbers in this file, for
example `describe('header (25)', ...)`.

Criteria 1–134 are built and tested. Criteria 135–138 (publish and deploy) are not built yet.

## Definitions

- **Now** is the app clock's current moment in local time. **Today** is the calendar day of now.
- A routine **occurs** on a day when it has an end time for that weekday and at least one of its
  steps is active that weekday.
- A **window** belongs to the day it starts on and is half-open, `[start, close)`:

  | Routine   | Start | Close                                 |
  | --------- | ----- | ------------------------------------- |
  | Morning   | 05:00 | end time + 60 min                     |
  | Afternoon | 13:00 | 19:00                                 |
  | Evening   | 19:00 | end time + 60 min (may pass midnight) |

- The **active occurrence** is the open window with the latest start, or none.
- **Today's steps** of an occurrence: the routine's steps whose `days[weekday of the start day]`
  is true, in stored order, followed by the session's temporary steps (`extraSteps`).
- **Morning end time** on a day: both `walk` and `drive` empty → none. Exactly one set → that
  one, and there is no choice. Both set → the time of the day's **transport**: the session's
  `transportOverride` if the session belongs to that occurrence, otherwise `defaultTransport`.
- **Remaining minutes** `m = ceil((end time − now) / 60 000)`. The end time has passed when
  now ≥ end time.
- **Planned start** of a step = end time − the sum of the minutes of that step and of all later
  steps of today, checked or not.
- **Latest finish** of the current step = end time − the sum of the minutes of the unchecked
  steps other than the current step. For the last unchecked step it is the end time.
- The **session key** of an occurrence is `<start day as YYYY-MM-DD>:<kind>`, for example
  `2026-01-05:evening`.
- **Screen state**: one pure function answers what the screen shows for a person's data, the
  session and now: `rest | active | timeUp | allDone`. The views render that value and hold no
  time logic.
- **Layer**: the editing screen, a sheet, or the new-person screen opened from the settings.
- **Theme**: one of Akvarell, Skog and Skymning. In code it is the attribute `data-direction` on
  `<html>` and the folder `src/styles/directions/`.
- **Work** of a routine on a weekday: the sum of the minutes of the steps active that weekday.
  For an open occurrence: the same over today's steps.
- **Latest start** = end time − work.
- **Start** of a routine on a weekday, for the fit check: morning = that day's wake-up time
  (none when it is empty); afternoon = 13:00; evening = 19:00.
- A time **fits** when there is no start, or start + work ≤ end time. On mornings each set time
  (🚶, 🚗) is checked on its own.
- **Pace** of an occurrence in the `active` state, with `left` = the minutes the timer shows and
  `after` = the minutes of the unchecked steps other than the current step: `tight` when
  `after ≥ left`, `onTrack` otherwise. That is the minute the current step's latest finish
  comes, so the pace row turns `tight` exactly when the Nu card shows "Dags för nästa steg
  snart" (35). Someone who checks each step off before its latest finish never sees `tight`.

## Which routine is shown

1. Given a weekday with a morning end time of 07:30, when the time is 05:00–08:29, then the
   morning routine is shown; at 04:59 and at 08:30 it is not.
2. Given a day on which the afternoon routine occurs, when the time is 13:00–18:59, then the
   afternoon routine is shown, regardless of its end time.
3. Given a day with an evening end time of 20:30, when the time is 19:00–21:29, then the evening
   routine is shown; at 21:30 it is not.
4. Given a day on which a routine has no end time, or the routine has no steps, then that
   routine is never shown that day.
5. Given a step with only Monday active, then it is part of today's steps on Mondays only, and a
   routine whose steps are all inactive today does not occur today (rest view; "Nästa:" skips
   it).
6. Given two windows that are open at the same moment (for example a morning end time of 12:30
   at 13:10), then the later routine is shown.
7. Given an evening end time of 23:30 on a Monday, when the time is 00:15 on Tuesday, then
   Monday's evening routine is still shown, with Monday's check-offs.
8. Given no open window, then the rest view is shown.
9. Given the app is open, when the app clock passes a minute boundary or the page becomes
   visible again, then the view reflects the current time without a reload.

## First start and people

10. Given no stored settings or `currentPersonId: null`, when the app starts, then the welcome
    screen is shown in Akvarell: the heading "Välkommen! 🌿", a text field labelled
    "Vad heter du?", a radio group "Välj en bild" with the 12 avatars (the first selected) and a
    button "Börja". No person or routine is stored yet. Given the settings are missing or
    unreadable but people are stored, then the first person becomes current instead (as for a
    `currentPersonId` that names nobody).
11. Given a name that after trimming has 1–20 characters (text-direction control characters are
    dropped first; a stored name that still has them, or surrounding spaces, is unreadable),
    when "Börja" is pressed, then a person is stored (`name` trimmed, the chosen avatar id,
    `theme: 'akvarell'`), the default routines are copied to them with fresh step ids, they
    become the current person, and the Nu view or rest view is shown.
12. Given an empty or too long name, when "Börja" is pressed, then nothing is stored, the field
    shows "Skriv 1–20 tecken" linked to it for assistive technology, and focus moves to the
    field. The message's line is kept free on the welcome screen, so nothing below it moves.
13. The avatars are, in order (id, emoji, accessible name): `fox` 🦊 Räv, `bear` 🐻 Björn,
    `panda` 🐼 Panda, `koala` 🐨 Koala, `lion` 🦁 Lejon, `frog` 🐸 Groda, `octopus` 🐙 Bläckfisk,
    `unicorn` 🦄 Enhörning, `turtle` 🐢 Sköldpadda, `owl` 🦉 Uggla, `whale` 🐳 Val, `bee` 🐝 Bi.
    `Person.avatar` stores the id. An id the app does not know is shown as 🙂.
14. The Nu view and the rest view show, in a row above the header title, the current person's
    avatar and name on the left and the gear button on the right. A long name is cut with an
    ellipsis; the row never wraps at 360 px.
15. The editing screen ends with a toned-down section "Inställningar", the same on every tab,
    containing in this order: "Du", "Ljud", "Byt person", "Säkerhetskopia".
16. "Du" has the name field (same rule and message as 12; a valid change is saved on every
    input, an invalid one reverts on blur), the avatar radio group and a radio group "Tema" with
    Akvarell, Skog and Skymning, each shown as a swatch of that theme's background, primary and
    timer colors with its name.
17. Given a theme is chosen, then `data-direction` on `<html>` changes at once, the choice is
    stored on the person, and after a reload the theme is set before the first paint. The
    `theme-color` meta follows the theme's background token.
18. "Byt person" lists every person on the phone with avatar and name, the current one marked
    (`aria-current`), followed by "+ Ny person". Pressing another person makes them current,
    applies their theme and shows their Nu view or rest view with their own check-offs.
19. "+ Ny person" opens the welcome screen with the heading "Ny person" and an extra button
    "Avbryt" that returns to the settings without storing anything. Completing it works as in
    11. At 10 people the button is disabled and "Max 10 personer" is shown next to it.
20. Each row in the list has "Ta bort", which turns the row into "Ta bort Alex? Rutinerna
    försvinner." with "Ja, ta bort" and "Avbryt". "Ja, ta bort" removes the person, their
    `PersonData` and their session. Given the current person is removed, then the first
    remaining person becomes current. Given only one person exists, then there is no "Ta bort".
21. Given a person other than the current one has a stored session that is stale for their own
    routines, when the app starts or the person is switched, then that session is removed.

## Themes

22. Three themes exist, each a complete token set (palette, typeface, radius, density, motion)
    selected by `data-direction="akvarell | skog | skymning"` on `<html>`, set before the first
    render from the current person's theme. Components contain no theme-specific code and no raw
    color values. Without a current person the theme is `akvarell`.
23. Every theme passes, on every screen: text contrast ≥ 4.5:1, touch targets ≥ 48×48 px,
    visible focus, a timer color that reads as calm, and no red: no color token has a hue
    between 345° and 40° (OKLCH) with chroma ≥ 0.05.
24. Each theme uses one self-hosted typeface family in at most two weights (Akvarell: Nunito,
    Skog: Atkinson Hyperlegible, Skymning: Quicksand; SIL Open Font License), as woff2 files
    that cover å, ä and ö, stored with their license text under `src/assets/fonts/<family>/`.
    Emoji use the system emoji font. No request leaves the origin.

## Nu view

25. The header shows the routine's name and its end time in words: "Morgon · Iväg 07:30",
    "Eftermiddag · Klart 17:00", "Kväll · Släck 20:30", and a gear button with the accessible
    name "Inställningar".
26. Given `m` > 60, then the timer disc is full. Given `m` ≤ 60, then the filled part is
    `m / 60` of the disc and shrinks clockwise. The disc changes once a minute and has no
    sub-minute animation.
27. Below the disc the remaining time is shown, never seconds: for `m` ≤ 60 "23 min kvar"
    ("60 min kvar", "1 min kvar"); for `m` > 60 hours and minutes, "2 tim 20 min kvar", and
    "2 tim kvar" when the minutes are zero. The disc has a text alternative with the same
    content.
28. The disc's color is the same at 59 minutes and at 1 minute.
29. The Nu card shows the first unchecked step of today's steps, large, with its picture or
    emoji (116), its text and a button "Klart ✓". When pressed, the step is checked and the next
    unchecked step becomes the Nu card.
30. Below the Nu card, every other step of today is listed in order with picture or emoji, text
    and minutes ("5 min"). Pressing an unchecked row checks it; any order is allowed.
31. Checked steps stay in the list at their position, toned down with a check mark, and
    pressing one unchecks it. A step checked from the Nu card appears in the list the same way.
32. Given check-offs were made, when the page is reloaded within the same window, then they are
    still there.
33. Given a stored session whose key differs from the active occurrence's session key, or no
    window is open, then nothing is checked and the stored session is removed (but see 39).
34. Each row is exposed as a checkbox named by the step's text. The Nu card is a polite live
    region, so the next step is announced. After "Klart ✓", focus stays on the new Nu card's
    "Klart ✓"; when that was the last step, focus moves to the celebration's heading.
35. Given the state is `active`, with `left` = latest finish − now in whole minutes, rounded up
    from the minute on the clock, then the Nu card shows one time line:
    - `left` ≥ the current step's minutes: "5 min · klar senast 07:12" (the step's minutes and
      the latest finish as HH:MM);
    - 0 < `left` < the step's minutes: "🍃 3 min · klar senast 07:12" (`left` instead of the
      step's minutes);
    - `left` ≤ 0: "Dags för nästa steg snart", with no clock time and no minutes.

    The latest finish does not move with the clock; it is derived, so it follows every change
    of today's steps or the end time at once: a check-off, an uncheck, a temporary step added
    or removed, an edit and a transport switch. After the end time the card shows only
    "5 min". No other planned time is shown anywhere.

**Transport (mornings)**

36. Given a morning with `walk` 07:30, `drive` 07:45 and `defaultTransport: 'walk'`, then the
    end time is 07:30 and below the header title there is a button showing "🚶 Du går" with the
    accessible name "Du går. Byt till skjuts". With drive: "🚗 Skjuts", "Skjuts. Byt till att
    gå". The header title shows the end time that applies ("Morgon · Iväg 07:30").
37. Given the button is pressed, then `transportOverride` is stored in the session, and the end
    time, the header, the timer, the window's close, the planned starts, the Nu card's latest
    finish and the chimes follow
    the other time at once. The override is gone at the next occurrence.
38. Given only one of the two times is set, then that time applies whatever `defaultTransport`
    says, and the transport is shown as plain text, not a button. Given an override points to a
    time that has since been emptied, then the override is ignored.
39. Given switching to the earlier time moves the window's close before now, then the rest view
    is shown. The session, with its override, is kept until the default transport's window has
    closed too (otherwise the routine would reopen with the default time) and is then removed
    like any stale session.

**Pace**

40. Pace is decided by one pure function in `src/domain/` of today's steps, the check-offs, the
    end time and now, and is part of the `active` screen state. It is re-evaluated whenever the
    screen state is: every minute, on visibility, on a check-off, a transport switch and a
    temporary step.
41. Given the `active` state, then directly under the timer's text there is one row with a small
    picture (emoji when the art is missing) and one line: `onTrack` "Du är på god väg 🌿",
    `tight` "Bra läge att gå vidare 🍃". The row has the same height in both states, so nothing
    below it moves when the state changes.
42. Given `tight` and a step is checked off so that the definition no longer holds, then the row
    shows `onTrack` at once. Given a step is unchecked, a temporary step is added or the
    transport is switched, then pace follows.
43. Given the last unchecked step is the current one, then pace is `onTrack` until the end time
    (the five-minute chime of 64 covers this case).
44. The row is not shown in the `timeUp`, `allDone` and `rest` states.
45. The row is a polite status region with the accessible name "Takt": a change of state is
    announced once; the minute ticks in between announce nothing.
46. The change between the two pictures is a cross-fade of at most 300 ms, and instant with
    `prefers-reduced-motion: reduce`. The timer's color, the Nu card, the list, the chimes and
    the wake lock are unchanged by pace. No new sound, no vibration.
47. Both lines pass the shame check of 128, and neither contains "skynda", "bråttom", "fort",
    "hinner inte" or a number. The shame test's word list includes "skynda" and "bråttom".
48. The Nu view is legible and unclipped at 360×800 and 412×915 in all three themes, with the
    longest step text on the Nu card. On a screen at most 820 px high the timer is compact (a
    smaller disc with its text beside it), so that "Klart ✓" is on the first screen at 360×800.
49. Nothing about pace is stored: no state, no timestamp, no counter, nothing in the session and
    nothing in the export file.

## All done, time up, rest

50. Given every step of today is checked, then the celebration is shown: the routine's picture
    (a large emoji when the art is missing) and the heading "Allt klart! Bra jobbat 🌟". It
    replaces the timer and Nu card and stays until the window closes, also after the end time.
    The whole list stays visible below it, checked and toned down, and unchecking a row brings
    the Nu view back.
51. Given the last unchecked step is checked in the Nu view, then a confetti animation plays
    once for about 2 seconds. Given the celebration appears in any other way (reload, coming
    back from editing, the page becoming visible), then no confetti plays.
52. Given `prefers-reduced-motion: reduce`, then no confetti plays and nothing else animates.
53. Given the end time has passed and steps remain, then the timer is replaced by a calm text:
    morning "Dags att gå 🎒", afternoon "Snart kvällsdags 🌤️", evening "Dags att sova 🌙". The
    Nu card and list keep working. Nothing counts upward.
54. The rest view shows the person row, a greeting chosen by the time of day that carries the
    name, and the line "Ingen rutin just nu 🌿".

    | Time        | Greeting              |
    | ----------- | --------------------- |
    | 05:00–09:59 | "God morgon, Alex 🌞" |
    | 10:00–17:59 | "Hej, Alex 🌿"        |
    | 18:00–21:59 | "God kväll, Alex 🌙"  |
    | 22:00–04:59 | "God natt, Alex 🌙"   |

55. The rest view names the next occurrence whose window starts after now, searching today and
    the following 7 days. Later today: "Nästa: Kväll 19:00". Tomorrow:
    "Nästa: Morgon imorgon 05:00". A later day uses the lowercase weekday:
    "Nästa: Kväll söndag 19:00". Given no routine occurs on any day, the line is left out.
56. No view contains the words "missat", "sen" or "försenad" (whole words, any case), and no
    color in any theme is red (see 23).

## Bara idag (temporary steps)

57. In the Nu view (`active`, `timeUp` and `allDone`), below the list, a discreet button
    "+ Bara idag" opens the sheet of 76. A chosen suggestion, or "Eget steg" (which then opens
    "Ändra steg" without weekday buttons), is appended to the session's `extraSteps`, not to
    `PersonData`.
58. A temporary step is last in today's steps and counts like any step: Nu card, list,
    check-off, planned starts, chimes, pace, and what must be checked for the celebration.
    Given one is added during the celebration, then the Nu view returns; checking it plays the
    confetti again.
59. A temporary step shows a small label "bara idag" in the list and on the Nu card, and in the
    list a "✕" with the accessible name "Ta bort <text>". Removing it shows the toast of 79 and
    moves focus to "+ Bara idag".
60. Given a temporary step is added when its planned start has already passed, then it is
    recorded in `chimed` at once and does not chime.
61. Given the window closes, then the temporary steps are removed with the session and are not
    there at the next occurrence. At 10 temporary steps "+ Bara idag" is disabled and
    "Max 10 extra steg" is shown.

## Chimes and wake lock

62. Chimes are decided by one pure function of today's steps, the check-offs, `chimed`, the end
    time and now. It is evaluated when the app starts, on every minute tick, when the page
    becomes visible, and after any change of data or check-offs (which covers a transport
    switch); never while the page is hidden. While a layer is open, a session of another
    occurrence is not replaced.
63. Given unchecked steps not in `chimed` whose planned start ≤ now < end time, then the step
    chime plays once, however many such steps there are, and all of them are added to `chimed`.
64. Given end time − 5 min ≤ now < end time, at least one step unchecked and `'five-min'` not
    in `chimed`, then the five-minute chime plays and `'five-min'` is added. Given 63 and 64
    apply at the same evaluation, then only the five-minute chime plays and both are recorded.
65. Given every step is checked, or now ≥ end time, then nothing plays. A step never chimes
    twice in one occurrence, also after being unchecked or after a transport switch.
66. Entries are added to `chimed` whether or not a sound was heard (sound off, or audio still
    locked), so that a later tap never sets off an old chime.
67. Step chime: one sine tone around 880 Hz, about 0.4 s, soft attack (≥ 20 ms) and smooth
    decay, peak gain ≤ 0.15. Five-minute chime: two lower tones (around 523 Hz, then 392 Hz),
    each about 0.35 s. Generated with Web Audio; no audio files.
68. The audio context is created on the first press anywhere in the app and resumed on every
    press until it runs (a touch counts when it ends: `pointerup`, `touchend`, `click`,
    `keydown`). While it does not run, and when Web Audio is missing, playing is a silent no-op
    that never throws and queues nothing.
69. "Ljud" in the settings is a switch (role `switch`), on by default, stored in
    `Settings.soundOn`. Off: nothing plays. Switching it on plays the step chime once.
70. Given the state is `active` or `timeUp` and the page is visible, then a screen wake lock is
    held, also while the editing screen is open. It is released when everything is done, when
    the window closes and when the page is hidden, and requested again when the page becomes
    visible. Given the API is missing or the request is refused, then nothing else changes.

## Editing: steps

71. The gear button, in the Nu view and the rest view, opens the editing screen, which has the
    tabs Morgon, Eftermiddag and Kväll and a button "Tillbaka". The tab of the active
    occurrence is selected first; in the rest view, Morgon.
72. Each tab lists the routine's steps in stored order, whatever the weekday, with picture or
    emoji, text and minutes, followed by "+ Lägg till" and the section "Tider".
73. Pressing a step row opens a bottom sheet titled "Ändra steg" with the fields emoji, text and
    minutes (a numeric field with −/+ buttons that are disabled at 1 and 60), quick choices 2,
    5, 10 and 15 minutes, the weekday buttons (81), "Ta bort" and "Klar". A valid change is
    saved on every input; there is no save button.
74. An invalid value is not saved, the stored value stays, and the field shows what is allowed,
    linked to the field for assistive technology. When the field loses focus while invalid, it
    shows the stored value again and the message goes away.

    | Field    | Valid                                                                            | Message                                                    |
    | -------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------- |
    | Emoji    | After trimming, exactly one grapheme cluster that is an emoji, ≤ 16 UTF-16 units | "Välj en emoji"                                            |
    | Text     | After trimming, 1–30 characters (string length)                                  | "Skriv 1–30 tecken"                                        |
    | Minutes  | Integer 1–60                                                                     | "1–60 minuter"                                             |
    | End time | Empty, or within the routine's range (87)                                        | "Välj en tid mellan 05:01 och 12:59" (the tab's own range) |

75. A sheet is a modal dialog: focus moves into it, stays inside, Escape and a press outside
    close it, and focus returns to the control that opened it (after "Ta bort": to the next
    row, or "+ Lägg till").
76. "+ Lägg till" opens a sheet "Lägg till steg": first "✏️ Eget steg", then a grid of catalog
    suggestions (picture or emoji, and text), the tab's own kind first, then the others;
    suggestions with the same emoji and text appear once.
77. Given a suggestion is pressed, then a copy is appended (fresh id, the suggestion's emoji,
    text and minutes, all weekdays on, its `catalogId`) and the sheet closes. Given "Eget steg"
    is pressed, then "⭐ Nytt steg" (5 min, all weekdays, no `catalogId`) is appended and "Ändra
    steg" opens for it with the text selected.
78. Given a routine tab has no steps, then it shows "Inga steg än. Lägg till ett så visas
    rutinen 🌱".
79. "Ta bort" removes the step at once, without a confirmation dialog. A toast "Borttaget" with
    a button "Ångra" is shown for 5 seconds (and for as long as it has focus), as a polite
    status. "Ångra" puts the step back at its position with its check-off. Only the latest
    removal can be undone; a new toast replaces the old one.
80. A routine holds at most 30 steps; at 30, "+ Lägg till" is disabled and "Max 30 steg" is
    shown next to it.
81. The sheet "Ändra steg" has seven toggle buttons "M T O T F L S" with the full weekday as
    accessible name and `aria-pressed`. A change is saved at once. Given only one day is on,
    when it is pressed, then it stays on and "Välj minst en dag" is shown.
82. Each step row in editing shows seven small weekday dots, filled for active days, with the
    text alternative "Alla dagar" or the active days ("mån, tis").
83. Each row has a handle "≡" on the right with the accessible name "Flytta <text>". Dragging
    the handle (touch or mouse) moves the row; the new order is stored when it is dropped.
    Pressing elsewhere on the row still opens the sheet, and the list still scrolls by touch.
84. With the keyboard: Space or Enter on the handle picks the row up, the arrow keys move it,
    Space or Enter drops it, Escape cancels. Each move is announced in Swedish ("Klä på dig,
    plats 3 av 10").
85. Given a checked step is removed, then the routine behaves as if the step never existed: the
    celebration shows if all remaining steps are checked (without confetti), and the rest view
    shows if no step remains. Stored check-offs for steps that no longer exist are ignored.
86. Given a change was made in editing, when the user presses "Tillbaka", then the Nu view or
    rest view reflects it at once, and it is still there after a reload.

## Editing: times and fit

87. "Tider" has one card per weekday, Måndag–Söndag, with `<input type="time">` fields under
    the heading "Iväg" (morning), "Klart" (afternoon) or "Släck" (evening). Morning: two fields
    per day, "🚶 Går själv" and "🚗 Skjuts", and, when both are set, a radio group "Standard"
    with 🚶 and 🚗 that writes `defaultTransport`. Afternoon and evening: one field per day. An
    empty field stores `null`. Allowed ranges: morning 05:01–12:59, afternoon 13:01–19:00,
    evening 19:01–23:59.
88. Each morning weekday card has a third time field, "⏰ Vaknar", above the two transport
    times: empty or 05:00–12:59, validated and saved like the other time fields.
89. Below "Tider": "Kopiera måndag till alla vardagar" copies Monday's card (morning: the
    wake-up time, both transport times and the default) to Tuesday–Friday and shows the toast
    "Kopierat" with "Ångra", which restores the previous values.
90. Under each end-time field (one per weekday for afternoon and evening; one per set transport
    time for mornings) there is a quiet line with that weekday's work and latest start: "Stegen
    tar 41 min · börja senast 06:49" (only the work when the latest start would be before
    midnight). No line where the field is empty or no step is active that weekday. It follows
    every change of steps, minutes, weekdays and times at once.
91. Given a time does not fit, then its line is replaced by a notice that states the two
    numbers and what can be changed, for example "Stegen tar 41 min. Mellan 07:00 och 07:30
    finns 30 min. Du kan vakna tidigare, gå senare eller ta bort ett steg." It has an icon as
    well as text, uses the notice tokens (no red), and is tied to its field with
    `aria-describedby`. For an afternoon or evening the last sentence is "Du kan sluta senare
    eller ta bort ett steg." A morning where neither transport time fits shows the notice once,
    under the earlier time; the other keeps its quiet line.
92. Given at least one weekday of the tab has a time that does not fit, then a short notice at
    the top of the tab names the weekdays ("Tisdag · Torsdag: stegen ryms inte riktigt. Titta
    under Tider.") and pressing it moves to "Tider". It disappears as soon as everything fits.
93. Fit never blocks anything: every value is saved as before, and a routine that does not fit
    runs as before.
94. Given a wake-up time at or after a transport time of the same day, then 91 applies (0 min
    available); there is no separate validation message.
95. The wake-up time is used for the fit check only. The morning window still opens at 05:00
    and neither the Nu view nor the rest view shows it.

## Data

96. The stored schema is versioned. `Settings` and the people list are at version 1.
    `PersonData` is at version 2: `MorningDay` has `wake: HHMM | null`, and the migration 1 → 2
    sets `wake` to 06:50 Monday–Friday and 07:30 Saturday–Sunday and changes nothing else. A
    version-1 export file imports through the same migration. A version-2 `PersonData` without
    `wake` is invalid like any other missing field. Any later change of shape needs a new
    version and a migration.
97. Before anything renders, two migration chains run: one over `Settings` + `Person[]`
    (versioned by `Settings.schemaVersion`) and one over each stored `PersonData`. A chain
    applies the functions `n → n+1` in order from the stored version to the current one and
    then validates with zod. The chains take their list of migrations as a parameter; tests
    prove with invented migrations that 1→2→3 run in order and that steps and their order
    survive. A migration that only adds to the routines stores its result without a backup copy.
98. Given a stored value under a `rutin:v1:` key that cannot be parsed or fails validation
    after migration, then the raw value is copied to `rutin:backup:<timestamp>` before defaults
    are stored, and a notice is shown once: "Något gick snett med dina rutiner. Vi har börjat
    om med standardrutinerna." with "OK". Given the copy cannot be stored, then the unreadable
    value stays where it is. For an unreadable people list the app continues with the welcome
    screen; stored `PersonData` of unknown people is left untouched. An unreadable session is
    removed without a backup.
99. At most 5 `rutin:backup:*` keys are kept; when a sixth is written, the oldest is removed,
    never the one just written.
100. Given another tab or the installed app changes a `rutin:v1:*` key, then this instance
     re-reads and validates its state and re-renders without a reload (`storage` event, exposed
     by the storage port). Nothing is written in response to such an event.
101. Given a valid stored `PersonData`, when the app starts with a different catalog, then no
     write is made to that person's key and the routines are unchanged.
102. Stored routines from a newer version of the app are never replaced, backed up or written
     by an older build, at the start or after another tab stored them. For the current person
     the app shows one calm screen instead ("Appen har fått en ny version. Ladda om för att
     fortsätta." with "Ladda om"); their session is left alone too. Other people's are skipped
     untouched.
103. Given storage cannot be written (quota or disabled), then the app keeps working in memory
     for the session and shows once: "Det går inte att spara just nu. Dina ändringar finns kvar
     tills du stänger appen." with a button "OK".
104. "Säkerhetskopia" is a collapsed disclosure in the settings with "Exportera" and
     "Importera".
105. "Exportera" produces the current person's `PersonData` as JSON in a file named
     `rutiner-<YYYY-MM-DD>.json` (`application/json`). Given the browser can share files, then
     the share sheet opens; otherwise, or when sharing fails for another reason than the user
     cancelling, the file is downloaded and "Exporterat ✓" is announced politely. The file holds
     no name, avatar, theme, check-offs or temporary steps.
106. "Importera" opens a file picker (`accept=".json,application/json"`). Checks, in order:
     larger than 100 kB → "Filen är för stor."; not JSON or not valid after migration → "Det
     gick inte att läsa filen."; `schemaVersion` above the app's → "Filen kommer från en nyare
     version av appen.". In each case nothing is changed and the message is shown at the button.
107. Given a valid file, then "Byt ut dina rutiner mot filens?" is shown with "Ja, byt ut" and
     "Avbryt". "Ja, byt ut" copies the current `PersonData` to a backup key (99), stores the
     file's routines with fresh step ids (keeping `catalogId`), removes the current person's
     session and announces "Importerat ✓". Name, avatar and theme are unchanged. Given the
     backup copy cannot be stored, then nothing is replaced. A waiting confirmation belongs to
     the person who chose the file.
108. Given an export from one person, when it is imported for another person, then both have
     the same steps in the same order with the same emoji, text, minutes, weekdays and times.
109. Default routines: wake-up 06:50 Monday–Friday and 07:30 Saturday–Sunday; leaving times
     🚶 08:00 (default) and 🚗 08:15 Monday–Friday and none on Saturday and Sunday, so a wake-up
     time alone gives no routine and no fit line; afternoon 17:00 Monday–Friday; evening 20:30
     Sunday–Thursday.
110. Every default routine fits on every weekday that has an end time (the default morning:
     41 min of work in the 70 min between 06:50 and 08:00). A test pins it, so a change of the
     catalog cannot ship defaults that start with a notice.

## Back button

111. Opening a layer adds one history entry. The system back button closes the top layer only:
     sheet, then editing (or the new-person screen), and from the Nu view or rest view it
     leaves the app. Closing a layer in the UI removes its entry, so back never reopens a
     closed layer. Given the window closes under an open sheet, then that layer is closed. No
     URL changes, and a reload always starts in the Nu view, rest view or welcome screen.

## Illustrations

112. All art is in one style, pencil and watercolor, on transparent backgrounds. It is made at
     design time outside the repo; only the finished files are checked in under `public/art/`.
113. Files: `welcome.webp`; `avatar-<id>.webp` for the 12 avatars; `celebrate-<kind>.webm`
     (VP9 with alpha, plays once, about 2 s) and `celebrate-<kind>.webp` (still) per routine;
     `rest-day.webp` and `rest-night.webp`; `timeup-morning.webp` and `timeup-evening.webp`;
     `pace-calm.webp` and `pace-go.webp` (the same small bird, resting on a twig and lifting
     off); `step-<catalogId>.webp` per catalog step. The app icons in `public/` are drawn in
     the same style; Android builds the splash from the icon, name and `background_color`.
114. `src/art-manifest.ts` lists the art that exists. A test fails when a listed file is
     missing, when a file in `public/art/` is not listed, or when the files together exceed
     2 MB. Art is looked up through the manifest only, so a missing picture never causes a
     request.
115. Given art exists: the welcome screen shows `welcome`; avatars show their picture everywhere
     the emoji would be shown; the celebration shows the routine's picture instead of the large
     emoji; the rest view shows `rest-day` 05:00–17:59 and `rest-night` otherwise; the time-up
     text is accompanied by the picture for morning and evening. A text that stands beside its
     picture (the time-up text, the rest view's greeting and line) drops the emoji at its end.
     Given a picture is not in the manifest, then the emoji is shown, and nothing else changes.
116. Given a step has a `catalogId` with art and its emoji still equals that catalog entry's
     emoji, then the Nu card, the lists (Nu view and editing) and the suggestion grid show the
     picture instead of the emoji; otherwise the emoji. The emoji field in "Ändra steg" always
     shows the emoji. Stored data is never changed by the presence or absence of art.
117. The celebration animation plays only together with the confetti (51); in every other case,
     and with `prefers-reduced-motion: reduce`, the still is shown. The video is muted, inline,
     without controls, does not loop, and gives way to the still when it ends or fails.
118. Pictures are decorative (`alt=""`, the name or text is next to them), have fixed dimensions
     so nothing shifts when they load, are precached by the service worker, and are legible on
     all three themes.

## Release, security and privacy

119. `LICENSE` holds the MIT text with "Copyright (c) 2026 Rutinappen contributors"; the README
     names it and describes the app generically.
120. `scripts/check-history.sh` checks every commit in the history (author, committer, message,
     trailers, file paths, content as text and as bytes) and every annotated tag against the
     local blocklist, and that every identity uses a no-reply address. It prints commit ids and
     file paths only, never the list or the text that matched.
121. `scripts/check-dist.sh` checks that a build contains none of the blocklist's words;
     `pnpm check:privacy` runs both checks.
122. The build takes a base path (`VITE_BASE`, default `/`, on GitHub Pages `/<repo>/`); the
     manifest's `start_url` and `scope`, the service worker's fallback, the art addresses and
     the Trusted Types allowlist for the service worker follow it. `deploy/headers` is the
     source of truth for the security headers. For GitHub Pages, which cannot send custom
     headers, the build renders it into `index.html`: the CSP becomes a `<meta http-equiv>` tag
     (placed so that the character encoding is still declared within the first 1024 bytes), the
     referrer policy a `<meta name="referrer">`, and the headers that cannot be sent are named
     in an explicit list. A test fails when a header of the source is neither in the output nor
     on that list.
123. Given the app was loaded once, when the phone is offline, then it starts and works,
     including fonts and art, also from an address with a query string.
124. The manifest makes the app installable in Chrome on Android (name, icons including
     maskable, `display: standalone`, portrait). A new build takes over without any prompt: the
     service worker skips waiting and claims the page.
125. No request leaves the origin on any screen, and the console has no CSP or Trusted Types
     report. The e2e suite runs on the production build twice: with the headers of
     `deploy/headers`, and from a server that sends no headers and serves under a subpath, the
     way GitHub Pages does, where the meta CSP alone must block an injected style.
126. Trusted Types is enforced, in `deploy/headers` and in the meta CSP: assigning a string to
     an HTML sink throws and is reported. The only policy is `default` in
     `src/trusted-types.ts`, which lets the service worker URL through. Both e2e runs of 125
     stay free of violations.
127. An axe scan without violations and touch targets ≥ 48×48 px on every screen and open sheet,
     in all three themes.
128. `pnpm audit --prod` reports nothing at high or above; domain coverage stays at or above the
     thresholds in `vite.config.ts`; no view contains "missat", "sen" or "försenad".

## Preview panel (development only)

129. A small button "Förhandsvisning" toggles an inline, non-modal panel with: a weekday picker
     and a time field, "Följ riktig tid", quick jumps (Morgon, Eftermiddag, Kväll, Vila) and
     "Börja om". It has no theme picker. `rutin:preview` holds `{ offsetMs }` only; an
     unreadable value is dropped without a backup.
130. Given a weekday and a time are chosen, then now becomes that time on that weekday of the
     current real week (Monday–Sunday), and time keeps running from there. "Följ riktig tid"
     returns to the real clock.
131. The quick jumps Morgon, Eftermiddag and Kväll move now to 30 minutes before the end time of
     that routine's nearest occurrence, searching from today forward; the button is disabled
     when the routine occurs on no day. Vila moves now to 03:00 today, when no window can be
     open.
132. Given the clock was moved, then the offset survives a reload.
133. "Börja om" turns into "Radera allt?" with "Ja, radera" and "Avbryt". "Ja, radera" removes
     every key that starts with `rutin:` and the app continues as on first start: the welcome
     screen, on the real clock, in Akvarell.
134. Given a production build made without `VITE_PREVIEW_PANEL`, then neither the button nor the
     panel's code is in the bundle, and `rutin:preview` is ignored.

## Not built yet: publish and deploy

135. Before anything is pushed to a public remote, the checks of 120 and 121 pass on the final
     history and build. The hosting account serves only this app: no `<account>.github.io` user
     site and no other repo with Pages turned on, because they would share this app's origin,
     storage and service worker scope.
     Recorded deviation (user's decision): the app is hosted on an account that has other Pages
     project sites, so it shares their origin. Accepted because the app touches only `rutin:*`
     keys, its service worker and caches are scoped to its base path, and that account has no
     `<account>.github.io` user site. Kept true by hand: no user site is ever created there,
     and none of the other sites calls `localStorage.clear()` or registers a service worker
     with a wider scope.
136. CI gets a job `deploy` that `needs: check`, runs only for pushes to `prod` (a release is a
     merge of `main` into `prod`), builds once with the repo's base path and publishes `dist/` to GitHub Pages. Its Pages permissions are
     set on that job only, its actions are pinned to commit SHAs, and it uses no secrets. A red
     `check` never deploys. The deployed build is made without the preview-panel flag; the job
     checks that the panel's code is not in it before it publishes.
137. The deployed app is installable from its public address, starts offline after one load,
     and a second deploy takes over without any prompt.
138. On the public address, on an Android phone: install to the home screen; both chimes are
     heard at the right moment and are silent when switched off; the screen stays on during a
     routine; an export on one phone imports on another; a deploy with a changed catalog leaves
     the stored routines alone.

## UI states

| State                             | What is shown                                                                      |
| --------------------------------- | ---------------------------------------------------------------------------------- |
| First start, or no person         | Welcome screen (Akvarell), no "Avbryt"                                             |
| New person from settings          | Welcome screen with "Avbryt"                                                       |
| Window open                       | Person row, header (+ transport on mornings), timer, pace row, Nu card, list, "+ Bara idag" |
| End time passed                   | As above with the calm text instead of the timer and no pace row; Nu card shows minutes only |
| All done                          | Celebration, checked list, "+ Bara idag"                                           |
| No window                         | Rest view with greeting by name and next routine                                   |
| Routine tab without steps         | Hint (78), "+ Lägg till", "Tider"                                                  |
| "Tider", time fits or has no start | Quiet line: work and latest start                                                 |
| "Tider", time does not fit        | Notice in place of the line; short notice at the top of the tab                    |
| Sheet open                        | Modal bottom sheet over the dimmed screen                                          |
| After a removal or copy           | Toast with "Ångra" for 5 s                                                         |
| Import problem                    | Message at the "Importera" button; nothing changed                                 |
| Import ready                      | Inline confirmation                                                                |
| Unreadable stored data            | Defaults (or welcome screen) plus the one-time notice of 98                        |
| Routines from a newer version     | "Appen har fått en ny version…" with "Ladda om" (102)                              |
| Storage cannot be written         | The normal views plus the one-time notice of 103                                   |
| Sound locked or unsupported       | Nothing visible; chimes are silent                                                 |
| Wake lock unsupported             | Nothing visible                                                                    |
| Offline                           | Nothing visible; the app works as usual                                            |
| Unexpected error                  | Error boundary: "Något gick snett" and a button "Ladda om", no stack trace         |

There is no loading state: storage is read synchronously before the first render, and file
reading for import is short enough not to need one.

## Architecture notes

| Layer            | Content                                                                                                                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/domain/`    | Types and zod schemas; time and weekday helpers; windows and the active occurrence; transport and end time; today's steps; backward plan; screen state; timer; pace; fit; chime decision; greeting and next routine; session key and expiry; people, themes, avatars; editing operations (add, change, remove, reorder, copy Monday, temporary steps); migrations; import validation; art lookup; copy |
| `src/catalog.ts` | Catalog steps and the default routines                                                                                                                                                                                                            |
| `src/ports/`     | `Clock` (real, and an offset clock for the preview panel), `Storage` (validated reads, backups, write-failure handling, external changes), `Sound`, `WakeLock`, files (share or download, read as text), history (layers). Each has a real adapter and a fake |
| `src/ui/`        | Welcome screen, Nu view, rest view, celebration, editing screen with sheets and settings, toast, notices, preview panel, error boundary                                                                                                           |

- The domain takes the current moment as an argument. It never reads a clock and has no React,
  DOM or storage imports. ESLint enforces it.
- The app store holds the people list, the settings and the current person's data and session,
  and reloads on a person switch and on external changes.
- Layers and the back button are one small piece of UI state with a history adapter; there is no
  router.
- The preview panel is loaded only when `import.meta.env.DEV` or `VITE_PREVIEW_PANEL` is set, so
  that 134 holds by construction.
- UI copy lives in `src/domain/copy.ts`; tests refer to the constants where they can, not to the
  phrases.

## Tests

- **Domain (Vitest, one test per behavior, builders for test data):** windows, end times and
  transport, today's steps, plan, screen state, timer, pace, fit, chimes, people, editing
  operations, migrations, import validation, defaults, copy. Coverage thresholds for
  `src/domain/` are in `vite.config.ts`.
- **Ports:** each adapter against a fake of the browser API: storage (round trip, corrupt JSON,
  backup, backup limit, write failure, external changes), offset clock, Web Audio, wake lock,
  files, history.
- **Tokens:** a unit test reads the theme token files and asserts the no-red rule of 23.
- **UI (Testing Library, by role, fakes for the ports, fake timers):** every criterion with
  visible behavior, including focus handling of sheets and the toast's timing.
- **E2E (Playwright, Pixel 7 viewport, on the built app):** three projects. `android-chrome`
  runs against the build served with the headers of `deploy/headers`; `android-chrome-pages`
  against a build under a subpath served without headers; `android-chrome-no-preview` against a
  build without the preview panel (134). They cover the main flows, offline start, axe and
  target size per theme, and that there are no CSP reports and no foreign requests.

## Threat notes

- **Stored data is untrusted.** Everything read from localStorage goes through zod, including
  `rutin:preview`. Unreadable user data is backed up and never silently replaced. `storage`
  events are treated as untrusted reads and never trigger writes (no ping-pong between tabs).
  Backups are capped at 5 so that a corrupt value cannot fill the quota over time.
- **Imported files are untrusted.** Size is checked before reading (100 kB), the text is parsed
  with `JSON.parse` and validated with the same zod schemas as storage; unknown keys are
  dropped, step ids are regenerated, and nothing from the file is used as a key, URL, class
  name or HTML.
- **User input** (names, step text, emoji) is length-capped by the schema and rendered as React
  text only. Names are never placed in file names, URLs, the document title or the export, and
  never leave the phone.
- **Theme and avatar** are applied only from validated enums and known ids, never from a raw
  stored string.
- **Export** uses a blob URL and the `download` attribute or the Web Share API. No network is
  involved, and the strict CSP allows it as is.
- **Overlays and drag-and-drop** work under `style-src 'self'`: sheets and toasts are plain
  components, not primitives that inject `<style>` tags. dnd-kit sets inline `style` attributes
  through the DOM API, which the policy allows.
- **Dependencies:** runtime dependencies are few, new versions must be at least 7 days old, the
  lockfile is committed and `pnpm audit` runs in CI.
- **History entries** carry a layer name only. State read back from `history.state` is
  validated against the known layer names and otherwise ignored.
- **Audio and wake lock** need no permission prompts and no header changes. The audio context
  is only created after a user gesture.
- **Art** is static files from the origin. No runtime drawing library, no sound packs, no SVG
  with scripts; WebM is played muted through `media-src 'self'`.
- **The preview panel** is not a security feature and not an access control. It is excluded
  from production builds because it would confuse children.
- **GitHub Pages sends no custom headers.** The CSP is enforced from a `<meta>` tag, which
  cannot carry `frame-ancestors`; Permissions-Policy, COOP, CORP, nosniff and the per-path
  cache rules are not sent at all. This is accepted because the app holds no credentials and
  talks to no server. A host with headers needs only another output format of the script of
  122.
- **Shared origin.** Every repo of a GitHub account is served from `<account>.github.io` and
  shares its localStorage and service worker origin; see 135.
- **No personal data in the repo or the build.** Test data and screenshots use invented names
  ("Alex", "Sam"). The blocklist is local, and its checks report locations only.

## Out of scope

- Backend, accounts, sync between devices, a parent view, statistics, history and rewards.
- Push notifications, and sound when the app is closed or hidden; a volume control.
- More than three routines; different routines for different homes; school holidays beyond
  "no routine" per weekday.
- Planning temporary steps ahead, and reordering or editing them after they are added.
- Using the wake-up time for anything but the fit check; a "home from school" time for
  afternoons (the afternoon is checked against 13:00 only).
- Suggesting which step to skip, shortening steps automatically, more than two pace states, and
  measuring how long steps really take.
- Restoring a `rutin:backup:*` copy from the UI, and exporting several people at once.
- A theme editor or more than the three themes; a theme choice on the welcome screen.
- URL routing and deep links.
- iOS, dark mode, a desktop or landscape layout, and other languages than Swedish.
