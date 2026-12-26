import type { CompanionActionDefinitions } from '@companion-module/base'
import { choices, clampTo, computeValue, commonOptions, nameChoices, sendColor, sendParam } from './actions.js'
import type { MadMapperVersion } from './dialect.js'
import type { MadMapperHost } from './host.js'
import { addressName, laserSurfacePath, outputPath, surfacePath, toFloat, toInt, toText, type Choice } from './util.js'

type OnOffToggle = 'on' | 'off' | 'toggle'
type SetIncDec = 'set' | 'inc' | 'dec'

/** Actions added after the first audit of the full OSC Query trees; every version has them */
export type ExtraActionsSchema = {
	// outputs
	output_laser: { options: { index: number; prop: string; state: OnOffToggle } }
	output_laser_param: { options: { index: number; param: string; mode: SetIncDec; value: number } }
	// surfaces
	surface_transform: { options: { surface: string; param: string; mode: SetIncDec; value: number } }
	surface_flip: { options: { surface: string; flip: string } }
	surface_fx_name: { options: { surface: string; fx: string } }
	// laser surfaces
	laser_surface_switch: { options: { name: string; prop: string; state: OnOffToggle } }
	laser_surface_value: { options: { name: string; param: string; mode: SetIncDec; value: number } }
	laser_surface_option: { options: { name: string; param: string; value: string } }
	laser_surface_color: { options: { name: string; color: number } }
	laser_surface_select: { options: { name: string } }
	// master
	master_cursor: { options: { param: string; mode: SetIncDec; value: number } }
	bpm_range: { options: { param: string; value: number } }
	// application
	app_view: { options: { param: string; value: number } }
	// modules & fixtures
	module_bpm_link: { options: { name: string; state: OnOffToggle } }
	fixture_response: { options: { fixture: string; value: number } }
	// media
	media_movie_param: { options: { name: string; param: string; mode: SetIncDec; value: number } }
	media_file: { options: { name: string; command: string; file: string } }
}

const LASER_OUTPUT_PARAMS: Choice[] = [
	{ id: 'Color_Levels/Red', label: 'Colour level: red' },
	{ id: 'Color_Levels/Green', label: 'Colour level: green' },
	{ id: 'Color_Levels/Blue', label: 'Colour level: blue' },
	{ id: 'Min_Voltage/Red', label: 'Min voltage: red' },
	{ id: 'Min_Voltage/Green', label: 'Min voltage: green' },
	{ id: 'Min_Voltage/Blue', label: 'Min voltage: blue' },
	{ id: 'Device/Delay', label: 'Device delay' },
	{ id: 'ILDA/Blank_Delay', label: 'ILDA blank delay' },
	{ id: 'ILDA/Desired_FPS', label: 'ILDA desired FPS' },
	{ id: 'ILDA/Scan_Area', label: 'ILDA scan area' },
]

/** Position and input of a surface */
const SURFACE_PARAMS: Choice[] = [
	{ id: 'input/x', label: 'Input X' },
	{ id: 'input/y', label: 'Input Y' },
	{ id: 'input/rot', label: 'Input rotation' },
	{ id: 'input/scale', label: 'Input scale' },
	{ id: 'output/x', label: 'Output X' },
	{ id: 'output/y', label: 'Output Y' },
	{ id: 'output/rot', label: 'Output rotation' },
]

/** Size of a surface: the address depends on the version */
const surfaceSizeParams = (version: MadMapperVersion): Choice[] =>
	version === '5'
		? [{ id: 'output/scale', label: 'Output scale' }]
		: [
				{ id: 'output/width', label: 'Output width' },
				{ id: 'output/height', label: 'Output height' },
			]

const laserOutputVersionParams = (version: MadMapperVersion): Choice[] =>
	version === '5'
		? [
				{ id: 'Time_Shift/Red', label: 'Time shift: red' },
				{ id: 'Time_Shift/Green', label: 'Time shift: green' },
				{ id: 'Time_Shift/Blue', label: 'Time shift: blue' },
			]
		: [
				{ id: 'Color_Delay/Red', label: 'Colour delay: red' },
				{ id: 'Color_Delay/Green', label: 'Colour delay: green' },
				{ id: 'Color_Delay/Blue', label: 'Colour delay: blue' },
				{ id: 'Distortion/Level_X', label: 'Distortion level X' },
				{ id: 'Distortion/Level_Y', label: 'Distortion level Y' },
			]

