import { type Package } from '@dep-mgr/share'
import { type LockFile } from '../../constants'
import { type ParsePackagesFunction } from './share'
import { readFileSync } from 'graceful-fs'
import { ParserError, ParserErrorCode } from '../../error/parser-error'
import nameFromFolder from '@npmcli/name-from-folder'
import { chain, includes, isEmpty, isNull, isString, isUndefined, split, startsWith } from 'lodash'

interface PartialNpmLockFile {
  lockfileVersion: number
}

interface NpmLockFilePackageEntry {
  name?: string
  version?: string
  link?: boolean
}

interface PartialNpmLockFileV2OrV3 {
  lockfileVersion: number
  packages?: Record<string, NpmLockFilePackageEntry>
}

const isNodeModulesPath = (key: string): boolean => {
  return startsWith(key, 'node_modules/') || includes(key, '/node_modules/')
}

const parseNpmLockFileV2OrV3 = (parsed: PartialNpmLockFileV2OrV3): Package[] => {
  if (isUndefined(parsed.packages)) {
    return []
  }

  return chain(parsed.packages)
    .keys()
    .filter((key) => {
      if (isEmpty(key) || !isNodeModulesPath(key)) {
        return false
      }
      const entry = parsed.packages?.[key]
      return !isUndefined(entry) && entry.link !== true && isString(entry.version)
    })
    .map((key): Package | null => {
      const entry = parsed.packages?.[key] as NpmLockFilePackageEntry
      const fullname = isString(entry.name) && !isEmpty(entry.name)
        ? entry.name
        : nameFromFolder(key)
      if (isNull(fullname) || isEmpty(fullname)) {
        return null
      }

      const organization = startsWith(fullname, '@')
        ? split(fullname, '/', 2)[0]
        : undefined
      const name = startsWith(fullname, '@')
        ? split(fullname, '/', 2)[1]
        : fullname
      const version = entry.version as string

      return {
        organization,
        name,
        version
      }
    })
    .filter((pkg): pkg is Package => !isNull(pkg))
    .uniqBy((pkg) => `${pkg.organization ?? ''}/${pkg.name}@${pkg.version}`)
    .value()
}

export const parsePackages: ParsePackagesFunction = async (
  lockFile: LockFile,
  lockFilePath: string
  // eslint-disable-next-line @typescript-eslint/require-await
): Promise<Package[]> => {
  const lockFileContent = readFileSync(lockFilePath, { encoding: 'utf-8' })
  const parsed = JSON.parse(lockFileContent) as PartialNpmLockFile

  const version = parsed.lockfileVersion
  if (version === 2 || version === 3) {
    return parseNpmLockFileV2OrV3(parsed as PartialNpmLockFileV2OrV3)
  }

  throw new ParserError(ParserErrorCode.UNSUPPORTED_NPM_LOCK_FILE)
}
