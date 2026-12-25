import {
  type Package,
  type ScopedRegistries,
  DEFAULT_OUT_DIR,
  resolveRegistryConfig
} from '@dep-mgr/share'
import { type DepMgr, type LockFile } from './constants'
import { detectDepMgr, detectLockFile } from './utils/detector'
import { parsePackages } from './utils/parser'
import { download as innerDownload } from './utils/downloader'

interface Options {
  depMgr?: DepMgr
  registry?: string
  scopedRegistries?: ScopedRegistries
  outDir?: string
  callbacks?: {
    depMgrDetected?: (denMgr: DepMgr) => void
    lockFileDetected?: (lockFile: LockFile) => void
    lockFileParsed?: (packages: Package[]) => void
    packageDownloadSuccess?: (aPackage: Package) => void
    packageDownloadFail?: (aPackage: Package) => void
  }
}

export const download = async (options: Options): Promise<void> => {
  const callbacks = options.callbacks

  const registryConfig = resolveRegistryConfig({
    registry: options.registry,
    scopedRegistries: options.scopedRegistries
  })
  const outDir = options.outDir ?? DEFAULT_OUT_DIR

  const depMgr = options.depMgr ?? detectDepMgr()
  callbacks?.depMgrDetected?.(depMgr)

  const lockFile = detectLockFile(depMgr)
  callbacks?.lockFileDetected?.(lockFile)

  const packages = await parsePackages(lockFile)
  callbacks?.lockFileParsed?.(packages)

  await innerDownload(
    packages,
    registryConfig,
    outDir,
    callbacks?.packageDownloadSuccess,
    callbacks?.packageDownloadFail
  )
}

export * from './constants'
