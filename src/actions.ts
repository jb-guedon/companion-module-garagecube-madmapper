import type { CompanionActionDefinitions } from '@companion-module/base'
import type ModuleInstance from './main.js'
import {
	choices,
	commonActions,
	commonOptions,
	computeValue,
	nameChoices,
	type CommonActionsSchema,
} from './common/actions.js'
import { filterDefinitions } from './common/edition.js'
import { SET_INC_DEC, bankName, cleanName, columnChoices, oscKey, outputPath, toFloat, toText } from './common/util.js'
import {
	CELL_PARAMS,
	CONDUCTOR_COMMANDS,
	CONDUCTOR_PARAMS,
	EDITOR_COMMANDS,
	conductorPath,
	transport,
} from './conductor.js'
import { LIGHT } from './light.js'

type OnOffToggle = 'on' | 'off' | 'toggle'
type SetIncDec = 'set' | 'inc' | 'dec'

/** Actions only some versions have; the others leave them out */
type VersionActionsSchema = {
	// MadMapper 5
	auto_play: { options: { bank: string; state: OnOffToggle } }
	preview_group: { options: { group: string } }
	// MadMapper 6.2
	task_go: { options: { bank: string } }
	task_start: { options: { bank: string; task: string } }
	stop_all: { options: { scope: 'all' | 'bank'; bank: string } }
	// MadMapper 6
	preview_mode: { options: { mode: string } }
	output_buffer_enable: {
		options: { kind: 'Video-Buffer' | 'Laser-Buffer' | 'DMX-Output'; index: number; state: OnOffToggle }
	}
	conductor_transport: { options: { bank: string; command: string } }
	conductor_loop: { options: { bank: string; state: OnOffToggle } }
	conductor_set: { options: { bank: string; param: string; mode: SetIncDec; value: number } }
	conductor_marker: { options: { bank: string; method: 'go_to_marker_by_name' | 'go' | 'go_and_play'; marker: string } }
	cell_set: {
		options: { bank: string; column: string; kind: 'cue' | 'scene'; row: number; param: string; value: number }
	}
	editor_transport: { options: { command: string } }
}

export type ActionsSchema = CommonActionsSchema & VersionActionsSchema

