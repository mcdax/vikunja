import {calculateDayInterval} from '@/helpers/time/calculateDayInterval'
import {getDateWithTime, getUserDefaultTimeParts} from '@/helpers/time/getDateWithTime'
import {replaceAll} from '@/helpers/replaceAll'
import type {QuickAddGrammar, QuickAddKeyword} from './grammar'
import {
	compileGrammar,
	escapeRegExp,
	parseAmount,
	templateGroup,
	WORD_END,
	WORD_START,
	type CompiledQuickAddGrammar,
} from './grammarCompiler'

export interface dateParseResult {
	newText: string,
	date: Date | null,
}

interface dateFoundResult {
	foundText: string | null,
	date: Date | null,
}

/**
 * Matches a date regex against text, rejecting matches that appear in the middle
 * of text with non-date content on both sides. This prevents false positives like
 * "The 9/11 Report" while still allowing "meeting 9/11 at 10:00".
 *
 * Matches at the start or end of text are always accepted. Middle matches are
 * only accepted when followed by a time expression (at/@ prefix).
 */
function matchDateAtBoundary(text: string, pattern: string, grammar: CompiledQuickAddGrammar): RegExpExecArray | null {
	const regex = new RegExp(`(^| )${pattern}($| )`, 'gi')
	let result: RegExpExecArray | null
	while ((result = regex.exec(text)) !== null) {
		const matchEnd = result.index + result[0].length
		const isAtStart = result.index === 0
		const isAtEnd = matchEnd >= text.length

		// A range like "31.12.2026 - 01.01.2027" describes the task, it is not a due date
		const isRangeStart = /^[-–—] ?[0-9]+[./-][0-9]/.test(text.substring(matchEnd))
		const isRangeEnd = /[0-9][./-][0-9]+\.? [-–—]$/.test(text.substring(0, result.index))
		if (isRangeStart || isRangeEnd) continue

		if (isAtStart || isAtEnd) return result

		// Allow middle-of-text matches when followed by a time expression
		const afterMatch = text.substring(matchEnd)
		if (new RegExp(`^${grammar.timeLeadIns}`, 'iu').test(afterMatch)) return result
	}

	return null
}

interface KeywordHit {
	keyword: QuickAddKeyword
	foundText: string
	start: number
	end: number
}

const contains = (outer: {start: number, end: number}, inner: {start: number, end: number}) =>
	outer.start <= inner.start && outer.end >= inner.end

function findAll(text: string, pattern: string): {foundText: string, start: number, end: number}[] {
	return [...text.matchAll(new RegExp(pattern, 'giu'))].map(m => ({
		foundText: m[0],
		start: m.index,
		end: m.index + m[0].length,
	}))
}

/**
 * Returns the first keyword in the text (in the order of KEYWORDS) and the form that matched.
 * A keyword inside a longer one ("heute" in "heute abend") or inside an ignored phrase
 * ("Morgen" in "Guten Morgen") does not count.
 */
function findKeyword(text: string, grammar: CompiledQuickAddGrammar): KeywordHit | null {
	const ignored = findAll(text, `${WORD_START}${grammar.ignore}${WORD_END}`)
	// The expression must end the word: "next weekend", "todays" or "next months"
	// would otherwise match and leave "end" or "s" behind in the title.
	const hits: KeywordHit[] = grammar.keywords.flatMap(({keyword, forms}) => findAll(text, `(?<=^| )${forms}${WORD_END}`)
		.map(hit => ({keyword, ...hit}))
		.filter(hit => !ignored.some(phrase => phrase.start < hit.end && hit.start < phrase.end)))
	return hits.find(hit => !hits.some(other => contains(other, hit)
		&& other.end - other.start > hit.end - hit.start)) ?? null
}

function getDateFromKeyword(keyword: QuickAddKeyword): Date {
	switch (keyword) {
		case 'tonight': {
			const taskDate = getDateFromInterval(calculateDayInterval('today'))
			taskDate.setHours(21)
			return taskDate
		}
		case 'thisMorning': {
			// A fixed time like tonight's, not the default due time which may be in the afternoon
			const taskDate = getDateFromInterval(calculateDayInterval('today'))
			taskDate.setHours(9, 0, 0, 0)
			return taskDate
		}
		case 'nextMonth': {
			const date: Date = new Date()
			date.setDate(1)
			date.setMonth(date.getMonth() + 1)
			return getDateWithTime(date)
		}
		case 'endOfMonth': {
			const curDate: Date = new Date()
			return getDateWithTime(new Date(curDate.getFullYear(), curDate.getMonth() + 1, 0))
		}
		default:
			return getDateFromInterval(calculateDayInterval(keyword))
	}
}

