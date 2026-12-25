import { type LocalPackage } from './constants'
import {
  type ScopedRegistries,
  DEFAULT_PKG_DIR,
  resolveRegistryConfig
} from '@dep-mgr/share'
import { parsePkgDir } from './utils/parser'
import { publish as innerPublish } from './utils/publisher'
import { createWorkspace, removeWorkspace } from './utils/workspace'

interface Options {
  registry?: string
  scopedRegistries?: ScopedRegistries
  pkgDir?: string
  callbacks?: {
    pkgDirParsed?: (localPackages: LocalPackage[]) => void
    publishPackageSkipped?: (localPackage: LocalPackage) => void
    publishPackageSuccess?: (localPackage: LocalPackage) => void
    publishPackageFail?: (LocalPackage: LocalPackage) => void
  }
}

export const publish = async (options: Options): Promise<void> => {
  const callbacks = options.callbacks
  const registryConfig = resolveRegistryConfig({
    registry: options.registry,
    scopedRegistries: options.scopedRegistries
  })
  const pkgDir = options.pkgDir ?? DEFAULT_PKG_DIR

  const localPackages = parsePkgDir(pkgDir)
  callbacks?.pkgDirParsed?.(localPackages)

  const workspace = createWorkspace(
    registryConfig.defaultRegistry,
    registryConfig.scopedRegistries
  )

  try {
    await innerPublish(
      workspace,
      localPackages,
      registryConfig,
      callbacks?.publishPackageSkipped,
      callbacks?.publishPackageSuccess,
      callbacks?.publishPackageFail
    )
  } finally {
    removeWorkspace(workspace)
  }
}

export * from './constants'