export function UpdateActions(self: ModuleInstance): void {
	const o = commonOptions(self)
	const { dialect } = self
	const { banks, markers, tasks } = self.structure

	const madmapper5: CompanionActionDefinitions<Pick<VersionActionsSchema, 'auto_play' | 'preview_group'>> = {
		preview_group: {
			name: 'Application: preview group',
			description: 'Chooses what the preview shows (Master or Selection)',
			options: [
				{
					id: 'group',
					type: 'dropdown',
					label: 'Preview group',
					default: 'Master',
					choices: [
						{ id: 'Master', label: 'Master' },
						{ id: 'Selection', label: 'Selection' },
					],
					allowCustom: true,
				},
			],
			callback: (action) => {
				const group = String(action.options.group).trim()
				if (group) self.sendInt(`/application/preview/preview_groups/${group}`, 1)
			},
		},

		auto_play: {
			name: 'Cues: auto play',
			options: [o.bank, o.state],
			callback: (action) => {
				self.sendSwitch(`${dialect.bankPath(bankName(action.options.bank, banks))}/auto_play`, action.options.state)
			},
		},
	}

	const madmapper62: CompanionActionDefinitions<Pick<VersionActionsSchema, 'task_go' | 'task_start' | 'stop_all'>> = {
		task_go: {
			name: 'Tasks: GO',
			description: 'Starts the next task of the bank, like the GO button of MadMapper',
			options: [o.bank],
			callback: (action) => {
				const bank = bankName(action.options.bank, banks)
				self.sendTrigger(`${dialect.columnsPath(bank)}/go`)
				self.forgetStarted(bank)
			},
		},

		task_start: {
			name: 'Tasks: start a task by name',
			options: [
				o.bank,
				{
					id: 'task',
					type: 'dropdown',
					label: 'Task',
					default: tasks[0] ?? '',
					choices: nameChoices(tasks),
					allowCustom: true,
				},
			],
			callback: (action) => {
				const task = cleanName(action.options.task)
				if (!task) return
				const bank = bankName(action.options.bank, banks)
				self.sendTrigger(`${dialect.columnsPath(bank)}/by_name/${oscKey(task)}/start`)
				self.forgetStarted(bank)
			},
		},

		stop_all: {
			name: 'Cues: stop all',
			description: 'Stops everything that plays, in one bank or in the whole show',
			options: [
				{
					id: 'scope',
					type: 'dropdown',
					label: 'Stop',
					default: 'bank',
					choices: [
						{ id: 'bank', label: 'One bank' },
						{ id: 'all', label: 'Everything' },
					],
				},
				{ ...o.bank, isVisibleExpression: `$(options:scope) == 'bank'` },
			],
			callback: (action) => {
				if (action.options.scope === 'all') {
					self.sendTrigger(`${dialect.cueRoot}/stop_all`)
					self.forgetStarted()
					return
				}
				const bank = bankName(action.options.bank, banks)
				self.sendTrigger(`${dialect.bankPath(bank)}/stop_all`)
				self.forgetStarted(bank)
			},
		},
	}

	const madmapper6: CompanionActionDefinitions<
		Omit<VersionActionsSchema, keyof typeof madmapper5 | keyof typeof madmapper62>
	> = {
		// -------------------------------------------------------------------------
		// Outputs

		preview_mode: {
			name: 'Application: preview mode',
			options: [
				{
					id: 'mode',
					type: 'dropdown',
					label: 'Preview',
					default: 'output',
					choices: [
						{ id: 'output', label: 'Output' },
						{ id: 'previewed', label: 'Previewed' },
						{ id: 'previewed_plus_output', label: 'Previewed + Output' },
						{ id: 'selection', label: 'Selection' },
					],
				},
			],
			callback: (action) => {
				const mode = ['previewed', 'previewed_plus_output', 'selection'].includes(String(action.options.mode))
					? String(action.options.mode)
					: 'output'
				self.sendTrigger(`/application/preview/mode/${mode}`)
			},
		},

		output_buffer_enable: {
			name: 'Outputs: enable buffer / DMX output',
			options: [
				{
					id: 'kind',
					type: 'dropdown',
					label: 'Type',
					default: 'DMX-Output',
					choices: [
						{ id: 'DMX-Output', label: 'DMX output' },
						{ id: 'Video-Buffer', label: 'Video buffer' },
						{ id: 'Laser-Buffer', label: 'Laser buffer' },
					],
				},
				{ id: 'index', type: 'number', label: 'Number', default: 1, min: 1, max: 64, asInteger: true },
				o.state,
			],
			callback: (action) => {
				self.sendSwitch(`${outputPath(action.options.kind, action.options.index)}/enabled`, action.options.state)
			},
		},

		// -------------------------------------------------------------------------
		// Conductor & timeline editor

		conductor_transport: {
			name: 'Conductor: transport',
			options: [
				o.conductorBank,
				{ id: 'command', type: 'dropdown', label: 'Command', default: 'toggle', choices: choices(CONDUCTOR_COMMANDS) },
			],
			callback: (action) => {
				transport(self, conductorPath(self, action.options.bank), toText(action.options.command) || 'toggle')
			},
		},

		conductor_loop: {
			name: 'Conductor: loop',
			options: [o.conductorBank, o.state],
			callback: (action) => {
				self.sendSwitch(`${conductorPath(self, action.options.bank)}/loop_enabled`, action.options.state)
			},
		},

		conductor_set: {
			name: 'Conductor: position / speed / loop points',
			options: [
				o.conductorBank,
				{ id: 'param', type: 'dropdown', label: 'Parameter', default: 'position', choices: choices(CONDUCTOR_PARAMS) },
				{ id: 'mode', type: 'dropdown', label: 'Mode', default: 'set', choices: choices(SET_INC_DEC) },
				{ id: 'value', type: 'number', label: 'Value', default: 0, min: -100000, max: 100000, step: 0.01 },
			],
			callback: (action) => {
				const path = `${conductorPath(self, action.options.bank)}/${toText(action.options.param) || 'position'}`
				const fallback = action.options.param === 'speed' ? 1 : 0
				self.sendFloat(path, computeValue(self, path, action.options.mode, toFloat(action.options.value), fallback))
			},
		},

		conductor_marker: {
			name: 'Conductor: go to marker',
			options: [
				o.conductorBank,
				{
					id: 'method',
					type: 'dropdown',
					label: 'Action',
					default: 'go_to_marker_by_name',
					choices: [
						{ id: 'go_to_marker_by_name', label: 'Go to marker (by name)' },
						{ id: 'go', label: 'Marker: go' },
						{ id: 'go_and_play', label: 'Marker: go and play' },
					],
				},
				{
					id: 'marker',
					type: 'dropdown',
					label: 'Marker',
					default: markers[0] ?? '',
					choices: nameChoices(markers),
					allowCustom: true,
				},
			],
			callback: (action) => {
				const marker = cleanName(action.options.marker)
				if (!marker) return
				const base = `${conductorPath(self, action.options.bank)}/markers`
				if (action.options.method === 'go' || action.options.method === 'go_and_play') {
					self.sendTrigger(`${base}/${oscKey(marker)}/${action.options.method}`)
				} else {
					self.sendOsc(`${base}/go_to_marker_by_name`, [{ type: 's', value: marker }])
				}
			},
		},

		cell_set: {
			name: 'Cues: fade time / position / loop points',
			options: [
				o.bank,
				{
					id: 'column',
					type: 'dropdown',
					label: dialect.columnWord,
					default: 'current',
					choices: choices(columnChoices(dialect.columnWord)),
					allowCustom: true,
				},
				{
					id: 'kind',
					type: 'dropdown',
					label: 'Cell',
					default: 'cue',
					choices: [
						{ id: 'cue', label: 'Cue (row 1 – 32)' },
						{ id: 'scene', label: 'Scene' },
					],
				},
				{
					id: 'row',
					type: 'number',
					label: 'Row',
					default: 1,
					min: 1,
					max: 32,
					asInteger: true,
					isVisibleExpression: `$(options:kind) == 'cue'`,
				},
				{ id: 'param', type: 'dropdown', label: 'Parameter', default: 'fade_time', choices: choices(CELL_PARAMS) },
				{ id: 'value', type: 'number', label: 'Value', default: 0, min: -100000, max: 100000, step: 0.01 },
			],
			callback: (action) => {
				const { bank, column, kind, row, param, value } = action.options
				const cell = dialect.cellPath?.(bankName(bank, banks), column, kind === 'scene', row)
				if (cell) self.sendFloat(`${cell}/${toText(param) || 'fade_time'}`, toFloat(value))
			},
		},

		editor_transport: {
			name: 'Timeline editor: transport',
			options: [
				{ id: 'command', type: 'dropdown', label: 'Command', default: 'play', choices: choices(EDITOR_COMMANDS) },
			],
			callback: (action) => {
				const base = `${dialect.cueRoot}/editor`
				const command = toText(action.options.command) || 'play'
				switch (command) {
					case 'play':
						self.sendTrigger(`${base}/play`)
						self.setLocal(`${base}/play`, true)
						self.setLocal(`${base}/pause`, false)
						break
					case 'pause':
						self.sendTrigger(`${base}/pause`)
						self.setLocal(`${base}/pause`, true)
						self.setLocal(`${base}/play`, false)
						break
					case 'stop':
						self.sendTrigger(`${base}/stop`)
						self.setLocal(`${base}/play`, false)
						break
					case 'record_on':
					case 'record_off':
						self.sendBool(`${base}/record`, command === 'record_on')
						break
					case 'loop_on':
					case 'loop_off':
						self.sendBool(`${base}/loop`, command === 'loop_on')
						break
					default:
						self.sendTrigger(`${base}/${command}`)
				}
			},
		},
	}

	const definitions: CompanionActionDefinitions<Partial<ActionsSchema>> = {
		...commonActions(self),
		...(dialect.hasAutoPlay ? madmapper5 : {}),
		...(dialect.conductors !== 'none' ? madmapper6 : {}),
		...(dialect.hasTasks ? madmapper62 : {}),
	}
	self.setActionDefinitions(
		filterDefinitions(definitions, self.config.edition, LIGHT.actions) as CompanionActionDefinitions<ActionsSchema>,
	)
}