export const parseDate = (text: string, now: Date = new Date(), grammar?: QuickAddGrammar): dateParseResult => {
	const compiled = compileGrammar(grammar)
	const keyword = findKeyword(text, compiled)
	if (keyword !== null) {
		return addTimeToDate(text, getDateFromKeyword(keyword.keyword), keyword.foundText, compiled)
	}

	let parsed = getDateFromWeekday(text, now, compiled)
	if (parsed.date !== null) {
		return addTimeToDate(text, parsed.date, parsed.foundText, compiled, true)
	}

	parsed = getDayFromText(text, now, compiled)
	if (parsed.date !== null) {
		const month = getMonthFromText(text, parsed.date, now, compiled)
		return addTimeToDate(month.newText, month.date, parsed.foundText, compiled, true)
	}

	parsed = getDateFromTextIn(text, now, grammar)
	if (parsed.date !== null) {
		return addTimeToDate(text, parsed.date, parsed.foundText, compiled)
	}

	parsed = getDateFromText(text, now, grammar)

	if (parsed.date === null) {
		// Only a time, no date
		const time = addTimeToDate(text, new Date(now), parsed.foundText, compiled, false, false)

		if (time.date !== null && +now !== +time.date) {
			return time
		}

		return {
			newText: parsed.foundText ? replaceAll(text, parsed.foundText, '') : text,
			date: parsed.date,
		}
	}

	return addTimeToDate(text, parsed.date, parsed.foundText, compiled, true)
}

/**
 * A time without any word right after the date: "morgen 14:30", also after a preposition
 * ("morgen ab 14:30"). A following am/pm may be English ("5:30 pm") or a word of the language
 * (German "12:30 am Bahnhof"). Only the language's own template reads a time without a word,
 * English has none. So when the language lists the word as a preposition, it is that word and
 * stays in the text. Otherwise "am" before noon is the same time either way and is read, other
 * times up to 12:59 are not.
 */
function findBareTime(text: string, date: string, grammar: CompiledQuickAddGrammar) {
	if (grammar.bareTime === null || date === '') {
		return null
	}
	const result = new RegExp(`(?:^| )${escapeRegExp(date)} +(?:${grammar.datePrepositions} +)?(?<time>${grammar.bareTime})(?: +(?<ampm>${grammar.ampm})${WORD_END})?`, 'iu').exec(text)
	if (result === null) {
		return null
	}
	const [hours, minutes] = result.groups!.time.split(':').map(part => parseInt(part))
	const ampm = result.groups!.ampm?.toLowerCase()
	const isLanguageWord = ampm !== undefined && grammar.grammar.datePrepositions.includes(ampm)
	// "12:30 am" is 0:30 in English
	const isMorningAm = ampm !== undefined && hours < 12 && grammar.grammar.am.includes(ampm)
	return ampm !== undefined && hours <= 12 && !isLanguageWord && !isMorningAm
		? null
		: {text: result.groups!.time, hours, minutes}
}

// "bis Freitag": the preposition right before the date goes with it
function removePreposition(text: string, date: string, grammar: CompiledQuickAddGrammar): string {
	return date === ''
		? text
		: text.replace(new RegExp(`(^| )${grammar.datePrepositions} (?=${escapeRegExp(date)}${WORD_END})`, 'iu'), '$1')
}

/**
 * "bis 18 Uhr": the preposition right before a time goes with it. Only for a time written without a
 * word before it, so English "by at 5pm" keeps "by".
 */
function removeTimePreposition(text: string, time: string, grammar: CompiledQuickAddGrammar): string {
	const found = time.trim()
	return /^[0-9]/.test(found)
		? text.replace(new RegExp(`(?:^| )${grammar.datePrepositions}(?= +${escapeRegExp(found)})`, 'iu'), '')
		: text
}

function readTime(results: RegExpExecArray, grammar: CompiledQuickAddGrammar): {hours: number, minutes: number} {
	const time = templateGroup(results.groups, 'time') ?? templateGroup(results.groups, 'timeWithMinutes')!
	const ampm = templateGroup(results.groups, 'ampm')?.toLowerCase()
	const parts = time.split(':')
	let hours = parseInt(parts[0])
	let minutes = 0
	if (ampm !== undefined && grammar.grammar.pm.includes(ampm)) {
		if (hours !== 12) {
			hours += 12
		}
	} else if (ampm !== undefined && grammar.grammar.am.includes(ampm) && hours === 12) {
		hours = 0
	}
	if (parts.length > 1) {
		minutes = parseInt(parts[1])
	}
	return {hours, minutes}
}

