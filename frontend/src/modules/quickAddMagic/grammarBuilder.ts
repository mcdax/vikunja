import {DATE_DISPLAY, type DateDisplay} from '@/constants/dateDisplay'

import {
	ENGLISH_GRAMMAR,
	KEYWORDS,
	REPEAT_WORDS,
	UNITS,
	type QuickAddDateOrder,
	type QuickAddGrammar,
} from './grammar'
import {BARE_TIME_TEMPLATE} from './grammarCompiler'

/**
 * Returns the translation of a key below `task.quickAddMagic.grammar`, with placeholders like `{amount}`
 * left in place, or undefined when the active language has no translation for it.
 */
export type GrammarMessages = (key: string) => string | undefined

export const WEEKDAY_KEYS = [
	'sunday',
	'monday',
	'tuesday',
	'wednesday',
	'thursday',
	'friday',
	'saturday',
] as const

export const MONTH_KEYS = [
	'january',
	'february',
	'march',
	'april',
	'may',
	'june',
	'july',
	'august',
	'september',
	'october',
	'november',
	'december',
] as const

export const NUMBER_KEYS = [
	'one',
	'two',
	'three',
	'four',
	'five',
	'six',
	'seven',
	'eight',
	'nine',
	'ten',
	'eleven',
	'twelve',
] as const

// "|" can't separate variants, vue-i18n reads it as plural forms
const SEPARATOR = /[,،、]/
// A variant with a prefix character would fight with labels, projects, priorities and assignees
const PREFIX_CHARACTERS = /[*+!@#]/

const lowercaseOutsidePlaceholders = (template: string): string => template
	.split(/(\{\w+\})/)
	.map(part => part.startsWith('{') ? part : part.toLowerCase())
	.join('')

export function splitVariants(value: string | undefined): string[] {
	if (value === undefined) {
		return []
	}
	return value
		.split(SEPARATOR)
		.map(variant => lowercaseOutsidePlaceholders(variant.trim().replace(/\s+/g, ' ')))
		.filter(variant => variant !== '' && !PREFIX_CHARACTERS.test(variant))
}

// A template of placeholders only ("{time}", "{amount} {unit}") would read every number as a time or a date
const hasFixedWord = (template: string): boolean => /[\p{L}\p{N}]/u.test(template.replace(/\{\w+\}/g, ''))

const byKey = <K extends string>(keys: readonly K[], read: (key: K) => string[]) =>
	Object.fromEntries(keys.map(key => [key, read(key)])) as Record<K, string[]>

export function grammarFromMessages(messages: GrammarMessages): Partial<QuickAddGrammar> {
	const read = (key: string) => splitVariants(messages(key))
	const numbers: Record<string, number> = {}
	NUMBER_KEYS.forEach((key, i) => read(`numbers.${key}`).forEach(form => {
		numbers[form] = i + 1
	}))

	return {
		keywords: byKey(KEYWORDS, read),
		weekdays: WEEKDAY_KEYS.map(key => read(`weekdays.${key}`)),
		months: MONTH_KEYS.map(key => read(`months.${key}`)),
		units: byKey(UNITS, unit => read(`units.${unit}`)),
		numbers,
		indefiniteArticles: read('indefiniteArticles'),
		ordinalSuffixes: read('ordinalSuffixes'),
		am: read('am'),
		pm: read('pm'),
		repeatWords: byKey(REPEAT_WORDS, read),
		templates: {
			in: read('in').filter(hasFixedWord),
			weekday: read('weekday'),
			// "{timeWithMinutes}" alone is the one exception: the parser only reads it right after a date
			time: read('time').filter(template => hasFixedWord(template) || template === BARE_TIME_TEMPLATE),
			every: read('every').filter(hasFixedWord),
		},
		datePrepositions: read('datePrepositions'),
		ignore: read('ignore'),
	}
}

// Vikunja language codes Intl does not know under that name
const INTL_LOCALES: Record<string, string> = {
	'de-swiss': 'de-CH',
	'no-NO': 'nb-NO',
}

export const toIntlLocale = (locale: string): string => INTL_LOCALES[locale] ?? locale

function namesFromIntl(
	locale: string,
	count: number,
	dateOf: (i: number) => Date,
	options: Intl.DateTimeFormatOptions,
	part: 'month' | 'weekday',
): string[][] {
	// Without gregory and latn, ar-SA and fa-IR would give names from other calendars
	const formats = [
		{...options},
		{...options, day: 'numeric' as const},
	].map(o => new Intl.DateTimeFormat(locale, {
		...o,
		calendar: 'gregory',
		numberingSystem: 'latn',
		timeZone: 'UTC',
	}))
	return Array.from({length: count}, (_, i) => {
		const names = formats.map(format => format.formatToParts(dateOf(i)).find(p => p.type === part)?.value ?? '')
		// "Sept." is written without the dot as well
		return [...new Set(names.flatMap(name => [name, name.replace(/\.$/, '')]))]
			.map(name => name.toLowerCase())
			// cs, fi, ja, zh and others give a plain number for short months: "2 apples" is no february
			.filter(name => /\p{L}/u.test(name))
	})
}

/**
 * Month and weekday names in the given language, so they work before anyone translated the grammar.
 * Short weekday names are left out on purpose, they are everyday words too often ("Mo", "So", "mer.").
 */
export function grammarFromIntl(locale: string): Pick<QuickAddGrammar, 'weekdays' | 'months'> {
	try {
		const month = (i: number) => new Date(Date.UTC(2021, i, 15))
		const months = [
			...namesFromIntl(locale, 12, month, {month: 'long'}, 'month'),
			...namesFromIntl(locale, 12, month, {month: 'short'}, 'month'),
		]
		// 2021-01-03 was a sunday
		const weekdays = namesFromIntl(locale, 7, i => new Date(Date.UTC(2021, 0, 3 + i)), {weekday: 'long'}, 'weekday')
		return {
			weekdays,
			months: Array.from({length: 12}, (_, i) => [...new Set([...months[i], ...months[i + 12]])]),
		}
	} catch {
		return {weekdays: [], months: []}
	}
}

/**
 * Whether the language writes the day before the month in numeric dates. Year-first languages
 * (ja, hu, …) write month before day.
 */
export function dateOrderFromIntl(locale: string): QuickAddDateOrder {
	try {
		const parts = new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'numeric', year: 'numeric'})
			.formatToParts(new Date(Date.UTC(2021, 1, 17)))
			.map(part => part.type)
		return parts.indexOf('day') < parts.indexOf('month') ? 'DMY' : 'MDY'
	} catch {
		return 'MDY'
	}
}

