export const UNITS = [
	'minute',
	'hour',
	'day',
	'week',
	'month',
	'year',
] as const
export type QuickAddUnit = typeof UNITS[number]

// The order is the order in which the parser checks them: the first keyword found in the text wins.
export const KEYWORDS = [
	'today',
	'tonight',
	'thisMorning',
	'tomorrow',
	'nextMonday',
	'thisWeekend',
	'laterThisWeek',
	'laterNextWeek',
	'nextWeek',
	'nextMonth',
	'endOfMonth',
] as const
export type QuickAddKeyword = typeof KEYWORDS[number]

export const REPEAT_WORDS = [
	'hourly',
	'daily',
	'weekly',
	'monthly',
	'yearly',
	'halfYearly',
	'everyTwoYears',
] as const
export type QuickAddRepeatWord = typeof REPEAT_WORDS[number]

// How to read "05/06": month first or day first
export type QuickAddDateOrder = 'MDY' | 'DMY'

/**
 * All words the quick add magic date and repeat parser understands. Every string is lowercase,
 * every list holds alternative spellings of the same meaning.
 *
 * Templates are short phrases with placeholders, e.g. `in {amount} {unit}` or `{weekday} prochain`.
 */
export interface QuickAddGrammar {
	keywords: Record<QuickAddKeyword, string[]>
	// Index 0 is sunday, like Date.getDay()
	weekdays: string[][]
	// Index 0 is january, like Date.getMonth()
	months: string[][]
	units: Record<QuickAddUnit, string[]>
	numbers: Record<string, number>
	// Words meaning "1" only in the "in {amount} {unit}" rule ("in a week")
	indefiniteArticles: string[]
	// "." is always accepted as well
	ordinalSuffixes: string[]
	am: string[]
	pm: string[]
	repeatWords: Record<QuickAddRepeatWord, string[]>
	templates: {
		// {amount} {unit}
		in: string[]
		// {weekday}, or {nextWeekday} which never means today: German "nächsten Mittwoch" on a
		// wednesday is a week later, while English "next wednesday" is today
		weekday: string[]
		// {time} ("5", "5:30", "5pm") or {timeWithMinutes} (only "5:30", never am/pm).
		// "{timeWithMinutes}" alone is only read right after a date ("morgen 14:30") and only as 0:00 to 23:59.
		time: string[]
		// {unit}, optionally {amount}, or {weekday}: "every tuesday" repeats weekly from the next tuesday
		every: string[]
	}
	// Words right before a date that go with it, like "by" in "Pay rent by friday"
	datePrepositions: string[]
	// Phrases which contain a keyword but are no date, like German "guten Morgen"
	ignore: string[]
	dateOrder: QuickAddDateOrder
}

export const ENGLISH_GRAMMAR: QuickAddGrammar = {
	keywords: {
		today: ['today'],
		tonight: ['tonight'],
		thisMorning: ['this morning'],
		tomorrow: ['tomorrow'],
		nextMonday: ['next monday'],
		thisWeekend: ['this weekend'],
		laterThisWeek: ['later this week'],
		laterNextWeek: ['later next week'],
		nextWeek: ['next week'],
		nextMonth: ['next month'],
		endOfMonth: ['end of month'],
	},
	weekdays: [
		['sunday', 'sun'],
		['monday', 'mon'],
		['tuesday', 'tue'],
		['wednesday', 'wed'],
		['thursday', 'thu'],
		['friday', 'fri'],
		['saturday', 'sat'],
	],
	months: [
		['january', 'jan'],
		['february', 'feb'],
		['march', 'mar'],
		['april', 'apr'],
		['may'],
		['june', 'jun'],
		['july', 'jul'],
		['august', 'aug'],
		['september', 'sep'],
		['october', 'oct'],
		['november', 'nov'],
		['december', 'dec'],
	],
	units: {
		minute: ['minute', 'minutes'],
		hour: ['hour', 'hours'],
		day: ['day', 'days'],
		week: ['week', 'weeks'],
		month: ['month', 'months'],
		year: ['year', 'years'],
	},
	numbers: {
		one: 1,
		two: 2,
		three: 3,
		four: 4,
		five: 5,
		six: 6,
		seven: 7,
		eight: 8,
		nine: 9,
		ten: 10,
		eleven: 11,
		twelve: 12,
	},
	indefiniteArticles: ['a', 'an'],
	ordinalSuffixes: ['st', 'nd', 'rd', 'th'],
	am: ['am'],
	pm: ['pm'],
	repeatWords: {
		hourly: ['hourly'],
		daily: ['daily'],
		weekly: ['weekly'],
		monthly: ['monthly'],
		yearly: ['yearly', 'annually'],
		halfYearly: ['biannually', 'semiannually'],
		everyTwoYears: ['biennially'],
	},
	templates: {
		in: ['in {amount} {unit}'],
		weekday: ['next {weekday}', '{weekday}'],
		time: ['at {time}'],
		every: [
			'every {amount} {unit}',
			'every {unit}',
			'every {weekday}',
			'each {amount} {unit}',
			'each {unit}',
			'each {weekday}',
		],
	},
	datePrepositions: ['on', 'by'],
	// Contains no keyword, only shows translators what this is for
	ignore: ['good morning'],
	dateOrder: 'MDY',
}
