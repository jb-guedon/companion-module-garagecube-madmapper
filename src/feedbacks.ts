import type { CompanionFeedbackDefinitions } from '@companion-module/base'
import type ModuleInstance from './main.js'
import { commonOptions } from './common/actions.js'
import { ACTIVE_STYLE, commonFeedbacks, compareValues, type CommonFeedbacksSchema } from './common/feedbacks.js'
import { filterDefinitions } from './common/edition.js'
import { bankName } from './common/util.js'
import { conductorPath } from './conductor.js'
import { LIGHT } from './light.js'

/** Feedbacks only MadMapper 5 has */
type MadMapper5FeedbacksSchema = {
	auto_play: { type: 'boolean'; options: { bank: string } }
	preview_group: { type: 'boolean'; options: { group: string } }
}
/** Feedbacks only MadMapper 6 has */
type MadMapper6FeedbacksSchema = {
	conductor_speed: { type: 'boolean'; options: { bank: string; operator: string; value: number } }
	conductor_loop_on: { type: 'boolean'; options: { bank: string } }
	conductor_playing: { type: 'boolean'; options: { bank: string; state: 'playing' | 'paused' | 'stopped' } }
}

export type FeedbacksSchema = CommonFeedbacksSchema & MadMapper5FeedbacksSchema & MadMapper6FeedbacksSchema

export function UpdateFeedbacks(self: ModuleInstance): void {
	const o = commonOptions(self)
	const { dialect } = self

	const madmapper5: CompanionFeedbackDefinitions<MadMapper5FeedbacksSchema> = {
		preview_group: {
			type: 'boolean',
			name: 'Application: active preview group is',
			description: 'Name of the preview group, for example Master',
			defaultStyle: ACTIVE_STYLE,
			options: [{ id: 'group', type: 'textinput', label: 'Preview group', default: 'Master', useVariables: true }],
			callback: (fb) => self.getValue('/application/preview/active_preview_group') === String(fb.options.group).trim(),
		},

		auto_play: {
			type: 'boolean',
			name: 'Cues: auto play on',
			defaultStyle: ACTIVE_STYLE,
			options: [o.bank],
			callback: (fb) => self.getBool(`${dialect.bankPath(bankName(fb.options.bank, self.structure.banks))}/auto_play`),
		},
	}

	const madmapper6: CompanionFeedbackDefinitions<MadMapper6FeedbacksSchema> = {
		conductor_speed: {
			type: 'boolean',
			name: 'Conductor: speed compare',
			defaultStyle: ACTIVE_STYLE,
			options: [
				o.conductorBank,
				{
					id: 'operator',
					type: 'dropdown',
					label: 'Condition',
					default: 'ne',
					choices: [
						{ id: 'eq', label: '=' },
						{ id: 'ne', label: '≠' },
						{ id: 'gt', label: '>' },
						{ id: 'gte', label: '≥' },
						{ id: 'lt', label: '<' },
						{ id: 'lte', label: '≤' },
					],
				},
				{ id: 'value', type: 'number', label: 'Speed (1 = normal)', default: 1, min: 0, max: 8, step: 0.05 },
			],
			callback: (feedback) =>
				compareValues(
					self.getNumber(`${conductorPath(self, feedback.options.bank)}/speed`),
					String(feedback.options.operator),
					String(feedback.options.value),
				),
		},

		conductor_loop_on: {
			type: 'boolean',
			name: 'Conductor: loop is on',
			defaultStyle: ACTIVE_STYLE,
			options: [o.conductorBank],
			callback: (feedback) => self.getBool(`${conductorPath(self, feedback.options.bank)}/loop_enabled`),
		},

		conductor_playing: {
			type: 'boolean',
			name: 'Conductor: transport state',
			defaultStyle: ACTIVE_STYLE,
			options: [
				o.conductorBank,
				{
					id: 'state',
					type: 'dropdown',
					label: 'State',
					default: 'playing',
					choices: [
						{ id: 'playing', label: 'Playing' },
						{ id: 'paused', label: 'Paused' },
						{ id: 'stopped', label: 'Stopped' },
					],
				},
			],
			callback: (feedback) => {
				const base = conductorPath(self, feedback.options.bank)
				const playing = self.getBool(`${base}/play`)
				const paused = self.getBool(`${base}/pause`)
				switch (feedback.options.state) {
					case 'paused':
						return paused
					case 'stopped':
						return !playing && !paused
					default:
						return playing && !paused
				}
			},
		},
	}

	const definitions = {
		...commonFeedbacks(self),
		...(dialect.hasAutoPlay ? madmapper5 : {}),
		...(dialect.conductors !== 'none' ? madmapper6 : {}),
	}
	self.setFeedbackDefinitions(
		filterDefinitions(
			definitions,
			self.config.edition,
			LIGHT.feedbacks,
		) as CompanionFeedbackDefinitions<FeedbacksSchema>,
	)
}
