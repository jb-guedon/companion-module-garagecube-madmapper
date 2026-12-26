import type { Choice, CueTarget } from './util.js'

/** MadMapper versions whose OSC addresses differ */
export type MadMapperVersion = '5' | '6.1' | '6.2'

/**
 * What differs between the MadMapper versions.
 * src/dialects.ts holds one dialect per version; the connection setting picks one, and everything else asks it.
 */
export interface Dialect {
	version: MadMapperVersion
	/** "MadMapper 5", "MadMapper 6.1", "MadMapper 6.2" */
	product: string
	/** Text of the connection status preset */
	statusText: string
	/** "/medias" (5) or "/media" (6) */
	mediaRoot: string
	/** "/application/medias" (5) or "/application/media" (6) */
	appMediaRoot: string
	/** Root of the cue banks: "/cues" (5), "/timelines" (6.1) or "/show" (6.2) */
	cueRoot: string
	/** Address holding the active bank name, with the bank list in its RANGE VALS */
	activeBankPath: string
	/** Root of a bank, by name: "/cues/Bank-1", "/timelines/Bank-1" or "/show/Grid-1" */
	bankPath(bank: string): string
	/** Where start_next, start_previous and start_by_number live: "columns" (5, 6.1) or "tasks" (6.2) */
	columnsPath(bank: string): string
	/** What MadMapper calls a column of the cue grid */
	columnWord: 'Column' | 'Task'
	mediaTypes: Choice[]
	masterColors: Choice[]
	/** Outputs that can save a snapshot / ILDA frame */
	snapshotKinds: Choice[]
	/** Outputs whose settings the "output setting is on" feedback can read */
	outputKinds: Choice[]
	/** Rows of a column in the cue grid */
	maxCueRow: number
	/** True when the scene of the current column can be played ("current" in the scene column list) */
	sceneInCurrentColumn: boolean
	/** Address that starts a cue or a scene (a trigger) */
	cuePath(t: CueTarget): string
	/** Address of a cell of the grid, whose parameters (fade time, position…) are below it; undefined when it has none (5) */
	cellPath?(bank: string, column: unknown, scene: boolean, row: unknown): string
	/**
	 * Cue grid navigation commands (next / previous cue, column…).
	 * 6.2 keeps the ids of 6.1, so that buttons survive a change of version.
	 */
	navigation: Choice[]
	navigationPath(bank: string, command: string): string
	/** Conductors: none (5), one in every bank (6.1), or banks of their own (6.2) */
	conductors: 'none' | 'in-bank' | 'own-bank'
	/**
	 * True when MadMapper publishes the cue grid (positions, colours, playing state) in <bank>/setup (6).
	 * MadMapper 5 only lists the names.
	 */
	publishesGrid: boolean
	/** Banks have an auto play setting (5) */
	hasAutoPlay: boolean
	/** Tasks (GO button) and "stop all" (6.2) */
	hasTasks: boolean
}
