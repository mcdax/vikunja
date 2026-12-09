import {describe, expect, it} from 'vitest'

import {ENGLISH_GRAMMAR} from './grammar'
import {compileGrammar, compileTemplates, formsGroup, templateGroup} from './grammarCompiler'

describe('formsGroup', () => {
	it('puts longer forms first and escapes regex characters', () => {
		expect(formsGroup(['jan', 'january', 'a.m.'])).toBe('(?:january|a\\.m\\.|jan)')
	})

	it('drops duplicates and empty forms', () => {
		expect(formsGroup(['mon', '', 'mon'])).toBe('(?:mon)')
	})

	it('never matches without forms', () => {
		expect(new RegExp(formsGroup([])).test('')).toBe(false)
	})
})

describe('compileTemplates', () => {
	const placeholders = {
		amount: '[0-9]+',
		unit: '(?:days?)',
	}

	it('matches every template and numbers the groups per template', () => {
		const source = compileTemplates(['in {amount} {unit}', '{amount} {unit} later'], placeholders, ['amount', 'unit'])!
		const first = new RegExp(source).exec('in 3 days')!
		const second = new RegExp(source).exec('3 days later')!

		expect(templateGroup(first.groups, 'amount')).toBe('3')
		expect(templateGroup(second.groups, 'unit')).toBe('days')
	})

	it('tries the longest template first', () => {
		const source = compileTemplates(['{unit}', 'next {unit}'], placeholders, ['unit'])!
		expect(new RegExp(source).exec('next day')![0]).toBe('next day')
	})

	it('tries templates with more fixed words first', () => {
		const time = {time: '[0-9]+(?::[0-9]+)?', timeWithMinutes: '[0-9]+:[0-9]+'}
		const source = compileTemplates(['um {timeWithMinutes}', 'um {time} uhr'], time, [['time', 'timeWithMinutes']])!
		expect(new RegExp(source, 'u').exec('um 9:30 uhr')![0]).toBe('um 9:30 uhr')
		expect(new RegExp(source, 'iu').exec('um 9 Uhr')![0]).toBe('um 9 Uhr')
		expect(new RegExp(source, 'u').exec('um 9:30')![0]).toBe('um 9:30')
	})

	it('reads a time without a word only if the grammar has "{timeWithMinutes}" alone', () => {
		expect(compileGrammar().bareTime).toBeNull()
		const {bareTime, timeTemplates} = compileGrammar({
			...ENGLISH_GRAMMAR,
			templates: {...ENGLISH_GRAMMAR.templates, time: ['{timeWithMinutes}', 'at {time}']},
		})
		const bare = new RegExp(`^${bareTime}$`, 'u')
		expect(['0:00', '9:30', '09:30', '23:59'].filter(time => bare.test(time))).toHaveLength(4)
		expect(['24:00', '9:60', '3:1', '930', '9.30'].filter(time => bare.test(time))).toEqual([])
		expect(new RegExp(timeTemplates!, 'u').test('14:30')).toBe(false)
	})

	it('reads {nextWeekday} like {weekday}', () => {
		const {weekdayTemplates} = compileGrammar({
			...ENGLISH_GRAMMAR,
			templates: {...ENGLISH_GRAMMAR.templates, weekday: ['{nextWeekday} prochain', '{weekday}']},
		})
		const next = new RegExp(weekdayTemplates!, 'u').exec('tuesday prochain')!
		expect(templateGroup(next.groups, 'nextWeekday')).toBe('tuesday')
		expect(templateGroup(next.groups, 'weekday')).toBeUndefined()
	})

	it('needs the word to end after a template ending in a word', () => {
		const source = compileTemplates(['{time} uhr'], {time: '[0-9]+'}, ['time'])!
		expect(new RegExp(source, 'u').test('17 uhrwerk')).toBe(false)
		expect(new RegExp(source, 'u').test('17 uhr!')).toBe(true)
	})

	it.each([
		['unknown placeholder', 'in {amount} {Einheit}'],
		['missing placeholder', 'in {amount}'],
		['placeholder twice', 'in {amount} {amount} {unit}'],
	])('drops a template with a %s', (_, template) => {
		expect(compileTemplates([template], placeholders, ['amount', 'unit'])).toBeNull()
		expect(compileTemplates([template, 'in {amount} {unit}'], placeholders, ['amount', 'unit'])).not.toBeNull()
	})

	it('treats regex characters in templates as text', () => {
		const source = compileTemplates(['(in) {amount}+ {unit}'], placeholders, ['amount', 'unit'])!
		expect(new RegExp(source).test('(in) 3+ days')).toBe(true)
		expect(new RegExp(source).test('in 33 days')).toBe(false)
	})

	it('numbers named groups inside placeholder patterns', () => {
		const source = compileTemplates(
			['at {time}', '@ {time}'],
			{time: '[0-9]+(?<ampm_>am|pm)?'},
			['time'],
		)!
		expect(templateGroup(new RegExp(source).exec('@ 5pm')!.groups, 'ampm')).toBe('pm')
	})
})

describe('compileGrammar', () => {
	it('reuses the compiled grammar', () => {
		expect(compileGrammar(ENGLISH_GRAMMAR)).toBe(compileGrammar())
	})

	it('reads am and pm after {time} only', () => {
		const compiled = compileGrammar({
			...ENGLISH_GRAMMAR,
			templates: {...ENGLISH_GRAMMAR.templates, time: ['at {time}', 'um {timeWithMinutes}']},
		})
		const time = new RegExp(compiled.timeTemplates!, 'iu')

		expect(time.exec('at 12:30 am')![0]).toBe('at 12:30 am')
		expect(time.exec('um 12:30 am')![0]).toBe('um 12:30')
	})

	it('maps every form back to its meaning', () => {
		const compiled = compileGrammar()
		expect(compiled.monthIndex.get('may')).toBe(4)
		expect(compiled.weekdayIndex.get('sun')).toBe(0)
		expect(compiled.unitIndex.get('weeks')).toBe('week')
		expect(compiled.repeatWordIndex.get('semiannually')).toBe('halfYearly')
	})
})
