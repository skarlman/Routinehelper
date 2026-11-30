import { describe, expect, it } from 'vitest'
import {
  BACKUP_TITLE,
  DATA_NOTICE_TEXT,
  EXPORT_LABEL,
  EXPORTED_TEXT,
  IMPORT_CONFIRM_NO,
  IMPORT_CONFIRM_TEXT,
  IMPORT_CONFIRM_YES,
  IMPORT_LABEL,
  IMPORT_NEWER_TEXT,
  IMPORT_TOO_LARGE_TEXT,
  IMPORT_UNREADABLE_TEXT,
  IMPORTED_TEXT,
  SAVE_NOTICE_TEXT,
} from './copy'

/** The one place that pins the wording the spec mandates; every other test refers to these
 * constants instead of repeating the text. */
describe('the copy that the spec mandates (98, 104–107)', () => {
  it('has the exact Swedish wording', () => {
    expect({
      DATA_NOTICE_TEXT,
      SAVE_NOTICE_TEXT,
      BACKUP_TITLE,
      EXPORT_LABEL,
      IMPORT_LABEL,
      EXPORTED_TEXT,
      IMPORTED_TEXT,
      IMPORT_TOO_LARGE_TEXT,
      IMPORT_UNREADABLE_TEXT,
      IMPORT_NEWER_TEXT,
      IMPORT_CONFIRM_TEXT,
      IMPORT_CONFIRM_YES,
      IMPORT_CONFIRM_NO,
    }).toEqual({
      DATA_NOTICE_TEXT:
        'Något gick snett med dina rutiner. Vi har börjat om med standardrutinerna.',
      SAVE_NOTICE_TEXT:
        'Det går inte att spara just nu. Dina ändringar finns kvar tills du stänger appen.',
      BACKUP_TITLE: 'Säkerhetskopia',
      EXPORT_LABEL: 'Exportera',
      IMPORT_LABEL: 'Importera',
      EXPORTED_TEXT: 'Exporterat ✓',
      IMPORTED_TEXT: 'Importerat ✓',
      IMPORT_TOO_LARGE_TEXT: 'Filen är för stor.',
      IMPORT_UNREADABLE_TEXT: 'Det gick inte att läsa filen.',
      IMPORT_NEWER_TEXT: 'Filen kommer från en nyare version av appen.',
      IMPORT_CONFIRM_TEXT: 'Byt ut dina rutiner mot filens?',
      IMPORT_CONFIRM_YES: 'Ja, byt ut',
      IMPORT_CONFIRM_NO: 'Avbryt',
    })
  })
})