const FLIPS: Choice[] = ['No', 'X', 'Y', 'XY'].map((f) => ({ id: f, label: f }))

/** Effects of a plain surface, offered until the project is read. Lines and lasers have others. */
const FX_NAMES: Choice[] = [
	'Channels Shuffle',
	'Chroma Key',
	'Color Controls',
	'Cosine Palette',
	'Curve Luma',
	'Curve RGBA',
	'Deform UVs',
	'Directional Blur',
	'Dither',
	'Emboss',
	'Extend',
	'HeatMap',
	'Linify',
	'Luma Key',
	'Pixelate',
	'Shatter',
	'Transform Matrix',
	'Transform Particles',
	'Vertex Noise',
	'VHS',
	'Video Split',
	'Voronoize',
].map((f) => ({ id: f, label: f }))

const LASER_SURFACE_SWITCHES: Choice[] = [
	{ id: 'visible', label: 'Visible' },
	{ id: 'FX/Active', label: 'FX on' },
	{ id: 'Laser_Render/Optimize_Angles', label: 'Optimize angles' },
	{ id: 'FX/Color_Controls/Invert', label: 'FX Color Controls: invert' },
]

const LASER_SURFACE_PARAMS: Choice[] = [
	{ id: 'opacity', label: 'Opacity (0 – 1)' },
	{ id: 'input/x', label: 'Input X' },
	{ id: 'input/y', label: 'Input Y' },
	{ id: 'input/rot', label: 'Input rotation' },
	{ id: 'input/scale', label: 'Input scale' },
	{ id: 'output/x', label: 'Output X' },
	{ id: 'output/y', label: 'Output Y' },
	{ id: 'output/rot', label: 'Output rotation' },
	{ id: 'Laser_Render/Angle_Delay', label: 'Render: angle delay' },
	{ id: 'Laser_Render/Angle_Min', label: 'Render: angle min' },
	{ id: 'Laser_Render/End_Repeat', label: 'Render: end repeat' },
	{ id: 'Laser_Render/In_Fade', label: 'Render: in fade' },
	{ id: 'Laser_Render/Max_Speed', label: 'Render: max speed' },
	{ id: 'Laser_Render/Out_Fade', label: 'Render: out fade' },
	{ id: 'Laser_Render/Soft_Close', label: 'Render: soft close' },
	{ id: 'Path_Filtering/Max_Length', label: 'Path filtering: max length' },
	{ id: 'Path_Filtering/Min_Length', label: 'Path filtering: min length' },
	{ id: 'Path_Limits/Count', label: 'Path limits: count' },
]

const LASER_SURFACE_OPTIONS: Choice[] = [
	{ id: 'Laser_Render/Beam_Mode', label: 'Render: beam mode (Auto, Fixed)' },
	{ id: 'Laser_Render/Scan_Mode', label: 'Render: scan mode (Auto, Fixed Scan Speed)' },
	{ id: 'Path_Limits/Mode', label: 'Path limits: mode (Keep Longest, Keep Shortest)' },
	{ id: 'input/flip', label: 'Input flip (No, X, Y, XY)' },
	{ id: 'FX/Name', label: 'FX name' },
]

const OPTION_VALUES: Choice[] = [
	'Auto',
	'Fixed',
	'Fixed Scan Speed',
	'Keep Longest',
	'Keep Shortest',
	'No',
	'X',
	'Y',
	'XY',
].map((v) => ({ id: v, label: v }))

const CURSOR_PARAMS: Choice[] = [
	{ id: 'output_video_cursor_size', label: 'Video cursor size' },
	{ id: 'output_laser_cursor_level', label: 'Laser cursor level' },
	{ id: 'output_laser_cursor_size', label: 'Laser cursor size' },
]

const MOVIE_PARAMS: Choice[] = [
	{ id: 'position_sec', label: 'Position (seconds)' },
	{ id: 'position_frame', label: 'Position (frames)' },
	{ id: 'loop_start', label: 'Loop start (0 – 1 of the movie)' },
	{ id: 'loop_end', label: 'Loop end (0 – 1 of the movie)' },
	{ id: 'loop_start_sec', label: 'Loop start (seconds)' },
	{ id: 'loop_end_sec', label: 'Loop end (seconds)' },
	{ id: 'loop_start_frame', label: 'Loop start (frames)' },
	{ id: 'loop_end_frame', label: 'Loop end (frames)' },
	{ id: 'absolute_play_speed', label: 'Absolute play speed' },
]

