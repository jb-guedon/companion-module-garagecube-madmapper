import type {
	CompanionMigrationAction,
	CompanionMigrationFeedback,
	CompanionStaticUpgradeResult,
	CompanionStaticUpgradeScript,
} from '@companion-module/base'
import type { ModuleConfig } from './common/config.js'
import { toText } from './common/util.js'
import { LEGACY_5_SCRIPTS } from './legacy/upgrades5.js'
import { LEGACY_6_SCRIPTS } from './legacy/upgrades6.js'

type Script = CompanionStaticUpgradeScript<ModuleConfig>
type Result = CompanionStaticUpgradeResult<ModuleConfig, undefined>

/**
 * Runs the MadMapper 5 script, then the MadMapper 6 script of the same index.
 * Companion does not say which of the two modules a connection comes from; it does not matter here, because each
 * script only touches action and feedback ids (or option shapes) the other module never had.
 */
const both =
	(five: Script, six: Script): Script =>
	(context, props): Result => {
		const a = five(context, props)
		const b = six(context, { ...props, config: a.updatedConfig ?? props.config })
		return {
			updatedConfig: b.updatedConfig ?? a.updatedConfig,
			updatedActions: [...new Set([...a.updatedActions, ...b.updatedActions])],
			updatedFeedbacks: [...new Set([...a.updatedFeedbacks, ...b.updatedFeedbacks])],
		}
	}

/** bank: 3 -> bank: "Bank-3"; expressions and names are left alone (a number still works when the button is used) */
function nameBank(item: CompanionMigrationAction | CompanionMigrationFeedback): boolean {
	const bank = item.options.bank
	if (!bank || bank.isExpression) return false
	const number = toText(bank.value).trim()
	if (!/^\d+$/.test(number)) return false
	item.options.bank = { value: `Bank-${parseInt(number, 10)}`, isExpression: false }
	return true
}

/**
 * A connection keeps its position in this list when it moves from the MadMapper 5 or MadMapper 6 module to this one:
 * the first two entries must stay the two scripts both modules had. Never change an entry, only add at the end.
 *
 * The MadMapper version is not set here: Companion upgrades the configuration without telling where it comes from.
 * It stays empty and the module asks MadMapper itself (see detectVersion in src/main.ts).
 */
export const UpgradeScripts: Script[] = [
	both(LEGACY_5_SCRIPTS[0], LEGACY_6_SCRIPTS[0]),
	both(LEGACY_5_SCRIPTS[1], LEGACY_6_SCRIPTS[1]),
	/* 2.0.0 — one module for MadMapper 5, 6.1 and 6.2: banks are identified by name, not by number (after askz) */
	(_context: Parameters<Script>[0], props: Parameters<Script>[1]): Result => ({
		updatedConfig: null,
		updatedActions: props.actions.filter(nameBank),
		updatedFeedbacks: props.feedbacks.filter(nameBank),
	}),
]
