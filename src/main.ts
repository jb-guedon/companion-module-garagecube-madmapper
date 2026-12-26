import {
	InstanceBase,
	InstanceStatus,
	type JsonValue,
	type OSCMetaArgument,
	type SharedUdpSocket,
	type SomeCompanionConfigField,
} from '@companion-module/base'
import { GetConfigFields, normalizeConfig, resolveTargets, type ModuleConfig } from './common/config.js'
import type { MadMapperHost } from './common/host.js'
import { boolArg, decodeOsc, argsToValue, isTruthy } from './common/osc.js'
import {
	OscQueryMissing,
	bankNames,
	collectRanges,
	fetchOscQuery,
	flattenValues,
	graft,
	sameStructure,
	type OscQueryNode,
	type ParamInfo,
} from './common/oscquery.js'
import type { Dialect, MadMapperVersion } from './common/dialect.js'
import { livePathsForMovies } from './common/movies.js'
import { cueLabel, type CueTarget } from './common/util.js'
import { CueTracker, type Started } from './cues.js'
import { DIALECTS } from './dialects.js'
import { UpdateVariableDefinitions, UpdateVariableValues, type VariablesSchema } from './variables.js'
import { UpgradeScripts } from './upgrades.js'
import { UpdateActions, type ActionsSchema } from './actions.js'
import { UpdateFeedbacks, type FeedbacksSchema } from './feedbacks.js'
import { UpdatePresets } from './presets.js'
import {
	EMPTY_STRUCTURE,
	extractStructure,
	livePaths,
	parseSetup,
	structurePaths,
	type ProjectStructure,
} from './structure.js'

export type ModuleSchema = {
	config: ModuleConfig
	secrets: undefined
	actions: ActionsSchema
	feedbacks: FeedbacksSchema
	variables: VariablesSchema
}

export { UpgradeScripts }

/** The larger branches (lists, cue grids, parameters) are read once every so many polls */
const STRUCTURE_POLL_EVERY = 10
/** Time (ms) MadMapper may take to show in OSC Query a value it was just sent */
const MADMAPPER_DELAY = 250
/** Used until MadMapper has told its version, in connections made with the former MadMapper 5 / 6 modules */
const FALLBACK_VERSION: MadMapperVersion = '6.1'

/** An answer from MadMapper, even "no such address", as opposed to a timeout or a refused connection */
const answered = (result: PromiseSettledResult<unknown>): boolean =>
	result.status === 'fulfilled' || result.reason instanceof OscQueryMissing

export default class ModuleInstance extends InstanceBase<ModuleSchema> implements MadMapperHost {
	config!: ModuleConfig

	/** Last known value of every OSC address (from OSC Query, feedback, or what we sent) */
	readonly state = new Map<string, JsonValue>()
	structure: ProjectStructure = EMPTY_STRUCTURE
	oscQueryConnected = false
	lastSent = ''
	/** Declared range of each parameter, from OSC Query */
	readonly ranges = new Map<string, [number, number]>()
	/** Writable parameters by path (types and ranges), for "Any parameter" */
	paramIndex = new Map<string, ParamInfo>()
	private cues = new CueTracker()
	/** Every bank of the project, including the conductor banks of 6.2 */
	private allBanks: string[] = []
	/** Set when MadMapper is not the version chosen in the settings */
	private otherVersion: MadMapperVersion | undefined
	/** Set when MadMapper says it receives OSC on another port than the one we send to */
	private otherOscPort: number | undefined
	private connectionState = ''
	/** When a value was last sent from here (path -> time): a read begun before MadMapper took it brings the old one */
	private readonly sentAt = new Map<string, number>()
	/** OSC Query did not answer on its own port: try the OSC input port, where every known version serves it */
	private useOscPort = false

	private pollTimer: NodeJS.Timeout | undefined
	private pollCount = 0
	private polling = false
	/** Changes at every start and stop: a read still under way when the settings change must not be applied */
	private session = 0
	private refreshTimer: NodeJS.Timeout | undefined
	private feedbackSocket: SharedUdpSocket | undefined
	private destroyed = false

	constructor(internal: unknown) {
		super(internal)
	}

