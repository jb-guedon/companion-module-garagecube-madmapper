/**
 * Names, choices and helpers used by the actions, feedbacks and presets every MadMapper version has.
 */

export type Choice = { id: string; label: string }

export const MASTER_LEVELS: Choice[] = [
	{ id: 'master_level', label: 'Master level' },
	{ id: 'master_video_level', label: 'Video level' },
	{ id: 'master_audio_level', label: 'Audio level' },
	{ id: 'master_dmx_level', label: 'DMX level' },
	{ id: 'master_laser_level', label: 'Laser level' },
	{ id: 'audio_input_level', label: 'Audio input gain' },
]

export const MASTER_SWITCHES: Choice[] = [
	{ id: 'freeze_engine', label: 'Freeze engine' },
	{ id: 'freeze_video_output', label: 'Freeze video output' },
	{ id: 'freeze_dmx_output', label: 'Freeze DMX output' },
	{ id: 'freeze_laser_output', label: 'Freeze laser output' },
	{ id: 'test_pattern', label: 'Test pattern' },
	{ id: 'show_info_on_outputs', label: 'Show info on outputs' },
	{ id: 'output_video_cursor', label: 'Video cursor on outputs' },
	{ id: 'output_laser_cursor', label: 'Laser cursor on outputs' },
]

export const MEDIA_COMMANDS: Choice[] = [
	{ id: 'select', label: 'Select' },
	{ id: 'assign', label: 'Assign to selected surfaces' },
	{ id: 'assign_to_all_surfaces', label: 'Assign to all surfaces' },
	{ id: 'restart', label: 'Restart' },
]

/** Playback commands of a movie or an image sequence (the first three are sent with the value 1, the last three are triggers) */
export const PLAYBACK_COMMANDS: Choice[] = [
	{ id: 'play_forward', label: 'Play' },
	{ id: 'play_backward', label: 'Play backward' },
	{ id: 'pause', label: 'Pause' },
	{ id: 'toggle', label: 'Play / pause toggle' },
	{ id: 'restart', label: 'Restart' },
	{ id: 'previous_frame', label: 'Previous frame' },
	{ id: 'next_frame', label: 'Next frame' },
]

export const LOOPING_MODES: Choice[] = ['Loop', 'PlayOnce', 'PingPong', 'PingPongSin'].map((m) => ({ id: m, label: m }))

export const AUDIO_SWITCHES: Choice[] = [
	{ id: 'audio_enabled', label: 'Audio enabled' },
	{ id: 'audio_linked_to_opacity', label: 'Audio level linked to opacity' },
]

/** Addresses under the media root that are commands, not media names */
export const MEDIA_RESERVED = new Set(['select', 'select_by_name', 'next', 'previous', 'per_type_selection'])

/** Addresses under /modules that are commands, not module names */
export const MODULE_RESERVED = new Set(['select', 'select_by_name', 'select_next', 'select_previous'])

export const VIDEO_OUTPUT_PROPS: Choice[] = [
	{ id: 'enabled', label: 'Enabled' },
	{ id: 'show_test_pattern', label: 'Test pattern' },
	{ id: 'publish_to_ndi', label: 'Publish to NDI' },
	{ id: 'publish_to_syphon_spout', label: 'Publish to Syphon / Spout' },
	{ id: 'publish_loopback', label: 'Publish loopback' },
	{ id: 'show_desktop_window', label: 'Show desktop window' },
]

export const LASER_OUTPUT_PROPS: Choice[] = [
	{ id: 'enabled', label: 'Enabled' },
	{ id: 'show_test_pattern', label: 'Test pattern' },
	{ id: 'publish_loopback', label: 'Publish loopback' },
	{ id: 'Record_ILDA_Movie', label: 'Record ILDA movie' },
]

/** Same list in every MadMapper version (/surfaces/<surface>/blend_mode) */
export const BLEND_MODES: Choice[] = [
	'Over',
	'Add',
	'Multiply',
	'Subtract',
	'IgnoreAlpha',
	'OverPremultiplied',
	'StencilLuma',
	'SilhouetteLuma',
	'SilhouetteAlpha',
].map((m) => ({ id: m, label: m }))

export const GRID_COLUMNS = 16

/** Columns of the cue grid, plus the current one; 6.2 calls them tasks */
export function columnChoices(word: string, withCurrent = true): Choice[] {
	const list = Array.from({ length: GRID_COLUMNS }, (_, i) => ({ id: String(i + 1), label: `${word} ${i + 1}` }))
	return withCurrent ? [{ id: 'current', label: `Current ${word.toLowerCase()}` }, ...list] : list
}

export const ON_OFF_TOGGLE: Choice[] = [
	{ id: 'on', label: 'On' },
	{ id: 'off', label: 'Off' },
	{ id: 'toggle', label: 'Toggle' },
]

export const SET_INC_DEC: Choice[] = [
	{ id: 'set', label: 'Set to' },
	{ id: 'inc', label: 'Increase by' },
	{ id: 'dec', label: 'Decrease by' },
]

