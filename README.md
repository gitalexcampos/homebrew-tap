# Oficina CAM for Homebrew

Install [Oficina CAM](https://www.oficinacam.com/) on an Apple Silicon or Intel Mac with [Homebrew](https://brew.sh/). This is the project's own tap. It downloads the matching DMG from the [official releases](https://github.com/gitalexcampos/oficina-cam/releases) and checks its SHA-256.

```sh
brew install --cask gitalexcampos/tap/oficina-cam
```

The app requires macOS 12 or later. Check [Homebrew’s current system requirements](https://docs.brew.sh/Installation) as well. If you already installed the app manually, quit it and back up your work before switching. Homebrew may refuse to overwrite an existing app.

**Opening the app:** Homebrew installation and Apple approval are separate. The current DMGs contain an ad hoc signed app. Gatekeeper may block it. Keep macOS security protections enabled. An installer checksum does not establish Apple notarization.

## Update or remove

The app has its own updater. To update with Homebrew instead, quit the app and run:

```sh
brew update
brew upgrade --cask --greedy gitalexcampos/tap/oficina-cam
```

To remove the app while keeping projects and settings:

```sh
brew uninstall --cask gitalexcampos/tap/oficina-cam
```

## Maintenance

[GitHub Actions](https://github.com/gitalexcampos/homebrew-tap/actions/workflows/verify.yml) checks the latest published stable release every six hours or on manual dispatch. A new version needs both official DMGs, matching GitHub digests and release checksums, and successful lifecycle tests on native Apple Silicon and Intel runners. The publication job rechecks the release and the exact cask digest before updating only the cask. It never repackages the app.

Report installation problems in [Oficina CAM issues](https://github.com/gitalexcampos/oficina-cam/issues). Include your macOS version, processor and Homebrew version.