	/** Addresses and features of the MadMapper version chosen in the settings */
	get dialect(): Dialect {
		return DIALECTS[this.config.madmapperVersion || FALLBACK_VERSION]
	}

	async init(config: ModuleConfig): Promise<void> {
		this.config = normalizeConfig(config)
		this.updateDefinitions()
		this.start()
	}

	async destroy(): Promise<void> {
		this.destroyed = true
		this.stop()
	}

	async configUpdated(config: ModuleConfig): Promise<void> {
		this.stop()
		this.config = normalizeConfig(config)
		this.useOscPort = false
		this.oscQueryConnected = false
		this.forgetProject()
		this.updateDefinitions()
		this.start()
	}

	/** Forget everything read so far: after a change of settings or of MadMapper version */
	private forgetProject(): void {
		// or Companion warns that they use actions the new version does not have
		this.setPresetDefinitions([], {})
		this.state.clear()
		this.sentAt.clear()
		this.ranges.clear()
		this.paramIndex = new Map()
		this.cues = new CueTracker()
		this.allBanks = []
		this.otherVersion = undefined
		this.otherOscPort = undefined
		this.structure = EMPTY_STRUCTURE
	}

	getConfigFields(): SomeCompanionConfigField[] {
		return GetConfigFields()
	}

	// ---------------------------------------------------------------------------
	// Lifecycle

	private start(): void {
		this.destroyed = false
		this.session++
		this.polling = false
		this.pollCount = 0
		this.connectionState = ''
		this.setupFeedbackListener()

		if (this.config.oscQueryEnabled) {
			this.updateStatus(InstanceStatus.Connecting, 'Waiting for OSC Query')
			void this.poll()
		} else {
			// OSC over UDP has no handshake: we can only assume it works
			const { host, oscPort } = resolveTargets(this.config)
			this.updateStatus(InstanceStatus.Ok, `Sending OSC to ${host}:${oscPort}`)
		}
		this.refreshNow()
	}

	private stop(): void {
		this.session++
		if (this.pollTimer) clearTimeout(this.pollTimer)
		this.pollTimer = undefined
		if (this.refreshTimer) clearTimeout(this.refreshTimer)
		this.refreshTimer = undefined
		if (this.feedbackSocket) {
			try {
				this.feedbackSocket.close()
			} catch {
				// already closed
			}
			this.feedbackSocket = undefined
		}
	}

	updateDefinitions(): void {
		UpdateActions(this)
		UpdateFeedbacks(this)
		UpdateVariableDefinitions(this)
		UpdatePresets(this)
	}

	// ---------------------------------------------------------------------------
	// OSC Query polling

	private async poll(): Promise<void> {
		if (this.destroyed || !this.config.oscQueryEnabled || this.polling) return
		this.polling = true
		const { session } = this
		const withStructure = this.pollCount % STRUCTURE_POLL_EVERY === 0 || !this.oscQueryConnected
		this.pollCount++
		try {
			await this.readProject(session, withStructure)
			if (session === this.session) this.setOscQueryConnected(true)
		} catch (e) {
			if (session === this.session) {
				this.setOscQueryConnected(false, e instanceof Error ? e.message : String(e))
				this.useOscPort = !this.useOscPort
			}
		} finally {
			if (session === this.session) {
				this.polling = false
				if (!this.destroyed) {
					// back off a little while MadMapper is not reachable
					const delay = this.oscQueryConnected ? this.config.pollInterval : Math.max(this.config.pollInterval, 3000)
					this.pollTimer = setTimeout(() => void this.poll(), delay)
				}
			}
		}
	}

	private get queryTarget(): { host: string; port: number } {
		const { host, oscPort, queryPort } = resolveTargets(this.config)
		return { host, port: this.useOscPort ? oscPort : queryPort }
	}

	private async read(path: string): Promise<OscQueryNode> {
		const { host, port } = this.queryTarget
		const timeout = Math.max(1500, Math.min(5000, this.config.pollInterval * 4))
		return fetchOscQuery(host, port, path, timeout)
	}

