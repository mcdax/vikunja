import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {createPinia, setActivePinia} from 'pinia'

import {queryClient} from '@/client/queryClient'
import {grammarMessages} from '@/composables/useQuickAddGrammar'
import {i18n} from '@/i18n'
import {useAuthStore} from '@/stores/auth'
import {REPEAT_TYPES} from '@/types/IRepeatAfter'

import {parseTaskText} from '.'
import {ENGLISH_GRAMMAR, type QuickAddGrammar} from './grammar'
import {
	buildQuickAddGrammar,
	grammarFromIntl,
	grammarFromMessages,
	mergeGrammars,
	splitVariants,
} from './grammarBuilder'
import {isDateExample, isRepeatExample, isTimeExample, pickExample} from './helpExamples'
import {GERMAN} from './testFixtures/de'
import {FRENCH} from './testFixtures/fr'
import {messagesFrom} from './testFixtures/grammarMessages'

// Tuesday, 2026-08-04 09:15
const NOW = new Date(2026, 7, 4, 9, 15)

const de = buildQuickAddGrammar('de-DE', messagesFrom(GERMAN))
const fr = buildQuickAddGrammar('fr-FR', messagesFrom(FRENCH))

function parse(text: string, grammar?: QuickAddGrammar) {
	const result = parseTaskText(text, undefined, new Date(NOW), grammar)
	const {date} = result
	return {
		...result,
		// Keyword dates without a time get a default time, so only compare what the case lists
		date: date === null
			? null
			: [
				date.getFullYear(),
				date.getMonth() + 1,
				date.getDate(),
				date.getHours(),
				date.getMinutes(),
			],
	}
}

function expectDate(text: string, grammar: QuickAddGrammar, expected: number[], expectedText: string) {
	const result = parse(text, grammar)
	expect(result.date?.slice(0, expected.length)).toEqual(expected)
	expect(result.text).toBe(expectedText)
}

function expectNothing(text: string, grammar: QuickAddGrammar) {
	const result = parse(text, grammar)
	expect(result.date).toBeNull()
	expect(result.repeats).toBeNull()
	expect(result.text).toBe(text)
}

