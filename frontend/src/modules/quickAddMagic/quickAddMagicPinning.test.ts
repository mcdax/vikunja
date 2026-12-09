import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {createPinia, setActivePinia} from 'pinia'

import {queryClient} from '@/client/queryClient'
import {useAuthStore} from '@/stores/auth'
import {REPEAT_TYPES} from '@/types/IRepeatAfter'

import {parseTaskText} from '.'

// Pins behaviour of the date and repeat parser that quickAddMagic.test.ts leaves open.
// Tuesday, 2026-08-04 09:15
const NOW = new Date(2026, 7, 4, 9, 15)

function dateOf(text: string) {
	const {date} = parseTaskText(text, undefined, new Date(NOW))
	return date === null
		? null
		: [
			date.getFullYear(),
			date.getMonth() + 1,
			date.getDate(),
			date.getHours(),
			date.getMinutes(),
		]
}

describe('Quick add magic, pinned behaviour', () => {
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
		['Buy milk TODAY', 'Buy milk'],
		['Today and today again', 'and  again'],
		['Call Tomorrow at 5pm', 'Call'],
		['Plan NEXT WEEK', 'Plan'],
	])('removes keywords regardless of case: "%s"', (text, expected) => {
		expect(parseTaskText(text, undefined, new Date(NOW)).text).toBe(expected)
	})

	it.each([
		// "next monday" is a keyword, "next tuesday" goes through the weekday rule and is today
		['Meeting next monday', [2026, 8, 10, 12, 0]],
		['Meeting next tuesday', [2026, 8, 4, 9, 15]],
		['Meeting tue', [2026, 8, 4, 9, 15]],
		['Meeting SAT at 12am', [2026, 8, 8, 0, 0]],
		['Meeting tonight', [2026, 8, 4, 21, 0]],
		['Meeting this morning', [2026, 8, 4, 9, 0]],
		['Meeting end of month', [2026, 8, 31, 9, 0]],
		['Meeting next month', [2026, 9, 1, 12, 0]],
		['Meeting later next week', [2026, 8, 13, 12, 0]],
		['Meeting this weekend', [2026, 8, 8, 12, 0]],
	])('keyword and weekday dates: "%s"', (text, expected) => {
		expect(dateOf(text)).toEqual(expected)
	})

	it.each([
		['Pay feb 31', [2027, 3, 3, 0, 0]],
		['Pay 27 jan', [2027, 1, 27, 0, 0]],
		['Pay jan 27', [2027, 1, 27, 0, 0]],
		['Pay September 5', [2026, 9, 5, 0, 0]],
		['Pay 5 MAY at 7:30 pm', [2027, 5, 5, 19, 30]],
		['Pay 17th may', [2027, 5, 17, 9, 15]],
		['Pay 17. dec @ 9', [2026, 12, 17, 9, 0]],
		['Pay 3rd at 12pm', [2026, 9, 3, 12, 0]],
		['meeting 9/11 at 10:00 notes', [2026, 9, 11, 10, 0]],
		['Pay at 5', [2026, 8, 4, 5, 0]],
	])('day, month and time: "%s"', (text, expected) => {
		expect(dateOf(text)).toEqual(expected)
	})

	it('drops a month and day that is not a valid date from the title', () => {
		const result = parseTaskText('Report jan 0', undefined, new Date(NOW))
		expect(result.date).toBeNull()
		expect(result.text).toBe('Report')
	})

	it.each([
		['in an hour', [2026, 8, 4, 10, 15]],
		['in A week', [2026, 8, 11, 9, 15]],
		['in twelve months', [2027, 8, 4, 9, 15]],
		['in 90 Minutes', [2026, 8, 4, 10, 45]],
	])('relative dates: "%s"', (text, expected) => {
		expect(dateOf(`Task ${text}`)).toEqual(expected)
	})

	it.each([
		['Water plants every 5 minutes', null],
		['Water plants every a week', null],
		['Water plants each two weeks', {amount: 2, type: REPEAT_TYPES.Weeks}],
		['Water plants every Days', {amount: 1, type: REPEAT_TYPES.Days}],
		['Water plants Semiannually', {amount: 6, type: REPEAT_TYPES.Months}],
		['Water plants biennially', {amount: 2, type: REPEAT_TYPES.Years}],
		['Water plants annually', {amount: 1, type: REPEAT_TYPES.Years}],
		['Water plants hourly', {amount: 1, type: REPEAT_TYPES.Hours}],
	])('repeats: "%s"', (text, expected) => {
		expect(parseTaskText(text, undefined, new Date(NOW)).repeats).toEqual(expected)
	})

	it.each([
		['Call mom on friday', 'Call mom'],
		['Pay rent by jan 27', 'Pay rent'],
		['Pay rent By Tomorrow at 5pm', 'Pay rent'],
		['Turn on lights tomorrow', 'Turn on lights'],
		['Stand by', 'Stand by'],
	])('removes "on" and "by" right before a date: "%s"', (text, expected) => {
		expect(parseTaskText(text, undefined, new Date(NOW)).text).toBe(expected)
	})

	// A weekday after "every" repeats weekly and starts on that weekday, today if it is today
	it.each([
		['Take out trash every friday', [2026, 8, 7, 9, 15], 'Take out trash'],
		['Take out trash Every Friday at 7am', [2026, 8, 7, 7, 0], 'Take out trash'],
		['every sunday water plants', [2026, 8, 9, 9, 15], 'water plants'],
		['Take out trash each tuesday', [2026, 8, 4, 9, 15], 'Take out trash'],
	])('weekly repeats on a weekday: "%s"', (text, expectedDate, expectedText) => {
		const result = parseTaskText(text, undefined, new Date(NOW))
		expect(result.repeats).toEqual({amount: 1, type: REPEAT_TYPES.Weeks})
		expect(dateOf(text)).toEqual(expectedDate)
		expect(result.text).toBe(expectedText)
	})

	it.each([
		'Read every tuesdays',
		'Fix everyday monday bug',
	])('no weekly repeat in "%s"', text => {
		expect(parseTaskText(text, undefined, new Date(NOW)).repeats).toBeNull()
	})
})
