<template>
	<template v-if="mode !== 'disabled' && prefixes !== undefined">
		<span
			v-if="isQuickAddMode"
			v-tooltip="$t('task.quickAddMagic.quickEntryHint')"
			class="icon is-small show-helper-text"
		>
			<Icon :icon="['far', 'circle-question']" />
		</span>
		<template v-else>
			<BaseButton
				v-tooltip="$t('task.quickAddMagic.hint')"
				class="icon is-small show-helper-text quick-add-magic-trigger-btn"
				:aria-label="$t('task.quickAddMagic.hint')"
				:class="{'is-highlighted': highlightHintIcon}"
				@click="open"
			>
				<Icon :icon="['far', 'circle-question']" />
			</BaseButton>
			<Modal
				:enabled="visible"
				:overflow="true"
				variant="hint-modal"
				@close="close"
			>
				<Card
					class="has-no-shadow"
					:title="$t('task.quickAddMagic.title')"
					:show-close="true"
					@close="close"
				>
					<p>{{ $t('task.quickAddMagic.intro') }}</p>

					<h3>{{ $t('task.attributes.labels') }}</h3>
					<p>
						{{ $t('task.quickAddMagic.label1', {prefix: prefixes.label}) }}
						{{ $t('task.quickAddMagic.label2') }}
						{{ $t('task.quickAddMagic.multiple') }}
					</p>
					<p>
						{{ $t('task.quickAddMagic.label3') }}
						{{ $t('task.quickAddMagic.label4', {prefix: prefixes.label}) }}
					</p>

					<h3>{{ $t('task.attributes.priority') }}</h3>
					<p>
						{{ $t('task.quickAddMagic.priority1', {prefix: prefixes.priority}) }}
						{{ $t('task.quickAddMagic.priority2') }}
					</p>

					<h3>{{ $t('task.attributes.assignees') }}</h3>
					<p>
						{{ $t('task.quickAddMagic.assignees', {prefix: prefixes.assignee}) }}
						{{ $t('task.quickAddMagic.multiple') }}
					</p>

					<h3>{{ $t('quickActions.projects') }}</h3>
					<p>
						{{ $t('task.quickAddMagic.project1', {prefix: prefixes.project}) }}
						{{ $t('task.quickAddMagic.project2') }}
					</p>
					<p>
						{{ $t('task.quickAddMagic.project3') }}
						{{ $t('task.quickAddMagic.project4', {prefix: prefixes.project}) }}
					</p>

					<h3>{{ $t('task.quickAddMagic.dateAndTime') }}</h3>
					<p>
						{{ $t('task.quickAddMagic.date') }}
					</p>
					<ul>
						<li
							v-for="dateExample in dateExamples"
							:key="dateExample.text"
						>
							{{ dateExample.text }}<template v-if="dateExample.note">
								({{ dateExample.note }})
							</template>
						</li>
					</ul>
					<p>{{ $t('task.quickAddMagic.dateTime', timeExamples) }}</p>

					<h3>{{ $t('task.quickAddMagic.repeats') }}</h3>
					<p>{{ $t('task.quickAddMagic.repeatsDescription', {suffix: repeatSuffix}) }}</p>
					<p>{{ $t('task.quickAddMagic.repeatsLimits') }}</p>
					<p>{{ $t('misc.forExample') }}</p>
					<ul>
						<li
							v-for="repeatExample in repeatExamples"
							:key="repeatExample"
						>
							{{ repeatExample }}
						</li>
					</ul>
					<p v-if="locale !== DEFAULT_LANGUAGE">
						{{ $t('task.quickAddMagic.englishAlwaysWorks') }}
					</p>
					<p>{{ $t('task.quickAddMagic.quotes') }}</p>
				</Card>
			</Modal>
		</template>
	</template>
</template>

<script setup lang="ts">
import {ref, computed} from 'vue'
import {useI18n} from 'vue-i18n'

import BaseButton from '@/components/base/BaseButton.vue'