describe('Quick add magic grammar for other languages', () => {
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

	it('keeps every placeholder when reading the strings through vue-i18n', () => {
		const grammar = {
			weekday: 'nächsten {nextWeekday}, {weekday}',
			time: '{timeWithMinutes}, um {time} uhr',
			in: 'in {amount} {unit}',
		}
		i18n.global.setLocaleMessage('de-DE', {task: {quickAddMagic: {grammar}}} as never)
		const messages = grammarMessages('de-DE')
		expect([messages('weekday'), messages('time'), messages('in')]).toEqual(Object.values(grammar))
		i18n.global.setLocaleMessage('de-DE', {} as never)
	})

	it('builds exactly the English grammar from en.json', () => {
		// The date order is no translation, it comes from the settings and Intl
		const {dateOrder: _, ...english} = ENGLISH_GRAMMAR
		expect(grammarFromMessages(grammarMessages('en'))).toEqual(english)
	})

	describe('splitVariants', () => {
		it('splits at commas and lowercases everything except placeholders', () => {
			expect(splitVariants(' Um {timeWithMinutes} Uhr ,  {time}   Uhr,,')).toEqual(['um {timeWithMinutes} uhr', '{time} uhr'])
		})

		it('accepts Arabic and Japanese commas', () => {
			expect(splitVariants('a، b、c')).toEqual(['a', 'b', 'c'])
		})

		it('drops variants with a prefix character', () => {
			expect(splitVariants('*morgen, +morgen, !morgen, @morgen, #morgen, morgen')).toEqual(['morgen'])
		})

		it('returns nothing for a missing translation', () => {
			expect(splitVariants(undefined)).toEqual([])
		})
	})

	it('drops in, time and every templates without a fixed word', () => {
		const grammar = buildQuickAddGrammar('pl-PL', messagesFrom({
			in: '{amount} {unit}',
			weekday: '{weekday}',
			time: '{time}, o {time}',
			every: '{unit}, {amount} {unit}',
		}))

		expect(grammar.templates.in).toEqual(ENGLISH_GRAMMAR.templates.in)
		expect(grammar.templates.weekday).toContain('{weekday}')
		expect(grammar.templates.time).toEqual(['o {time}', ...ENGLISH_GRAMMAR.templates.time])
		expect(grammar.templates.every).toEqual(ENGLISH_GRAMMAR.templates.every)
		expectNothing('Buy 2 apples for 3 days', grammar)
	})

	it('keeps "{timeWithMinutes}" alone, for a time right after a date', () => {
		const grammar = buildQuickAddGrammar('pl-PL', messagesFrom({time: '{timeWithMinutes}, {time}'}))
		expect(grammar.templates.time).toEqual(['{timeWithMinutes}', ...ENGLISH_GRAMMAR.templates.time])
		expectDate('Call tomorrow 14:30', grammar, [2026, 8, 5, 14, 30], 'Call')
		expectNothing('Chapter 14:30', grammar)
	})

	describe('grammarFromIntl', () => {
		it('reads long month and weekday names', () => {
			const {months, weekdays} = grammarFromIntl('de-DE')
			expect(months[1]).toContain('februar')
			expect(months[2]).toContain('märz')
			expect(weekdays[1]).toContain('montag')
			expect(weekdays[0]).toContain('sonntag')
		})

		it('adds short month names without their dot', () => {
			expect(grammarFromIntl('fr-FR').months[1]).toEqual(expect.arrayContaining(['février', 'févr.', 'févr']))
		})

		it('leaves out short weekday names', () => {
			expect(grammarFromIntl('de-DE').weekdays[1]).not.toContain('mo')
		})

		it('leaves out names that are only a number', () => {
			['cs-CZ', 'fi-FI', 'ja-JP', 'zh-CN', 'pt-PT', 'lt-LT', 'bg-BG'].forEach(locale => {
				const {months, weekdays} = grammarFromIntl(locale)
				expect([...months, ...weekdays].flat().filter(name => !/\p{L}/u.test(name))).toEqual([])
			})

			const czech = buildQuickAddGrammar('cs-CZ', () => undefined)
			expect(parse('Buy 2 apples 17th', czech)).toEqual(parse('Buy 2 apples 17th'))
			expectNothing('Buy 3 20kg bags', czech)
		})

		it('uses the gregorian calendar', () => {
			expect(grammarFromIntl('fa-IR').months[0]).not.toContain('فروردین')
		})

		it('knows Vikunja\'s own language codes', () => {
			const grammar = buildQuickAddGrammar('de-swiss', () => undefined)
			expect(grammar.weekdays[1]).toContain('montag')
		})
	})

	describe('mergeGrammars', () => {
		it('keeps English next to the other language', () => {
			expect(de.keywords.tomorrow).toEqual(['morgen', 'tomorrow'])
			expect(de.templates.weekday).toContain('next {weekday}')
		})

		it('lets the other language win where a form means something else', () => {
			const merged = mergeGrammars({units: {minute: [], hour: [], day: [], week: [], month: ['week'], year: []}})
			expect(merged.units.month).toContain('week')
			expect(merged.units.week).not.toContain('week')
			expect(merged.units.week).toContain('weeks')
		})

		it('is English for a language without translations', () => {
			expect(parse('Call tomorrow at 5pm', buildQuickAddGrammar('pl-PL', () => undefined)).text).toBe('Call')
		})
	})

	describe('German', () => {
		it.each([
			['Steuer morgen um 9 Uhr', [2026, 8, 5, 9, 0], 'Steuer'],
			['Steuer morgen 14 Uhr', [2026, 8, 5, 14, 0], 'Steuer'],
			['Steuer morgen um 9:30', [2026, 8, 5, 9, 30], 'Steuer'],
			['Steuer morgen um 9:30 Uhr', [2026, 8, 5, 9, 30], 'Steuer'],
			['Steuer heute', [2026, 8, 4], 'Steuer'],
			['Steuer Heute Abend', [2026, 8, 4, 21, 0], 'Steuer'],
			['Joggen heute Morgen', [2026, 8, 4, 9, 0], 'Joggen'],
			['Joggen heute morgen', [2026, 8, 4, 9, 0], 'Joggen'],
			['Joggen heute früh', [2026, 8, 4, 9, 0], 'Joggen'],
			['Heute Morgenrunde drehen', [2026, 8, 4], 'Morgenrunde drehen'],
			['Arzt nächsten Montag', [2026, 8, 10], 'Arzt'],
			['Arzt am Freitag 14 Uhr', [2026, 8, 7, 14, 0], 'Arzt'],
			['Arzt kommenden Donnerstag um 8 Uhr', [2026, 8, 6, 8, 0], 'Arzt'],
			['Arzt Samstag', [2026, 8, 8], 'Arzt'],
			['Bericht in 3 Tagen', [2026, 8, 7, 9, 15], 'Bericht'],
			['Bericht in zwei Wochen', [2026, 8, 18, 9, 15], 'Bericht'],
			['Bericht in einer Woche', [2026, 8, 11, 9, 15], 'Bericht'],
			['Bericht in einem Monat', [2026, 9, 4, 9, 15], 'Bericht'],
			['Bericht in 2 Stunden', [2026, 8, 4, 11, 15], 'Bericht'],
			['Bericht nächste Woche', [2026, 8, 11], 'Bericht'],
			['Bericht nächsten Monat', [2026, 9, 1], 'Bericht'],
			['Bericht Monatsende', [2026, 8, 31], 'Bericht'],
			['Bericht am Wochenende', [2026, 8, 8], 'Bericht'],
			['Bericht später diese Woche', [2026, 8, 6], 'Bericht'],
			['Bericht 17. Dezember', [2026, 12, 17], 'Bericht'],
			['Bericht 3 Mai', [2027, 5, 3], 'Bericht'],
			['Bericht 3 März um 10 Uhr', [2027, 3, 3, 10, 0], 'Bericht'],
			['Bericht 24.12.2026 um 18 Uhr', [2026, 12, 24, 18, 0], 'Bericht'],
			// "am" is a preposition here, not the English a.m.
			['Treffen um 12:30 am Bahnhof', [2026, 8, 4, 12, 30], 'Treffen am Bahnhof'],
			['Anruf um 9:30 Amtsgericht', [2026, 8, 4, 9, 30], 'Anruf Amtsgericht'],
		])('"%s"', (text, expected, expectedText) => {
			expectDate(text, de, expected, expectedText)
		})

		it.each([
			['Gießen alle 2 Wochen', {amount: 2, type: REPEAT_TYPES.Weeks}],
			['Gießen alle drei Tage', {amount: 3, type: REPEAT_TYPES.Days}],
			['Gießen jeden Tag', {amount: 1, type: REPEAT_TYPES.Days}],
			['Gießen jede Woche', {amount: 1, type: REPEAT_TYPES.Weeks}],
			['Gießen jeden Monat', {amount: 1, type: REPEAT_TYPES.Months}],
			['Gießen jedes Jahr', {amount: 1, type: REPEAT_TYPES.Years}, 'Gießen jedes Jahr'],
			['Gießen jede Stunde', {amount: 1, type: REPEAT_TYPES.Hours}],
			['Gießen täglich', {amount: 1, type: REPEAT_TYPES.Days}],
			['Gießen Wöchentlich', {amount: 1, type: REPEAT_TYPES.Weeks}],
			// A task can't store these repeats, so they stay in the title
			['Gießen halbjährlich', {amount: 6, type: REPEAT_TYPES.Months}, 'Gießen halbjährlich'],
			['Gießen zweijährlich', {amount: 2, type: REPEAT_TYPES.Years}, 'Gießen zweijährlich'],
			['Gießen alle 2 Monate', {amount: 2, type: REPEAT_TYPES.Months}, 'Gießen alle 2 Monate'],
		])('repeats "%s"', (text, expected, expectedText = 'Gießen') => {
			const result = parse(text, de)
			expect(result.repeats).toEqual(expected)
			expect(result.text).toBe(expectedText)
		})

		// Tuesday: a weekday after "nächsten" is never today, English "next" keeps today
		it.each([
			['Arzt nächsten Dienstag', [2026, 8, 11], 'Arzt'],
			['Arzt kommenden Dienstag um 8 Uhr', [2026, 8, 11, 8, 0], 'Arzt'],
			['Arzt nächsten Mittwoch', [2026, 8, 5], 'Arzt'],
			['Arzt Dienstag', [2026, 8, 4], 'Arzt'],
			['Arzt am Dienstag', [2026, 8, 4], 'Arzt'],
			['Arzt next tuesday', [2026, 8, 4], 'Arzt'],
		])('weekday on the same weekday: "%s"', (text, expected, expectedText) => {
			expectDate(text, de, expected, expectedText)
		})

		it.each([
			['Abgabe bis Freitag', [2026, 8, 7], 'Abgabe'],
			['Rechnung bis morgen', [2026, 8, 5], 'Rechnung'],
			['Ab morgen Sport', [2026, 8, 5], 'Sport'],
			['Feier am 24.12.2026 um 18 Uhr', [2026, 12, 24, 18, 0], 'Feier'],
			['Zahlen am 5.', [2026, 8, 5], 'Zahlen'],
			['Urlaub ab 5. September', [2026, 9, 5], 'Urlaub'],
			['Bericht bis zum 24.12.2026', [2026, 12, 24], 'Bericht'],
			['Bericht bis zum Monatsende', [2026, 8, 31], 'Bericht'],
			['Bericht bis in 3 Tagen', [2026, 8, 7, 9, 15], 'Bericht'],
			['Treffen am Bahnhof morgen', [2026, 8, 5], 'Treffen am Bahnhof'],
			['Grab morgen pflegen', [2026, 8, 5], 'Grab  pflegen'],
			['Abo bis Freitag kündigen', [2026, 8, 7], 'Abo  kündigen'],
		])('preposition before a date: "%s"', (text, expected, expectedText) => {
			expectDate(text, de, expected, expectedText)
		})

		it.each([
			['Abgabe bis 18 Uhr', [2026, 8, 4, 18, 0], 'Abgabe'],
			['Treffen ab 8 Uhr', [2026, 8, 4, 8, 0], 'Treffen'],
			['Ab 18 Uhr Sport', [2026, 8, 4, 18, 0], 'Sport'],
			['Abgabe bis 18 Uhr Mathe', [2026, 8, 4, 18, 0], 'Abgabe Mathe'],
			['Abgabe Freitag bis 12 Uhr', [2026, 8, 7, 12, 0], 'Abgabe'],
			['Abgabe bis Freitag 12 Uhr', [2026, 8, 7, 12, 0], 'Abgabe'],
			['Sport morgen ab 14:30', [2026, 8, 5, 14, 30], 'Sport'],
			['Abgabe morgen bis 9:30 am Empfang', [2026, 8, 5, 9, 30], 'Abgabe  am Empfang'],
			// Only a whole word right before the time
			['Grab 18 Uhr pflegen', [2026, 8, 4, 18, 0], 'Grab pflegen'],
			['Abgabe bis um 18 Uhr', [2026, 8, 4, 18, 0], 'Abgabe bis'],
		])('preposition before a time: "%s"', (text, expected, expectedText) => {
			expectDate(text, de, expected, expectedText)
		})

		it.each([
			'Preis bis 10 Euro senken',
			'Zug ab 14:30',
			'Abo bis 18 kündigen',
		])('keeps a preposition without a time in "%s"', text => {
			expectNothing(text, de)
		})

		it('removes the preposition with a repeat and a date', () => {
			const result = parse('Gießen alle 2 Wochen ab Montag', de)
			expect(result.repeats).toEqual({amount: 2, type: REPEAT_TYPES.Weeks})
			expect(result.date?.slice(0, 3)).toEqual([2026, 8, 10])
			expect(result.text).toBe('Gießen')
		})

		it.each([
			['Termin morgen 14:30', [2026, 8, 5, 14, 30], 'Termin'],
			['Termin Freitag 17:30', [2026, 8, 7, 17, 30], 'Termin'],
			['Termin am Freitag 8:05', [2026, 8, 7, 8, 5], 'Termin'],
			['Termin 24.12.2026 14:30', [2026, 12, 24, 14, 30], 'Termin'],
			['Termin 24.12.2026 14:30 Zahnarzt', [2026, 12, 24, 14, 30], 'Termin  Zahnarzt'],
			['Termin 5. September 8:15', [2026, 9, 5, 8, 15], 'Termin'],
			['Termin in 3 Tagen 0:00', [2026, 8, 7, 0, 0], 'Termin'],
			['Treffen morgen 14:30 am Bahnhof', [2026, 8, 5, 14, 30], 'Treffen  am Bahnhof'],
			// "am" before noon is the same time as English a.m.
			['Treffen morgen 9:30 am Bahnhof', [2026, 8, 5, 9, 30], 'Treffen  am Bahnhof'],
			['Treffen Freitag 10:00 am Flughafen', [2026, 8, 7, 10, 0], 'Treffen  am Flughafen'],
			['Treffen morgen 0:30 am Bahnhof', [2026, 8, 5, 0, 30], 'Treffen  am Bahnhof'],
			// German lists "am" as a preposition, so it is no English a.m. after a time without a word
			['Treffen morgen 12:30 am Bahnhof', [2026, 8, 5, 12, 30], 'Treffen  am Bahnhof'],
			['Treffen morgen 12:00 am Bahnhof', [2026, 8, 5, 12, 0], 'Treffen  am Bahnhof'],
			// English p.m. is another time
			['Call morgen 5:30 pm', [2026, 8, 5], 'Call  5:30 pm'],
			['Call morgen 12:30 PM', [2026, 8, 5], 'Call  12:30 PM'],
			['Spiel morgen 3:1', [2026, 8, 5], 'Spiel  3:1'],
			['Spiel morgen 25:00', [2026, 8, 5], 'Spiel  25:00'],
			['Spiel morgen 14:3', [2026, 8, 5], 'Spiel  14:3'],
			['Zug morgen 14:30:15', [2026, 8, 5], 'Zug  14:30:15'],
			// The time has to follow the date
			['14:30 Termin morgen', [2026, 8, 5], '14:30 Termin'],
		])('time without a word after a date: "%s"', (text, expected, expectedText) => {
			expectDate(text, de, expected, expectedText)
		})

		it('reads "12:30 am" as English when the language has no preposition "am"', () => {
			const withoutAm = buildQuickAddGrammar('de-DE', messagesFrom({...GERMAN, datePrepositions: 'bis, ab, bis zum'}))
			expectDate('Treffen morgen 12:30 am Bahnhof', withoutAm, [2026, 8, 5], 'Treffen  12:30 am Bahnhof')
			expectDate('Treffen morgen 9:30 am Bahnhof', withoutAm, [2026, 8, 5, 9, 30], 'Treffen  am Bahnhof')
		})

		it.each([
			'Kapitel 14:30 lesen',
			'Treffen 12:30 am Bahnhof',
			'Ergebnis 3:1 eintragen',
			'Version 2.0 testen',
		])('reads no time without a date in "%s"', text => {
			expectNothing(text, de)
		})

		it.each([
			['Müll rausbringen jeden Dienstag um 7 Uhr', [2026, 8, 4, 7, 0], 'Müll rausbringen'],
			['Müll rausbringen jeden Freitag', [2026, 8, 7], 'Müll rausbringen'],
			['Jeden Sonntag Blumen gießen', [2026, 8, 9], 'Blumen gießen'],
		])('repeats weekly on a weekday: "%s"', (text, expected, expectedText) => {
			expectDate(text, de, expected, expectedText)
			expect(parse(text, de).repeats).toEqual({amount: 1, type: REPEAT_TYPES.Weeks})
		})

		it('parses a date and a repeat together', () => {
			const result = parse('Gießen alle 2 Wochen ab morgen um 8 Uhr', de)
			expect(result.repeats).toEqual({amount: 2, type: REPEAT_TYPES.Weeks})
			expect(result.date).toEqual([2026, 8, 5, 8, 0])
			expect(result.text).toBe('Gießen')
		})

		it.each([
			'Guten Morgen sagen',
			'Morgenroutine planen',
			'Montagsmeeting vorbereiten',
			'Termin in Berlin',
			'binnen 5 Tagen',
			'Kapitel 17 Uhrwerk lesen',
			'jeden Tagesordnungspunkt prüfen',
			'Jeden Montagsbericht lesen',
			'Preis um 10 Euro senken',
			'Wöchentlicher Bericht',
			'Heutige Aufgaben',
			'Morgens joggen',
			'Alle Kinder abholen',
			'Monatsendabrechnung',
			'3 Maiskolben kaufen',
			'2 Marmeladen kochen',
			'1. Mahnung schreiben',
			'2. Augenarzt anrufen',
			'Urlaub März 2027',
		])('finds nothing in "%s"', text => {
			expectNothing(text, de)
		})
	})

	describe('French', () => {
		it.each([
			['Réunion demain à 9h', [2026, 8, 5, 9, 0], 'Réunion'],
			['Réunion demain à 14', [2026, 8, 5, 14, 0], 'Réunion'],
			['Réunion lundi prochain', [2026, 8, 10], 'Réunion'],
			['Réunion mardi prochain', [2026, 8, 11], 'Réunion'],
			['Réunion mardi', [2026, 8, 4], 'Réunion'],
			['Réunion jeudi', [2026, 8, 6], 'Réunion'],
			['Rapport dans 3 jours', [2026, 8, 7, 9, 15], 'Rapport'],
			['Rapport dans une semaine', [2026, 8, 11, 9, 15], 'Rapport'],
			['Rapport dans deux mois', [2026, 10, 4, 9, 15], 'Rapport'],
			['Rapport 17 février', [2027, 2, 17], 'Rapport'],
			['Rapport aujourd\'hui', [2026, 8, 4], 'Rapport'],
			['Rapport aujourd’hui', [2026, 8, 4], 'Rapport'],
			['Rapport ce soir', [2026, 8, 4, 21, 0], 'Rapport'],
			['Rapport la semaine prochaine', [2026, 8, 11], 'Rapport'],
			['Rapport fin du mois', [2026, 8, 31], 'Rapport'],
			['Rapport 1er à 8h', [2026, 9, 1, 8, 0], 'Rapport'],
			['Rapport pour le 17 février', [2027, 2, 17], 'Rapport'],
		])('"%s"', (text, expected, expectedText) => {
			expectDate(text, fr, expected, expectedText)
		})

		it.each([
			['Arroser tous les 2 jours', {amount: 2, type: REPEAT_TYPES.Days}],
			['Arroser toutes les 3 semaines', {amount: 3, type: REPEAT_TYPES.Weeks}],
			['Arroser chaque mois', {amount: 1, type: REPEAT_TYPES.Months}],
			['Arroser tous les ans', {amount: 1, type: REPEAT_TYPES.Years}, 'Arroser tous les ans'],
			['Arroser quotidiennement', {amount: 1, type: REPEAT_TYPES.Days}],
			['Arroser chaque mardi', {amount: 1, type: REPEAT_TYPES.Weeks}],
		])('repeats "%s"', (text, expected, expectedText = 'Arroser') => {
			const result = parse(text, fr)
			expect(result.repeats).toEqual(expected)
			expect(result.text).toBe(expectedText)
		})

		it.each([
			'Demander à Paul',
			'Dans la maison',
			'Chaque jouet ranger',
			'Soirée prévue',
		])('finds nothing in "%s"', text => {
			expectNothing(text, fr)
		})
	})

	it.each([
		['Meeting tomorrow um 9 Uhr', [2026, 8, 5, 9, 0], 'Meeting'],
		['Meeting Montag at 5pm', [2026, 8, 10, 17, 0], 'Meeting'],
		['Meeting morgen at 10:30', [2026, 8, 5, 10, 30], 'Meeting'],
	])('mixes German and English: "%s"', (text, expected, expectedText) => {
		expectDate(text, de, expected, expectedText)
	})

	describe('English keeps working with another language active', () => {
		it.each([
			'Buy milk TODAY',
			'Call tomorrow at 5pm',
			'Plan next week',
			'Meeting next monday',
			'Meeting next tuesday at 9:30am',
			'Meeting SAT at 12am',
			'Meeting tonight',
			'Meeting end of month',
			'Meeting next month',
			'Meeting later next week',
			'Meeting later this week',
			'Meeting this weekend',
			'Pay feb 31',
			'Pay 27 jan',
			'Pay September 5',
			'Pay 5 MAY at 7:30 pm',
			'Pay 17th may',
			'Pay 3rd at 12pm',
			'meeting 9/11 at 10:00 notes',
			'The 9/11 Report',
			'Pay at 5',
			'Task in an hour',
			'Task in A week',
			'Task in twelve months',
			'Task in 90 Minutes',
			'Water plants every 5 minutes',
			'Water plants each two weeks',
			'Water plants every Days',
			'Water plants Semiannually',
			'Water plants biennially',
			'Lorem Ipsum renewed',
			'Lorem Ipsum github',
			'next weekend',
			'Lorem Ipsum todays',
			'2nd Floor tomorrow',
			'Call tomorrow at 12:30 am',
			'Call tomorrow at 12 am',
			'Stop by at 5pm',
			'Pay rent by friday at 5pm',
		])('"%s" parses the same as with English only', text => {
			const english = parse(text)
			// Only the order of "9/11" is meant to change with the language
			expect(parse(text, buildQuickAddGrammar('de-DE', messagesFrom(GERMAN), 'MDY'))).toEqual(english)
			expect(parse(text, buildQuickAddGrammar('fr-FR', messagesFrom(FRENCH), 'MDY'))).toEqual(english)
		})
	})

	describe('help examples', () => {
		it('accepts examples the grammar understands completely', () => {
			expect(isDateExample('nächsten Montag', de)).toBe(true)
			expect(isDateExample('in zwei Wochen', de)).toBe(true)
			expect(isTimeExample('um 17:00 Uhr', de)).toBe(true)
			expect(isRepeatExample('alle 2 Wochen', de)).toBe(true)
		})

		it('falls back to English for examples the grammar does not understand', () => {
			expect(pickExample('übermorgen', 'tomorrow', example => isDateExample(example, de))).toBe('tomorrow')
			expect(pickExample('in zwei Wochen bitte', 'in two weeks', example => isDateExample(example, de))).toBe('in two weeks')
			expect(pickExample('alle zwei', 'every week', example => isRepeatExample(example, de))).toBe('every week')
			expect(pickExample(undefined, 'at 5pm', example => isTimeExample(example, de))).toBe('at 5pm')
		})
	})
})
