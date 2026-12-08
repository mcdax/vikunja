import {computed} from 'vue'

import {DEFAULT_LANGUAGE, i18n, type SupportedLocale} from '@/i18n'
import {ENGLISH_GRAMMAR, type QuickAddGrammar} from '@/modules/quickAddMagic'
import {buildQuickAddGrammar, type GrammarMessages} from '@/modules/quickAddMagic/grammarBuilder'

const GRAMMAR_KEY = 'task.quickAddMagic.grammar'

// Filled with themselves, so the parser gets the template back. The language files are precompiled,
// the raw strings are not available at runtime.
const PLACEHOLDERS = {
	amount: '{amount}',
	unit: '{unit}',
	weekday: '{weekday}',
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

const cache = new Map<SupportedLocale, QuickAddGrammar>()

export function getQuickAddGrammar(locale: SupportedLocale = i18n.global.locale.value): QuickAddGrammar {
	if (locale === DEFAULT_LANGUAGE) {
		return ENGLISH_GRAMMAR
	}
	const cached = cache.get(locale)
	if (cached !== undefined) {
		return cached
	}
	const grammar = buildQuickAddGrammar(locale, grammarMessages(locale))
	// Messages of a language load asynchronously, don't keep a grammar built without them
	if (i18n.global.availableLocales.includes(locale)) {
		cache.set(locale, grammar)
	}
	return grammar
}

export function useQuickAddGrammar() {
	return computed(() => getQuickAddGrammar(i18n.global.locale.value))
}