	/** One poll: the live values and, `withStructure`, the lists. Throws when MadMapper does not answer. */
	private async readProject(session: number, withStructure: boolean): Promise<void> {
		const startedAt = Date.now()
		if (withStructure) {
			const found = await this.detectVersion()
			if (session !== this.session) return
			if (found && !this.config.madmapperVersion) this.adoptVersion(found.version)
			this.otherVersion = found && found.version !== this.dialect.version ? found.version : undefined
			this.allBanks = found && !this.otherVersion ? found.banks : []
			const announced = await this.readOscPort()
			if (session !== this.session) return
			this.otherOscPort = announced === resolveTargets(this.config).oscPort ? undefined : announced
		}
		const { dialect } = this

		const paths = [
			...livePaths(dialect, this.structure),
			...livePathsForMovies(dialect.mediaRoot, this.structure.movies),
		]
		const listPaths = withStructure ? structurePaths(dialect, this.allBanks) : []
		const all = [...new Set([...paths, ...listPaths])]
		const results = await Promise.allSettled(all.map(async (path) => this.read(path)))
		if (session !== this.session) return
		if (!results.some(answered)) {
			const first = results[0]
			throw first.status === 'rejected' ? first.reason : new Error('OSC Query unreachable')
		}

		const values = new Map<string, JsonValue>()
		const tree: OscQueryNode = { CONTENTS: {} }
		results.forEach((result, i) => {
			if (result.status !== 'fulfilled') return
			flattenValues(result.value, all[i], values)
			collectRanges(result.value, all[i], this.ranges)
			graft(tree, all[i], result.value)
		})

		if (dialect.publishesGrid) {
			for (const bank of this.structure.banks) {
				const setup = values.get(`${dialect.bankPath(bank)}/setup`)
				if (setup !== undefined) this.cues.setCells(bank, parseSetup(setup))
			}
		}

		// a branch that did not answer would make media, surfaces or cues vanish from the lists: wait for a complete read
		const required = new Set([dialect.mediaRoot, '/surfaces', '/modules', '/master'])
		const complete = all.every(
			(path, i) => answered(results[i]) || !(required.has(path) || path.startsWith(`${dialect.cueRoot}/`)),
		)
		if (withStructure && complete) {
			const structure = extractStructure(tree, dialect)
			if (!sameStructure(structure, this.structure)) {
				const banksChanged = !sameStructure(
					[structure.banks, structure.conductorBanks],
					[this.structure.banks, this.structure.conductorBanks],
				)
				this.structure = structure
				this.paramIndex = new Map(structure.params.map((p) => [p.path, p]))
				this.log(
					'debug',
					`Project: ${structure.media.length} media, ${structure.surfaces.length} surfaces, ${structure.fixtures.length} fixtures, banks ${structure.banks.join(', ')}`,
				)
				this.updateDefinitions()
				// new banks: read their live branches right away
				if (banksChanged) this.pollCount = 0
			}
		} else if (this.cueListChanged()) {
			this.pollCount = 0 // cue grid edited in MadMapper: re-read the structure on the next poll
		}

		for (const [path, at] of this.sentAt) {
			// keep what was just sent, or a second quick press of + / - / toggle would start from the old value
			if (at > startedAt - MADMAPPER_DELAY) values.delete(path)
			else this.sentAt.delete(path)
		}
		this.applyValues(values)
	}

	/**
	 * Which MadMapper answers, told by where its active bank is (/cues, /timelines or /show), and its banks.
	 * Undefined when it has none of the three. Throws when nothing answers.
	 */
	private async detectVersion(): Promise<{ version: MadMapperVersion; banks: string[] } | undefined> {
		const others = Object.values(DIALECTS).filter((d) => d !== this.dialect)
		for (const dialect of [this.dialect, ...others]) {
			try {
				const root: OscQueryNode = { CONTENTS: {} }
				graft(root, dialect.activeBankPath, await this.read(dialect.activeBankPath))
				return { version: dialect.version, banks: bankNames(root, dialect) }
			} catch (e) {
				if (!(e instanceof OscQueryMissing)) throw e
			}
		}
		return undefined
	}

	/** The port on which MadMapper says it receives OSC. Undefined when it does not say. */
	private async readOscPort(): Promise<number | undefined> {
		try {
			const info = (await this.read('/?HOST_INFO')) as { OSC_PORT?: unknown }
			return typeof info.OSC_PORT === 'number' && info.OSC_PORT > 0 ? info.OSC_PORT : undefined
		} catch {
			return undefined
		}
	}

