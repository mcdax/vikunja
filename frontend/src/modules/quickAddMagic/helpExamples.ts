import {parseDate} from './dateParser'
import type {QuickAddGrammar} from './grammar'
import {getRepeats} from './repeatParser'

// The help only shows examples the parser understands completely, a broken translation falls back to English.

export function isDateExample(example: string, grammar: QuickAddGrammar): boolean {
	const {date, newText} = parseDate(example, new Date(), grammar)
	return date !== null && newText.trim() === ''
}

export function isTimeExample(example: string, grammar: QuickAddGrammar): boolean {
	const {date, newText} = parseDate(`x ${example}`, new Date(), grammar)
	return date !== null && newText === 'x'
}

export function isRepeatExample(example: string, grammar: QuickAddGrammar): boolean {
	const {repeats, textWithoutMatched} = getRepeats(example, grammar)
	return repeats !== null && textWithoutMatched.trim() === ''
}

export function pickExample(
	localized: string | undefined,
	english: string,
	isValid: (example: string) => boolean,
): string {
	return localized !== undefined && localized !== '' && isValid(localized) ? localized : english
}

export const firstVariant = (value: string): string => value.split(/[,،、]/)[0].trim()

export const capitalize = (value: string): string => value.charAt(0).toLocaleUpperCase() + value.slice(1)
