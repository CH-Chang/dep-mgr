import {
  type Package,
  type RegistryConfig,
  joinPackageUrl,
  resolvePackageRegistry
} from '@dep-mgr/share'
import { isNull, map } from 'lodash'
import { requestPackage } from './requestor'
import { joinPackagePath } from './join'
import { savePackage } from './saver'
import pLimit from 'p-limit'

const downloadPackage = async (
  registryConfig: RegistryConfig,
  aPackage: Package,
  outDir: string,
  successCallback?: (aPackage: Package) => void,
  failCallback?: (aPackage: Package) => void
): Promise<void> => {
  const { organization, name, version } = aPackage

  const registry = resolvePackageRegistry(registryConfig, organization)
  const url = joinPackageUrl(registry, organization, name, version)
  const packageBuffer = await requestPackage(url)
  if (isNull(packageBuffer)) {
    failCallback?.(aPackage)
    return
  }

  const location = joinPackagePath(organization, name, version, outDir)
  savePackage(location, packageBuffer)

  successCallback?.(aPackage)
}

export const download = async (
  packages: Package[],
  registryConfig: RegistryConfig,
  outDir: string,
  successCallback?: (aPackage: Package) => void,
  failCallback?: (aPackage: Package) => void
): Promise<void> => {
  const limit = pLimit(10)
  const tasks = map(packages, async (aPackage) => {
    await limit(async () => {
      await downloadPackage(
        registryConfig,
        aPackage,
        outDir,
        successCallback,
        failCallback
      )
    })
  })

  await Promise.all(tasks)
}
