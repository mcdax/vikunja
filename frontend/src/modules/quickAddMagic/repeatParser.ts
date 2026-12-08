import {REPEAT_TYPES, type IRepeatType} from '@/types/IRepeatAfter'
import type {repeatParsedResult} from './types'
import type {QuickAddGrammar, QuickAddRepeatWord, QuickAddUnit} from './grammar'
import {compileGrammar, parseAmount, templateGroup} from './grammarCompiler'

const NEVER = '(?!)'

const UNIT_REPEAT_TYPES: Record<QuickAddUnit, IRepeatType> = {
	minute: REPEAT_TYPES.Minutes,
	hour: REPEAT_TYPES.Hours,
	day: REPEAT_TYPES.Days,
	week: REPEAT_TYPES.Weeks,
	month: REPEAT_TYPES.Months,
	year: REPEAT_TYPES.Years,
}

const REPEAT_WORD_INTERVALS: Record<QuickAddRepeatWord, {amount: number, type: IRepeatType}> = {
	hourly: {amount: 1, type: REPEAT_TYPES.Hours},
	daily: {amount: 1, type: REPEAT_TYPES.Days},
	weekly: {amount: 1, type: REPEAT_TYPES.Weeks},
	monthly: {amount: 1, type: REPEAT_TYPES.Months},
	yearly: {amount: 1, type: REPEAT_TYPES.Years},
	halfYearly: {amount: 6, type: REPEAT_TYPES.Months},
	everyTwoYears: {amount: 2, type: REPEAT_TYPES.Years},
}

export const getRepeats = (text: string, grammar?: QuickAddGrammar): repeatParsedResult => {
	const compiled = compileGrammar(grammar)
	const every = compiled.everyTemplates ?? NEVER
	const regex = new RegExp(`(^| )((?<every>${every})|(?<word>${compiled.repeatWords}))($| )`, 'i')
	const results = regex.exec(text)
	if (results === null) {
		return {
			textWithoutMatched: text,
			repeats: null,
		}
	}

	const word = results.groups!.word === undefined
		? undefined
		: compiled.repeatWordIndex.get(results.groups!.word.toLowerCase())
	const amountText = templateGroup(results.groups, 'amount')
	const unit = compiled.unitIndex.get(templateGroup(results.groups, 'unit')?.toLowerCase() ?? '')
	const {amount, type} = word === undefined
		? {
			amount: amountText === undefined ? 1 : parseAmount(amountText, compiled),
			type: UNIT_REPEAT_TYPES[unit ?? 'hour'],
		}
		: REPEAT_WORD_INTERVALS[word]

	let matchedText = results[0]
	if(matchedText.endsWith(' ')) {
		matchedText = matchedText.substring(0, matchedText.length - 1)
	}

	return {
		textWithoutMatched: text.slice(0, results.index) + text.slice(results.index + matchedText.length),
		repeats: {
			amount,
			type,
		},
	}
}
