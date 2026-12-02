# DeTrim

Video and music editor for Windows, macOS and Linux, by Novyn. Made by Alex.
Website and downloads: https://detrim.vercel.app

## Download
| System | File |
|---|---|
| Windows 10 and 11 | [DeTrim-Setup.exe](https://github.com/jsnebs273-art/detrim/releases/latest/download/DeTrim-Setup.exe) |
| macOS, Apple Silicon and Intel | [DeTrim.dmg](https://github.com/jsnebs273-art/detrim/releases/latest/download/DeTrim.dmg) |
| Linux (Ubuntu, Debian, Mint) | [DeTrim.deb](https://github.com/jsnebs273-art/detrim/releases/latest/download/DeTrim.deb) |
| Linux (most distributions) | [DeTrim.AppImage](https://github.com/jsnebs273-art/detrim/releases/latest/download/DeTrim.AppImage) |

Installed copies update themselves from the Releases page.

## How a release is made
Every push to `main` builds the installers on real Windows, macOS and Linux machines, installs each one and checks that DeTrim starts (Actions tab).
To publish a version: change `version` in `package.json`, then push a tag:
```
git tag v1.0.1 && git push origin v1.0.1
```
When all three install tests pass, the installers and the update files (`latest*.yml`) go to a new release.

## What is in here
- `app/`: the editor itself (HTML, CSS and JavaScript).
- `main.js`, `preload.js`: the Electron shell: windows, the built-in browser, downloads, sign-in links (`detrim://`) and updates.
- `build/`: icons, installer pictures and the licence shown by the Windows installer.

## Signing (before a big launch)
- Windows: without a code signing certificate, SmartScreen shows "Windows protected your PC" (More info, Run anyway). Add a certificate as `CSC_LINK` and `CSC_KEY_PASSWORD` secrets.
- macOS: the app is signed ad hoc, so macOS asks before the first open (right-click the app, Open; or System Settings, Privacy and Security, Open Anyway). With an Apple Developer ID, remove `"identity": "-"` from `package.json`, add the `CSC_LINK`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` secrets and set `"notarize": true`. Self-updating on Mac needs this signature too; until then Mac users get a Download button when a new version is out.

## Local builds
`npm install`, then `npm start` to run it, or `npm run dist:linux`, `npm run dist:win`, `npm run dist:mac`.

Copyright 2026 Novyn. All rights reserved, except the open-source parts listed in the app under Settings, Legal, Licences.
