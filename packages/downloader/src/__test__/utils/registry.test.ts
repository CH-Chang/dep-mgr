import fs from 'graceful-fs'
import os from 'os'
import path from 'path'
import {
  DEFAULT_REGISTRY,
  joinPackageUrl,
  normalizeRegistryUrl,
  parseNpmrcRegistries,
  parseScopeRegistryOption,
  resolvePackageRegistry,
  resolveRegistryConfig
} from '@dep-mgr/share'

describe('測試 registry 與 .npmrc 解析工具', (): void => {
  it('解析 .npmrc 中的預設與 scope registry', (): void => {
    expect.assertions(1)

    const content = `
# comment
; another comment
registry=https://registry.example.com/
@my-org:registry="https://private.example.com/npm/"
@OtherOrg:registry='https://other.example.com/'
//private.example.com/:_authToken=secret
node-version=26.15.1
`
    expect(parseNpmrcRegistries(content)).toStrictEqual({
      registry: 'https://registry.example.com/',
      scopedRegistries: {
        '@my-org': 'https://private.example.com/npm/',
        '@otherorg': 'https://other.example.com/'
      }
    })
  })

  it('解析 CLI scope-registry 參數並支援 query string 中的等號', (): void => {
    expect.assertions(5)

    expect(parseScopeRegistryOption('my-org=https://private.example.com/?token=abc')).toStrictEqual({
      scope: '@my-org',
      registry: 'https://private.example.com/?token=abc'
    })

    expect(() => parseScopeRegistryOption('invalid')).toThrow('Invalid scope registry')
    expect(() => parseScopeRegistryOption('@scope=')).toThrow('Invalid scope registry')
    expect(() => parseScopeRegistryOption('@=https://example.com/')).toThrow('Invalid scope')
    expect(() => parseScopeRegistryOption('@a/b=https://example.com/')).toThrow('Invalid scope')
  })

  it('驗證優先順序為 CLI > .npmrc > 預設 registry', (): void => {
    expect.assertions(4)

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dep-mgr-npmrc-test-'))
    try {
      fs.writeFileSync(
        path.join(tmpDir, '.npmrc'),
        [
          'registry=https://npmrc-default.example.com/',
          '@a:registry=https://npmrc-a.example.com/',
          '@b:registry=https://npmrc-b.example.com/'
        ].join('\n'),
        'utf8'
      )

      const config = resolveRegistryConfig({
        cwd: tmpDir,
        registry: 'https://cli-default.example.com/',
        scopedRegistries: {
          '@A': 'https://cli-a.example.com/'
        }
      })

      expect(resolvePackageRegistry(config, '@a')).toBe('https://cli-a.example.com/')
      expect(resolvePackageRegistry(config, '@b')).toBe('https://npmrc-b.example.com/')
      expect(resolvePackageRegistry(config, '@c')).toBe('https://cli-default.example.com/')
      expect(resolvePackageRegistry(config, undefined)).toBe('https://cli-default.example.com/')
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it('空字串 CLI registry 會 fallback 到 .npmrc 或預設 registry', (): void => {
    expect.assertions(3)

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dep-mgr-npmrc-fallback-'))
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dep-mgr-empty-test-'))
    try {
      fs.writeFileSync(
        path.join(tmpDir, '.npmrc'),
        'registry=https://npmrc-default.example.com/\n',
        'utf8'
      )

      const npmrcFallback = resolveRegistryConfig({ cwd: tmpDir, registry: '   ' })
      expect(npmrcFallback.defaultRegistry).toBe('https://npmrc-default.example.com/')

      const defaultFallback = resolveRegistryConfig({ cwd: emptyDir })
      expect(defaultFallback.defaultRegistry).toBe(DEFAULT_REGISTRY)
      expect(defaultFallback.scopedRegistries).toStrictEqual({})
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
      fs.rmSync(emptyDir, { recursive: true, force: true })
    }
  })

  it('正確正規化 registry URL 與拼接含 query string 的下載網址', (): void => {
    expect.assertions(4)

    expect(normalizeRegistryUrl('https://registry.npmjs.org/')).toBe('https://registry.npmjs.org')
    expect(normalizeRegistryUrl('https://registry.npmjs.org')).toBe('https://registry.npmjs.org')
    expect(joinPackageUrl('https://private.example.com/?token=abc', '@my-org', 'lib', '1.2.3')).toBe(
      'https://private.example.com/@my-org/lib/-/lib-1.2.3.tgz?token=abc'
    )
    expect(joinPackageUrl('https://private.example.com/npm?token=abc', undefined, 'lodash', '4.17.21')).toBe(
      'https://private.example.com/npm/lodash/-/lodash-4.17.21.tgz?token=abc'
    )
  })
})
