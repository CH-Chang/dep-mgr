import { type Package } from '@dep-mgr/share'
import { type LockFile } from '../../constants'
import { type ParsePackagesFunction } from './share'
import { ParserError, ParserErrorCode } from '../../error/parser-error'
import {
  chain,
  includes,
  isEmpty,
  isFunction,
  isNil,
  isNull,
  isObject,
  isUndefined,
  keys,
  noop,
  parseInt,
  split,
  startsWith,
  toLower
} from 'lodash'
import { parse as dependencyPathParseV2 } from '@pnpm/dependency-path2'
import { parse as dependencyPathParseV5 } from '@pnpm/dependency-path5'
import path from 'path'
import fs from 'graceful-fs'
import yaml from 'yaml'

const NON_REGISTRY_PROTOCOLS = new Set([
  'npm',
  'file',
  'link',
  'workspace',
  'catalog',
  'patch',
  'http',
  'https',
  'git',
  'git+http',
  'git+https',
  'git+ssh',
  'git+file',
  'ssh',
  'github',
  'gitlab',
  'bitbucket',
  'aqua',
  'gh-release',
  'jsr',
  'tarball'
])

const NAMED_REGISTRY_KEY_PATTERN = /^(?:(@[^/]+\/[^@]+)|([^@/]+))@([a-zA-Z0-9._-]+):([^(\s]+)(?:\(.*\))?$/
const SEMVER_LIKE_PATTERN = /^\d+\.\d+\.\d+/

interface LockfileReaderModule {
  readWantedLockfile: (
    pkgPath: string,
    opts: { ignoreIncompatible: boolean }
  ) => Promise<{ packages?: Record<string, unknown> } | null>
}

interface LoggerModule {
  default?: unknown
}

const normalizeModernPackageKey = (rawKey: string): string | null => {
  const withoutLeadingSlash = startsWith(rawKey, '/') ? rawKey.slice(1) : rawKey
  const namedRegistryMatch = NAMED_REGISTRY_KEY_PATTERN.exec(withoutLeadingSlash)

  if (!isNull(namedRegistryMatch)) {
    const [, scopedName, unscopedName, qualifier, rawVersion] = namedRegistryMatch
    if (NON_REGISTRY_PROTOCOLS.has(toLower(qualifier))) {
      return null
    }
    if (!SEMVER_LIKE_PATTERN.test(rawVersion)) {
      return null
    }
    const pkgName = scopedName ?? unscopedName
    return `${pkgName}@${rawVersion}`
  }

  // Strip peer dependency suffix (e.g. pkg@1.2.3(peer@file:../peer)) before checking protocol
  // so that non-registry peer dependencies do not falsely discard a valid registry package.
  const peerSuffixIdx = withoutLeadingSlash.indexOf('(')
  const basePath = peerSuffixIdx >= 0
    ? withoutLeadingSlash.slice(0, peerSuffixIdx)
    : withoutLeadingSlash
  const separatorSearchStart = startsWith(basePath, '@') ? 1 : 0
  const versionSepIdx = basePath.indexOf('@', separatorSearchStart)
  if (versionSepIdx > separatorSearchStart) {
    const versionPart = basePath.slice(versionSepIdx + 1)
    const protocolMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(versionPart)
    if (!isNull(protocolMatch) && NON_REGISTRY_PROTOCOLS.has(toLower(protocolMatch[1]))) {
      return null
    }
  }

  return withoutLeadingSlash
}

const parseModernPackageKeys = (packageKeys: string[]): Package[] => {
  return chain(packageKeys)
    .map((k) => normalizeModernPackageKey(k))
    .filter((k): k is string => !isNull(k))
    .map((k) => dependencyPathParseV5(k))
    .filter(
      ({ name, version }) => !isUndefined(name) && !isUndefined(version)
    )
    .map(({ name, version }) => {
      const hasOrg = includes(name, '@')
      return {
        organization: hasOrg ? split(name, '/', 2)[0] : undefined,
        name: hasOrg ? split(name, '/', 2)[1] : (name as string),
        version: version as string
      }
    })
    .uniqBy((pkg) => `${pkg.organization ?? ''}/${pkg.name}@${pkg.version}`)
    .value()
}

interface ParsedLockfileDoc {
  lockfileVersion?: string | number
  packages?: Record<string, unknown>
}

const parseLockfileDocuments = (content: string): ParsedLockfileDoc[] => {
  const docs = yaml.parseAllDocuments(content)
  const parsedDocs: ParsedLockfileDoc[] = []

  for (const doc of docs) {
    if (!isEmpty(doc.errors)) {
      throw new ParserError(ParserErrorCode.PARSE_PNPM_LOCK_FILE_ERROR)
    }
    const jsDoc: unknown = doc.toJS()
    if (isObject(jsDoc) && !isNull(jsDoc)) {
      parsedDocs.push(jsDoc as ParsedLockfileDoc)
    }
  }

  return parsedDocs
}

const getLockfileVersion = (docs: ParsedLockfileDoc[]): string => {
  let version = '6.0'
  for (const doc of docs) {
    if (!isNil(doc.lockfileVersion)) {
      version = String(doc.lockfileVersion)
    }
  }
  return version
}

export const parsePackages: ParsePackagesFunction = async (
  lockFile: LockFile,
  lockFilePath: string
): Promise<Package[]> => {
  let docs: ParsedLockfileDoc[] = []
  try {
    const content = fs.readFileSync(lockFilePath, 'utf8')
    docs = parseLockfileDocuments(content)
  } catch (err) {
    if (err instanceof ParserError) {
      throw err
    }
    // Let legacy loader handle missing/unreadable files consistently
  }

  const lockfileVersion = getLockfileVersion(docs)
  const majorVersion = parseInt(lockfileVersion)
  const isV5 = majorVersion < 6

  if (isV5) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const logger = require('@pnpm/logger') as LoggerModule
    if (!isFunction(logger.default)) {
      logger.default = () => noop
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { readWantedLockfile } = require('@pnpm/lockfile-file5') as LockfileReaderModule
    const parsed = await readWantedLockfile(path.dirname(lockFilePath), { ignoreIncompatible: false })

    if (isNull(parsed)) {
      throw new ParserError(ParserErrorCode.PARSE_PNPM_LOCK_FILE_ERROR)
    }

    const { packages } = parsed
    if (isUndefined(packages)) {
      return []
    }

    // @pnpm/dependency-path after v2.1.7 drop support for pnpm lockfile version 5
    // https://github.com/pnpm/pnpm/blob/main/packages/dependency-path/CHANGELOG.md#217
    return chain(packages)
      .keys()
      .map((k) => dependencyPathParseV2(k))
      .filter(
        ({ name, version }) => !isUndefined(name) && !isUndefined(version)
      )
      .map(({ host, name, version }) => {
        const hasOrg = includes(name, '@')
        return {
          organization: hasOrg ? split(name, '/', 2)[0] : host,
          name: hasOrg ? split(name, '/', 2)[1] : (name as string),
          version: version as string
        }
      })
      .uniqBy((pkg) => `${pkg.organization ?? ''}/${pkg.name}@${pkg.version}`)
      .value()
  }

  // Handle single-doc v6-v9, multi-doc v9 (pnpm v11/v12 configDependencies / packageManagerDependencies),
  // and experimental v13 (pnpm v12.19+ lockfileVersion: '13.0') via multi-document YAML parsing.
  if (isEmpty(docs)) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { readWantedLockfile } = require('@pnpm/lockfile-file9') as LockfileReaderModule
    const parsed = await readWantedLockfile(path.dirname(lockFilePath), { ignoreIncompatible: false })
    if (isNull(parsed)) {
      throw new ParserError(ParserErrorCode.PARSE_PNPM_LOCK_FILE_ERROR)
    }
    const { packages } = parsed
    if (isUndefined(packages)) {
      return []
    }
    return parseModernPackageKeys(keys(packages))
  }

  const allPackageKeys: string[] = []
  for (const doc of docs) {
    if (isObject(doc.packages) && !isNull(doc.packages)) {
      allPackageKeys.push(...keys(doc.packages))
    }
  }

  if (isEmpty(allPackageKeys)) {
    return []
  }

  return parseModernPackageKeys(allPackageKeys)
}
