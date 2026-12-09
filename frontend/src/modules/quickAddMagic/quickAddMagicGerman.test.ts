// Fork-only: checks the German grammar strings in de-DE.json through vue-i18n, the way the app reads them.
import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'
import {mount} from '@vue/test-utils'
import {createPinia, setActivePinia} from 'pinia'

import {queryClient} from '@/client/queryClient'
import QuickAddMagicHelp from '@/components/tasks/partials/QuickAddMagic.vue'
import {getQuickAddGrammar} from '@/composables/useQuickAddGrammar'
import {DATE_DISPLAY} from '@/constants/dateDisplay'
import {i18n} from '@/i18n'
import deDE from '@/i18n/lang/de-DE.json'
import {useAuthStore} from '@/stores/auth'
import {REPEAT_TYPES} from '@/types/IRepeatAfter'

import {parseTaskText} from '.'

// Tuesday, 2026-08-04 09:15
const NOW = new Date(2026, 7, 4, 9, 15)

function parse(text: string) {
	const result = parseTaskText(text, undefined, new Date(NOW), getQuickAddGrammar('de-DE', DATE_DISPLAY.RELATIVE))
	const {date} = result
	return {
		...result,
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

describe('German quick add magic (de-DE.json)', () => {
	// The i18n instance is shared, leave it as other tests expect it
	const originalLocale = i18n.global.locale.value

	beforeAll(() => {
		i18n.global.setLocaleMessage('de-DE', deDE as never)
	})

	afterAll(() => {
		i18n.global.locale.value = originalLocale
	})

	beforeEach(() => {
		vi.useFakeTimers()
		vi.setSystemTime(NOW)
		queryClient.clear()
		setActivePinia(createPinia())
		useAuthStore()
	})

	afterEach(() => {
		vi.useRealTimers()
		i18n.global.locale.value = originalLocale
	})

	it('parses "Steuer morgen um 9 Uhr *wichtig +Arbeit"', () => {
		const result = parse('Steuer morgen um 9 Uhr *wichtig +Arbeit')

		expect(result.text).toBe('Steuer')
		expect(result.date).toEqual([2026, 8, 5, 9, 0])
		expect(result.labels).toEqual(['wichtig'])
		expect(result.project).toBe('Arbeit')
		expect(result.repeats).toBeNull()
	})

	it.each([
		['Zahnarzt heute', [2026, 8, 4], 'Zahnarzt'],
		['Zahnarzt heute Morgen', [2026, 8, 4, 9, 0], 'Zahnarzt'],
		['Zahnarzt heute früh', [2026, 8, 4, 9, 0], 'Zahnarzt'],
		['Zahnarzt heute Abend', [2026, 8, 4, 21, 0], 'Zahnarzt'],
		['Zahnarzt Heute Nacht', [2026, 8, 4, 21, 0], 'Zahnarzt'],
		['Zahnarzt morgen', [2026, 8, 5], 'Zahnarzt'],
		['Zahnarzt morgen um 9:30', [2026, 8, 5, 9, 30], 'Zahnarzt'],
		['Zahnarzt morgen um 14:15 Uhr', [2026, 8, 5, 14, 15], 'Zahnarzt'],
		['Zahnarzt nächsten Montag', [2026, 8, 10], 'Zahnarzt'],
		['Zahnarzt am nächsten Montag', [2026, 8, 10], 'Zahnarzt'],
		['Zahnarzt kommenden Freitag um 8 Uhr', [2026, 8, 7, 8, 0], 'Zahnarzt'],
		['Zahnarzt am kommenden Freitag um 8 Uhr', [2026, 8, 7, 8, 0], 'Zahnarzt'],
		['Zahnarzt diesen Freitag', [2026, 8, 7], 'Zahnarzt'],
		['Zahnarzt am Donnerstag 16 Uhr', [2026, 8, 6, 16, 0], 'Zahnarzt'],
		['Zahnarzt Mittwoch', [2026, 8, 5], 'Zahnarzt'],
		['Zahnarzt Sonnabend', [2026, 8, 8], 'Zahnarzt'],
		// "Morgen" is the morning here, not tomorrow. The gap stays, the parser only trims the ends.
		['Müll Montag Morgen rausstellen', [2026, 8, 10], 'Müll  Morgen rausstellen'],
		['Rechnung nächste Woche', [2026, 8, 11], 'Rechnung'],
		['Rechnung in der nächsten Woche', [2026, 8, 11], 'Rechnung'],
		['Rechnung nächsten Monat', [2026, 9, 1], 'Rechnung'],
		['Rechnung Monatsende', [2026, 8, 31], 'Rechnung'],
		['Rechnung Ende des Monats', [2026, 8, 31], 'Rechnung'],
		['Rechnung am Wochenende', [2026, 8, 8], 'Rechnung'],
		['Rechnung kommendes Wochenende', [2026, 8, 8], 'Rechnung'],
		['Rechnung später diese Woche', [2026, 8, 6], 'Rechnung'],
		['Rechnung später nächste Woche', [2026, 8, 13], 'Rechnung'],
		['Rechnung in 3 Tagen', [2026, 8, 7, 9, 15], 'Rechnung'],
		['Rechnung in 3 Wochen', [2026, 8, 25, 9, 15], 'Rechnung'],
		['Rechnung in 3 Monaten', [2026, 11, 4, 9, 15], 'Rechnung'],
		['Rechnung in zwei Jahren', [2028, 8, 4, 9, 15], 'Rechnung'],
		['Rechnung in einer Stunde', [2026, 8, 4, 10, 15], 'Rechnung'],
		['Rechnung in einem Monat', [2026, 9, 4, 9, 15], 'Rechnung'],
		['Rechnung in 30 Minuten', [2026, 8, 4, 9, 45], 'Rechnung'],
		['Rechnung 17. Dezember', [2026, 12, 17], 'Rechnung'],
		['Rechnung 17. Februar', [2027, 2, 17], 'Rechnung'],
		['Rechnung 1. Juli um 10 Uhr', [2027, 7, 1, 10, 0], 'Rechnung'],
		['Rechnung 3. Okt.', [2026, 10, 3], 'Rechnung'],
		['Rechnung 5 März', [2027, 3, 5], 'Rechnung'],
		['Rechnung 24.12.', [2026, 12, 24], 'Rechnung'],
		['Rechnung 24.12.2026 um 18 Uhr', [2026, 12, 24, 18, 0], 'Rechnung'],
		['Rechnung 05/06', [2027, 6, 5], 'Rechnung'],
		['Rechnung um 15 Uhr', [2026, 8, 4, 15, 0], 'Rechnung'],
		// "am" is a preposition, not the English am
		['Treffen um 12:30 am Bahnhof', [2026, 8, 4, 12, 30], 'Treffen am Bahnhof'],
		// Live test A1: a time without "um" right after a date
		['Termin morgen 14:30', [2026, 8, 5, 14, 30], 'Termin'],
		['Termin Freitag 17:30', [2026, 8, 7, 17, 30], 'Termin'],
		['Termin 24.12. 14:30', [2026, 12, 24, 14, 30], 'Termin'],
		['Treffen morgen 14:30 am Bahnhof', [2026, 8, 5, 14, 30], 'Treffen  am Bahnhof'],
		// "am" before noon is the same time as English a.m.
		['Treffen morgen 9:30 am Bahnhof', [2026, 8, 5, 9, 30], 'Treffen  am Bahnhof'],
		['Treffen Freitag 10:00 am Flughafen', [2026, 8, 7, 10, 0], 'Treffen  am Flughafen'],
		// "am" is a German preposition after a time without a word, not English a.m.
		['Treffen morgen 12:30 am Bahnhof', [2026, 8, 5, 12, 30], 'Treffen  am Bahnhof'],
		// Could be English p.m.
		['Call morgen 5:30 pm', [2026, 8, 5], 'Call  5:30 pm'],
		['Spiel morgen 3:1', [2026, 8, 5], 'Spiel  3:1'],
		// Live test A2, on a tuesday: "nächsten"/"kommenden" never mean today
		['Zahnarzt nächsten Dienstag', [2026, 8, 11], 'Zahnarzt'],
		['Zahnarzt am nächsten Dienstag', [2026, 8, 11], 'Zahnarzt'],
		['Zahnarzt kommenden Dienstag um 8 Uhr', [2026, 8, 11, 8, 0], 'Zahnarzt'],
		['Zahnarzt Dienstag', [2026, 8, 4], 'Zahnarzt'],
		['Zahnarzt diesen Dienstag', [2026, 8, 4], 'Zahnarzt'],
		['Zahnarzt next tuesday', [2026, 8, 4], 'Zahnarzt'],
		// Live test A4: prepositions right before a date
		['Abgabe bis Freitag', [2026, 8, 7], 'Abgabe'],
		['Feier am 24.12. um 18 Uhr', [2026, 12, 24, 18, 0], 'Feier'],
		['Zahlen am 5.', [2026, 8, 5], 'Zahlen'],
		['Bericht bis zum Monatsende', [2026, 8, 31], 'Bericht'],
		['Rechnung bis morgen', [2026, 8, 5], 'Rechnung'],
		['Abo bis Freitag kündigen', [2026, 8, 7], 'Abo  kündigen'],
		['Treffen am Bahnhof morgen', [2026, 8, 5], 'Treffen am Bahnhof'],
		// Review 2: prepositions right before a time
		['Abgabe bis 18 Uhr', [2026, 8, 4, 18, 0], 'Abgabe'],
		['Treffen ab 8 Uhr', [2026, 8, 4, 8, 0], 'Treffen'],
		['Anruf gegen 16 Uhr', [2026, 8, 4, 16, 0], 'Anruf'],
		['Abgabe Freitag bis 12 Uhr', [2026, 8, 7, 12, 0], 'Abgabe'],
		['Sport morgen ab 14:30', [2026, 8, 5, 14, 30], 'Sport'],
		['Abgabe morgen bis 12:30 am Empfang', [2026, 8, 5, 12, 30], 'Abgabe  am Empfang'],
		['Abgabe bis um 18 Uhr', [2026, 8, 4, 18, 0], 'Abgabe bis'],
		['Spiel gegen Bayern morgen', [2026, 8, 5], 'Spiel gegen Bayern'],
	])('"%s"', (text, expected, expectedText) => {
		const result = parse(text)
		expect(result.date?.slice(0, expected.length)).toEqual(expected)
		expect(result.text).toBe(expectedText)
	})

	it.each([
		['Blumen gießen alle 2 Wochen', {amount: 2, type: REPEAT_TYPES.Weeks}],
		['Blumen gießen alle 4 Stunden', {amount: 4, type: REPEAT_TYPES.Hours}],
		['Blumen gießen jeden Tag', {amount: 1, type: REPEAT_TYPES.Days}],
		['Blumen gießen jede Woche', {amount: 1, type: REPEAT_TYPES.Weeks}],
		['Blumen gießen jeden Monat', {amount: 1, type: REPEAT_TYPES.Months}],
		['Blumen gießen täglich', {amount: 1, type: REPEAT_TYPES.Days}],
		['Blumen gießen wöchentlich', {amount: 1, type: REPEAT_TYPES.Weeks}],
		['Blumen gießen monatlich', {amount: 1, type: REPEAT_TYPES.Months}],
		['Blumen gießen stündlich', {amount: 1, type: REPEAT_TYPES.Hours}],
		// Live test B1: a task can't store these, so the words stay in the title
		['Blumen gießen alle zwei Monate', {amount: 2, type: REPEAT_TYPES.Months}, 'Blumen gießen alle zwei Monate'],
		['Blumen gießen alle 3 Monate', {amount: 3, type: REPEAT_TYPES.Months}, 'Blumen gießen alle 3 Monate'],
		['Blumen gießen jedes Jahr', {amount: 1, type: REPEAT_TYPES.Years}, 'Blumen gießen jedes Jahr'],
		['Blumen gießen jährlich', {amount: 1, type: REPEAT_TYPES.Years}, 'Blumen gießen jährlich'],
		['Blumen gießen halbjährlich', {amount: 6, type: REPEAT_TYPES.Months}, 'Blumen gießen halbjährlich'],
		['Blumen gießen zweijährlich', {amount: 2, type: REPEAT_TYPES.Years}, 'Blumen gießen zweijährlich'],
		['Blumen gießen alle 2 Jahre', {amount: 2, type: REPEAT_TYPES.Years}, 'Blumen gießen alle 2 Jahre'],
	])('repeats "%s"', (text, expected, expectedText = 'Blumen gießen') => {
		const result = parse(text)
		expect(result.repeats).toEqual(expected)
		expect(result.text).toBe(expectedText)
	})

	// Live test A3: "jeden Dienstag" repeats weekly from that weekday (on a tuesday: today)
	it.each([
		['Müll rausbringen jeden Dienstag um 7 Uhr', [2026, 8, 4, 7, 0], 'Müll rausbringen'],
		['Müll rausbringen jeden Montag', [2026, 8, 10], 'Müll rausbringen'],
		['Jeden Freitag 17:30 Sport', [2026, 8, 7, 17, 30], 'Sport'],
		['Blumen gießen alle 2 Wochen ab Montag', [2026, 8, 10], 'Blumen gießen'],
	])('repeats weekly on a weekday: "%s"', (text, expected, expectedText) => {
		const result = parse(text)
		expect(result.repeats).toEqual({amount: text.includes('2 Wochen') ? 2 : 1, type: REPEAT_TYPES.Weeks})
		expect(result.date?.slice(0, expected.length)).toEqual(expected)
		expect(result.text).toBe(expectedText)
	})

	it.each([
		'Guten Morgen sagen',
		'Morgenroutine',
		'Morgenroutine überarbeiten',
		'Montagsmeeting vorbereiten',
		'Morgens joggen',
		'Heutige Post erledigen',
		'Termin in Berlin',
		'Kapitel 17 Uhrwerk lesen',
		'Preis um 10 Euro senken',
		'Gedanken um 3 Ecken',
		'jeden Tagesordnungspunkt prüfen',
		'Wöchentlicher Bericht',
		'Monatsendabrechnung prüfen',
		'Wochenendeinkauf planen',
		'Alle Kinder abholen',
		'Am Morgen Kaffee kochen',
		'Am nächsten Morgen anrufen',
		'Wochenende planen',
		// On a saturday this would be today
		'Rechnung nächstes Wochenende',
		'3 Maiskolben kaufen',
		'2 Marmeladen kochen',
		'1. Mahnung schreiben',
		'2. Augenarzt anrufen',
		'Urlaub März 2027',
		'Sonntagsbraten vorbereiten',
		'Tagesplanung machen',
		'Kapitel 14:30 lesen',
		'Treffen 12:30 am Bahnhof',
		'Ergebnis 3:1 eintragen',
		'Version 2.0 testen',
		'Jeden Montagsbericht lesen',
		'Abholen bis zum Ende',
		'Impfung gegen Grippe',
		'Preis bis 10 Euro senken',
		'Zug ab 14:30',
	])('finds nothing in "%s"', text => {
		const result = parse(text)
		expect(result.date).toBeNull()
		expect(result.repeats).toBeNull()
		expect(result.text).toBe(text)
	})

	it('shows German examples in the help', () => {
		i18n.global.locale.value = 'de-DE'
		const wrapper = mount(QuickAddMagicHelp, {
			global: {
				plugins: [
					createPinia(),
					i18n,
				],
				stubs: {
					Modal: {template: '<div><slot /></div>'},
					Card: {template: '<div><slot /></div>'},
					Icon: true,
				},
				directives: {tooltip: {}},
			},
		})
		const items = wrapper.findAll('li').map(li => li.text())

		expect(items).toEqual([
			'Heute',
			'Heute Abend',
			'Heute Morgen',
			'Morgen',
			'Dieses Wochenende',
			'Später diese Woche',
			'Später nächste Woche',
			'Nächste Woche',
			'Nächsten Monat',
			'Monatsende',
			'In 5 Tagen [Minuten/Stunden/Wochen/Monaten/Jahren]',
			'In zwei Wochen, in einem Monat',
			'Dienstag (jeder Wochentag, wird das nächste Datum mit diesem Tag verwenden)',
			'17/02/2021',
			'2021-02-17',
			'17.02.2021',
			'17. Februar (nimmt das nächste solche Datum, notfalls im nächsten Jahr)',
			'17. (wird den 17. des aktuellen Monats verwenden)',
			'Jeden Tag',
			'Alle 3 Tage',
			'Jede Woche',
			'Alle 2 Wochen',
			'Jeden Monat',
		])
		expect(wrapper.text()).toContain('um 17:00 Uhr')
		expect(wrapper.text()).toContain('(oder 17 Uhr)')
		expect(wrapper.text()).toContain('alle {amount} {type}')
		expect(wrapper.text()).toContain('Englische Ausdrücke')
		expect(wrapper.text()).toContain('Um ein Label hinzuzufügen, gib einfach')
		expect(wrapper.text()).not.toContain('gibt einfach')
		expect(wrapper.text()).toContain('nicht alle paar Monate oder Jahre')
	})
})
