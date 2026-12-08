import type {GrammarMessages} from '../grammarBuilder'

export type GrammarStrings = {[key: string]: string | GrammarStrings}

/**
 * Reads grammar strings the way the app reads them from vue-i18n: by dotted key, undefined when missing.
 */
export function messagesFrom(strings: GrammarStrings): GrammarMessages {
	return key => {
		const value = key.split('.').reduce<string | GrammarStrings | undefined>(
			(node, part) => typeof node === 'object' ? node[part] : undefined,
			strings,
		)
		return typeof value === 'string' ? value : undefined
	}
}
