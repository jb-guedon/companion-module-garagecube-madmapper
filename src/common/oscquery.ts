import http from 'node:http'
import type { JsonValue } from '@companion-module/base'
import { argsToValue } from './osc.js'
import type { Dialect } from './dialect.js'
import { DEFAULT_BANK, MEDIA_RESERVED, MODULE_RESERVED, byName } from './util.js'

/** A node of an OSC Query tree (https://github.com/Vidvox/OSCQueryProposal) */
export interface OscQueryNode {
	FULL_PATH?: string
	CONTENTS?: Record<string, OscQueryNode>
	TYPE?: string
	VALUE?: unknown[]
	RANGE?: Array<{ MIN?: number; MAX?: number; VALS?: unknown[] } | null>
	ACCESS?: number
	DESCRIPTION?: string
}

export type ParamKind = 'float' | 'int' | 'bool' | 'string' | 'trigger' | 'other'

/** A writable parameter (for "Any parameter") */
export interface ParamInfo {
	path: string
	kind: ParamKind
	min?: number
	max?: number
}

/** A DMX fixture or a group of fixtures */
export interface FixtureInfo {
	/** Path below /fixtures, e.g. "led/versapar/vresapar-10" */
	path: string
	/** Names shown in MadMapper, e.g. "led / versapar / vresapar-10" */
	label: string
	isGroup: boolean
}

/** A cue or a scene of the grid */
export interface CueInfo {
	name: string
	/** Position in the grid, when MadMapper reports it (6) */
	column?: number
	/** 1 – 32 for cues, 0 for the scene row */
	row?: number
	/** Button colour (0xRRGGBB), when MadMapper reports it (6) */
	color?: number
}

/** What is learnt about the project (used for dropdowns, presets and variables) */
export interface CommonStructure {
	media: string[]
	/** media with playback controls (movies, image sequences): they have play_forward and report their position */
	movies: string[]
	/** media with an audio track (audio_enabled, audio_level…) */
	audioMedia: string[]
	/** media id (OSC name) -> name shown in MadMapper */
	mediaLabels: Record<string, string>
	modules: string[]
	/** Path below /surfaces: "Quad-1", or "Group-1/Quad-1" for a surface in a group */
	surfaces: string[]
	/** surface path -> "Group-1 / Quad-1", with the names shown in MadMapper */
	surfaceLabels: Record<string, string>
	/** The same two for /laser_surfaces */
	laserSurfaces: string[]
	laserSurfaceLabels: Record<string, string>
	fixtures: FixtureInfo[]
	videoOutputs: number
	/** Banks with a cue grid, by name, in MadMapper's order */
	banks: string[]
	/** Banks with a conductor: none in 5, every bank in 6.1, banks of their own in 6.2 */
	conductorBanks: string[]
	/** bank -> cues */
	cues: Record<string, CueInfo[]>
	/** bank -> scenes */
	scenes: Record<string, CueInfo[]>
	/** size of the cue grid used for the presets */
	columns: number
	rows: number
	params: ParamInfo[]
	/** Effects the surfaces and laser surfaces of the project accept: they differ from one kind of surface to another */
	effects: string[]
	/** Conductor markers (6) */
	markers: string[]
	/** Task names (6.2) */
	tasks: string[]
}

export const EMPTY_COMMON: CommonStructure = {
	media: [],
	movies: [],
	audioMedia: [],
	mediaLabels: {},
	modules: [],
	surfaces: [],
	surfaceLabels: {},
	laserSurfaces: [],
	laserSurfaceLabels: {},
	fixtures: [],
	videoOutputs: 1,
	banks: [DEFAULT_BANK],
	conductorBanks: [],
	cues: {},
	scenes: {},
	columns: 8,
	rows: 4,
	params: [],
	effects: [],
	markers: [],
	tasks: [],
}

/** Maximum number of parameters offered in the "Any parameter" dropdown */
export const MAX_PARAMS = 5000

/** MadMapper answered that the address does not exist (a branch this project or this version has not got) */
export class OscQueryMissing extends Error {
	constructor(readonly path: string) {
		super(`HTTP 404 for ${path}`)
	}
}

