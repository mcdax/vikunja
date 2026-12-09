import {afterEach, beforeEach, describe, expect, it} from 'vitest'
import {mount} from '@vue/test-utils'
import {createPinia, setActivePinia} from 'pinia'

import {queryClient} from '@/client/queryClient'
import {accountKeys} from '@/client/queries/account'
import {DATE_DISPLAY} from '@/constants/dateDisplay'
import {i18n} from '@/i18n'
import {GERMAN} from '@/modules/quickAddMagic/testFixtures/de'
import {useAuthStore} from '@/stores/auth'

import QuickAddMagic from './QuickAddMagic.vue'

const SLOT = {template: '<div><slot /></div>'}

function examples() {
	const pinia = createPinia()
	setActivePinia(pinia)
	const wrapper = mount(QuickAddMagic, {
		global: {
			plugins: [
				pinia,
				i18n,
			],
			stubs: {
				Modal: SLOT,
				Card: SLOT,
				Icon: true,
			},
			directives: {tooltip: {}},
		},
	})
	return {
		items: wrapper.findAll('li').map(li => li.text()),
		text: wrapper.text(),
	}
}

describe('Quick add magic help', () => {
	// The i18n instance is shared, leave it as other tests expect it
	const originalLocale = i18n.global.locale.value

	beforeEach(() => {
		queryClient.clear()
		i18n.global.locale.value = 'en'
	})

	afterEach(() => {
		i18n.global.locale.value = originalLocale
	})

	it('shows the same English examples as before', () => {
		const {items, text} = examples()

		expect(items).toEqual([
			'Today',
			'Tonight',
			'This morning',
			'Tomorrow',
			'Next monday',
			'This weekend',
			'Later this week',
			'Later next week',
			'Next week',
			'Next month',
			'End of month',
			'In 5 days [minutes/hours/weeks/months/years]',
			'In two weeks, in a month',
			'Tuesday (any weekday, will use the next date with that day)',
			'02/17/2021',
			'2021-02-17',
			'17.02.2021',
			'Feb 17 (will use the current year)',
			'17th (will use the 17th of the current month)',
			'Every day',
			'Every 3 days',
			'Every week',
			'Every 2 weeks',
			'Every month',
		])
		expect(text).toContain('"at 17:00" (or at 5pm)')
		expect(text).toContain('\'every {amount} {type}\'')
		expect(text).not.toContain('English expressions')
	})

	it('writes the numeric example in the order of the date format', () => {
		setActivePinia(createPinia())
		const authStore = useAuthStore()
		queryClient.setQueryData(accountKeys.user(0), {settings: {
			...authStore.settings,
			frontend_settings: {
				...authStore.settings.frontend_settings,
				date_display: DATE_DISPLAY.DD_SLASH_MM_YYYY,
			},
		}})

		const {items} = examples()

		expect(items).toContain('17/02/2021')
		expect(items).not.toContain('02/17/2021')
	})

	it('leaves out "next monday" for a language with {nextWeekday}', () => {
		i18n.global.setLocaleMessage('de-DE', {task: {quickAddMagic: {grammar: GERMAN}}} as never)
		i18n.global.locale.value = 'de-DE'
		const {items} = examples()
		i18n.global.setLocaleMessage('de-DE', {} as never)

		expect(items).toContain('Heute Abend')
		expect(items).not.toContain('Next monday')
		expect(items).toContain('Nächste Woche')
	})
})