const addTimeToDate = (
	text: string,
	date: Date,
	previousMatch: string | null,
	grammar: CompiledQuickAddGrammar,
	useDefaultTime = false,
	isDate = true,
): dateParseResult => {
	previousMatch = previousMatch?.trim() || ''
	if (isDate) {
		text = removePreposition(text, previousMatch, grammar)
	}
	const bareTime = isDate ? findBareTime(text, previousMatch, grammar) : null
	text = replaceAll(text, previousMatch, '')
	if (previousMatch === null) {
		return {
			newText: text,
			date: null,
		}
	}

	const results = grammar.timeTemplates === null ? null : new RegExp(` ${grammar.timeTemplates}`, 'iu').exec(text)

	const time = results !== null ? readTime(results, grammar) : bareTime
	if (time !== null) {
		date.setHours(time.hours, time.minutes, 0, 0)
	} else if (useDefaultTime) {
		// Only a configured default applies, otherwise the time stays as parsed
		const defaultTime = getUserDefaultTimeParts()
		if (defaultTime !== null) {
			date.setHours(defaultTime.hours, defaultTime.minutes, 0, 0)
		}
	}

	const replace = results !== null
		? results[0]
		: bareTime === null ? previousMatch : ` ${bareTime.text}`
	if (time !== null) {
		text = removeTimePreposition(text, replace, grammar)
	}
	return {
		newText: replaceAll(text, replace, '').trim(),
		date,
	}
}

function readNumericDate(groups: Record<string, string | undefined>, dayFirst: boolean, now: Date) {
	const day = dayFirst ? groups.month : groups.day
	const month = dayFirst ? groups.day : groups.month
	const year = groups.year ?? now.getFullYear()

	let result: string | null = `${month}/${day}/${year}`
	result = !isNaN(new Date(result).getTime()) ? result : `${day}/${month}/${year}`
	result = !isNaN(new Date(result).getTime()) ? result : null

	return {
		result,
		containsYear: groups.year !== undefined,
	}
}

export const getDateFromText = (text: string, now: Date = new Date(), grammar?: QuickAddGrammar) => {
	const compiled = compileGrammar(grammar)
	const datePatterns: string[] = [
		'(?<found>(?<month>[0-9][0-9]?)\\/(?<day>[0-9][0-9]?)(\\/(?<year>[0-9][0-9]([0-9][0-9])?))?)',
		'(?<found>(?<year>[0-9][0-9][0-9][0-9]?)\\/(?<month>[0-9][0-9]?)\\/(?<day>[0-9][0-9]))',
		'(?<found>(?<year>[0-9][0-9][0-9][0-9]?)-(?<month>[0-9][0-9]?)-(?<day>[0-9][0-9]))',
		// "24.12." with the trailing dot is how German and others write a date without the year
		'(?<found>(?<day>[0-9][0-9]?)\\.(?<month>[0-9][0-9]?)(\\.(?<year>[0-9][0-9]([0-9][0-9])?)|\\.)?)',
	]

	let result: string | null = null
	let results: RegExpExecArray | null
	let foundText: string | null = ''
	let containsYear = true

	// 1. Try parsing the text as a "usual" date, like 2021-06-24 or "06/24/2021" or "27/01" or "01/27"
	for (const datePattern of datePatterns) {
		results = matchDateAtBoundary(text, datePattern, compiled)
		if (results !== null) {
			// Only "05/06" is ambiguous, the other patterns name their parts
			const dayFirst = datePattern === datePatterns[0] && compiled.grammar.dateOrder === 'DMY'
			const numeric = readNumericDate(results.groups!, dayFirst, now)
			result = numeric.result
			containsYear = containsYear && numeric.containsYear

			if(result !== null){
				foundText = results.groups!.found
				break
			}
		}
	}

	let date: Date | null = result === null ? null : new Date(result)

	// 2. Try parsing the date as something like "jan 21" or "21 jan"
	if (result === null) {
		const {months} = compiled
		// The month has to end the word and the day the number: "3 marbles" and "march 2027" are no dates
		const monthRegex = new RegExp(`(^| )((?<month1>${months}) (?<day1>[0-9][0-9]?)(?![0-9])|(?<day2>[0-9][0-9]?) (?<month2>${months})${WORD_END})`, 'iu')
		results = monthRegex.exec(text)
		foundText = results === null ? '' : results[0].trim()
		containsYear = false
		if (results !== null) {
			const month = compiled.monthIndex.get(templateGroup(results.groups, 'month')!.toLowerCase())!
			const day = parseInt(templateGroup(results.groups, 'day')!)
			// Same range the browsers' date parser accepted for "jan 0 2021" or "jan 32 2021"
			date = day >= 1 && day <= 31 ? new Date(now.getFullYear(), month, day) : new Date(NaN)
		}
	}

	if (date === null) {
		return {
			foundText,
			date: null,
		}
	}

	if (isNaN(date.getTime())) {
		return {
			foundText,
			date: null,
		}
	}

	if (!containsYear && date < now) {
		date.setFullYear(date.getFullYear() + 1)
	}

	return {
		foundText,
		date,
	}
}