const FILE_COMMANDS: Choice[] = [
	{ id: 'reload_file', label: 'Reload the file' },
	{ id: 'restart_if_finished', label: 'Restart if finished' },
	{ id: 'replace_file', label: 'Replace the file by…' },
]

const APP_VIEW_PARAMS: Choice[] = [
	{ id: 'mode', label: 'View mode (0 – 3)' },
	{ id: 'orientation', label: 'Orientation (0 – 1)' },
	{ id: 'active_tab', label: 'Active tab (0 – 6)' },
]

const BPM_RANGES: Choice[] = [
	{ id: 'x', label: 'Lowest tempo' },
	{ id: 'y', label: 'Highest tempo' },
]

export function extraActions(self: MadMapperHost): CompanionActionDefinitions<ExtraActionsSchema> {
	const o = commonOptions(self)
	const media = self.dialect.mediaRoot
	const effects = self.structure.effects.length ? nameChoices(self.structure.effects) : choices(FX_NAMES)
	const valueOption = (label: string, def = 0, step = 0.01) =>
		({ id: 'value', type: 'number', label, default: def, min: -100000, max: 100000, step }) as const
	const indexOption = (label: string) =>
		({ id: 'index', type: 'number', label, default: 1, min: 1, max: 64, asInteger: true }) as const
	/** set / inc / dec of a numeric parameter, clamped to the range MadMapper declares */
	const setNumber = (path: string, mode: unknown, value: unknown): void => {
		if (!path) return
		sendParam(self, path, mode, toFloat(value))
	}

	return {
		// -------------------------------------------------------------------------
		// Outputs

		output_laser: {
			name: 'Outputs: laser output settings',
			options: [
				indexOption('Laser output'),
				{
					id: 'prop',
					type: 'dropdown',
					label: 'Parameter',
					default: 'enabled',
					choices: [
						{ id: 'enabled', label: 'Enabled' },
						{ id: 'show_test_pattern', label: 'Test pattern' },
						{ id: 'publish_loopback', label: 'Publish loopback' },
						{ id: 'Record_ILDA_Movie', label: 'Record ILDA movie' },
					],
				},
				o.state,
			],
			callback: (action) => {
				const prop = toText(action.options.prop) || 'enabled'
				self.sendSwitch(`${outputPath('Laser-Output', action.options.index)}/${prop}`, action.options.state)
			},
		},

		output_laser_param: {
			name: 'Outputs: laser output levels / timing',
			description: 'Colour levels, minimum voltage, delays and ILDA settings of a laser output',
			options: [
				indexOption('Laser output'),
				{
					id: 'param',
					type: 'dropdown',
					label: 'Parameter',
					default: 'Color_Levels/Red',
					choices: choices([...LASER_OUTPUT_PARAMS, ...laserOutputVersionParams(self.dialect.version)]),
				},
				o.mode,
				valueOption('Value'),
			],
			callback: (action) => {
				const param = toText(action.options.param) || 'Color_Levels/Red'
				setNumber(
					`${outputPath('Laser-Output', action.options.index)}/${param}`,
					action.options.mode,
					action.options.value,
				)
			},
		},

		// -------------------------------------------------------------------------
		// Surfaces

		surface_transform: {
			name: 'Surfaces: position / size / rotation',
			description: 'Input (what the surface shows) and output (where it is drawn) of a surface',
			options: [
				o.surface,
				{
					id: 'param',
					type: 'dropdown',
					label: 'Parameter',
					default: 'output/x',
					choices: choices([...SURFACE_PARAMS, ...surfaceSizeParams(self.dialect.version)]),
				},
				o.mode,
				valueOption('Value'),
			],
			callback: (action) => {
				const name = addressName(action.options.surface)
				if (name)
					setNumber(
						`${surfacePath(name)}/${toText(action.options.param) || 'output/x'}`,
						action.options.mode,
						action.options.value,
					)
			},
		},

		surface_flip: {
			name: 'Surfaces: input flip',
			options: [o.surface, { id: 'flip', type: 'dropdown', label: 'Flip', default: 'No', choices: choices(FLIPS) }],
			callback: (action) => {
				const name = addressName(action.options.surface)
				const flip = FLIPS.find((f) => f.id === action.options.flip)?.id ?? 'No'
				if (name) self.sendString(`${surfacePath(name)}/input/flip`, flip)
			},
		},

		surface_fx_name: {
			name: 'Surfaces: choose the FX',
			description:
				'Picks the effect of the surface (turn it on with "Surfaces: FX on / off"). MadMapper ignores an effect this kind of surface does not have: lines have their own',
			options: [
				o.surface,
				{
					id: 'fx',
					type: 'dropdown',
					label: 'Effect',
					default: 'Color Controls',
					choices: effects,
					allowCustom: true,
				},
			],
			callback: (action) => {
				const name = addressName(action.options.surface)
				const fx = toText(action.options.fx).trim()
				if (name && fx) self.sendString(`${surfacePath(name)}/FX/Name`, fx)
			},
		},

		// -------------------------------------------------------------------------
		// Laser surfaces

		laser_surface_switch: {
			name: 'Laser surfaces: visible / FX on / off',
			options: [
				o.laserSurface,
				{
					id: 'prop',
					type: 'dropdown',
					label: 'Parameter',
					default: 'visible',
					choices: choices(LASER_SURFACE_SWITCHES),
				},
				o.state,
			],
			callback: (action) => {
				const name = addressName(action.options.name)
				const prop = toText(action.options.prop) || 'visible'
				if (name) self.sendSwitch(`${laserSurfacePath(name)}/${prop}`, action.options.state)
			},
		},

		laser_surface_value: {
			name: 'Laser surfaces: opacity / position / render settings',
			options: [
				o.laserSurface,
				{
					id: 'param',
					type: 'dropdown',
					label: 'Parameter',
					default: 'opacity',
					choices: choices([...LASER_SURFACE_PARAMS, ...surfaceSizeParams(self.dialect.version)]),
				},
				o.mode,
				valueOption('Value'),
			],
			callback: (action) => {
				const name = addressName(action.options.name)
				if (name)
					setNumber(
						`${laserSurfacePath(name)}/${toText(action.options.param) || 'opacity'}`,
						action.options.mode,
						action.options.value,
					)
			},
		},

		laser_surface_option: {
			name: 'Laser surfaces: choose a mode',
			description: 'Beam mode, scan mode, path limits mode, input flip or FX name',
			options: [
				o.laserSurface,
				{
					id: 'param',
					type: 'dropdown',
					label: 'Parameter',
					default: 'Laser_Render/Beam_Mode',
					choices: choices(LASER_SURFACE_OPTIONS),
				},
				{
					id: 'value',
					type: 'dropdown',
					label: 'Value',
					default: 'Auto',
					choices: [...choices(OPTION_VALUES), ...effects],
					allowCustom: true,
				},
			],
			callback: (action) => {
				const name = addressName(action.options.name)
				const param = LASER_SURFACE_OPTIONS.find((p) => p.id === action.options.param)?.id
				const value = toText(action.options.value).trim()
				if (name && param && value) self.sendString(`${laserSurfacePath(name)}/${param}`, value)
			},
		},

		laser_surface_color: {
			name: 'Laser surfaces: colour',
			options: [o.laserSurface, o.color],
			callback: (action) => {
				const name = addressName(action.options.name)
				if (name) sendColor(self, `${laserSurfacePath(name)}/color`, action.options.color)
			},
		},

		laser_surface_select: {
			name: 'Laser surfaces: select',
			options: [o.laserSurface],
			callback: (action) => {
				const name = addressName(action.options.name)
				if (name) self.sendTrigger(`${laserSurfacePath(name)}/select`)
			},
		},

		// -------------------------------------------------------------------------
		// Master

		master_cursor: {
			name: 'Master: output cursor size / level',
			options: [
				{
					id: 'param',
					type: 'dropdown',
					label: 'Parameter',
					default: 'output_video_cursor_size',
					choices: choices(CURSOR_PARAMS),
				},
				o.mode,
				o.percent,
			],
			callback: (action) => {
				const param = CURSOR_PARAMS.find((p) => p.id === action.options.param)?.id ?? 'output_video_cursor_size'
				const path = `/master/${param}`
				const next = computeValue(self, path, action.options.mode, toFloat(action.options.value) / 100, 1)
				self.sendFloat(path, clampTo(self, path, next, [0, 1]))
			},
		},

		bpm_range: {
			name: 'BPM: tempo range',
			description: 'Lowest or highest tempo that tap tempo and the BPM slider can reach (40 – 200)',
			options: [
				{ id: 'param', type: 'dropdown', label: 'Bound', default: 'x', choices: choices(BPM_RANGES) },
				{ id: 'value', type: 'number', label: 'BPM', default: 80, min: 40, max: 200, step: 1 },
			],
			callback: (action) => {
				const bound = action.options.param === 'y' ? 'y' : 'x'
				const path = `/master/Global_BPM/Range/${bound}`
				self.sendFloat(path, clampTo(self, path, toFloat(action.options.value, 80), [40, 200]))
			},
		},

		// -------------------------------------------------------------------------
		// Application

		app_view: {
			name: 'Application: view mode / orientation / tab',
			options: [
				{
					id: 'param',
					type: 'dropdown',
					label: 'Parameter',
					default: 'active_tab',
					choices: choices(APP_VIEW_PARAMS),
				},
				{ id: 'value', type: 'number', label: 'Value', default: 0, min: 0, max: 6, asInteger: true },
			],
			callback: (action) => {
				const param = APP_VIEW_PARAMS.find((p) => p.id === action.options.param)?.id ?? 'active_tab'
				const path = `/application/view/${param}`
				self.sendInt(path, clampTo(self, path, toInt(action.options.value, 0, 0), [0, param === 'orientation' ? 1 : 6]))
			},
		},

		// -------------------------------------------------------------------------
		// Modules & fixtures

		module_bpm_link: {
			name: 'Modules: follow the global BPM',
			description: 'Only modules that have a "Link to global BPM" setting (oscillators…)',
			options: [o.module, o.state],
			callback: (action) => {
				const name = addressName(action.options.name)
				if (name) self.sendSwitch(`/modules/${name}/Link_To_Global_BPM`, action.options.state)
			},
		},

		fixture_response: {
			name: 'Fixtures: response curve',
			options: [
				o.fixture,
				{ id: 'value', type: 'number', label: 'Response (1 – 4)', default: 1, min: 1, max: 4, step: 0.1 },
			],
			callback: (action) => {
				const name = addressName(action.options.fixture)
				if (!name) return
				const path = `/fixtures/${name}/response`
				self.sendFloat(path, clampTo(self, path, toFloat(action.options.value, 1), [1, 4]))
			},
		},

		// -------------------------------------------------------------------------
		// Media

		media_movie_param: {
			name: 'Media: movie position / loop points (seconds, frames)',
			description: 'Position and loop points in seconds or frames. For a percentage use "Media: movie position"',
			options: [
				o.movie,
				{
					id: 'param',
					type: 'dropdown',
					label: 'Parameter',
					default: 'position_sec',
					choices: choices(MOVIE_PARAMS),
				},
				o.mode,
				valueOption('Value', 0, 0.1),
			],
			callback: (action) => {
				const name = addressName(action.options.name)
				const param = MOVIE_PARAMS.find((p) => p.id === action.options.param)?.id ?? 'position_sec'
				if (name) setNumber(`${media}/${name}/${param}`, action.options.mode, action.options.value)
			},
		},

		media_file: {
			name: 'Media: reload / replace file',
			options: [
				o.media,
				{
					id: 'command',
					type: 'dropdown',
					label: 'Command',
					default: 'reload_file',
					choices: choices(FILE_COMMANDS),
				},
				{
					id: 'file',
					type: 'textinput',
					label: 'File',
					default: '~/clip.mov',
					useVariables: true,
					isVisibleExpression: `$(options:command) == 'replace_file'`,
				},
			],
			callback: (action) => {
				const name = addressName(action.options.name)
				if (!name) return
				const command = FILE_COMMANDS.find((c) => c.id === action.options.command)?.id ?? 'reload_file'
				if (command === 'replace_file') {
					const file = toText(action.options.file).trim()
					if (file) self.sendString(`${media}/${name}/replace_file`, file)
				} else self.sendTrigger(`${media}/${name}/${command}`)
			},
		},
	}
}
