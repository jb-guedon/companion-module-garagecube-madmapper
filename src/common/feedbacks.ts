import { combineRgb, type CompanionFeedbackDefinitions, type JsonValue } from '@companion-module/base'
import { choices, commonOptions, nameChoices } from './actions.js'
import type { MadMapperHost } from './host.js'
import { clockTexts, movieTime } from './movies.js'
import {
	LASER_OUTPUT_PROPS,
	BLEND_MODES,
	LOOPING_MODES,
	MASTER_SWITCHES,
	VIDEO_OUTPUT_PROPS,
	bankName,
	addressName,
	laserSurfacePath,
	cleanPath,
	cueTarget,
	fixturePath,
	masterPath,
	modulePath,
	oscKey,
	outputPath,
	surfacePath,
	toInt,
	toText,
} from './util.js'

const OPERATORS = [
	{ id: 'eq', label: '=' },
	{ id: 'ne', label: '≠' },
	{ id: 'gt', label: '>' },
	{ id: 'gte', label: '≥' },
	{ id: 'lt', label: '<' },
	{ id: 'lte', label: '≤' },
]

/** Master values that can be compared; `scale` turns the 0-1 levels into percent */
const MASTER_VALUES = [
	{ id: 'master_level', label: 'Master level (%)', path: 'master_level', scale: 100 },
	{ id: 'master_video_level', label: 'Master video level (%)', path: 'master_video_level', scale: 100 },
	{ id: 'master_dmx_level', label: 'Master DMX level (%)', path: 'master_dmx_level', scale: 100 },
	{ id: 'master_laser_level', label: 'Master laser level (%)', path: 'master_laser_level', scale: 100 },
	{ id: 'master_audio_level', label: 'Master audio level (%)', path: 'master_audio_level', scale: 100 },
	{ id: 'audio_input_level', label: 'Audio input level (%)', path: 'audio_input_level', scale: 100 },
	{ id: 'engine_speed', label: 'Engine speed', path: 'engine_speed', scale: 1 },
	{ id: 'bpm', label: 'BPM', path: 'Global_BPM/BPM', scale: 1 },
]

const AUDIO_SWITCH_CHOICES = [
	{ id: 'audio_enabled', label: 'Audio enabled' },
	{ id: 'audio_linked_to_opacity', label: 'Audio linked to opacity' },
]

/** Compares a number read from MadMapper (times `scale`) with the value of the button */
function compareNumber(self: MadMapperHost, path: string, operator: unknown, value: unknown, scale = 1): boolean {
	const actual = self.getNumber(path)
	if (actual === undefined) return false
	return compareValues(actual * scale, toText(operator) || 'gt', String(Number(value) || 0))
}

const operatorOption = (def = 'gt') =>
	({ id: 'operator', type: 'dropdown', label: 'Condition', default: def, choices: OPERATORS }) as const

const numberOption = (label: string, def: number, min: number, max: number, step = 1) =>
	({ id: 'value', type: 'number', label, default: def, min, max, step }) as const

const BPM_SOURCES = [
	{ id: 'Manual', label: 'Manual' },
	{ id: 'Audio', label: 'Audio' },
	{ id: 'MIDI Clock', label: 'MIDI Clock' },
]
/** /application/view/active_tab (0 to 5 in MadMapper 5, 0 to 6 in MadMapper 6) */
const APP_TABS = ['Tab 1', 'Tab 2', 'Tab 3', 'Tab 4', 'Tab 5', 'Tab 6', 'Tab 7']

export const ACTIVE_STYLE = {
	bgcolor: combineRgb(0, 160, 60),
	color: combineRgb(255, 255, 255),
}
export const WARNING_STYLE = {
	bgcolor: combineRgb(200, 30, 30),
	color: combineRgb(255, 255, 255),
}

type CueOptions = {
	bank: string
	method: 'cell' | 'name'
	column: string
	row: number
	name: string
}
type SceneOptions = {
	bank: string
	method: 'cell' | 'name'
	column: string
	name: string
}