	/** A connection made with the former MadMapper 5 or MadMapper 6 module has no version yet: keep the one found */
	private adoptVersion(version: MadMapperVersion): void {
		const { dialect: before } = this
		this.config = { ...this.config, madmapperVersion: version }
		this.saveConfig(this.config)
		this.log('info', `${this.dialect.product} found: saved as the version of this connection`)
		if (this.dialect !== before) {
			this.forgetProject()
			this.updateDefinitions()
		}
	}

	/** True when the cues listed in the live setup differ from the ones the presets were built from */
	private cueListChanged(): boolean {
		if (!this.dialect.publishesGrid) return false
		const key = (c: { column?: number; row?: number; name: string; color?: number }): string =>
			`${c.column}/${c.row}/${c.name}/${c.color}`
		return this.structure.banks.some((bank) => {
			const live = this.cues.cellsOf(bank).map(key).sort()
			// names without a position come from by_name, not from the setup
			const known = [...(this.structure.cues[bank] ?? []), ...(this.structure.scenes[bank] ?? [])]
				.filter((c) => c.column !== undefined)
				.map(key)
				.sort()
			return live.join('|') !== known.join('|')
		})
	}

	private setOscQueryConnected(connected: boolean, error?: string): void {
		const state = `${connected}/${this.otherVersion ?? ''}/${this.otherOscPort ?? ''}`
		if (state === this.connectionState) return
		this.connectionState = state
		const wasConnected = this.oscQueryConnected
		this.oscQueryConnected = connected
		if (!connected) {
			this.log('warn', `MadMapper OSC Query not reachable: ${error ?? 'unknown error'}`)
			this.updateStatus(
				InstanceStatus.ConnectionFailure,
				'OSC Query not reachable (check its port, the same as the OSC input port): commands are still sent, but lists and feedbacks are not updated',
			)
		} else {
			const { host, port } = this.queryTarget
			if (!wasConnected) this.log('info', `Connected to MadMapper OSC Query on ${host}:${port}`)
			if (this.otherVersion) {
				const message = `This is ${DIALECTS[this.otherVersion].product}, but the connection is set to ${this.dialect.product}: change the MadMapper version in its settings`
				this.log('warn', message)
				this.updateStatus(InstanceStatus.UnknownWarning, message)
			} else if (this.otherOscPort) {
				const { oscPort } = resolveTargets(this.config)
				const message = `MadMapper receives OSC on port ${this.otherOscPort}, but commands are sent to port ${oscPort}: change the OSC input port in the settings`
				this.log('warn', message)
				this.updateStatus(InstanceStatus.UnknownWarning, message)
			} else {
				this.updateStatus(InstanceStatus.Ok)
			}
		}
		this.scheduleRefresh()
	}

	/** Force an immediate full read of the project (used by the "Refresh" action) */
	async refreshFromOscQuery(): Promise<void> {
		if (!this.config.oscQueryEnabled) return
		if (this.pollTimer) clearTimeout(this.pollTimer)
		this.pollCount = 0
		await this.poll()
	}

	// ---------------------------------------------------------------------------
	// Cue state (see src/cues.ts)

	cueIsPlaying(t: CueTarget): boolean {
		return this.cues.cueIsPlaying(t)
	}

	columnIsPlaying(bank: string, column: number): boolean {
		return this.cues.columnIsPlaying(bank, column)
	}

	bankIsPlaying(bank: string): boolean {
		return this.cues.bankIsPlaying(bank)
	}

	lastCueOf(bank: string): string {
		return this.cues.lastCueOf(bank)
	}

	playingCuesOf(bank: string): string[] {
		return this.cues.playingCuesOf(bank)
	}

	noteCueStarted(target: Started): void {
		this.log('debug', `Started ${'scene' in target ? cueLabel(target) : `column ${target.column}`}`)
		this.cues.started(target)
		this.scheduleRefresh()
	}

	forgetStarted(bank?: string): void {
		this.cues.stopped(bank)
		this.scheduleRefresh()
	}

	// ---------------------------------------------------------------------------
	// OSC feedback listener