export const getDateFromTextIn = (text: string, now: Date = new Date(), grammar?: QuickAddGrammar) => {
	const compiled = compileGrammar(grammar)
	const results = compiled.inTemplates === null
		? null
		: new RegExp(`(?:^| )(?<found>${compiled.inTemplates})(?=$| )`, 'iu').exec(text)
	if (results === null) {
		return {
			foundText: '',
			date: null,
		}
	}

	const found = results.groups!.found
	const amountText = templateGroup(results.groups, 'amount')!
	const unit = templateGroup(results.groups, 'unit')!
	const amount = compiled.grammar.indefiniteArticles.includes(amountText.toLowerCase())
		? 1
		: parseAmount(amountText, compiled)
	const date = new Date(now)
	switch (compiled.unitIndex.get(unit.toLowerCase())) {
		case 'minute':
			date.setMinutes(date.getMinutes() + amount)
			break
		case 'hour':
			date.setHours(date.getHours() + amount)
			break
		case 'day':
			date.setDate(date.getDate() + amount)
			break
		case 'week':
			date.setDate(date.getDate() + amount * 7)
			break
		case 'month':
			date.setMonth(date.getMonth() + amount)
			break
		case 'year':
			date.setFullYear(date.getFullYear() + amount)
			break
	}

	return {
		foundText: found,
		date,
	}
}

const getDateFromWeekday = (text: string, date: Date, grammar: CompiledQuickAddGrammar): dateFoundResult => {
	const results = grammar.weekdayTemplates === null
		? null
		: new RegExp(`(^| )${grammar.weekdayTemplates}($| )`, 'u').exec(text.toLowerCase())
	const nextWeekday = templateGroup(results?.groups, 'nextWeekday')
	const day = grammar.weekdayIndex.get(templateGroup(results?.groups, 'weekday') ?? nextWeekday ?? '')
	if (results === null || day === undefined) {
		return {
			foundText: null,
			date: null,
		}
	}

	const currentDay: number = date.getDay()

	// {nextWeekday} never means today
	const distance: number = (day + 7 - currentDay) % 7 || (nextWeekday === undefined ? 0 : 7)
	date.setDate(date.getDate() + distance)

	// This a space at the end of the found text to not break parsing suffix strings like "at 14:00" in cases where the
	// matched string comes with a space at the end (last part of the regex).
	let foundText = results[0]
	if (foundText.endsWith(' ')) {
		foundText = foundText.slice(0, foundText.length - 1)
	}

	return {
		foundText: foundText,
		date: date,
	}
}

const getDayFromText = (text: string, now: Date, grammar: CompiledQuickAddGrammar) => {
	// Only match ordinals when followed by end-of-string, time expressions, or month names
	// This prevents matching "2nd Floor", "13th floor" or "1. Marketing plan" as dates
	const matcher = new RegExp(`(^| )(([1-2][0-9])|(3[01])|(0?[1-9]))(${grammar.ordinalSuffixes}|\\.)(?=$| ${grammar.timeLeadIns}| ${grammar.months}${WORD_END})`, 'iu')
	const results = matcher.exec(text)
	if (results === null) {
		return {
			foundText: null,
			date: null,
		}
	}

	const date = new Date(now)
	const day = parseInt(results[0])
	date.setDate(day)

	// If the parsed day is the 31st (or 29+ and the next month is february) but the next month only has 30 days,
	// setting the day to 31 will "overflow" the date to the next month, but the first.
	// This would look like a very weired bug. Now, to prevent that, we check if the day is the same as parsed after
	// setting it for the first time and set it again if it isn't - that would mean the month overflowed.
	while (date < now) {
		date.setMonth(date.getMonth() + 1)
	}

	if (date.getDate() !== day) {
		date.setDate(day)
	}

	return {
		foundText: results[0],
		date: date,
	}
}

const getMonthFromText = (text: string, date: Date, now: Date, grammar: CompiledQuickAddGrammar) => {
	const matcher = new RegExp(`${WORD_START}${grammar.months}${WORD_END}`, 'iu')
	const results = matcher.exec(text)

	if (results === null) {
		return {
			newText: text,
			date,
		}
	}

	date.setMonth(grammar.monthIndex.get(results[0].toLowerCase())!)
	// "17th may" in august means next year
	if (date < now) {
		date.setFullYear(date.getFullYear() + 1)
	}
	return {
		newText: replaceAll(text, results[0], ''),
		date,
	}
}

const getDateFromInterval = (interval: number): Date => {
	const newDate = new Date()
	newDate.setDate(newDate.getDate() + interval)

	return getDateWithTime(newDate)
}
