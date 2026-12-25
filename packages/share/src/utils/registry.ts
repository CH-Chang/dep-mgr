import fs from 'fs'
import path from 'path'
import { endsWith, isEmpty, isUndefined, split, startsWith, toLower, trim, trimEnd } from 'lodash'
import { DEFAULT_REGISTRY } from '../constants'

export type ScopedRegistries = Record<string, string>

export interface ParsedNpmrcRegistries {
  registry?: string
  scopedRegistries: ScopedRegistries
}

export interface RegistryConfig {
  defaultRegistry: string
  scopedRegistries: ScopedRegistries
}

export interface ResolveRegistryConfigOptions {
  registry?: string
  scopedRegistries?: ScopedRegistries
  cwd?: string
}

const stripWrappingQuotes = (value: string): string => {
  if (
    value.length >= 2 &&
    ((startsWith(value, '"') && endsWith(value, '"')) ||
      (startsWith(value, "'") && endsWith(value, "'")))
  ) {
    return trim(value.slice(1, -1))
  }
  return value
}

const SCOPE_PATTERN = /^@[^/:\s]+$/

export const normalizeScope = (scope: string): string => {
  const trimmed = toLower(trim(scope))
  return startsWith(trimmed, '@') ? trimmed : `@${trimmed}`
}

export const normalizeRegistryUrl = (registry: string): string => {
  const trimmed = trim(registry)
  try {
    const parsed = new URL(trimmed)
    const normalizedPath = trimEnd(parsed.pathname, '/')
    parsed.pathname = isEmpty(normalizedPath) ? '/' : normalizedPath
    const result = parsed.toString()
    return isEmpty(parsed.search) && isEmpty(parsed.hash) ? trimEnd(result, '/') : result
  } catch {
    return trimEnd(trimmed, '/')
  }
}

export const parseNpmrcRegistries = (content: string): ParsedNpmrcRegistries => {
  let registry: string | undefined
  const scopedRegistries: ScopedRegistries = {}

  const lines = split(content, /\r?\n/)
  for (const rawLine of lines) {
    const line = trim(rawLine)
    if (isEmpty(line) || startsWith(line, '#') || startsWith(line, ';')) {
      continue
    }

    const eqIndex = line.indexOf('=')
    if (eqIndex <= 0) {
      continue
    }

    const key = trim(line.slice(0, eqIndex))
    const value = stripWrappingQuotes(trim(line.slice(eqIndex + 1)))
    if (isEmpty(value)) {
      continue
    }

    if (key === 'registry') {
      registry = value
      continue
    }

    const scopedMatch = /^(@[^/:]+):registry$/i.exec(key)
    if (scopedMatch !== null) {
      const scope = normalizeScope(scopedMatch[1])
      scopedRegistries[scope] = value
    }
  }

  return {
    registry,
    scopedRegistries
  }
}

export const readNpmrcRegistries = (cwd: string = process.cwd()): ParsedNpmrcRegistries => {
  const npmrcPath = path.resolve(cwd, '.npmrc')
  if (!fs.existsSync(npmrcPath)) {
    return {
      scopedRegistries: {}
    }
  }

  const content = fs.readFileSync(npmrcPath, 'utf8')
  return parseNpmrcRegistries(content)
}

export const parseScopeRegistryOption = (
  optionValue: string
): { scope: string, registry: string } => {
  const eqIndex = optionValue.indexOf('=')
  if (eqIndex <= 0) {
    throw new Error(
      `Invalid scope registry "${optionValue}". Expected format: @scope=https://registry.example.com/`
    )
  }

  const rawScope = trim(optionValue.slice(0, eqIndex))
  const rawRegistry = stripWrappingQuotes(trim(optionValue.slice(eqIndex + 1)))
  if (isEmpty(rawScope) || isEmpty(rawRegistry)) {
    throw new Error(
      `Invalid scope registry "${optionValue}". Expected format: @scope=https://registry.example.com/`
    )
  }

  const normalizedScope = normalizeScope(rawScope)
  if (normalizedScope.length <= 1 || !SCOPE_PATTERN.test(normalizedScope)) {
    throw new Error(
      `Invalid scope "${rawScope}" in "${optionValue}". Expected format: @scope=https://registry.example.com/`
    )
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(rawRegistry)
  } catch {
    throw new Error(
      `Invalid registry URL "${rawRegistry}" in "${optionValue}". Expected an http(s) URL.`
    )
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error(
      `Invalid registry protocol "${parsedUrl.protocol}" in "${optionValue}". Expected http: or https:.`
    )
  }

  return {
    scope: normalizedScope,
    registry: rawRegistry
  }
}

export const normalizeScopedRegistries = (
  scopedRegistries?: ScopedRegistries
): ScopedRegistries => {
  const normalized: ScopedRegistries = {}
  if (isUndefined(scopedRegistries)) {
    return normalized
  }

  for (const [scope, url] of Object.entries(scopedRegistries)) {
    const trimmedUrl = trim(url)
    if (!isEmpty(trim(scope)) && !isEmpty(trimmedUrl)) {
      normalized[normalizeScope(scope)] = trimmedUrl
    }
  }

  return normalized
}

export const resolveRegistryConfig = (
  options?: ResolveRegistryConfigOptions
): RegistryConfig => {
  const npmrc = readNpmrcRegistries(options?.cwd)
  const cliScoped = normalizeScopedRegistries(options?.scopedRegistries)
  const cliDefault = isUndefined(options?.registry) ? undefined : trim(options?.registry)
  const defaultRegistry = !isUndefined(cliDefault) && !isEmpty(cliDefault)
    ? cliDefault
    : (npmrc.registry ?? DEFAULT_REGISTRY)

  return {
    defaultRegistry,
    scopedRegistries: {
      ...npmrc.scopedRegistries,
      ...cliScoped
    }
  }
}

export const resolvePackageRegistry = (
  config: RegistryConfig,
  organization?: string
): string => {
  if (!isUndefined(organization) && !isEmpty(trim(organization))) {
    const scopedRegistry = config.scopedRegistries[normalizeScope(organization)]
    if (!isUndefined(scopedRegistry)) {
      return scopedRegistry
    }
  }

  return config.defaultRegistry
}
