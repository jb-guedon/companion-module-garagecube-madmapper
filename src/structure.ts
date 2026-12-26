import type { Dialect } from './common/dialect.js'
import {
	EMPTY_COMMON,
	childNames,
	collectEffects,
	collectParams,
	extractCommon,
	findNode,
	type CommonStructure,
	type CueInfo,
	type OscQueryNode,
} from './common/oscquery.js'
import { byName } from './common/util.js'
import type { CueState } from './cues.js'

/** What the module learns about the open project, whatever the version */
export type ProjectStructure = CommonStructure

export const EMPTY_STRUCTURE: ProjectStructure = EMPTY_COMMON

const toColor = (rgba: unknown): number => {
	if (!Array.isArray(rgba) || rgba.length < 3) return 0
	const c = (v: unknown): number => Math.max(0, Math.min(255, Math.round(Number(v) * 255) || 0))
	return (c(rgba[0]) << 16) | (c(rgba[1]) << 8) | c(rgba[2])
}

/** Parse the JSON string MadMapper 6 publishes in <bank>/setup */
export function parseSetup(value: unknown): CueState[] {
	const raw = Array.isArray(value) ? value[0] : value
	if (typeof raw !== 'string' || !raw.trim()) return []
	let list: unknown
	try {
		list = JSON.parse(raw)
	} catch {
		return []
	}
	if (!Array.isArray(list)) return []
	return list
		.filter((e): e is Record<string, unknown> => !!e && typeof e === 'object')
		.map((e) => ({
			name: typeof e.name === 'string' ? e.name : '',
			column: Number(e.column) || 0,
			row: Number(e.cue_row) || 0,
			color: toColor(e.color),
			isPlaying: e.is_playing === true || e.is_playing === 1,
			isLastStarted: e.is_last_started === true || e.is_last_started === 1,
		}))
		.filter((e) => e.name && e.column > 0)
}

/** "Any parameter" skips the 6.x cue grid (thousands of cells, played with the cue actions) and the setup strings */
const skipParam = (path: string): boolean =>
	/^\/(timelines|show)\/[^/]+\/(by_cell|by_name|setup|tasks\/by_name)(\/|$)/.test(path)

/** Up to this many fixtures, their state is read at every poll; a larger patch would weigh too much, and is read with the lists */
const MAX_LIVE_FIXTURES = 32

/**
 * Small branches holding live state, read at every poll.
 * The full tree of MadMapper 6 is several MB (the cue grid alone is ~1 MB per bank): it is never read whole.
 */
export function livePaths(dialect: Dialect, structure: ProjectStructure): string[] {
	return [
		'/master',
		'/outputs',
		'/surfaces',
		'/modules',
		'/application/view',
		'/laser_surfaces',
		...(structure.fixtures.length > 0 && structure.fixtures.length <= MAX_LIVE_FIXTURES ? ['/fixtures'] : []),
		`${dialect.mediaRoot}/select_by_name`,
		dialect.activeBankPath,
		...(dialect.hasAutoPlay ? ['/application/preview'] : []),
		...structure.banks.flatMap((bank) => [
			...(dialect.publishesGrid ? [`${dialect.bankPath(bank)}/setup`] : []),
			...(dialect.hasAutoPlay ? [`${dialect.bankPath(bank)}/auto_play`] : []),
		]),
		...structure.conductorBanks.map((bank) => `${dialect.bankPath(bank)}/conductor`),
	]
}

/**
 * Larger branches read from time to time to refresh the lists, presets and parameters.
 * Which banks have a cue grid or a conductor is not known yet: the branches a bank has not got answer 404.
 */
export function structurePaths(dialect: Dialect, allBanks: string[]): string[] {
	const paths = [dialect.mediaRoot, '/fixtures', '/application']
	if (!dialect.publishesGrid) return [...paths, dialect.cueRoot]
	for (const bank of allBanks) {
		const base = dialect.bankPath(bank)
		paths.push(`${base}/setup`, `${base}/by_name`, `${base}/conductor`)
		if (dialect.hasTasks) paths.push(`${base}/tasks/by_name`)
	}
	return paths
}

