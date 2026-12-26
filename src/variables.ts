import type ModuleInstance from './main.js'
import {
	bankIds,
	commonVariableDefinitions,
	commonVariableValues,
	round,
	type VariablesSchema,
} from './common/variables.js'
import { conductorPath } from './conductor.js'

export type { VariablesSchema }

export function UpdateVariableDefinitions(self: ModuleInstance): void {
	const defs = commonVariableDefinitions(self)
	const { dialect, structure } = self
	const bankId = bankIds(structure)
	for (const bank of structure.conductorBanks) {
		const id = bankId(bank)
		defs[`${id}_state`] = { name: `${bank}: conductor state (playing / paused / stopped)` }
		defs[`${id}_position`] = { name: `${bank}: conductor position` }
		defs[`${id}_speed`] = { name: `${bank}: conductor speed` }
		defs[`${id}_loop`] = { name: `${bank}: conductor loop enabled` }
	}
	for (const bank of structure.banks) {
		const id = bankId(bank)
		if (dialect.publishesGrid) defs[`${id}_playing_cues`] = { name: `${bank}: cues playing (names)` }
		if (dialect.hasAutoPlay) defs[`${id}_auto_play`] = { name: `${bank}: auto play` }
	}
	self.setVariableDefinitions(defs)
	UpdateVariableValues(self)
}

export function UpdateVariableValues(self: ModuleInstance, lastSentOnly = false): void {
	if (lastSentOnly) {
		self.setVariableValues({ last_sent: self.lastSent })
		return
	}
	const values = commonVariableValues(self)
	const { dialect, structure } = self
	const bankId = bankIds(structure)
	for (const bank of structure.conductorBanks) {
		const id = bankId(bank)
		const base = conductorPath(self, bank)
		values[`${id}_state`] = self.getBool(`${base}/pause`)
			? 'paused'
			: self.getBool(`${base}/play`)
				? 'playing'
				: 'stopped'
		values[`${id}_position`] = round(self.getNumber(`${base}/position`), 2)
		values[`${id}_speed`] = round(self.getNumber(`${base}/speed`), 2)
		values[`${id}_loop`] = self.getBool(`${base}/loop_enabled`)
	}
	for (const bank of structure.banks) {
		const id = bankId(bank)
		if (dialect.publishesGrid) values[`${id}_playing_cues`] = self.playingCuesOf(bank).join(', ')
		if (dialect.hasAutoPlay) values[`${id}_auto_play`] = self.getBool(`${dialect.bankPath(bank)}/auto_play`)
	}
	self.setVariableValues(values)
}