	private setupFeedbackListener(): void {
		const port = this.config.feedbackPort
		if (!port) return
		try {
			const socket = this.createSharedUdpSocket('udp4', (message) => {
				try {
					const values = new Map<string, JsonValue>()
					for (const msg of decodeOsc(message)) {
						const value = argsToValue(msg.args)
						if (value !== undefined) values.set(msg.address, value)
					}
					this.applyValues(values)
				} catch (e) {
					this.log('debug', `Ignored malformed OSC packet: ${String(e)}`)
				}
			})
			socket.on('error', (err) => {
				this.log('error', `OSC feedback port ${port}: ${err.message}`)
			})
			socket.bind(port, undefined, () => {
				this.log('info', `Listening for OSC feedback on port ${port}`)
			})
			this.feedbackSocket = socket
		} catch (e) {
			this.log('error', `Could not open OSC feedback port ${port}: ${String(e)}`)
		}
	}

	// ---------------------------------------------------------------------------
	// State

	private applyValues(values: Map<string, JsonValue>): void {
		let changed = false
		for (const [path, value] of values) {
			const previous = this.state.get(path)
			if (previous === undefined || JSON.stringify(previous) !== JSON.stringify(value)) {
				this.state.set(path, value)
				changed = true
			}
		}
		if (changed) this.scheduleRefresh()
	}

	getValue(path: string): JsonValue | undefined {
		return this.state.get(path)
	}

	getBool(path: string): boolean {
		return isTruthy(this.state.get(path))
	}

	/** Range declared by MadMapper for a parameter, or the fallback */
	rangeOf(path: string, fallback: [number, number]): [number, number] {
		return this.ranges.get(path) ?? fallback
	}

	getNumber(path: string): number | undefined {
		let value = this.state.get(path)
		if (Array.isArray(value)) value = value[0]
		if (typeof value === 'boolean') return value ? 1 : 0
		const n = Number(value)
		return value === null || value === undefined || value === '' || !Number.isFinite(n) ? undefined : n
	}

	getParam(path: string): ParamInfo | undefined {
		return this.paramIndex.get(path)
	}

	/** Optimistic update: remember what we just sent so toggles and feedbacks react immediately */
	setLocal(path: string, value: JsonValue): void {
		this.sentAt.set(path, Date.now())
		this.applyValues(new Map([[path, value]]))
	}

	private scheduleRefresh(): void {
		if (this.refreshTimer) return
		this.refreshTimer = setTimeout(() => {
			this.refreshTimer = undefined
			this.refreshNow()
		}, 30)
	}

	private refreshNow(): void {
		UpdateVariableValues(this)
		this.checkAllFeedbacks()
	}

	// ---------------------------------------------------------------------------
	// Sending

	sendOsc(path: string, args: OSCMetaArgument[] = []): void {
		if (!path.startsWith('/')) {
			this.log('warn', `Invalid OSC address "${path}"`)
			return
		}
		const { host, oscPort: port } = resolveTargets(this.config)
		this.log('debug', `OSC ${path} ${args.map((a) => `${a.type}:${String(a.value)}`).join(' ')}`)
		this.oscSend(host, port, path, args)
		this.lastSent = path
		UpdateVariableValues(this, true)
	}

	sendTrigger(path: string): void {
		this.sendOsc(path, this.config.triggerArg === 'one' ? [{ type: 'i', value: 1 }] : [])
	}

	sendBool(path: string, value: boolean): void {
		this.sendOsc(path, [boolArg(value, this.config.boolType)])
		this.setLocal(path, value)
	}

	sendFloat(path: string, value: number): void {
		this.sendOsc(path, [{ type: 'f', value }])
		this.setLocal(path, value)
	}

	sendInt(path: string, value: number): void {
		this.sendOsc(path, [{ type: 'i', value: Math.round(value) }])
		this.setLocal(path, Math.round(value))
	}

	sendString(path: string, value: string): void {
		this.sendOsc(path, [{ type: 's', value }])
		this.setLocal(path, value)
	}

	/** on / off / toggle helper for boolean parameters */
	sendSwitch(path: string, mode: unknown): void {
		const value = mode === 'on' ? true : mode === 'off' ? false : !this.getBool(path)
		this.sendBool(path, value)
	}
}
