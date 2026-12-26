import type ModuleInstance from './main.js'
import { filterPresets } from './common/edition.js'
import { LIGHT } from './light.js'
import {
	MAX_LIST,
	AMBER,
	BLACK,
	BLUE,
	GREEN,
	GREY,
	RED,
	WHITE,
	commonPresets,
	style,
	type Presets,
} from './common/presets.js'
import { shortBank } from './common/util.js'
import { bankIds } from './common/variables.js'

type PresetOptions = Record<string, string>

/** Auto play is a bank setting of MadMapper 5 */
function autoPlayPreset(presets: Presets, bank: string): string[] {
	presets.auto_play = {
		type: 'simple',
		name: 'Auto play',
		style: style('AUTO\\nPLAY'),
		steps: [{ down: [{ actionId: 'auto_play', options: { bank, state: 'toggle' } }], up: [] }],
		feedbacks: [{ feedbackId: 'auto_play', options: { bank }, style: { bgcolor: GREEN, color: WHITE } }],
	}
	return ['auto_play']
}

/** GO, stop all and the tasks by name (MadMapper 6.2) */
function taskPresets(presets: Presets, bank: string, tasks: string[]): string[] {
	const ids: string[] = []
	const add = (id: string, name: string, text: string, bg: number, actionId: string, options: PresetOptions): void => {
		ids.push(id)
		presets[id] = {
			type: 'simple',
			name,
			style: style(text, bg, text.length > 12 ? '14' : 'auto'),
			steps: [{ down: [{ actionId, options }], up: [] }],
			feedbacks: [],
		} as Presets[string]
	}
	add('task_go', 'GO (next task)', 'GO', GREEN, 'task_go', { bank })
	add('stop_all_bank', `Stop all in ${bank}`, 'STOP\\nBANK', RED, 'stop_all', { scope: 'bank', bank })
	add('stop_all', 'Stop everything', 'STOP\\nALL', RED, 'stop_all', { scope: 'all', bank })
	for (const [i, task] of tasks.slice(0, MAX_LIST).entries()) {
		add(`task_${i}`, `Start task ${task}`, task, GREY, 'task_start', { bank, task })
	}
	return ids
}

export function UpdatePresets(self: ModuleInstance): void {
	const v = (name: string): string => `$(${self.label}:${name})`
	const presets: Presets = {}
	const { dialect, structure } = self
	const bankId = bankIds(structure)
	const sections = commonPresets(self, presets, {
		navigationExtras: (bank) => [
			...(dialect.hasAutoPlay ? autoPlayPreset(presets, bank) : []),
			...(dialect.hasTasks ? taskPresets(presets, bank, structure.tasks) : []),
		],
	})

	// ---------------------------------------------------------------------------
	// Conductors (MadMapper 6): one group per bank that has one, right after Master

	const conductorGroups = structure.conductorBanks.map((bank) => {
		const id = bankId(bank)
		const key = id.replace(/^bank_/, '')
		const short = shortBank(bank) === bank ? bank : `B${shortBank(bank)}`
		const ids: string[] = []
		const add = (name: string, text: string, command: string, bg = GREY, state?: 'playing' | 'paused') => {
			const presetId = `conductor_${key}_${name}`
			ids.push(presetId)
			presets[presetId] = {
				type: 'simple',
				name: `${bank}: ${text.split('\\n').slice(1).join(' ') || text}`,
				style: style(text, bg),
				steps: [{ down: [{ actionId: 'conductor_transport', options: { bank, command } }], up: [] }],
				feedbacks: state
					? [
							{
								feedbackId: 'conductor_playing',
								options: { bank, state },
								style: { bgcolor: state === 'paused' ? AMBER : GREEN, color: WHITE },
							},
						]
					: [],
			}
		}
		add('toggle', `${short}\\nPLAY/PAUSE`, 'toggle', GREY, 'playing')
		add('play', `${short}\\nPLAY`, 'play', GREY, 'playing')
		add('pause', `${short}\\nPAUSE`, 'pause', GREY, 'paused')
		add('stop', `${short}\\nSTOP`, 'stop', GREY)
		add('restart', `${short}\\nFROM START`, 'play_from_beginning', GREY)
		add('prev_marker', `${short}\\n◀ MARKER`, 'go_to_previous_marker', BLUE)
		add('next_marker', `${short}\\nMARKER ▶`, 'go_to_next_marker', BLUE)

		const posId = `conductor_${key}_position`
		ids.push(posId)
		presets[posId] = {
			type: 'simple',
			name: `${bank}: state & position`,
			style: style(`${short}\\n${v(`${id}_state`)}\\n${v(`${id}_position`)}`, BLACK, '14'),
			steps: [],
			feedbacks: [
				{
					feedbackId: 'conductor_playing',
					options: { bank, state: 'playing' },
					style: { bgcolor: GREEN, color: WHITE },
				},
			],
		}

		return { id: `conductor_bank_${key}`, type: 'simple' as const, name: bank, presets: ids }
	})
	if (conductorGroups.length)
		sections.splice(1, 0, { id: 'conductor', name: 'Conductor', definitions: conductorGroups })

	const kept = filterPresets(sections, presets, self.config.edition, LIGHT)
	self.setPresetDefinitions(kept.sections, kept.presets)
}
