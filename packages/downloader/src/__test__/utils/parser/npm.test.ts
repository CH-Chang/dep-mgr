import { size } from 'lodash'
import fs from 'graceful-fs'
import os from 'os'
import path from 'path'
import { LockFile } from '../../../constants'
import { parsePackages } from '../../../utils/parser/npm'

const withTempLockfile = async (
  content: string,
  fn: (lockFilePath: string) => Promise<void>
): Promise<void> => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dep-mgr-npm-test-'))
  const lockFilePath = path.join(tmpDir, 'package-lock.json')
  try {
    fs.writeFileSync(lockFilePath, content, 'utf8')
    await fn(lockFilePath)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

describe('測試 npm lockfile 解析器', (): void => {
  it('測試 npm lockfile 解析', async (): Promise<void> => {
    expect.assertions(1)

    const lockFile = LockFile.NpmLockFile
    const lockFilePath = path.resolve(
      __dirname,
      'cases',
      'npm',
      'case1',
      'package-lock.json'
    )

    const packages = await parsePackages(lockFile, lockFilePath)

    expect(size(packages)).toBeGreaterThan(0)
  })

  it('測試 npm lockfileVersion 3 解析、alias、workspace 與去重', async (): Promise<void> => {
    expect.assertions(1)

    const lockfileV3 = JSON.stringify({
      name: 'npm-v3-test',
      version: '1.0.0',
      lockfileVersion: 3,
      requires: true,
      packages: {
        '': {
          name: 'npm-v3-test',
          version: '1.0.0'
        },
        'packages/my-ws': {
          name: 'my-ws',
          version: '1.0.0'
        },
        'packages/my-ws/node_modules/picocolors': {
          version: '1.1.0'
        },
        'node_modules/@types/node': {
          version: '26.0.0'
        },
        'node_modules/nested/node_modules/@types/node': {
          version: '26.0.0'
        },
        'node_modules/my-lodash': {
          name: 'lodash',
          version: '4.17.21'
        },
        'node_modules/my-ws': {
          resolved: 'packages/my-ws',
          link: true
        }
      }
    })

    await withTempLockfile(lockfileV3, async (lockFilePath) => {
      const packages = await parsePackages(LockFile.NpmLockFile, lockFilePath)
      expect(packages).toStrictEqual([
        { organization: undefined, name: 'picocolors', version: '1.1.0' },
        { organization: '@types', name: 'node', version: '26.0.0' },
        { organization: undefined, name: 'lodash', version: '4.17.21' }
      ])
    })
  })

  it('測試不支援的 npm lockfileVersion 會拋出錯誤', async (): Promise<void> => {
    expect.assertions(1)

    const lockfileV1 = JSON.stringify({
      name: 'npm-v1-test',
      lockfileVersion: 1
    })

    await withTempLockfile(lockfileV1, async (lockFilePath) => {
      await expect(parsePackages(LockFile.NpmLockFile, lockFilePath)).rejects.toThrow('Unsupported npm lockfile')
    })
  })
})
