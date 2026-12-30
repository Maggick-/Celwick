# Build native installers

These targets turn a packaged desktop directory into an installer. The portable ZIP downloads are separate. The project tests generate and inspect the plans on any host. A plan checks that the expected input files exist. It does not demonstrate that a particular compiler, certificate, operating system or installer works.

## Windows x64

Start in a fresh checkout on Windows with Node.js 24 and [Inno Setup 6.3 or later](https://jrsoftware.org/inno-setup/downloads). If the compiler is outside the usual Inno Setup 6 location, set `ISCC` to the trusted compiler's absolute path or put `ISCC.exe` on PATH.

```powershell
npm ci
npm test
npm run package -- x64
npm run package:installer -- x64 --plan
npm run package:installer -- x64
```

The plan generates a reviewable `.iss` in `dist/<version>/`. The build uses [Inno Setup's command-line compiler](https://jrsoftware.org/inno-setup/documentation/topic_compilercmdline.htm). It creates a per-user setup executable with a Start menu entry and an uninstaller. The default install location is the user's local Programs folder. The recipe copies the x64 desktop folder and license, has no post-install commands and leaves user projects outside the installation.

For a signed release, sign the packaged Celwick executable using your release process first. Have Windows SDK SignTool on PATH. Set `CELWICK_WINDOWS_THUMBPRINT` to the 40-hex-digit identifier of your code-signing certificate in the current user's certificate store. Set `CELWICK_TIMESTAMP_URL` to your trusted HTTPS timestamp endpoint. Add `--sign` to the installer command. The build checks the application signature, signs the installer and uninstaller, and then verifies the installer. These checks use [Microsoft SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool) and [Inno Setup SignTool](https://jrsoftware.org/inno-setup/documentation/topic_setup_signtool.htm).

## macOS

Use a Mac with Xcode command line tools. The example targets Apple silicon. Replace both occurrences of `arm64` with `x64` for Intel.

```sh
npm ci
npm test
npm run package -- arm64
npm run package:installer -- arm64
```

The native command checks the main executable's architecture and builds a component package for `/Applications` with [Apple's pkgbuild](https://developer.apple.com/documentation/devicemanagement/installing-packages). The cross-assembled preview ZIPs are outside this workflow.

For distribution, provide a hardened, signed app with a Developer ID Application identity first. Set `CELWICK_MAC_INSTALLER` to a configured Developer ID Installer identity in your keychain. The `--sign` option verifies the existing app, signs and timestamps the package, and checks its signature. The build does not create a certificate or alter your app's entitlements.

**Only use `--sign --notarize` when you intend to upload the package to Apple.** Set `CELWICK_NOTARY_PROFILE` to a saved notarytool keychain profile. This extra step waits for the submission, staples the ticket and verifies it. See [Apple's notarization workflow](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow).

## Before publishing

Run `node --test test/installer.test.js` to check both plans. Each successful native compilation produces a `Celwick-<version>-<target>-Setup` executable or package and a SHA-256 sidecar in the versioned output directory. Record the OS, compiler version, architecture and signing status for each artifact. Keep certificates and account credentials out of the checkout.

On a clean test machine, check installation, launch, save and reopen a copy of an older scene, export a short movie, then test upgrade and removal. Verify both the saved project and recovery history survive removal. Record any gatekeeper warnings and verify the final checksums before publishing an installer. Local plan tests cannot substitute for these checks.
