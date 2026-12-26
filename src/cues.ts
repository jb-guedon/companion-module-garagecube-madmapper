import { cueLabel, type CueTarget } from './common/util.js'

/** Live state of a cue, from <bank>/setup */
export interface CueState {
	name: string
	column: number
	/** 1 – 32 for cues, 0 for the scene row */
	row: number
	color: number
	isPlaying: boolean
	isLastStarted: boolean
}

/** What was started from Companion: a cue, a scene or a whole column */
export type Started = CueTarget | { bank: string; column: number }

/**
 * Which cues are playing.
 *
 * MadMapper 6 has is_playing / is_last_started in <bank>/setup, but 6.1.8 and 6.2.2 leave them false while cues and
 * conductors play, and MadMapper 5 publishes nothing. So: as soon as MadMapper reports one cue, it is trusted;
 * until then, the last cue started from Companion stands for the playing one.
 */
export class CueTracker {
	private states: Record<string, CueState[]> = {}
	private last: Record<string, Started> = {}
	private reported = false

	/** The cells of a bank, as MadMapper publishes them */
	setCells(bank: string, cells: CueState[]): void {
		this.states[bank] = cells
		if (cells.some((c) => c.isPlaying || c.isLastStarted)) this.reported = true
	}

	cellsOf(bank: string): CueState[] {
		return this.states[bank] ?? []
	}

	started(target: Started): void {
		this.last[target.bank] = target
	}

	/** Everything was stopped from Companion, in one bank or in all of them */
	stopped(bank?: string): void {
		if (bank === undefined) this.last = {}
		else delete this.last[bank]
	}

	cueIsPlaying(t: CueTarget): boolean {
		if (!this.reported) {
			const last = this.last[t.bank]
			return !!last && 'scene' in last && this.sameCue(last, t)
		}
		const cells = this.cellsOf(t.bank)
		if (t.method === 'name') return !!t.name && cells.some((c) => c.name === t.name && c.isPlaying)
		const column = t.column === 'current' ? this.currentColumn(t.bank) : Number(t.column)
		return cells.some((c) => c.column === column && c.row === t.row && c.isPlaying)
	}

	columnIsPlaying(bank: string, column: number): boolean {
		if (this.reported) return this.cellsOf(bank).some((c) => c.column === column && c.isPlaying)
		const last = this.last[bank]
		if (!last) return false
		return 'scene' in last ? this.cellOf(last)?.column === column : last.column === column
	}

	bankIsPlaying(bank: string): boolean {
		return this.reported ? this.cellsOf(bank).some((c) => c.isPlaying) : bank in this.last
	}

	/** Names of the cues playing in a bank */
	playingCuesOf(bank: string): string[] {
		if (this.reported) return this.cellsOf(bank).flatMap((c) => (c.isPlaying ? [c.name] : []))
		const last = this.last[bank]
		return last && 'scene' in last ? [this.nameOf(last)] : []
	}

	/** Name (or position) of the last cue started in a bank */
	lastCueOf(bank: string): string {
		if (this.reported) return this.cellsOf(bank).find((c) => c.isLastStarted)?.name ?? ''
		const last = this.last[bank]
		if (!last) return ''
		return 'scene' in last ? this.nameOf(last) : `column ${last.column}`
	}

	/** Column of the "current column": the one of the cue started last */
	private currentColumn(bank: string): number {
		const cells = this.cellsOf(bank)
		return cells.find((c) => c.isLastStarted)?.column ?? cells.find((c) => c.isPlaying)?.column ?? 0
	}

	private nameOf(t: CueTarget): string {
		const cell = t.method === 'cell' ? this.cellOf(t) : undefined
		const known = cell && this.cellsOf(t.bank).find((c) => c.column === cell.column && c.row === cell.row)
		return known?.name ?? cueLabel(t)
	}

	/** Position in the grid of a target; undefined for "current" and for names MadMapper gives no position for (5) */
	private cellOf(t: CueTarget): { column: number; row: number } | undefined {
		if (t.method === 'name') return this.cellsOf(t.bank).find((c) => c.name === t.name && (c.row === 0) === t.scene)
		return t.column === 'current' ? undefined : { column: Number(t.column), row: t.row }
	}

	private sameCue(a: CueTarget, b: CueTarget): boolean {
		if (a.scene !== b.scene) return false
		if (a.method === b.method) {
			return a.method === 'name' ? !!a.name && a.name === b.name : a.column === b.column && a.row === b.row
		}
		const [ca, cb] = [this.cellOf(a), this.cellOf(b)]
		return !!ca && !!cb && ca.column === cb.column && ca.row === cb.row
	}
}