/** Feedbacks every version has, with the same options and the same behaviour */
export type CommonFeedbacksSchema = {
	master_switch: { type: 'boolean'; options: { target: string } }
	ableton_link: { type: 'boolean'; options: Record<string, never> }
	media_selected: { type: 'boolean'; options: { name: string } }
	media_playback: { type: 'boolean'; options: { name: string; state: string } }
	media_time: {
		type: 'advanced'
		options: { name: string; show: string; warn: number }
	}
	bpm_source: { type: 'boolean'; options: { source: string } }
	master_value: { type: 'boolean'; options: { param: string; operator: string; value: number } }
	module_active: { type: 'boolean'; options: { name: string } }
	module_link_bpm: { type: 'boolean'; options: { name: string } }
	media_looping: { type: 'boolean'; options: { name: string; mode: string } }
	media_play_speed: { type: 'boolean'; options: { name: string; operator: string; value: number } }
	media_position: { type: 'boolean'; options: { name: string; operator: string; value: number } }
	media_audio_switch: { type: 'boolean'; options: { name: string; prop: string } }
	media_audio_level: { type: 'boolean'; options: { name: string; operator: string; value: number } }
	surface_opacity: { type: 'boolean'; options: { surface: string; operator: string; value: number } }
	fixture_luminosity: { type: 'boolean'; options: { fixture: string; operator: string; value: number } }
	laser_surface_visible: { type: 'boolean'; options: { name: string } }
	laser_surface_fx_active: { type: 'boolean'; options: { name: string } }
	bank_playing: { type: 'boolean'; options: { bank: string } }
	surface_fx_active: { type: 'boolean'; options: { surface: string } }
	surface_fx_name: { type: 'boolean'; options: { surface: string; fx: string } }
	surface_flip: { type: 'boolean'; options: { surface: string; flip: string } }
	surface_blend_mode: {
		type: 'boolean'
		options: { surface: string; blend: string }
	}
	app_view: { type: 'boolean'; options: { what: string; tab: number } }
	surface_visible: { type: 'boolean'; options: { surface: string } }
	fixture_visible: { type: 'boolean'; options: { fixture: string } }
	output_state: {
		type: 'boolean'
		options: {
			kind: string
			index: number
			videoProp: string
			laserProp: string
		}
	}
	bank_selected: { type: 'boolean'; options: { bank: string } }
	cue_playing: { type: 'boolean'; options: CueOptions }
	scene_playing: { type: 'boolean'; options: SceneOptions }
	column_playing: {
		type: 'boolean'
		options: { bank: string; column: number }
	}
	param_compare: {
		type: 'boolean'
		options: { path: string; operator: string; value: string }
	}
	param_value: { type: 'value'; options: { path: string } }
	osc_query_connected: { type: 'boolean'; options: Record<string, never> }
}

