import fs from 'graceful-fs'
import os from 'os'
import path from 'path'
import { type ScopedRegistries, normalizeScopedRegistries } from '@dep-mgr/share'
import { nanoid } from 'nanoid'
import { rimrafSync } from 'rimraf'

export const createWorkspace = (
  registry: string,
  scopedRegistries?: ScopedRegistries
): string => {
  const tmpDir = os.tmpdir()
  const workspaceDir = path.resolve(tmpDir, nanoid())
  fs.mkdirSync(workspaceDir, { recursive: true })

  try {
    const lines: string[] = [`registry=${registry}`]
    const normalizedScoped = normalizeScopedRegistries(scopedRegistries)
    for (const [scope, scopedRegistry] of Object.entries(normalizedScoped)) {
      lines.push(`${scope}:registry=${scopedRegistry}`)
    }

    const npmrcPath = path.resolve(workspaceDir, '.npmrc')
    fs.writeFileSync(npmrcPath, `${lines.join('\n')}\n`, 'utf8')
    return workspaceDir
  } catch (err) {
    removeWorkspace(workspaceDir)
    throw err
  }
}

export const removeWorkspace = (workspaceDir: string): void => {
  if (fs.existsSync(workspaceDir)) {
    rimrafSync(workspaceDir)
  }
}
