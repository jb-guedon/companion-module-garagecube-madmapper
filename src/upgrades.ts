import type { CompanionStaticUpgradeScript } from '@companion-module/base'
import type { ModuleConfig } from './common/config.js'

/** Never change an entry once released, only add at the end */
export const UpgradeScripts: CompanionStaticUpgradeScript<ModuleConfig>[] = []