export async function fetchOscQuery(
	host: string,
	port: number,
	path: string,
	timeoutMs: number,
): Promise<OscQueryNode> {
	const { status, body } = await httpGet(host, port, requestPath(path), AbortSignal.timeout(timeoutMs))
	if (status === 404) throw new OscQueryMissing(path)
	if (status !== 200) throw new Error(`HTTP ${status} for ${path}`)
	const json: unknown = JSON.parse(body)
	if (!json || typeof json !== 'object') throw new Error(`Invalid OSC Query reply for ${path}`)
	return json
}

/**
 * MadMapper does not decode percent-encoded addresses: "/media/Vid%C3%A9o.mp4" is a 404, the raw UTF-8 bytes work.
 * fetch() always encodes them, hence node:http, which sends each character of the path as one byte.
 */
export function requestPath(path: string): string {
	return Buffer.from(path || '/', 'utf8')
		.toString('latin1')
		.replace(/[\0- ]/g, encodeURIComponent)
}

async function httpGet(
	host: string,
	port: number,
	path: string,
	signal: AbortSignal,
): Promise<{ status: number; body: string }> {
	return new Promise((resolve, reject) => {
		const request = http.get({ host, port, path, signal }, (response) => {
			const chunks: Buffer[] = []
			response.on('data', (chunk: Buffer) => chunks.push(chunk))
			response.on('error', reject)
			response.on('end', () =>
				resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }),
			)
		})
		request.on('error', (error: NodeJS.ErrnoException) => {
			// MadMapper closed an idle connection just as it was used again: ask once more on a new one
			if (request.reusedSocket && error.code === 'ECONNRESET') httpGet(host, port, path, signal).then(resolve, reject)
			else reject(error)
		})
	})
}

export function walk(node: OscQueryNode, basePath: string, visit: (path: string, node: OscQueryNode) => void): void {
	const path = node.FULL_PATH || basePath || '/'
	visit(path, node)
	for (const [key, child] of Object.entries(node.CONTENTS ?? {})) {
		if (child && typeof child === 'object') walk(child, path === '/' ? `/${key}` : `${path}/${key}`, visit)
	}
}

/** Collect every node holding a VALUE into `out` (path -> value) */
export function flattenValues(node: OscQueryNode, basePath: string, out: Map<string, JsonValue>): void {
	walk(node, basePath, (path, n) => {
		if (Array.isArray(n.VALUE)) {
			const value = argsToValue(n.VALUE.map(normalizeValue))
			if (value !== undefined) out.set(path, value)
		}
	})
}

/** Collect the numeric range declared for each parameter (path -> [min, max]) */
export function collectRanges(node: OscQueryNode, basePath: string, out: Map<string, [number, number]>): void {
	walk(node, basePath, (path, n) => {
		const r = Array.isArray(n.RANGE) ? n.RANGE[0] : undefined
		if (r && typeof r.MIN === 'number' && typeof r.MAX === 'number') out.set(path, [r.MIN, r.MAX])
	})
}

function normalizeValue(value: unknown): JsonValue | undefined {
	if (value === null || value === undefined) return undefined
	if (typeof value === 'number') return Math.round(value * 1e6) / 1e6
	if (typeof value === 'string' || typeof value === 'boolean') return value
	if (Array.isArray(value)) return value.map((v) => normalizeValue(v) ?? null)
	if (typeof value === 'object') return value as JsonValue
	return undefined
}

export function findNode(root: OscQueryNode, path: string): OscQueryNode | undefined {
	let node: OscQueryNode | undefined = root
	for (const segment of path.split('/').filter(Boolean)) {
		node = node?.CONTENTS?.[segment]
		if (!node) return undefined
	}
	return node
}

export function childNames(root: OscQueryNode, path: string): string[] {
	const node = findNode(root, path)
	return node?.CONTENTS ? Object.keys(node.CONTENTS) : []
}