import {DEFAULT_LANGUAGE} from '@/i18n'
import {PREFIXES} from '@/modules/quickAddMagic'
import {KEYWORDS, UNITS} from '@/modules/quickAddMagic/grammar'
import {
	capitalize,
	firstVariant,
	isDateExample,
	isRepeatExample,
	isTimeExample,
	pickExample,
} from '@/modules/quickAddMagic/helpExamples'
import {useAuthStore} from '@/stores/auth'
import {useQuickAddMode} from '@/composables/useQuickAddMode'
import {useQuickAddGrammar} from '@/composables/useQuickAddGrammar'

defineProps<{
	highlightHintIcon?: boolean,
}>()

const emit = defineEmits<{
	opened: []
	closed: []
}>()

const authStore = useAuthStore()
const {isQuickAddMode} = useQuickAddMode()

const visible = ref(false)
const mode = computed(() => authStore.settings.frontend_settings.quick_add_magic_mode)

const prefixes = computed(() => PREFIXES[mode.value])

const {t, te, locale} = useI18n({useScope: 'global'})
const grammar = useQuickAddGrammar()

type Validator = (example: string, grammar: ReturnType<typeof useQuickAddGrammar>['value']) => boolean

function example(key: string, isValid: Validator, read: (value: string) => string = value => value): string {
	const path = `task.quickAddMagic.${key}`
	const english = read(t(path, {}, {locale: DEFAULT_LANGUAGE}))
	const localized = te(path, locale.value) ? read(t(path)) : undefined
	return pickExample(localized, english, value => isValid(value, grammar.value))
}

const unitNames = computed(() => UNITS
	.filter(unit => unit !== 'day')
	.map(unit => example(`grammar.units.${unit}`, () => true, value => value.split(',').at(-1)!.trim()))
	.join('/'))

// A language that writes "next monday" with {nextWeekday} does not use that keyword
const keywords = computed(() => KEYWORDS.filter(keyword => keyword !== 'nextMonday'
	|| !grammar.value.templates.weekday.some(template => template.includes('{nextWeekday}'))))

const dateExamples = computed(() => (<{text: string, note?: string}[]>[
	...keywords.value.map(keyword => ({text: example(`grammar.${keyword}`, isDateExample, firstVariant)})),
	{text: `${example('examples.inDays', isDateExample)} [${unitNames.value}]`},
	{text: `${example('examples.inWords', isDateExample)}, ${example('examples.inArticle', isDateExample)}`},
	{text: example('examples.weekday', isDateExample), note: t('task.quickAddMagic.dateWeekday')},
	{text: grammar.value.dateOrder === 'DMY' ? '17/02/2021' : '02/17/2021'},
	{text: '2021-02-17'},
	{text: '17.02.2021'},
	{text: example('examples.dayMonth', isDateExample), note: t('task.quickAddMagic.dateCurrentYear')},
	{text: example('examples.ordinal', isDateExample), note: t('task.quickAddMagic.dateNth', {day: '17'})},
]).map(({text, note}) => ({text: capitalize(text), note})))

const timeExamples = computed(() => ({
	time: example('examples.time', isTimeExample),
	timePM: example('examples.timePM', isTimeExample),
}))

const repeatSuffix = computed(() => t('task.quickAddMagic.examples.every', {amount: '{amount}', type: '{type}'}))

const repeatExamples = computed(() => [
	'everyDay',
	'everyDays',
	'everyWeek',
	'everyWeeks',
	'everyMonth',
].map(key => capitalize(example(`examples.${key}`, isRepeatExample))))

function open() {
	visible.value = true
	emit('opened')
}

function close() {
	visible.value = false
	emit('closed')
}
</script>

<style lang="scss" scoped>
.show-helper-text {
	// Bulma adds pointer-events: none to the icon so we need to override it back here.
	pointer-events: auto !important;
}

.is-highlighted {
	color: inherit !important;
}
</style>
