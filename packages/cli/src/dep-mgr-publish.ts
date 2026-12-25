import commander from 'commander'
import { isEmpty, isError, isUndefined, size } from 'lodash'
import {
  type ScopedRegistries,
  parseScopeRegistryOption
} from '@dep-mgr/share'
import { type LocalPackage, publish } from '@dep-mgr/publisher'
import cliProgress from 'cli-progress'
import chalk from 'chalk'

const collectScopeRegistry = (
  value: string,
  previous: ScopedRegistries
): ScopedRegistries => {
  try {
    const { scope, registry } = parseScopeRegistryOption(value)
    return {
      ...previous,
      [scope]: registry
    }
  } catch (err) {
    throw new commander.InvalidArgumentError(
      isError(err) ? err.message : String(err)
    )
  }
}

async function main (): Promise<void> {
  commander.program
    .option(
      '-r, --registry <string>',
      'Specific publish packages to which registry'
    )
    .option(
      '-s, --scope-registry <scope=url>',
      'Specific publish packages for a scope to which registry (repeatable, overrides .npmrc)',
      collectScopeRegistry,
      {}
    )
    .option('-o, --pkgDir <string>', 'Specific publish packages directory')

  await commander.program.parseAsync()

  const registry = commander.program.getOptionValue('registry') as
    | string
    | undefined
  const scopedRegistries = commander.program.getOptionValue(
    'scopeRegistry'
  ) as ScopedRegistries
  const pkgDir = commander.program.getOptionValue('pkgDir') as
    | string
    | undefined

  console.log(
    chalk.yellow(
      '\nWARN: SHOULD CONFIG NPM AUTHORIZATION WITH BELOW COMMAND BEFORE PUBLISH\n' +
        '   "npm adduser --registry=[registry]"\n'
    )
  )

  const progressBar = new cliProgress.SingleBar(
    {},
    cliProgress.Presets.shades_classic
  )

  const successPackages: LocalPackage[] = []
  const failPackages: LocalPackage[] = []
  const skipPackages: LocalPackage[] = []

  const pkgDirParsed = (localPackages: LocalPackage[]): void => {
    const localPackageCount = size(localPackages)
    progressBar.start(localPackageCount, 0)
  }

  const publishPackageSkipped = (localPackage: LocalPackage): void => {
    skipPackages.push(localPackage)
    progressBar.increment()
  }

  const publishPackageSuccess = (localPackage: LocalPackage): void => {
    successPackages.push(localPackage)
    progressBar.increment()
  }

  const publishPackageFail = (localPackage: LocalPackage): void => {
    failPackages.push(localPackage)
    progressBar.increment()
  }

  await publish({
    registry,
    scopedRegistries,
    pkgDir,
    callbacks: {
      pkgDirParsed,
      publishPackageSkipped,
      publishPackageSuccess,
      publishPackageFail
    }
  })

  progressBar.stop()

  console.log(
    chalk.green(`Publish Success with ${size(successPackages)} packages\n`)
  )

  for (const aPackage of successPackages) {
    const { organization, name, version } = aPackage
    console.log(
      chalk.green(
        ` - ${
          isUndefined(organization) ? '' : `${organization}/`
        }${name}@${version}`
      )
    )
  }

  console.log('\n')

  if (!isEmpty(skipPackages)) {
    console.log(
      chalk.blue(`Publish skip with ${size(skipPackages)} packages\n`)
    )

    for (const aPackage of skipPackages) {
      const { organization, name, version } = aPackage
      console.log(
        chalk.blue(
          ` - ${
            isUndefined(organization) ? '' : `${organization}/`
          }${name}@${version}`
        )
      )
    }
  }

  console.log('\n')

  if (!isEmpty(failPackages)) {
    console.log(chalk.red(`Publish fail with ${size(failPackages)} packages\n`))

    for (const aPackage of failPackages) {
      const { organization, name, version } = aPackage
      console.log(
        chalk.red(
          ` - ${
            isUndefined(organization) ? '' : `${organization}/`
          }${name}@${version}`
        )
      )
    }

    console.log('\n')
  }
}

void main()
