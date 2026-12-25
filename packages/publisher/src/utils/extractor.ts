import tar from 'tar-stream'
import fs from 'graceful-fs'
import { Gunzip } from 'minizlib'
import { isEmpty, isString, last, size, split } from 'lodash'

export const extractPackageJsonFromTarball = async (
  location: string
): Promise<string | null> => {
  return await new Promise((resolve, reject) => {
    const extract = tar.extract()
    const readStream = fs.createReadStream(location)
    const gunzip = new Gunzip({})

    let settled = false
    const safeReject = (err: unknown): void => {
      if (!settled) {
        settled = true
        reject(err)
      }
    }

    const safeResolve = (value: string | null): void => {
      if (!settled) {
        settled = true
        resolve(value)
      }
    }

    let chunks: Buffer[] = []
    let level: number = Number.MAX_SAFE_INTEGER

    extract.on('entry', (headers, stream, next) => {
      const entrySplit = split(headers.name, '/')
      const entryLevel = size(entrySplit)
      const fileName = last(entrySplit)

      if (fileName === 'package.json' && entryLevel < level) {
        const entryChunks: Buffer[] = []

        stream.on('data', (chunk: unknown) => {
          if (Buffer.isBuffer(chunk)) {
            entryChunks.push(chunk)
          } else if (chunk instanceof Uint8Array) {
            entryChunks.push(Buffer.from(chunk))
          } else if (isString(chunk)) {
            entryChunks.push(Buffer.from(chunk, 'utf8'))
          }
        })

        stream.on('end', () => {
          chunks = entryChunks
          level = entryLevel
          next()
        })
      } else {
        stream.on('end', () => {
          next()
        })
      }

      stream.on('error', safeReject)
      stream.resume()
    })

    extract.on('finish', () => {
      if (isEmpty(chunks)) {
        safeResolve(null)
        return
      }

      const data = Buffer.concat(chunks).toString('utf8')
      safeResolve(isEmpty(data) ? null : data)
    })

    readStream.on('error', safeReject)
    gunzip.on('error', safeReject)
    extract.on('error', safeReject)

    readStream.pipe(gunzip).pipe(extract as unknown as NodeJS.WritableStream)
  })
}
