/**
 * MadMapper OSC address spaces, one dialect per version.
 * Checked against real OSC Query trees of MadMapper 5.7.1, 6.1.8 and 6.2.2. The official list
 * (https://docs.madmapper.com/madmapper/6/11.-live-performance-and-control/osc-commands-and-channels-list)
 * still describes 6.1.
 *
 *                 5                                6.1                                6.2
 *   media         /medias/<media>/…                /media/<media>/…                   = 6.1
 *   banks         /cues/<bank>/…                   /timelines/<bank>/…                /show/<bank>/…
 *   cue           cues/by_cell/col_C/row_R         by_cell/col_C/cue_row_R/play       by_cell/task_C/cues_R/play
 *   scene         scenes/by_cell/col_C             by_cell/col_C/scene_row_1/play     by_cell/task_C/scenes_1/play
 *   column        columns/start_…                  columns/start_…                    tasks/start_…, tasks/go
 *   conductor     —                                <bank>/conductor                   a bank of its own: <bank>/conductor
 *   grid state    —                                <bank>/setup (JSON)                = 6.1
 *
 * The rest (/master, /surfaces, /laser_surfaces, /fixtures, /modules, /outputs, /application) is the same everywhere,
 * apart from the few parameters listed below.
 *
 * The 6.2 cue layout and banks by name were first worked out by askz:
 * https://github.com/jb-guedon/companion-module-garagecube-madmapper6/pull/2
 */
import type { Dialect, MadMapperVersion } from './common/dialect.js'
import { columnSegment, oscKey, toInt, type Choice, type CueTarget } from './common/util.js'

const MEDIA_TYPES_5: Choice[] = [
	{ id: 'movie', label: 'Movie' },
	{ id: 'image', label: 'Image' },
	{ id: 'image_folder', label: 'Image folder' },
	{ id: 'material', label: 'Material' },
	{ id: 'generator', label: 'Generator' },
	{ id: 'isf', label: 'ISF shader' },
	{ id: 'live_input', label: 'Live input' },
	{ id: 'syphon', label: 'Syphon / Spout' },
	{ id: 'quartz', label: 'Quartz' },
	{ id: 'laser_generator', label: 'Laser generator' },
	{ id: 'laser_material', label: 'Laser material' },
]
const MEDIA_TYPES_6_1: Choice[] = [...MEDIA_TYPES_5, { id: 'montage', label: 'Montage' }]

const MASTER_COLORS_6: Choice[] = [
	{ id: 'video_color', label: 'Video colour' },
	{ id: 'laser_color', label: 'Laser colour' },
	{ id: 'output_video_cursor_color', label: 'Video cursor colour' },
	{ id: 'output_laser_cursor_color', label: 'Laser cursor colour' },
]

const cues5 = (bank: string): string => `/cues/${oscKey(bank)}`

export const DIALECT_5: Dialect = {
	version: '5',
	product: 'MadMapper 5',
	statusText: 'MAD\\nMAPPER 5',
	mediaRoot: '/medias',
	appMediaRoot: '/application/medias',
	cueRoot: '/cues',
	activeBankPath: '/cues/active_bank',
	bankPath: cues5,
	columnsPath: (bank) => `${cues5(bank)}/columns`,
	columnWord: 'Column',
	mediaTypes: MEDIA_TYPES_5,
	masterColors: [...MASTER_COLORS_6, { id: 'dmx_color', label: 'DMX colour' }],
	snapshotKinds: [
		{ id: 'Video-Output', label: 'Video output (snapshot)' },
		{ id: 'Laser-Output', label: 'Laser output (ILDA frame)' },
	],
	outputKinds: [
		{ id: 'Video-Output', label: 'Video output' },
		{ id: 'Laser-Output', label: 'Laser output' },
	],
	maxCueRow: 99,
	sceneInCurrentColumn: false,
	cuePath: (t) => {
		const base = `${cues5(t.bank)}/${t.scene ? 'scenes' : 'cues'}`
		if (t.method === 'name') return `${base}/by_name/${oscKey(t.name)}`
		return t.scene
			? `${base}/by_cell/col_${toInt(t.column, 1, 1)}`
			: `${base}/by_cell/${columnSegment(t.column)}/row_${toInt(t.row, 1, 1)}`
	},
	navigation: [
		{ id: 'cues/start_next', label: 'Start next cue' },
		{ id: 'cues/start_previous', label: 'Start previous cue' },
		{ id: 'cues/start_selected', label: 'Start selected cue' },
		{ id: 'cues/select_next', label: 'Select next cue' },
		{ id: 'cues/select_previous', label: 'Select previous cue' },
		{ id: 'columns/start_selected', label: 'Start selected column' },
		{ id: 'columns/select_next', label: 'Select next column' },
		{ id: 'columns/select_previous', label: 'Select previous column' },
	],
	navigationPath: (bank, command) => `${cues5(bank)}/${command}`,
	conductors: 'none',
	publishesGrid: false,
	hasAutoPlay: true,
	hasTasks: false,
}

