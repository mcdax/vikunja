import {REPEAT_TYPES, type IRepeatType} from '@/types/IRepeatAfter'
import type {repeatParsedResult} from './types'
import type {QuickAddGrammar, QuickAddRepeatWord, QuickAddUnit} from './grammar'
import {compileGrammar, NEVER, parseAmount, templateGroup} from './grammarCompiler'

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
	const regex = new RegExp(`(^| )((?<every>${every})|(?<word>${compiled.repeatWords}))($| )`, 'iu')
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
	const weekday = templateGroup(results.groups, 'weekday')
	const {amount, type} = word === undefined
		? {
			amount: amountText === undefined ? 1 : parseAmount(amountText, compiled),
			type: weekday === undefined ? UNIT_REPEAT_TYPES[unit ?? 'hour'] : REPEAT_TYPES.Weeks,
		}
		: REPEAT_WORD_INTERVALS[word]

	let matchedText = results[0]
	if(matchedText.endsWith(' ')) {
		matchedText = matchedText.substring(0, matchedText.length - 1)
	}

	// "every tuesday" leaves "tuesday" for the date parser, so the task starts on the next tuesday
	const kept = weekday === undefined ? '' : results[1] + weekday
	return {
		textWithoutMatched: text.slice(0, results.index) + kept + text.slice(results.index + matchedText.length),
		repeats: {
			amount,
			type,
		},
	}
}
