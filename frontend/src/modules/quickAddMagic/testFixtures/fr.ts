import type {GrammarStrings} from './grammarMessages'

// French puts "prochain" after the weekday and has "tous les"/"toutes les" by gender.
export const FRENCH: GrammarStrings = {
	today: 'aujourd\'hui, aujourd’hui',
	tonight: 'ce soir',
	tomorrow: 'demain',
	nextWeek: 'la semaine prochaine, semaine prochaine',
	nextMonth: 'le mois prochain, mois prochain',
	endOfMonth: 'fin du mois',
	in: 'dans {amount} {unit}',
	weekday: '{nextWeekday} prochain, {weekday}',
	time: 'à {time}h, à {time}',
	every: 'tous les {amount} {unit}, toutes les {amount} {unit}, chaque {unit}, tous les {unit}, toutes les {unit}, chaque {weekday}',
	units: {
		minute: 'minute, minutes',
		hour: 'heure, heures',
		day: 'jour, jours',
		week: 'semaine, semaines',
		month: 'mois',
		year: 'an, ans, année, années',
	},
	numbers: {
		one: 'un, une',
		two: 'deux',
		three: 'trois',
	},
	indefiniteArticles: 'un, une',
	ordinalSuffixes: 'er',
	datePrepositions: 'le, pour le',
	daily: 'quotidiennement',
	weekly: 'hebdomadaire',
}
