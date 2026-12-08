import {
	ENGLISH_GRAMMAR,
	KEYWORDS,
	UNITS,
	type QuickAddGrammar,
	type QuickAddKeyword,
	type QuickAddRepeatWord,
	type QuickAddUnit,
} from './grammar'

export interface CompiledQuickAddGrammar {
	grammar: QuickAddGrammar
	keywords: {keyword: QuickAddKeyword, forms: string}[]
	// Regex group of every month name, longest first
	months: string
	monthIndex: Map<string, number>
	weekdays: string
	weekdayIndex: Map<string, number>
	units: string
	unitIndex: Map<string, QuickAddUnit>
	repeatUnits: string
	numbers: string
	numberIndex: Map<string, number>
	indefiniteArticles: string
	ordinalSuffixes: string
	ampm: string
	repeatWords: string
	repeatWordIndex: Map<string, QuickAddRepeatWord>
	// Alternations of the templates with numbered named groups, null if no template is usable
	inTemplates: string | null
	weekdayTemplates: string | null
	timeTemplates: string | null
	everyTemplates: string | null
	// What may follow a date in the middle of the text to mark it as a date with a time
	timeLeadIns: string
}

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

const NEVER = '(?!)'

/**
 * A non-capturing group of all forms, longest first, so "january" wins over "jan"
 * when nothing after the group forces a word end.
 */
export function formsGroup(forms: Iterable<string>): string {
	const unique = [...new Set([...forms].filter(f => f !== ''))]
	if (unique.length === 0) {
		return NEVER
	}
	unique.sort((a, b) => b.length - a.length)
	return `(?:${unique.map(escapeRegExp).join('|')})`
}

function indexOf<T>(entries: [string[], T][]): Map<string, T> {
	const map = new Map<string, T>()
	entries.forEach(([forms, value]) => forms.forEach(form => {
		if (!map.has(form)) {
			map.set(form, value)
		}
	}))
	return map
}

const PLACEHOLDER = /\{(\w+)\}/g

/**
 * Turns templates like `in {amount} {unit}` into one alternation. Every placeholder becomes a named group
 * with the index of its template appended (`amount0`, `unit0`), read back with `templateGroup`.
 * Named groups inside a placeholder pattern must end in `_` (`(?<ampm_>`) to get the same index.
 * Templates using unknown placeholders, using one twice or missing a required one are dropped.
 */
export function compileTemplates(
	templates: string[],
	placeholders: Record<string, string>,
	required: string[],
): string | null {
	const compiled: {length: number, source: string}[] = []
	templates.forEach(template => {
		const used = [...template.matchAll(PLACEHOLDER)].map(m => m[1])
		const valid = used.every(name => name in placeholders)
			&& new Set(used).size === used.length
			&& required.every(name => used.includes(name))
		if (!valid) {
			return
		}
		const index = compiled.length
		const source = template
			.split(PLACEHOLDER)
			.map((part, i) => i % 2 === 1
				? `(?<${part}${index}>${placeholders[part].replace(/\(\?<(\w+)_>/g, `(?<$1${index}>`)})`
				: escapeRegExp(part.replace(/\s+/g, ' ')))
			.join('')
		compiled.push({length: template.length, source})
	})
	if (compiled.length === 0) {
		return null
	}
	compiled.sort((a, b) => b.length - a.length)
	return `(?:${compiled.map(c => c.source).join('|')})`
}

export function templateGroup(groups: Record<string, string | undefined> | undefined, name: string): string | undefined {
	if (groups === undefined) {
		return undefined
	}
	const key = Object.keys(groups).find(k => k.replace(/[0-9]+$/, '') === name && groups[k] !== undefined)
	return key === undefined ? undefined : groups[key]
}

export const TIME_PATTERN_WITHOUT_AMPM = '[0-9][0-9]?(?::[0-9][0-9])?'

function compile(grammar: QuickAddGrammar): CompiledQuickAddGrammar {
	const numbers = formsGroup(Object.keys(grammar.numbers))
	const units = formsGroup(UNITS.flatMap(unit => grammar.units[unit]))
	// There is no repeat type for minutes
	const repeatUnits = formsGroup(UNITS.filter(unit => unit !== 'minute').flatMap(unit => grammar.units[unit]))
	const indefiniteArticles = formsGroup(grammar.indefiniteArticles)
	const ampm = formsGroup([...grammar.am, ...grammar.pm])
	const weekdays = formsGroup(grammar.weekdays.flat())
	const time = `${TIME_PATTERN_WITHOUT_AMPM}(?: ?(?<ampm_>${ampm}))?`
	const leadIns = grammar.templates.time
		.map(template => template.split('{time}')[0])
		.filter(leadIn => leadIn.trim() !== '')
		.map(leadIn => escapeRegExp(leadIn.trim()) + ' ')

	return {
		grammar,
		keywords: KEYWORDS.map(keyword => ({keyword, forms: formsGroup(grammar.keywords[keyword])})),
		months: formsGroup(grammar.months.flat()),
		monthIndex: indexOf(grammar.months.map((forms, i) => [forms, i])),
		weekdays,
		weekdayIndex: indexOf(grammar.weekdays.map((forms, i) => [forms, i])),
		units,
		unitIndex: indexOf(UNITS.map(unit => [grammar.units[unit], unit])),
		repeatUnits,
		numbers,
		numberIndex: new Map(Object.entries(grammar.numbers)),
		indefiniteArticles,
		ordinalSuffixes: formsGroup(grammar.ordinalSuffixes),
		ampm,
		repeatWords: formsGroup(Object.values(grammar.repeatWords).flat()),
		repeatWordIndex: indexOf(Object.entries(grammar.repeatWords).map(([word, forms]) => [forms, word as QuickAddRepeatWord])),
		inTemplates: compileTemplates(grammar.templates.in, {
			amount: `[0-9]+|${indefiniteArticles}|${numbers}`,
			unit: units,
		}, ['amount', 'unit']),
		weekdayTemplates: compileTemplates(grammar.templates.weekday, {weekday: weekdays}, ['weekday']),
		// "@" is not translatable, it has a special meaning in vue-i18n messages
		timeTemplates: compileTemplates([...grammar.templates.time, '@ {time}'], {time}, ['time']),
		everyTemplates: compileTemplates(grammar.templates.every, {
			amount: `[0-9]+|${numbers}`,
			unit: repeatUnits,
		}, ['unit']),
		timeLeadIns: `(?:${[...leadIns, '@ '].join('|')})`,
	}
}

const cache = new WeakMap<QuickAddGrammar, CompiledQuickAddGrammar>()

export function compileGrammar(grammar: QuickAddGrammar = ENGLISH_GRAMMAR): CompiledQuickAddGrammar {
	let compiled = cache.get(grammar)
	if (compiled === undefined) {
		compiled = compile(grammar)
		cache.set(grammar, compiled)
	}
	return compiled
}

export function parseAmount(amount: string, compiled: CompiledQuickAddGrammar): number {
	return compiled.numberIndex.get(amount.toLowerCase()) ?? parseInt(amount)
}