export const PARAM_MODES: Choice[] = [
	{ id: 'set', label: 'Set to value' },
	{ id: 'inc', label: 'Increase by' },
	{ id: 'dec', label: 'Decrease by' },
	{ id: 'on', label: 'On (max / 1)' },
	{ id: 'off', label: 'Off (min / 0)' },
	{ id: 'toggle', label: 'Toggle' },
	{ id: 'trigger', label: 'Trigger (button press)' },
]

/** Turn any option value into text (objects are JSON encoded rather than "[object Object]") */
export function toText(value: unknown): string {
	if (value === null || value === undefined) return ''
	if (typeof value === 'object') return JSON.stringify(value)
	// eslint-disable-next-line @typescript-eslint/no-base-to-string
	return String(value)
}

/** Remove leading/trailing slashes and spaces from a user supplied name */
export function cleanName(name: unknown): string {
	return toText(name)
		.trim()
		.replace(/^\/+|\/+$/g, '')
}

/** Make sure a user supplied OSC address starts with a single "/" */
export function cleanPath(path: unknown): string {
	const p = toText(path).trim()
	if (!p) return ''
	return '/' + p.replace(/^\/+/, '')
}

export function toInt(value: unknown, fallback: number, min = -Infinity, max = Infinity): number {
	const n = Math.round(Number(value))
	if (!Number.isFinite(n)) return fallback
	return Math.min(max, Math.max(min, n))
}

export function toFloat(value: unknown, fallback = 0): number {
	const n = Number(value)
	return Number.isFinite(n) ? n : fallback
}

/** Names in OSC addresses: MadMapper replaces every space with an underscore (two spaces give two) */
export const oscKey = (name: string): string => name.trim().replace(/\s/g, '_')

/**
 * Address part of a surface, fixture, media or module: picked in a list (already an address), or typed the way
 * MadMapper shows it ("Laser Quad-1", or "Group-1 / Quad-1" as in the lists)
 */
export const addressName = (name: unknown): string => oscKey(cleanName(name).replace(/ \/ /g, '/'))

export const byName = (a: string, b: string): number => a.localeCompare(b, undefined, { numeric: true })

export const masterPath = (param: string): string => `/master/${param}`
export const surfacePath = (name: unknown): string => `/surfaces/${addressName(name)}`
export const laserSurfacePath = (name: unknown): string => `/laser_surfaces/${addressName(name)}`
/** Fixtures and groups are addressed by their path below /fixtures (group/sub-group/fixture) */
export const fixturePath = (path: unknown): string => `/fixtures/${addressName(path)}`
export const modulePath = (name: unknown): string => `/modules/${addressName(name)}`
export const outputPath = (kind: unknown, index: unknown): string =>
	`/outputs/${toText(kind) || 'Video-Output'}-${toInt(index, 1, 1)}`

/** "current" or a column number, as used in by_cell addresses ("col" in MadMapper 5 and 6.1, "task" in 6.2) */
export function columnSegment(column: unknown, prefix = 'col'): string {
	const c = toText(column).trim()
	if (c === '' || c.toLowerCase() === 'current') return `${prefix}_current`
	return `${prefix}_${toInt(c, 1, 1)}`
}

export const DEFAULT_BANK = 'Bank-1'

/**
 * Bank chosen in an action or a feedback: one of the `known` names, or a typed one.
 * A bare number is "Bank-N", as in the buttons made before banks had names.
 */
export function bankName(value: unknown, known: string[] = []): string {
	const name = cleanName(value)
	if (!name) return known[0] ?? DEFAULT_BANK
	const match = known.find((k) => k === name) ?? known.find((k) => oscKey(k) === oscKey(name))
	return match ?? (/^\d+$/.test(name) ? `Bank-${parseInt(name, 10)}` : name)
}

/**
 * Bank holding the conductor. A 6.1 project opened in 6.2 has its conductors moved from "Bank-1" to "Bank-1_Conductor":
 * buttons made for "Bank-1" follow.
 */
export function conductorName(value: unknown, known: string[]): string {
	const name = bankName(value, known)
	return known.includes(name) ? name : (known.find((k) => oscKey(k) === `${oscKey(name)}_Conductor`) ?? name)
}

/** Short form of a bank name for buttons and ids: "1" for "Bank-1", else the name */
export const shortBank = (bank: string): string => /^Bank-(\d+)$/.exec(bank)?.[1] ?? bank

/** A cue or scene of the grid, as chosen in an action or a feedback */
export interface CueTarget {
	bank: string
	scene: boolean
	method: 'cell' | 'name'
	/** "current" or a column number */
	column: string
	row: number
	name: string
}

export function cueTarget(options: Record<string, unknown>, scene: boolean, banks: string[]): CueTarget {
	const column =
		toText(options.column).trim().toLowerCase() === 'current' ? 'current' : String(toInt(options.column, 1, 1))
	return {
		bank: bankName(options.bank, banks),
		scene,
		method: options.method === 'name' ? 'name' : 'cell',
		column,
		row: scene ? 0 : toInt(options.row, 1, 1),
		name: cleanName(options.name),
	}
}

/** Short text for a cue target: its name, "col 2 / row 3" or "scene col 2" */
export function cueLabel(t: CueTarget): string {
	if (t.method === 'name') return t.name
	const col = t.column === 'current' ? 'current col' : `col ${t.column}`
	return t.scene ? `scene ${col}` : `${col} / row ${t.row}`
}
