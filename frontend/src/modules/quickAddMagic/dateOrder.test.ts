import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {createPinia, setActivePinia} from 'pinia'

import {queryClient} from '@/client/queryClient'
import {DATE_DISPLAY} from '@/constants/dateDisplay'
import {useAuthStore} from '@/stores/auth'

import {parseTaskText} from '.'
import {ENGLISH_GRAMMAR} from './grammar'
import {buildQuickAddGrammar, dateOrderFor, dateOrderFromIntl} from './grammarBuilder'
import {GERMAN} from './testFixtures/de'
import {messagesFrom} from './testFixtures/grammarMessages'

// Tuesday, 2026-08-04 09:15
const NOW = new Date(2026, 7, 4, 9, 15)
const DAY_FIRST = {...ENGLISH_GRAMMAR, dateOrder: 'DMY' as const}

function dateOf(text: string, grammar = ENGLISH_GRAMMAR) {
	const {date} = parseTaskText(text, undefined, new Date(NOW), grammar)
	return date === null ? null : [date.getFullYear(), date.getMonth() + 1, date.getDate()]
}

describe('Numeric date order', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(NOW)
		queryClient.clear()
		setActivePinia(createPinia())
		useAuthStore()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it.each([
		['Pay 05/06/2027', [2027, 5, 6], [2027, 6, 5]],
		['Pay 05/06', [2027, 5, 6], [2027, 6, 5]],
		['Pay 9/11 at 10:00', [2026, 9, 11], [2026, 11, 9]],
		// Only one reading is a valid date
		['Pay 13/06', [2027, 6, 13], [2027, 6, 13]],
		['Pay 06/13', [2027, 6, 13], [2027, 6, 13]],
		// Patterns which name their parts don't change
		['Pay 2027/05/06', [2027, 5, 6], [2027, 5, 6]],
		['Pay 2027-05-06', [2027, 5, 6], [2027, 5, 6]],
		['Pay 05.06.2027', [2027, 6, 5], [2027, 6, 5]],
		['Pay 05.06.', [2027, 6, 5], [2027, 6, 5]],
		['Pay 24.12. at 18:00', [2026, 12, 24], [2026, 12, 24]],
	])('"%s"', (text, monthFirst, dayFirst) => {
		expect(dateOf(text)).toEqual(monthFirst)
		expect(dateOf(text, DAY_FIRST)).toEqual(dayFirst)
	})

	it('reads day first for German', () => {
		expect(dateOf('Steuer 05/06 um 9 Uhr', buildQuickAddGrammar('de-DE', messagesFrom(GERMAN)))).toEqual([2027, 6, 5])
	})

	it.each([
		['en-US', 'MDY'],
		['de-DE', 'DMY'],
		['fr-FR', 'DMY'],
		['en-GB', 'DMY'],
		['ja-JP', 'MDY'],
		['hu-HU', 'MDY'],
	])('reads the order of %s from Intl', (locale, expected) => {
		expect(dateOrderFromIntl(locale)).toBe(expected)
	})

	it.each([
		['en', DATE_DISPLAY.RELATIVE, 'MDY'],
		['en', DATE_DISPLAY.DD_SLASH_MM_YYYY, 'DMY'],
		['en', DATE_DISPLAY.DD_MM_YYYY, 'DMY'],
		['en', DATE_DISPLAY.DAY_MONTH_YEAR, 'MDY'],
		['de-DE', DATE_DISPLAY.RELATIVE, 'DMY'],
		['de-DE', DATE_DISPLAY.YYYY_MM_DD, 'DMY'],
		['de-DE', DATE_DISPLAY.MM_SLASH_DD_YYYY, 'MDY'],
		['de-DE', DATE_DISPLAY.MM_DD_YYYY, 'MDY'],
		['de-swiss', undefined, 'DMY'],
		['ja-JP', DATE_DISPLAY.RELATIVE, 'MDY'],
	] as const)('%s with %s reads %s', (locale, dateDisplay, expected) => {
		expect(dateOrderFor(locale, dateDisplay)).toBe(expected)
	})
})