export function commonFeedbacks(self: MadMapperHost): CompanionFeedbackDefinitions<CommonFeedbacksSchema> {
	const s = self.structure
	const o = commonOptions(self)
	const PLAYING_NOTE = self.dialect.publishesGrid
		? 'Read from MadMapper when it reports it, else follows the last cue started from Companion'
		: 'MadMapper 5 does not report which cue is playing: this follows the last cue started from Companion'
	const hasLaser = self.dialect.outputKinds.some((k) => k.id === 'Laser-Output')

	return {
		master_switch: {
			type: 'boolean',
			name: 'Master: freeze / test pattern active',
			defaultStyle: WARNING_STYLE,
			options: [
				{
					id: 'target',
					type: 'dropdown',
					label: 'Parameter',
					default: 'freeze_engine',
					choices: choices(MASTER_SWITCHES),
				},
			],
			callback: (fb) => self.getBool(masterPath(toText(fb.options.target) || 'freeze_engine')),
		},

		ableton_link: {
			type: 'boolean',
			name: 'BPM: Ableton Link enabled',
			defaultStyle: ACTIVE_STYLE,
			options: [],
			callback: () => self.getBool(masterPath('Global_BPM/Ableton_Link')),
		},

		bpm_source: {
			type: 'boolean',
			name: 'BPM: source is',
			defaultStyle: ACTIVE_STYLE,
			options: [
				{
					id: 'source',
					type: 'dropdown',
					label: 'Source',
					default: 'Manual',
					choices: choices(BPM_SOURCES),
				},
			],
			callback: (fb) => self.getValue(masterPath('Global_BPM/BPM_Source')) === (toText(fb.options.source) || 'Manual'),
		},

		media_selected: {
			type: 'boolean',
			name: 'Media: is selected',
			defaultStyle: ACTIVE_STYLE,
			options: [o.media],
			callback: (fb) => {
				const name = addressName(fb.options.name)
				const selected = self.getValue(`${self.dialect.mediaRoot}/select_by_name`)
				// MadMapper reports the selected media by its displayed name ("Solid Color" for Solid_Color)
				return !!name && (selected === (s.mediaLabels[name] ?? name) || selected === name)
			},
		},

		media_playback: {
			type: 'boolean',
			name: 'Media: movie is playing / paused',
			defaultStyle: ACTIVE_STYLE,
			options: [
				o.movie,
				{
					id: 'state',
					type: 'dropdown',
					label: 'State',
					default: 'Forward',
					choices: [
						{ id: 'Forward', label: 'Playing' },
						{ id: 'Backward', label: 'Playing backward' },
						{ id: 'Pause', label: 'Paused' },
					],
				},
			],
			callback: (fb) => {
				const name = addressName(fb.options.name)
				return !!name && self.getValue(`${self.dialect.mediaRoot}/${name}/play_mode`) === toText(fb.options.state)
			},
		},

		media_time: {
			type: 'advanced',
			affectedProperties: ['text', 'bgcolor', 'color'],
			name: 'Media: movie time (total / played / left)',
			description:
				'Writes the time of a movie on the button as mm:ss. The button turns red when less than the chosen number of seconds is left',
			options: [
				o.movie,
				{
					id: 'show',
					type: 'dropdown',
					label: 'Show',
					default: 'remaining',
					choices: [
						{ id: 'remaining', label: 'Time left' },
						{ id: 'elapsed', label: 'Time played' },
						{ id: 'total', label: 'Total time' },
					],
				},
				{
					id: 'warn',
					type: 'number',
					label: 'Warn when less than (seconds, 0 = never)',
					default: 10,
					min: 0,
					max: 86400,
					asInteger: true,
				},
			],
			callback: (fb) => {
				const time = movieTime(self, addressName(fb.options.name))
				const clock = clockTexts(time)
				const show = fb.options.show === 'elapsed' || fb.options.show === 'total' ? fb.options.show : 'remaining'
				const warn = toInt(fb.options.warn, 0, 0)
				if (time && warn > 0 && time.remaining < warn) {
					return {
						text: clock[show],
						bgcolor: WARNING_STYLE.bgcolor,
						color: WARNING_STYLE.color,
					}
				}
				return { text: clock[show] }
			},
		},

		master_value: {
			type: 'boolean',
			name: 'Master: level / speed / BPM compare',
			description: 'True when the chosen master value (levels in %) meets the condition',
			defaultStyle: ACTIVE_STYLE,
			options: [
				{
					id: 'param',
					type: 'dropdown',
					label: 'Value',
					default: 'master_level',
					choices: choices(MASTER_VALUES),
				},
				operatorOption(),
				numberOption('Value', 50, -100000, 100000, 0.1),
			],
			callback: (fb) => {
				const m = MASTER_VALUES.find((v) => v.id === fb.options.param) ?? MASTER_VALUES[0]
				return compareNumber(self, masterPath(m.path), fb.options.operator, fb.options.value, m.scale)
			},
		},

		module_link_bpm: {
			type: 'boolean',
			name: 'Modules: module follows the global BPM',
			description: 'Only modules that have a "Link to global BPM" setting (oscillators…)',
			defaultStyle: ACTIVE_STYLE,
			options: [o.module],
			callback: (fb) => self.getBool(`${modulePath(fb.options.name)}/Link_To_Global_BPM`),
		},

		media_looping: {
			type: 'boolean',
			name: 'Media: movie looping mode is',
			defaultStyle: ACTIVE_STYLE,
			options: [
				o.movie,
				{ id: 'mode', type: 'dropdown', label: 'Looping mode', default: 'Loop', choices: choices(LOOPING_MODES) },
			],
			callback: (fb) => {
				const name = addressName(fb.options.name)
				return (
					!!name &&
					self.getValue(`${self.dialect.mediaRoot}/${name}/looping_mode`) === (toText(fb.options.mode) || 'Loop')
				)
			},
		},

		media_play_speed: {
			type: 'boolean',
			name: 'Media: movie play speed compare',
			defaultStyle: ACTIVE_STYLE,
			options: [o.movie, operatorOption('ne'), numberOption('Speed (1 = normal)', 1, 0, 4, 0.05)],
			callback: (fb) => {
				const name = addressName(fb.options.name)
				return (
					!!name &&
					compareNumber(self, `${self.dialect.mediaRoot}/${name}/play_speed`, fb.options.operator, fb.options.value)
				)
			},
		},

		media_position: {
			type: 'boolean',
			name: 'Media: movie position compare (%)',
			defaultStyle: ACTIVE_STYLE,
			options: [o.movie, operatorOption(), numberOption('Position (%)', 90, 0, 100)],
			callback: (fb) => {
				const name = addressName(fb.options.name)
				return (
					!!name &&
					compareNumber(self, `${self.dialect.mediaRoot}/${name}/position`, fb.options.operator, fb.options.value, 100)
				)
			},
		},

		media_audio_switch: {
			type: 'boolean',
			name: 'Media: movie audio is on',
			defaultStyle: ACTIVE_STYLE,
			options: [
				o.audioMedia,
				{ id: 'prop', type: 'dropdown', label: 'Parameter', default: 'audio_enabled', choices: AUDIO_SWITCH_CHOICES },
			],
			callback: (fb) => {
				const name = addressName(fb.options.name)
				const prop = AUDIO_SWITCH_CHOICES.find((p) => p.id === fb.options.prop)?.id ?? 'audio_enabled'
				return !!name && self.getBool(`${self.dialect.mediaRoot}/${name}/${prop}`)
			},
		},

		media_audio_level: {
			type: 'boolean',
			name: 'Media: movie audio level compare (%)',
			defaultStyle: ACTIVE_STYLE,
			options: [o.audioMedia, operatorOption(), numberOption('Level (%)', 50, 0, 100)],
			callback: (fb) => {
				const name = addressName(fb.options.name)
				return (
					!!name &&
					compareNumber(
						self,
						`${self.dialect.mediaRoot}/${name}/audio_level`,
						fb.options.operator,
						fb.options.value,
						100,
					)
				)
			},
		},

		surface_opacity: {
			type: 'boolean',
			name: 'Surfaces: opacity compare (%)',
			defaultStyle: ACTIVE_STYLE,
			options: [o.surface, operatorOption(), numberOption('Opacity (%)', 50, 0, 100)],
			callback: (fb) =>
				compareNumber(self, `${surfacePath(fb.options.surface)}/opacity`, fb.options.operator, fb.options.value, 100),
		},

		fixture_luminosity: {
			type: 'boolean',
			name: 'Fixtures: luminosity compare (%)',
			description: 'Read from MadMapper every few seconds',
			defaultStyle: ACTIVE_STYLE,
			options: [o.fixture, operatorOption(), numberOption('Luminosity (%)', 50, 0, 100)],
			callback: (fb) =>
				compareNumber(
					self,
					`${fixturePath(fb.options.fixture)}/luminosity`,
					fb.options.operator,
					fb.options.value,
					100,
				),
		},

		laser_surface_visible: {
			type: 'boolean',
			name: 'Laser surfaces: surface is visible',
			defaultStyle: ACTIVE_STYLE,
			options: [o.laserSurface],
			callback: (fb) => {
				const name = addressName(fb.options.name)
				return !!name && self.getBool(`${laserSurfacePath(name)}/visible`)
			},
		},

		laser_surface_fx_active: {
			type: 'boolean',
			name: 'Laser surfaces: surface FX is on',
			defaultStyle: ACTIVE_STYLE,
			options: [o.laserSurface],
			callback: (fb) => {
				const name = addressName(fb.options.name)
				return !!name && self.getBool(`${laserSurfacePath(name)}/FX/Active`)
			},
		},

		bank_playing: {
			type: 'boolean',
			name: 'Cues: something is playing in the bank',
			description: PLAYING_NOTE,
			defaultStyle: ACTIVE_STYLE,
			options: [o.bank],
			callback: (fb) => self.bankIsPlaying(bankName(fb.options.bank, s.banks)),
		},

		module_active: {
			type: 'boolean',
			name: 'Modules: module is active',
			defaultStyle: ACTIVE_STYLE,
			options: [o.module],
			callback: (fb) => self.getBool(`${modulePath(fb.options.name)}/active`),
		},

		surface_visible: {
			type: 'boolean',
			name: 'Surfaces: surface is visible',
			defaultStyle: ACTIVE_STYLE,
			options: [o.surface],
			callback: (fb) => self.getBool(`${surfacePath(fb.options.surface)}/visible`),
		},

		surface_fx_active: {
			type: 'boolean',
			name: 'Surfaces: surface FX is on',
			defaultStyle: ACTIVE_STYLE,
			options: [o.surface],
			callback: (fb) => self.getBool(`${surfacePath(fb.options.surface)}/FX/Active`),
		},

		surface_fx_name: {
			type: 'boolean',
			name: 'Surfaces: FX is',
			description: 'True when the surface uses this effect (on or off)',
			defaultStyle: ACTIVE_STYLE,
			options: [
				o.surface,
				{ id: 'fx', type: 'textinput', label: 'Effect name', default: 'Color Controls', useVariables: true },
			],
			callback: (fb) => self.getValue(`${surfacePath(fb.options.surface)}/FX/Name`) === toText(fb.options.fx).trim(),
		},

		surface_flip: {
			type: 'boolean',
			name: 'Surfaces: input flip is',
			defaultStyle: ACTIVE_STYLE,
			options: [
				o.surface,
				{
					id: 'flip',
					type: 'dropdown',
					label: 'Flip',
					default: 'X',
					choices: ['No', 'X', 'Y', 'XY'].map((f) => ({ id: f, label: f })),
				},
			],
			callback: (fb) =>
				self.getValue(`${surfacePath(fb.options.surface)}/input/flip`) === (toText(fb.options.flip) || 'No'),
		},

		surface_blend_mode: {
			type: 'boolean',
			name: 'Surfaces: blend mode is',
			defaultStyle: ACTIVE_STYLE,
			options: [
				o.surface,
				{
					id: 'blend',
					type: 'dropdown',
					label: 'Blend mode',
					default: 'Over',
					choices: choices(BLEND_MODES),
				},
			],
			callback: (fb) =>
				self.getValue(`${surfacePath(fb.options.surface)}/blend_mode`) === (toText(fb.options.blend) || 'Over'),
		},

		app_view: {
			type: 'boolean',
			name: 'Application: fullscreen / active tab',
			defaultStyle: ACTIVE_STYLE,
			options: [
				{
					id: 'what',
					type: 'dropdown',
					label: 'Check',
					default: 'fullscreen',
					choices: [
						{ id: 'fullscreen', label: 'Fullscreen is on' },
						{ id: 'tab', label: 'Active tab is' },
					],
				},
				{
					id: 'tab',
					type: 'dropdown',
					label: 'Tab',
					default: 0,
					choices: APP_TABS.map((label, id) => ({ id, label })),
					isVisibleExpression: `$(options:what) == 'tab'`,
				},
			],
			callback: (fb) =>
				fb.options.what === 'tab'
					? self.getNumber('/application/view/active_tab') === toInt(fb.options.tab, 0, 0)
					: self.getBool('/application/view/fullscreen'),
		},

		fixture_visible: {
			type: 'boolean',
			name: 'Fixtures: fixture / group is on',
			description: 'Read from MadMapper every few seconds',
			defaultStyle: ACTIVE_STYLE,
			options: [o.fixture],
			callback: (fb) => self.getBool(`${fixturePath(fb.options.fixture)}/visible`),
		},

		output_state: {
			type: 'boolean',
			name: 'Outputs: output setting is on',
			defaultStyle: ACTIVE_STYLE,
			options: [
				{
					id: 'kind',
					type: 'dropdown',
					label: 'Output',
					default: 'Video-Output',
					choices: choices(self.dialect.outputKinds),
				},
				{
					id: 'index',
					type: 'number',
					label: 'Number',
					default: 1,
					min: 1,
					max: 64,
					asInteger: true,
				},
				{
					id: 'videoProp',
					type: 'dropdown',
					label: 'Parameter',
					default: 'enabled',
					choices: choices(VIDEO_OUTPUT_PROPS),
					isVisibleExpression: `$(options:kind) == 'Video-Output'`,
				},
				{
					id: 'laserProp',
					type: 'dropdown',
					label: 'Parameter',
					default: 'enabled',
					choices: choices(LASER_OUTPUT_PROPS),
					isVisibleExpression: hasLaser ? `$(options:kind) == 'Laser-Output'` : 'false',
				},
			],
			callback: (fb) => {
				const kind = self.dialect.outputKinds.some((k) => k.id === fb.options.kind)
					? toText(fb.options.kind)
					: 'Video-Output'
				const prop =
					kind === 'Video-Output' ? fb.options.videoProp : kind === 'Laser-Output' ? fb.options.laserProp : 'enabled'
				return self.getBool(`${outputPath(kind, fb.options.index)}/${toText(prop) || 'enabled'}`)
			},
		},

		bank_selected: {
			type: 'boolean',
			name: 'Cues: bank is active',
			defaultStyle: ACTIVE_STYLE,
			options: [{ ...o.bank, choices: nameChoices([...new Set([...s.banks, ...s.conductorBanks])]) }],
			callback: (fb) => {
				const bank = bankName(fb.options.bank, [...s.banks, ...s.conductorBanks])
				return oscKey(toText(self.getValue(self.dialect.activeBankPath))) === oscKey(bank)
			},
		},

		cue_playing: {
			type: 'boolean',
			name: 'Cues: cue is playing',
			description: PLAYING_NOTE,
			defaultStyle: ACTIVE_STYLE,
			options: [o.bank, ...o.cue],
			callback: (fb) => self.cueIsPlaying(cueTarget(fb.options, false, s.banks)),
		},

		scene_playing: {
			type: 'boolean',
			name: 'Cues: scene is playing',
			description: PLAYING_NOTE,
			defaultStyle: ACTIVE_STYLE,
			options: [o.bank, ...o.scene],
			callback: (fb) => self.cueIsPlaying(cueTarget(fb.options, true, s.banks)),
		},

		column_playing: {
			type: 'boolean',
			name: `Cues: a cue of the ${self.dialect.columnWord.toLowerCase()} is playing`,
			description: PLAYING_NOTE,
			defaultStyle: ACTIVE_STYLE,
			options: [
				o.bank,
				{
					id: 'column',
					type: 'number',
					label: self.dialect.columnWord,
					default: 1,
					min: 1,
					max: 256,
					asInteger: true,
				},
			],
			callback: (fb) => self.columnIsPlaying(bankName(fb.options.bank, s.banks), toInt(fb.options.column, 1, 1)),
		},

		param_compare: {
			type: 'boolean',
			name: 'Any parameter: compare value',
			defaultStyle: ACTIVE_STYLE,
			options: [
				o.param,
				{
					id: 'operator',
					type: 'dropdown',
					label: 'Condition',
					default: 'on',
					choices: [
						{ id: 'on', label: 'Is on / true' },
						{ id: 'eq', label: '=' },
						{ id: 'ne', label: '≠' },
						{ id: 'gt', label: '>' },
						{ id: 'gte', label: '≥' },
						{ id: 'lt', label: '<' },
						{ id: 'lte', label: '≤' },
					],
				},
				{
					id: 'value',
					type: 'textinput',
					label: 'Value',
					default: '0',
					useVariables: true,
					isVisibleExpression: `$(options:operator) != 'on'`,
				},
			],
			callback: (fb) => {
				const path = cleanPath(fb.options.path)
				if (fb.options.operator === 'on') return self.getBool(path)
				return compareValues(self.getValue(path), toText(fb.options.operator), toText(fb.options.value))
			},
		},

		param_value: {
			type: 'value',
			name: 'Any parameter: value',
			description: 'Returns the current value of a parameter, to store in a local variable',
			options: [o.param],
			callback: (fb) => self.getValue(cleanPath(fb.options.path)) ?? null,
		},

		osc_query_connected: {
			type: 'boolean',
			name: 'MadMapper reachable (OSC Query)',
			defaultStyle: ACTIVE_STYLE,
			options: [],
			callback: () => self.oscQueryConnected,
		},
	}
}

export function compareValues(actual: JsonValue | undefined, operator: string, expected: string): boolean {
	if (actual === undefined || actual === null) return false
	const raw = Array.isArray(actual) ? actual[0] : actual
	const a = typeof raw === 'boolean' ? (raw ? 1 : 0) : Number(raw)
	const b = Number(expected)
	const numeric = expected.trim() !== '' && Number.isFinite(a) && Number.isFinite(b)
	if (!numeric) {
		const s = toText(raw)
		if (operator === 'eq') return s === expected
		if (operator === 'ne') return s !== expected
		return false
	}
	switch (operator) {
		case 'eq':
			return Math.abs(a - b) < 1e-6
		case 'ne':
			return Math.abs(a - b) >= 1e-6
		case 'gt':
			return a > b
		case 'gte':
			return a >= b - 1e-6
		case 'lt':
			return a < b
		case 'lte':
			return a <= b + 1e-6
		default:
			return false
	}
}
