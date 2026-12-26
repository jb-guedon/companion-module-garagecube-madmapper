import type { LightSet } from './common/edition.js'

/**
 * What the "light" edition keeps (see "def param light.xlsx"), whatever the version: the ids a version has not got
 * are simply not offered
 */
export const LIGHT: LightSet = {
	actions: new Set([
		'master_level',
		'master_color',
		'media_playback',
		'media_position',
		'media_audio_level',
		'surface_visible',
		'surface_opacity',
		'surface_color',
		'fixture_luminosity',
		'fixture_visible',
		'fixture_color',
		'bank_select',
		'cue_play',
		'scene_play',
		'column_start',
		'cue_navigate',
		// MadMapper 5
		'auto_play',
		// MadMapper 6.2
		'task_go',
		'task_start',
		'stop_all',
		// MadMapper 6
		'conductor_transport',
		'conductor_loop',
		'conductor_marker',
		'editor_transport',
		'app_fullscreen',
		'preview_text',
		'custom_osc',
	]),
	feedbacks: new Set([
		'master_switch',
		'media_time',
		'media_playback',
		'surface_visible',
		'fixture_visible',
		'bank_selected',
		'cue_playing',
		'scene_playing',
		'column_playing',
		// MadMapper 5
		'auto_play',
	]),
}
