import { type Package } from '@dep-mgr/share'
import { type ParsePackagesFunction } from './share'
import { type LockFile } from '../../constants'
import { ParserError, ParserErrorCode } from '../../error/parser-error'
import { readFileSync } from 'graceful-fs'
import { chain, isNull, isObject, isString, isUndefined, split, startsWith, trim } from 'lodash'
import * as yarnParser from '@yarnpkg/lockfile'
import * as packageNameParser from 'parse-package-name'
import yaml from 'yaml'

interface YarnBerryEntry {
  version?: string
  resolution?: string
}

const YARN_BERRY_NPM_RESOLUTION_PATTERN = /^((?:@[^/]+\/)?[^@]+)@npm:.+$/

const parsePackageNameAndOrg = (fullName: string, version: string): Package => {
  const hasOrg = startsWith(fullName, '@')
  return {
    organization: hasOrg ? split(fullName, '/', 2)[0] : undefined,
    name: hasOrg ? split(fullName, '/', 2)[1] : fullName,
    version
  }
}

const parseYarnBerryLockfile = (parsed: Record<string, unknown>): Package[] => {
  return chain(parsed)
    .keys()
    .filter((key) => key !== '__metadata')
    .map((key) => {
      const entry = parsed[key] as YarnBerryEntry | undefined
      if (!isObject(entry) || isNull(entry) || !isString(entry.version)) {
        return null
      }

      const resolution = isString(entry.resolution)
        ? entry.resolution
        : trim(split(key, ',', 1)[0])
      const npmMatch = YARN_BERRY_NPM_RESOLUTION_PATTERN.exec(resolution)
      if (isNull(npmMatch)) {
        return null
      }

      const fullName = npmMatch[1]
      return parsePackageNameAndOrg(fullName, entry.version)
    })
    .filter((pkg): pkg is Package => !isNull(pkg) && !isUndefined(pkg.version))
    .uniqBy((pkg) => `${pkg.organization ?? ''}/${pkg.name}@${pkg.version}`)
    .value()
}

const isYarnBerryLockfile = (content: string): boolean => {
  return /^__metadata:/m.test(content)
}

export const parsePackages: ParsePackagesFunction = async (
  lockFile: LockFile,
  lockFilePath: string
  // eslint-disable-next-line @typescript-eslint/require-await
): Promise<Package[]> => {
  const lockFileContent = readFileSync(lockFilePath, { encoding: 'utf-8' })

  if (isYarnBerryLockfile(lockFileContent)) {
    let parsedYaml: unknown
    try {
      parsedYaml = yaml.parse(lockFileContent) as unknown
    } catch {
      throw new ParserError(ParserErrorCode.UNSUPPORTED_YARN_LOCK_FILE)
    }

    if (isObject(parsedYaml) && !isNull(parsedYaml)) {
      return parseYarnBerryLockfile(parsedYaml as Record<string, unknown>)
    }
    return []
  }

  const parsed = yarnParser.parse(lockFileContent)
  return chain(parsed.object)
    .map((o, k) => ({ ...packageNameParser.parse(k), version: o.version }))
    .map(({ name, version }) => parsePackageNameAndOrg(name, version))
    .uniqBy((pkg) => `${pkg.organization ?? ''}/${pkg.name}@${pkg.version}`)
    .value()
}
