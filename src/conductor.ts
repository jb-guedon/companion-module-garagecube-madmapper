import type { MadMapperHost } from './common/host.js'
import { conductorName, type Choice } from './common/util.js'

/** Conductor and timeline editor commands: the same in MadMapper 6.1 and 6.2, only the root changes */
export const CONDUCTOR_COMMANDS: Choice[] = [
	{ id: 'play', label: 'Play' },
	{ id: 'pause', label: 'Pause' },
	{ id: 'toggle', label: 'Play / pause toggle' },
	{ id: 'stop', label: 'Stop' },
	{ id: 'play_from_beginning', label: 'Play from beginning' },
	{ id: 'go_to_next_marker', label: 'Next marker' },
	{ id: 'go_to_previous_marker', label: 'Previous marker' },
]

export const CONDUCTOR_PARAMS: Choice[] = [
	{ id: 'position', label: 'Position' },
	{ id: 'speed', label: 'Speed' },
	{ id: 'loop_start', label: 'Loop start' },
	{ id: 'loop_end', label: 'Loop end' },
]

export const CELL_PARAMS: Choice[] = [
	{ id: 'fade_time', label: 'Fade time' },
	{ id: 'position', label: 'Position' },
	{ id: 'loop_start', label: 'Loop start' },
	{ id: 'loop_end', label: 'Loop end' },
]

export const EDITOR_COMMANDS: Choice[] = [
	{ id: 'play', label: 'Play' },
	{ id: 'pause', label: 'Pause' },
	{ id: 'stop', label: 'Stop' },
	{ id: 'record_on', label: 'Record on' },
	{ id: 'record_off', label: 'Record off' },
	{ id: 'loop_on', label: 'Loop on' },
	{ id: 'loop_off', label: 'Loop off' },
	{ id: 'go_to_next_frame', label: 'Next frame' },
	{ id: 'go_to_previous_frame', label: 'Previous frame' },
	{ id: 'go_to_next_marker', label: 'Next marker' },
	{ id: 'go_to_previous_marker', label: 'Previous marker' },
	{ id: 'reenable_automation', label: 'Re-enable automation' },
]

/** Address of the conductor of the bank chosen in an action or a feedback */
export const conductorPath = (self: MadMapperHost, bank: unknown): string =>
	`${self.dialect.bankPath(conductorName(bank, self.structure.conductorBanks))}/conductor`

/** Play / pause / stop of a conductor */
export function transport(self: MadMapperHost, base: string, command: string): void {
	const playPath = `${base}/play`
	const pausePath = `${base}/pause`
	const isPlaying = self.getBool(playPath) && !self.getBool(pausePath)
	// play / pause are trigger addresses: MadMapper does not report them, so the state is the last command sent
	const play = (): void => {
		self.sendTrigger(playPath)
		self.setLocal(playPath, true)
		self.setLocal(pausePath, false)
	}
	const pause = (): void => {
		self.sendTrigger(pausePath)
		self.setLocal(pausePath, true)
		self.setLocal(playPath, false)
	}
	switch (command) {
		case 'play':
			play()
			break
		case 'pause':
			pause()
			break
		case 'toggle':
			if (isPlaying) pause()
			else play()
			break
		case 'stop':
			self.sendTrigger(`${base}/stop`)
			self.setLocal(playPath, false)
			self.setLocal(pausePath, false)
			break
		case 'play_from_beginning':
			self.sendTrigger(`${base}/play_from_beginning`)
			self.setLocal(playPath, true)
			self.setLocal(pausePath, false)
			break
		default:
			self.sendTrigger(`${base}/${command}`)
	}
}