/** Cues, scenes and size of the grid of MadMapper 5, which lists names but neither positions nor colours */
function gridFromNames(root: OscQueryNode, dialect: Dialect, banks: string[]): Grid {
	const grid: Grid = { cues: {}, scenes: {}, columns: 0, rows: 0 }
	for (const bank of banks) {
		const base = dialect.bankPath(bank)
		const named = (path: string): CueInfo[] =>
			childNames(root, path)
				.sort(byName)
				.map((name) => ({ name }))
		grid.cues[bank] = named(`${base}/cues/by_name`)
		grid.scenes[bank] = named(`${base}/scenes/by_name`)
		for (const col of childNames(root, `${base}/cues/by_cell`)) {
			const c = /^col_(\d+)$/.exec(col)
			if (!c) continue
			grid.columns = Math.max(grid.columns, parseInt(c[1], 10))
			for (const row of childNames(root, `${base}/cues/by_cell/${col}`)) {
				const r = /^row_(\d+)$/.exec(row)
				if (r) grid.rows = Math.max(grid.rows, parseInt(r[1], 10))
			}
		}
	}
	return grid
}

/** Cues, scenes and used size of the grid of MadMapper 6, from <bank>/setup */
function gridFromSetup(root: OscQueryNode, dialect: Dialect, banks: string[]): Grid {
	const grid: Grid = { cues: {}, scenes: {}, columns: 0, rows: 0 }
	for (const bank of banks) {
		const base = dialect.bankPath(bank)
		const cells = parseSetup(findNode(root, `${base}/setup`)?.VALUE)
			.map(({ name, column, row, color }) => ({ name, column, row, color }))
			.sort((a, b) => a.column - b.column || a.row - b.row)
		grid.cues[bank] = cells.filter((c) => c.row > 0)
		grid.scenes[bank] = cells.filter((c) => c.row === 0)
		if (cells.length === 0) {
			// some projects have an empty setup: by_name still lists the names, cues and scenes together
			const named = Object.entries(findNode(root, `${base}/by_name`)?.CONTENTS ?? {})
			grid.scenes[bank] = named
				.map(([key, node]) => ({ name: node.DESCRIPTION || key }))
				.sort((a, b) => byName(a.name, b.name))
		}
		for (const c of cells) {
			grid.columns = Math.max(grid.columns, c.column)
			grid.rows = Math.max(grid.rows, c.row)
		}
	}
	return grid
}

type Grid = Pick<CommonStructure, 'cues' | 'scenes' | 'columns' | 'rows'>

/** Extract everything the dropdowns, presets and variables need from a partial tree */
export function extractStructure(root: OscQueryNode, dialect: Dialect): ProjectStructure {
	const { allBanks, ...common } = extractCommon(root, dialect)

	// a conductor bank (6.2) is told by its content, not by its name: names are free
	const conductorBanks =
		dialect.conductors === 'none'
			? []
			: allBanks.filter((bank) => !!findNode(root, `${dialect.bankPath(bank)}/conductor`)?.CONTENTS)
	const banks = dialect.conductors === 'own-bank' ? allBanks.filter((b) => !conductorBanks.includes(b)) : allBanks

	const markers = new Set<string>()
	for (const bank of conductorBanks) {
		for (const name of childNames(root, `${dialect.bankPath(bank)}/conductor/markers`)) {
			if (name !== 'go_to_marker_by_name') markers.add(name)
		}
	}
	const tasks = new Set<string>()
	if (dialect.hasTasks) {
		for (const bank of banks) {
			const node = findNode(root, `${dialect.bankPath(bank)}/tasks/by_name`)
			for (const [key, task] of Object.entries(node?.CONTENTS ?? {})) tasks.add(task.DESCRIPTION || key)
		}
	}

	const grid = dialect.publishesGrid ? gridFromSetup(root, dialect, banks) : gridFromNames(root, dialect, banks)
	return {
		...common,
		banks,
		conductorBanks,
		...grid,
		columns: grid.columns || EMPTY_COMMON.columns,
		rows: grid.rows || EMPTY_COMMON.rows,
		params: collectParams(root, skipParam),
		effects: collectEffects(root),
		markers: [...markers].sort(byName),
		tasks: [...tasks].sort(byName),
	}
}