/** Put a sub-tree fetched on its own at its place in a (partial) tree */
export function graft(root: OscQueryNode, path: string, node: OscQueryNode): void {
	const segments = path.split('/').filter(Boolean)
	if (segments.length === 0) {
		Object.assign(root, node)
		return
	}
	let parent = root
	for (const segment of segments.slice(0, -1)) {
		parent.CONTENTS ??= {}
		parent.CONTENTS[segment] ??= { CONTENTS: {} }
		parent = parent.CONTENTS[segment]
	}
	parent.CONTENTS ??= {}
	parent.CONTENTS[segments[segments.length - 1]] = node
}

export function kindOfType(type: string | undefined): ParamKind | undefined {
	if (!type) return undefined
	const t = type.replace(/[[\]]/g, '')
	if (t === '' || t === 'N' || t === 'I') return 'trigger'
	if (t === 'T' || t === 'F') return 'bool'
	if (t === 'f' || t === 'd') return 'float'
	if (t === 'i' || t === 'h') return 'int'
	if (t === 's' || t === 'S' || t === 'c') return 'string'
	return 'other'
}

export const isFolder = (node: OscQueryNode | undefined): node is OscQueryNode =>
	!!node && typeof node === 'object' && !node.TYPE && !!node.CONTENTS

/** Every fixture or group: a node with a "luminosity" parameter (the "children" settings nodes excepted) */
function collectFixtures(node: OscQueryNode | undefined, relPath: string, labels: string[], out: FixtureInfo[]): void {
	for (const [key, child] of Object.entries(node?.CONTENTS ?? {})) {
		if (key === 'children' || !isFolder(child)) continue
		if (!child.CONTENTS?.luminosity?.TYPE) continue
		const path = relPath ? `${relPath}/${key}` : key
		const label = [...labels, child.DESCRIPTION || key]
		const isGroup = Object.entries(child.CONTENTS ?? {}).some(
			([k, c]) => k !== 'children' && isFolder(c) && !!c.CONTENTS?.luminosity?.TYPE,
		)
		out.push({ path, label: label.join(' / '), isGroup })
		collectFixtures(child, path, label, out)
	}
}

/** Every bank by name: the choices of the active bank parameter, in MadMapper's order, else the Bank-N nodes */
export function bankNames(root: OscQueryNode, dialect: Dialect): string[] {
	const active = findNode(root, dialect.activeBankPath)
	const vals = Array.isArray(active?.RANGE) ? active?.RANGE?.[0]?.VALS : undefined
	if (Array.isArray(vals)) return [...new Set(vals.map(String).filter(Boolean))]
	return childNames(root, dialect.cueRoot)
		.filter((name) => /^Bank-\d+$/.test(name))
		.sort(byName)
}

/**
 * Surfaces, then the ones inside groups as "Group-1/Quad-1" (idea of askz, who saw groups first).
 * A group is a node like a surface (visible, opacity, colour) that holds other surfaces; it stays in the list, since
 * hiding a whole group is useful. MadMapper 5 also puts the settings of a group's members in a "children" node.
 */
export function collectSurfaces(
	root: OscQueryNode,
	branch: '/surfaces' | '/laser_surfaces' = '/surfaces',
): { paths: string[]; labels: Record<string, string> } {
	const top: string[] = []
	const nested: string[] = []
	const labels: Record<string, string> = {}
	const visit = (node: OscQueryNode | undefined, parent: string, parentLabel: string): void => {
		for (const [key, child] of Object.entries(node?.CONTENTS ?? {})) {
			if (key === 'children' || key === 'selected' || !isFolder(child)) continue
			if (!child.CONTENTS?.visible?.TYPE || !child.CONTENTS?.opacity?.TYPE) continue
			const path = parent ? `${parent}/${key}` : key
			labels[path] = parent ? `${parentLabel} / ${child.DESCRIPTION || key}` : child.DESCRIPTION || key
			;(parent ? nested : top).push(path)
			visit(child, path, labels[path])
		}
	}
	visit(findNode(root, branch), '', '')
	return { paths: [...top.sort(byName), ...nested.sort(byName)], labels }
}

