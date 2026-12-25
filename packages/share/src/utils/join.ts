import { endsWith, isUndefined, startsWith, trimEnd } from 'lodash'

export const joinPackageUrl = (
  registry: string,
  organization: string | undefined,
  name: string,
  version: string
): string => {
  const pathSegments = isUndefined(organization)
    ? [name, '-', `${name}-${version}.tgz`]
    : [organization, name, '-', `${name}-${version}.tgz`]
  const joinedSuffix = pathSegments.join('/')

  try {
    const parsedUrl = new URL(registry)
    const basePath = trimEnd(parsedUrl.pathname, '/')
    parsedUrl.pathname = `${basePath}/${joinedSuffix}`
    return parsedUrl.toString()
  } catch {
    const base = endsWith(registry, '/') ? trimEnd(registry, '/') : registry
    const suffix = startsWith(joinedSuffix, '/') ? joinedSuffix.slice(1) : joinedSuffix
    return `${base}/${suffix}`
  }
}
