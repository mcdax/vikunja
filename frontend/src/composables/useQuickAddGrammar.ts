import {computed} from 'vue'

import type {DateDisplay} from '@/constants/dateDisplay'
import {DEFAULT_LANGUAGE, i18n, type SupportedLocale} from '@/i18n'
import {ENGLISH_GRAMMAR, type QuickAddGrammar} from '@/modules/quickAddMagic'
import {buildQuickAddGrammar, dateOrderFor, type GrammarMessages} from '@/modules/quickAddMagic/grammarBuilder'
import {useAuthStore} from '@/stores/auth'

const GRAMMAR_KEY = 'task.quickAddMagic.grammar'

// Filled with themselves, so the parser gets the template back. The language files are precompiled,
// the raw strings are not available at runtime.
const PLACEHOLDERS = {
	amount: '{amount}',
	unit: '{unit}',
	weekday: '{weekday}',
	nextWeekday: '{nextWeekday}',
	time: '{time}',
	timeWithMinutes: '{timeWithMinutes}',
}

export function grammarMessages(locale: SupportedLocale): GrammarMessages {
	return key => {
		const path = `${GRAMMAR_KEY}.${key}`
		// te() does not fall back to English, untranslated strings stay undefined
		return i18n.global.te(path, locale)
			? i18n.global.t(path, PLACEHOLDERS, {locale})
			: undefined
	}
}

// Compiled grammars are cached per grammar object, so keep handing out the same ones
const cache = new Map<string, QuickAddGrammar>()

export function getQuickAddGrammar(
	locale: SupportedLocale = i18n.global.locale.value,
	dateDisplay: DateDisplay | undefined = useAuthStore().settings.frontend_settings.date_display,
): QuickAddGrammar {
	const dateOrder = dateOrderFor(locale, dateDisplay)
	const key = `${locale}|${dateOrder}`
	const cached = cache.get(key)
	if (cached !== undefined) {
		return cached
	}
	const grammar = locale === DEFAULT_LANGUAGE
		? {...ENGLISH_GRAMMAR, dateOrder}
		: buildQuickAddGrammar(locale, grammarMessages(locale), dateOrder)
	// Messages of a language load asynchronously, don't keep a grammar built without them
	if (i18n.global.availableLocales.includes(locale)) {
		cache.set(key, grammar)
	}
	return grammar
}

export function useQuickAddGrammar() {
	const authStore = useAuthStore()
	return computed(() => getQuickAddGrammar(i18n.global.locale.value, authStore.settings.frontend_settings.date_display))
}