/** Names offered by the FX menus of the surfaces and laser surfaces */
export function collectEffects(root: OscQueryNode): string[] {
	const names = new Set<string>()
	for (const branch of ['/surfaces', '/laser_surfaces']) {
		const node = findNode(root, branch)
		if (!node) continue
		walk(node, branch, (path, n) => {
			if (!path.endsWith('/FX/Name') || !Array.isArray(n.RANGE)) return
			const values = (n.RANGE[0] as { VALS?: unknown } | undefined)?.VALS
			if (Array.isArray(values)) for (const v of values) if (typeof v === 'string' && v) names.add(v)
		})
	}
	return [...names].sort(byName)
}

/** Writable parameters of a (partial) tree, for "Any parameter" */
export function collectParams(root: OscQueryNode, skip: (path: string) => boolean = () => false): ParamInfo[] {
	const params: ParamInfo[] = []
	walk(root, '/', (path, node) => {
		const kind = kindOfType(node.TYPE)
		if (!kind || path === '/' || skip(path)) return
		if (node.ACCESS !== undefined && (node.ACCESS & 2) === 0) return // read-only
		const range = Array.isArray(node.RANGE) ? node.RANGE[0] : undefined
		params.push({
			path,
			kind,
			min: typeof range?.MIN === 'number' ? range.MIN : undefined,
			max: typeof range?.MAX === 'number' ? range.MAX : undefined,
		})
	})
	return params.sort((a, b) => byName(a.path, b.path)).slice(0, MAX_PARAMS)
}

/** Media, modules, surfaces, fixtures, outputs and banks: read the same way in every version */
export function extractCommon(
	root: OscQueryNode,
	dialect: Dialect,
): Pick<
	CommonStructure,
	| 'media'
	| 'movies'
	| 'audioMedia'
	| 'mediaLabels'
	| 'modules'
	| 'surfaces'
	| 'surfaceLabels'
	| 'laserSurfaces'
	| 'laserSurfaceLabels'
	| 'fixtures'
	| 'videoOutputs'
> & { allBanks: string[] } {
	const mediaNode = findNode(root, dialect.mediaRoot)
	const media = Object.entries(mediaNode?.CONTENTS ?? {})
		.filter(([name, node]) => !MEDIA_RESERVED.has(name) && isFolder(node))
		.map(([name]) => name)
		.sort(byName)
	const hasChild = (name: string, child: string): boolean => !!mediaNode?.CONTENTS?.[name]?.CONTENTS?.[child]?.TYPE
	const movies = media.filter((name) => hasChild(name, 'play_forward') || hasChild(name, 'position_sec'))
	const audioMedia = media.filter((name) => hasChild(name, 'audio_enabled') || hasChild(name, 'audio_level'))
	const mediaLabels: Record<string, string> = {}
	for (const name of media) mediaLabels[name] = mediaNode?.CONTENTS?.[name]?.DESCRIPTION || name

	const modules = Object.entries(findNode(root, '/modules')?.CONTENTS ?? {})
		.filter(([name, node]) => !MODULE_RESERVED.has(name) && isFolder(node))
		.map(([name]) => name)
		.sort(byName)

	const surfaces = collectSurfaces(root)
	const lasers = collectSurfaces(root, '/laser_surfaces')

	const fixtures: FixtureInfo[] = []
	collectFixtures(findNode(root, '/fixtures'), '', [], fixtures)

	const videoOutputs = Math.max(
		1,
		...childNames(root, '/outputs')
			.map((n) => /^Video-Output-(\d+)$/.exec(n))
			.filter((m): m is RegExpExecArray => m !== null)
			.map((m) => parseInt(m[1], 10)),
	)

	const banks = bankNames(root, dialect)
	return {
		media,
		movies,
		audioMedia,
		mediaLabels,
		modules,
		surfaces: surfaces.paths,
		surfaceLabels: surfaces.labels,
		laserSurfaces: lasers.paths,
		laserSurfaceLabels: lasers.labels,
		fixtures,
		videoOutputs,
		allBanks: banks.length ? banks : [DEFAULT_BANK],
	}
}

export function sameStructure(a: unknown, b: unknown): boolean {
	return JSON.stringify(a) === JSON.stringify(b)
}