/** Names of the cue grid in the 6.x address spaces */
interface GridNames {
	root: string
	/** Prefix of a column segment: col_N or task_N */
	column: string
	cueRow(row: number): string
	sceneRow: string
	/** Below a bank */
	columns: string
	/** Navigation command id (the 6.1 name) -> address segment */
	navigation: Record<string, string>
}

/** The cue addresses of a 6.x dialect, all derived from the grid names */
function gridAddresses(
	g: GridNames,
): Pick<Dialect, 'cueRoot' | 'activeBankPath' | 'bankPath' | 'columnsPath' | 'navigationPath' | 'cuePath'> &
	Required<Pick<Dialect, 'cellPath'>> {
	const bankPath = (bank: string): string => `${g.root}/${oscKey(bank)}`
	const cellPath = (bank: string, column: unknown, scene: boolean, row: unknown): string =>
		`${bankPath(bank)}/by_cell/${columnSegment(column, g.column)}/${scene ? g.sceneRow : g.cueRow(toInt(row, 1, 1, 32))}`
	return {
		cueRoot: g.root,
		activeBankPath: `${g.root}/active_bank`,
		bankPath,
		columnsPath: (bank) => `${bankPath(bank)}/${g.columns}`,
		navigationPath: (bank, command) => `${bankPath(bank)}/by_cell/${g.navigation[command] ?? command}`,
		cellPath,
		cuePath: (t: CueTarget) =>
			t.method === 'name'
				? `${bankPath(t.bank)}/by_name/${oscKey(t.name)}/play`
				: `${cellPath(t.bank, t.column, t.scene, t.row)}/play`,
	}
}

export const DIALECT_6_1: Dialect = {
	version: '6.1',
	product: 'MadMapper 6.1',
	statusText: 'MAD\\nMAPPER 6.1',
	mediaRoot: '/media',
	appMediaRoot: '/application/media',
	...gridAddresses({
		root: '/timelines',
		column: 'col',
		cueRow: (row) => `cue_row_${row}`,
		sceneRow: 'scene_row_1',
		columns: 'columns',
		navigation: {},
	}),
	columnWord: 'Column',
	mediaTypes: MEDIA_TYPES_6_1,
	masterColors: MASTER_COLORS_6,
	snapshotKinds: [
		{ id: 'Video-Output', label: 'Video output (snapshot)' },
		{ id: 'Video-Buffer', label: 'Video buffer (snapshot)' },
		{ id: 'Laser-Output', label: 'Laser output (ILDA frame)' },
		{ id: 'Laser-Buffer', label: 'Laser buffer (ILDA frame)' },
	],
	outputKinds: [
		{ id: 'Video-Output', label: 'Video output' },
		{ id: 'Laser-Output', label: 'Laser output' },
		{ id: 'Video-Buffer', label: 'Video buffer (enabled)' },
		{ id: 'Laser-Buffer', label: 'Laser buffer (enabled)' },
		{ id: 'DMX-Output', label: 'DMX output (enabled)' },
	],
	maxCueRow: 32,
	sceneInCurrentColumn: true,
	navigation: [
		{ id: 'start_cell_on_next_row', label: 'Start next row' },
		{ id: 'start_cell_on_previous_row', label: 'Start previous row' },
		{ id: 'start_cell_on_next_column', label: 'Start next column' },
		{ id: 'start_cell_on_previous_column', label: 'Start previous column' },
	],
	conductors: 'in-bank',
	publishesGrid: true,
	hasAutoPlay: false,
	hasTasks: false,
}

export const DIALECT_6_2: Dialect = {
	...DIALECT_6_1,
	version: '6.2',
	product: 'MadMapper 6.2',
	statusText: 'MAD\\nMAPPER 6.2',
	...gridAddresses({
		root: '/show',
		column: 'task',
		cueRow: (row) => `cues_${row}`,
		sceneRow: 'scenes_1',
		columns: 'tasks',
		navigation: {
			start_cell_on_next_row: 'start_cell_on_next_line',
			start_cell_on_previous_row: 'start_cell_on_previous_line',
			start_cell_on_next_column: 'start_cell_on_next_task',
			start_cell_on_previous_column: 'start_cell_on_previous_task',
		},
	}),
	columnWord: 'Task',
	mediaTypes: [
		...MEDIA_TYPES_6_1,
		{ id: 'notch', label: 'Notch block' },
		{ id: 'touchdesigner', label: 'TouchDesigner' },
	],
	navigation: [
		{ id: 'start_cell_on_next_row', label: 'Start next line' },
		{ id: 'start_cell_on_previous_row', label: 'Start previous line' },
		{ id: 'start_cell_on_next_column', label: 'Start next task' },
		{ id: 'start_cell_on_previous_column', label: 'Start previous task' },
	],
	conductors: 'own-bank',
	hasTasks: true,
}

export const DIALECTS: Record<MadMapperVersion, Dialect> = {
	'5': DIALECT_5,
	'6.1': DIALECT_6_1,
	'6.2': DIALECT_6_2,
}
