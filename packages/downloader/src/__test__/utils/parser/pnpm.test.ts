import { filter, reject, size } from 'lodash'
import fs from 'graceful-fs'
import os from 'os'
import path from 'path'
import { LockFile } from '../../../constants'
import { parsePackages } from '../../../utils/parser/pnpm'

const withTempLockfile = async (
  content: string,
  fn: (lockFilePath: string) => Promise<void>
): Promise<void> => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dep-mgr-pnpm-test-'))
  const lockFilePath = path.join(tmpDir, 'pnpm-lock.yaml')
  try {
    fs.writeFileSync(lockFilePath, content, 'utf8')
    await fn(lockFilePath)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

describe('測試 pnpm lockfile 解析器', (): void => {
  it('測試 pnpm lockfile 解析', async (): Promise<void> => {
    expect.assertions(1)

    const lockFile = LockFile.PnpmLockFile
    const lockFilePath = path.resolve(__dirname, 'cases', 'pnpm', 'case1', 'pnpm-lock.yaml')

    const packages = await parsePackages(lockFile, lockFilePath)

    expect(size(packages)).toBeGreaterThan(0)
  })

  it('測試解析舊版 (v5) pnpm-lock.yaml', async (): Promise<void> => {
    expect.assertions(3)

    const lockFile = LockFile.PnpmLockFile
    const lockFilePath = path.resolve(__dirname, '../cases/detector/case4/pnpm-lock.yaml')

    const packages = await parsePackages(lockFile, lockFilePath)
    const withOrg = reject(packages, { organization: undefined })
    const withoutOrg = filter(packages, { organization: undefined })

    expect(packages.length).toBeGreaterThan(0)
    expect(withOrg.length).toBeGreaterThan(0)
    expect(withoutOrg.length).toBeGreaterThan(0)
  }, 15000)

  it('測試解析 pnpm v11/v12 多文件 (multi-document) YAML', async (): Promise<void> => {
    expect.assertions(1)

    const multiDocYaml = `---
lockfileVersion: '9.0'
importers:
  .:
    configDependencies: {}
    packageManagerDependencies:
      pnpm:
        specifier: 12.30.1
        version: 12.30.1
packages:
  pnpm@12.30.1:
    resolution: {integrity: sha512-abc}
  lodash@4.17.21:
    resolution: {integrity: sha512-dup}
snapshots:
  pnpm@12.30.1: {}
  lodash@4.17.21: {}
---
lockfileVersion: '9.0'
settings:
  autoInstallPeers: true
importers:
  .:
    dependencies:
      '@types/node':
        specifier: ^26.0.0
        version: 26.0.0
      lodash:
        specifier: ^4.17.21
        version: 4.17.21
packages:
  '@types/node@26.0.0':
    resolution: {integrity: sha512-node}
  lodash@4.17.21:
    resolution: {integrity: sha512-dup}
snapshots:
  '@types/node@26.0.0': {}
  lodash@4.17.21: {}
`

    await withTempLockfile(multiDocYaml, async (lockFilePath) => {
      const packages = await parsePackages(LockFile.PnpmLockFile, lockFilePath)
      expect(packages).toStrictEqual([
        { organization: undefined, name: 'pnpm', version: '12.30.1' },
        { organization: undefined, name: 'lodash', version: '4.17.21' },
        { organization: '@types', name: 'node', version: '26.0.0' }
      ])
    })
  })

  it('測試解析實驗性 v13 JSON-like 格式 (tab 縮排、trailing comma、with)', async (): Promise<void> => {
    expect.assertions(1)

    const v13Yaml = `{
\t"lockfileVersion": "13.0",
\t"settings": {
\t\t"autoInstallPeers": true,
\t},
\t"projects": {
\t\t".": {
\t\t\t"dependencies": {
\t\t\t\t"react": { "specifier": "^19.0.0", "version": "19.0.0", },
\t\t\t},
\t\t},
\t},
\t"packages": {
\t\t"react@19.0.0": {
\t\t\t"resolution": { "integrity": "sha512-react", },
\t\t\t"dependencies": { "scheduler": "0.25.0", },
\t\t},
\t\t"@scope/ui@1.2.3": {
\t\t\t"resolution": { "integrity": "sha512-ui", },
\t\t\t"with": { "react": "19.0.0", },
\t\t},
\t\t"scheduler@0.25.0": {
\t\t\t"resolution": { "integrity": "sha512-scheduler", },
\t\t},
\t},
}
`

    await withTempLockfile(v13Yaml, async (lockFilePath) => {
      const packages = await parsePackages(LockFile.PnpmLockFile, lockFilePath)
      expect(packages).toStrictEqual([
        { organization: undefined, name: 'react', version: '19.0.0' },
        { organization: '@scope', name: 'ui', version: '1.2.3' },
        { organization: undefined, name: 'scheduler', version: '0.25.0' }
      ])
    })
  })

  it('測試解析具名 registry、保留含非 registry peer 的套件並略過非 registry 協定', async (): Promise<void> => {
    expect.assertions(1)

    const yamlContent = `lockfileVersion: '9.0'
packages:
  foo@internal:1.2.3:
    resolution: {integrity: sha512-foo}
  '@my-org/bar@private-reg:2.3.4':
    resolution: {integrity: sha512-bar}
  '@my-org/baz@private-reg:3.0.0(react@19.0.0)':
    resolution: {integrity: sha512-baz}
  '/valid-with-file-peer@1.2.3(local@file:../local)':
    resolution: {integrity: sha512-peer}
  '@my-org/valid-with-url-peer@4.5.6(remote@https://example.com/r.tgz)':
    resolution: {integrity: sha512-urlpeer}
  local-pkg@file:../local-pkg:
    resolution: {directory: ../local-pkg, type: directory}
  remote-pkg@https://example.com/pkg.tgz:
    resolution: {tarball: https://example.com/pkg.tgz}
  tool@aqua:jqlang/jq@1.7.1:
    resolution: {integrity: sha512-tool}
  gh-tool@gh-release:cli/cli@2.0.0:
    resolution: {integrity: sha512-gh}
`

    await withTempLockfile(yamlContent, async (lockFilePath) => {
      const packages = await parsePackages(LockFile.PnpmLockFile, lockFilePath)
      expect(packages).toStrictEqual([
        { organization: undefined, name: 'foo', version: '1.2.3' },
        { organization: '@my-org', name: 'bar', version: '2.3.4' },
        { organization: '@my-org', name: 'baz', version: '3.0.0' },
        { organization: undefined, name: 'valid-with-file-peer', version: '1.2.3' },
        { organization: '@my-org', name: 'valid-with-url-peer', version: '4.5.6' }
      ])
    })
  })
})
