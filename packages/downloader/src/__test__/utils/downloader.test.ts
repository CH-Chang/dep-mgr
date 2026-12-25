import { download } from '../../utils/downloader'
import type * as RequestorModule from '../../utils/requestor'
import { requestPackage } from '../../utils/requestor'
import type * as SaverModule from '../../utils/saver'
import { savePackage } from '../../utils/saver'

jest.mock<typeof RequestorModule>('../../utils/requestor', () => ({
  requestPackage: jest.fn()
}))

jest.mock<typeof SaverModule>('../../utils/saver', () => ({
  savePackage: jest.fn()
}))

describe('測試下載器 scope registry 分流', (): void => {
  it('依據 package organization 選擇對應的 scope registry 或預設 registry', async (): Promise<void> => {
    expect.assertions(5)

    jest.clearAllMocks()
    const mockedRequest = requestPackage as jest.MockedFunction<typeof requestPackage>
    mockedRequest.mockResolvedValue(Buffer.from('tgz'))

    const success = jest.fn()
    const fail = jest.fn()

    await download(
      [
        { organization: '@private', name: 'lib', version: '1.0.0' },
        { organization: '@public', name: 'pkg', version: '2.0.0' },
        { organization: undefined, name: 'lodash', version: '4.17.21' }
      ],
      {
        defaultRegistry: 'https://default.example.com/',
        scopedRegistries: {
          '@private': 'https://private.example.com/'
        }
      },
      'out',
      success,
      fail
    )

    expect(mockedRequest).toHaveBeenCalledWith(
      'https://private.example.com/@private/lib/-/lib-1.0.0.tgz'
    )
    expect(mockedRequest).toHaveBeenCalledWith(
      'https://default.example.com/@public/pkg/-/pkg-2.0.0.tgz'
    )
    expect(mockedRequest).toHaveBeenCalledWith(
      'https://default.example.com/lodash/-/lodash-4.17.21.tgz'
    )
    expect(savePackage).toHaveBeenCalledTimes(3)
    expect(success).toHaveBeenCalledTimes(3)
  })
})