/**
 * How to read "05/06": a date format setting with a clear order wins, then the language.
 * English keeps reading month first.
 */
export function dateOrderFor(locale: string, dateDisplay: DateDisplay | undefined): QuickAddDateOrder {
	switch (dateDisplay) {
		case DATE_DISPLAY.MM_DD_YYYY:
		case DATE_DISPLAY.MM_SLASH_DD_YYYY:
			return 'MDY'
		case DATE_DISPLAY.DD_MM_YYYY:
		case DATE_DISPLAY.DD_SLASH_MM_YYYY:
			return 'DMY'
		default:
			return locale === 'en' ? 'MDY' : dateOrderFromIntl(toIntlLocale(locale))
	}
}

const unique = (...lists: (string[] | undefined)[]) => [...new Set(lists.flatMap(list => list ?? []))]

/**
 * Joins indexed form lists. A fallback form the primary language uses with another meaning is dropped.
 */
function mergeIndexed(primary: string[][], fallback: string[][]): string[][] {
	const taken = new Map<string, number>()
	primary.forEach((forms, i) => forms.forEach(form => taken.set(form, i)))
	return fallback.map((forms, i) => unique(
		primary[i],
		forms.filter(form => (taken.get(form) ?? i) === i),
	))
}

function mergeKeyed<K extends string>(
	primary: Partial<Record<K, string[]>> | undefined,
	fallback: Record<K, string[]>,
	exclusive: boolean,
): Record<K, string[]> {
	const keys = Object.keys(fallback) as K[]
	if (!exclusive) {
		return byKey(keys, key => unique(primary?.[key], fallback[key]))
	}
	const merged = mergeIndexed(keys.map(key => primary?.[key] ?? []), keys.map(key => fallback[key]))
	return Object.fromEntries(keys.map((key, i) => [key, merged[i]])) as Record<K, string[]>
}

/**
 * Combines the grammar of the user's language with the fallback (English), so English keeps working
 * in every language. Where a form means different things in both, the primary language wins.
 */
export function mergeGrammars(primary: Partial<QuickAddGrammar>, fallback: QuickAddGrammar = ENGLISH_GRAMMAR): QuickAddGrammar {
	const [am, pm] = mergeIndexed([primary.am ?? [], primary.pm ?? []], [fallback.am, fallback.pm])
	return {
		keywords: mergeKeyed(primary.keywords, fallback.keywords, false),
		weekdays: mergeIndexed(primary.weekdays ?? [], fallback.weekdays),
		months: mergeIndexed(primary.months ?? [], fallback.months),
		units: mergeKeyed(primary.units, fallback.units, true),
		numbers: {...fallback.numbers, ...primary.numbers},
		indefiniteArticles: unique(primary.indefiniteArticles, fallback.indefiniteArticles),
		ordinalSuffixes: unique(primary.ordinalSuffixes, fallback.ordinalSuffixes),
		am,
		pm,
		repeatWords: mergeKeyed(primary.repeatWords, fallback.repeatWords, true),
		templates: mergeKeyed(primary.templates, fallback.templates, false),
		datePrepositions: unique(primary.datePrepositions, fallback.datePrepositions),
		ignore: unique(primary.ignore, fallback.ignore),
		dateOrder: primary.dateOrder ?? fallback.dateOrder,
	}
}

/**
 * The grammar for a language: its translated strings, month and weekday names from Intl, and English.
 */
export function buildQuickAddGrammar(
	locale: string,
	messages: GrammarMessages,
	dateOrder: QuickAddDateOrder = dateOrderFromIntl(toIntlLocale(locale)),
): QuickAddGrammar {
	const translated = grammarFromMessages(messages)
	const intl = grammarFromIntl(toIntlLocale(locale))
	return mergeGrammars({
		...translated,
		dateOrder,
		weekdays: WEEKDAY_KEYS.map((_, i) => unique(translated.weekdays?.[i], intl.weekdays[i])),
		months: MONTH_KEYS.map((_, i) => unique(translated.months?.[i], intl.months[i])),
	})
}
