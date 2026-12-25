# 🔄 @dep-mgr/cli - dependency package manager

![License](https://img.shields.io/github/license/CH-Chang/dep-mgr)
![Github last commit (branch)](https://img.shields.io/github/last-commit/CH-Chang/dep-mgr/main)
![npm](https://img.shields.io/npm/v/%40dep-mgr%2Fcli)
![npm download](https://img.shields.io/npm/dt/%40dep-mgr/cli)

English | [繁體中文](README.md) | [简体中文](README_ZH_CN.md)

---

## What is "dep-mgr - dependency package manager"?

"dep-mgr - dependency package manager" provides the following two features:

- Download dependency packages according to npm/pnpm/yarn lockfile from the specified registry.
- Push all dependency packages from a specified directory to a specified registry.

The above two features allow you to download all the dependency packages needed for your project to local and push them back to a specified private registry, so that package machines that only have access to a specific registry can download the dependencies needed for your project.

## Environment Requirement

- Node.js ^26.15.1

## Installation

```bash
npm i -g @dep-mgr/cli
```

## Usage

- Download dependency packages according to lockfile

  ```bash
  dep-mgr download -h

  # Usage: dep-mgr-download [options]
  #
  # Options:
  #   -r, --registry <string>             Specific download packages from which registry
  #   -s, --scope-registry <scope=url>    Specific download packages for a scope from which registry (repeatable, overrides .npmrc)
  #   -o, --outDir <string>               Specific download packages to which directory
  #   -d, --depMgr <string>               Specific current project use which dependency manager
  #   -h, --help                          display help for command
  ```

- publish dependency package from specified directory to specified registry

  ```bash
  dep-mgr publish -h

  # Usage: dep-mgr-publish [options]
  #
  # Options:
  #   -r, --registry <string>             Specific publish packages to which registry
  #   -s, --scope-registry <scope=url>    Specific publish packages for a scope to which registry (repeatable, overrides .npmrc)
  #   -o, --pkgDir <string>               Specific publish packages directory
  #   -h, --help                          display help for command
  ```

## Contribution

We are loving to you to contribute to this repository.
See the detail of contribution methods and specification under [CONTRIBUTING](CONTRIBUTING_EN.md)

## License

dep-mgr - dependency package manager Based on MIT license, licensed under [LICENSE](LICENSE)
