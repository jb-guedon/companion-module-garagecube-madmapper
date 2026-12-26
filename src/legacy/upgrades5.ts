import type {
	CompanionMigrationAction,
	CompanionMigrationFeedback,
	CompanionMigrationOptionValues,
	CompanionStaticUpgradeProps,
	CompanionStaticUpgradeResult,
	CompanionStaticUpgradeScript,
	CompanionUpgradeContext,
} from '@companion-module/base'
import type { ModuleConfig } from '../common/config.js'
import { toText } from '../common/util.js'

const plain = (v: unknown): unknown =>
	v && typeof v === 'object' && 'value' in (v as Record<string, unknown>) ? (v as { value: unknown }).value : v
const val = (value: unknown): { value: never; isExpression: false } => ({ value: value as never, isExpression: false })

/** 0.1.0 used "selected" or bank names; 0.2.0 uses bank numbers */
function bankNumber(bank: unknown): number {
	const m = /(\d+)\s*$/.exec(toText(plain(bank)))
	return m ? parseInt(m[1], 10) : 1
}

/**
 * Upgrade scripts of the former garagecube-madmapper5 module, exactly as shipped: never change them.
 * src/upgrades.ts runs them for connections made with its first versions.
 */
export const LEGACY_5_SCRIPTS: CompanionStaticUpgradeScript<ModuleConfig>[] = [
	/*
	 * 0.2.0 — rebuilt from a real MadMapper 5 OSC Query tree
	 * - OSC Query is served on the OSC port + 1 (8011)
	 * - on/off parameters are integers and buttons take no argument (0.1.0 guessed floats and "1")
	 * - cue_trigger / scene_trigger become cue_play / scene_play (cues live under /cues/Bank-N)
	 * - surface_param on "opacity" becomes surface_opacity, other parameters go to "Any parameter"
	 */
	function (
		_context: CompanionUpgradeContext<ModuleConfig>,
		props: CompanionStaticUpgradeProps<ModuleConfig, undefined>,
	): CompanionStaticUpgradeResult<ModuleConfig, undefined> {
		let updatedConfig: ModuleConfig | null = null
		if (props.config) {
			const config = { ...props.config }
			if (config.oscQueryPort === undefined || config.oscQueryPort === config.port) {
				config.oscQueryPort = (Number(config.port) || 8010) + 1
			}
			if ((config.boolType as string) === 'float' && (config.triggerArg as string) === 'one') {
				config.boolType = 'int'
				config.triggerArg = 'none'
			}
			updatedConfig = config
		}

		const updatedActions: CompanionMigrationAction[] = []
		for (const action of props.actions) {
			const o = action.options
			let options: CompanionMigrationOptionValues | undefined
			if (action.actionId === 'cue_trigger') {
				action.actionId = 'cue_play'
				options = {
					bank: val(bankNumber(o.bank)),
					method: o.method,
					column: val(toText(plain(o.column)) || '1'),
					row: o.row,
					name: o.name,
				}
			} else if (action.actionId === 'scene_trigger') {
				action.actionId = 'scene_play'
				options = { bank: val(bankNumber(o.bank)), method: o.method, column: o.column, name: o.name }
			} else if (action.actionId === 'surface_param') {
				if (plain(o.param) === 'opacity') {
					action.actionId = 'surface_opacity'
					options = { surface: o.surface, mode: o.mode, value: val(Number(plain(o.value) ?? 1) * 100) }
				} else {
					action.actionId = 'set_parameter'
					options = {
						path: val(`/surfaces/${toText(plain(o.surface))}/${toText(plain(o.param))}`),
						mode: o.mode,
						value: val(toText(plain(o.value))),
					}
				}
			}
			if (options) {
				action.options = options
				updatedActions.push(action)
			}
		}

		return { updatedConfig, updatedActions, updatedFeedbacks: [] }
	},
	/*
	 * 0.3.0 — same actions and feedbacks as the MadMapper 6 module for everything both versions have
	 * - "last cue started from Companion" becomes "Cues: cue is playing" / "Cues: scene is playing"
	 *   (same options as the play actions; still following the last cue started from Companion)
	 * - the output feedback takes an output type, as in MadMapper 6
	 * - "start next / previous column" moves from "Cues: navigate" to "Cues: start a column"
	 */
	function (
		_context: CompanionUpgradeContext<ModuleConfig>,
		props: CompanionStaticUpgradeProps<ModuleConfig, undefined>,
	): CompanionStaticUpgradeResult<ModuleConfig, undefined> {
		const updatedActions: CompanionMigrationAction[] = []
		for (const action of props.actions) {
			const o = action.options
			if (action.actionId === 'scene_play' && typeof plain(o.column) === 'number') {
				o.column = val(String(plain(o.column)))
			} else if (action.actionId === 'column_start' && !('method' in o)) {
				o.method = val('number')
			} else if (
				action.actionId === 'cue_navigate' &&
				/^columns\/start_(next|previous)$/.test(toText(plain(o.command)))
			) {
				action.actionId = 'column_start'
				action.options = {
					bank: o.bank,
					method: val(toText(plain(o.command)).endsWith('next') ? 'next' : 'previous'),
					column: val(1),
				}
			} else {
				continue
			}
			updatedActions.push(action)
		}

		const updatedFeedbacks: CompanionMigrationFeedback[] = []
		for (const feedback of props.feedbacks) {
			const o = feedback.options
			if (feedback.feedbackId === 'last_cue') {
				const text = toText(plain(o.cue)).trim()
				const cell = /^(?:col (\d+)|current(?: col)?) \/ row (\d+)$/.exec(text)
				const scene = /^scene col (\d+)$/.exec(text)
				if (cell) {
					feedback.feedbackId = 'cue_playing'
					feedback.options = {
						bank: o.bank,
						method: val('cell'),
						column: val(cell[1] ?? 'current'),
						row: val(parseInt(cell[2], 10)),
						name: val(''),
					}
				} else if (scene) {
					feedback.feedbackId = 'scene_playing'
					feedback.options = { bank: o.bank, method: val('cell'), column: val(scene[1]), name: val('') }
				} else {
					feedback.feedbackId = 'cue_playing'
					feedback.options = { bank: o.bank, method: val('name'), column: val('1'), row: val(1), name: val(text) }
				}
			} else if (feedback.feedbackId === 'output_state' && !('kind' in o)) {
				feedback.options = { kind: val('Video-Output'), index: o.index, videoProp: o.prop, laserProp: val('enabled') }
			} else {
				continue
			}
			updatedFeedbacks.push(feedback)
		}

		return { updatedConfig: null, updatedActions, updatedFeedbacks }
	},
]
