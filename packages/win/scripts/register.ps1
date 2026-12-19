# Registers the Microsoft Store sample as a loose MSIX layout with the Partner Center identity from .env.local (needs Developer Mode); -Pack builds an MSIX for upload instead, -Example packages the Tauri example app instead of the native sample.
param([switch]$Pack, [switch]$Example, [string]$Version)
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$envFile = Join-Path $root ".env.local"
# Values are loaded, never printed.
if (Test-Path $envFile) {
  foreach ($line in Get-Content $envFile) {
    if ($line -match '^\s*(OPENIAP_MS_[A-Z_]+|OPENIAP_IAPKIT_API_KEY|OPENIAP_IAPKIT_BASE_URL)=(.*)$') { Set-Item "env:$($Matches[1])" $Matches[2].Trim() }
  }
}
foreach ($name in "OPENIAP_MS_IDENTITY_NAME", "OPENIAP_MS_IDENTITY_PUBLISHER", "OPENIAP_MS_PUBLISHER_DISPLAY_NAME") {
  if (-not (Get-Item "env:$name" -ErrorAction SilentlyContinue).Value) { throw "$name is not set; copy it from Partner Center > Product identity into .env.local" }
}
$identity = $env:OPENIAP_MS_IDENTITY_NAME

# The Store accepts only a.b.c.0 for an upload; a dev registration takes any four-part version.
if ($Pack) {
  if ($Version -notmatch '^\d+\.\d+\.\d+\.0$') { throw "-Pack needs -Version a.b.c.0 (the Store requires the fourth part to be 0), higher than the last submission" }
} elseif (-not $Version) {
  $Version = "0.1.0.0"
} elseif ($Version -notmatch '^\d+\.\d+\.\d+\.\d+$') {
  throw "-Version must have four numeric parts, like 0.1.0.0"
}

# The manifest architecture follows the toolchain's host target, so the exe and the manifest always agree.
$hostTarget = (rustc -vV | Select-String '^host: (.+)$').Matches[0].Groups[1].Value
$arch = switch -Regex ($hostTarget) { '^x86_64-' { "x64" } '^aarch64-' { "arm64" } '^i686-' { "x86" } default { throw "unsupported Rust host target $hostTarget" } }

$crate = $root
$buildProfile = if ($Pack) { "release" } else { "debug" }
if ($Example) {
  # A packaged build started without SERVER_URL has no sample server, so the page is embedded in the app; build.rs rebuilds the app when dist changes.
  node (Join-Path (Split-Path $root) "web\scripts\export-page.ts") (Join-Path $root "Example\dist")
  if ($LASTEXITCODE -ne 0) { throw "exporting the web page failed (run bun install in the repository root first)" }
  $dist = Get-Item (Join-Path $root "Example\dist\index.html")
  $exeName = "openiap-win-example.exe"
  $alias = "openiap-win-example.exe"
  $description = "OpenIAP Windows example app"
  $kind = "example"
  $cargoArgs = @("build", "--manifest-path", (Join-Path $root "Example\Cargo.toml"))
  $exeDir = Join-Path $root "Example\target\$buildProfile"
} else {
  $exeName = "store_sample.exe"
  $alias = "openiap-store-sample.exe"
  $description = "OpenIAP Microsoft Store sample"
  $kind = "sample"
  $cargoArgs = @("build", "--manifest-path", (Join-Path $crate "Cargo.toml"), "--example", "store_sample",
    # The package declares no Visual C++ runtime, so the sample carries its own; the Tauri example already does.
    "--config", "target.$hostTarget.rustflags=['-C', 'target-feature=+crt-static']")
  $exeDir = Join-Path $crate "target\$buildProfile\examples"
}
if ($Pack) { $cargoArgs += "--release" }
cargo @cargoArgs
if ($LASTEXITCODE -ne 0) { throw "cargo build failed" }
$exe = Get-Item (Join-Path $exeDir $exeName) -ErrorAction SilentlyContinue
if (-not $exe) { throw "$exeName ($buildProfile) not found in $exeDir" }
Write-Output "exe  $($exe.FullName) built $($exe.LastWriteTime.ToString('s'))"
if ($Example) { Write-Output "page $($dist.FullName) exported $($dist.LastWriteTime.ToString('s'))" }

if (-not $Pack) {
  # Windows refuses a dev registration that is not higher than an installed Store version of the same identity.
  $installed = Get-AppxPackage -Name $identity | Where-Object { -not $_.IsDevelopmentMode }
  foreach ($package in $installed) {
    if ([version]$package.Version -ge [version]$Version) {
      throw "The Store-installed $($package.Name) $($package.Version) is not older than -Version $Version, so Windows will refuse this registration. Uninstall it (Settings > Apps, or Remove-AppxPackage $($package.PackageFullName)) or pass a higher -Version."
    }
  }
  # Removing an earlier loose registration closes its app, which otherwise locks the layout; the same version with other contents is also refused (0x80073CFB).
  Get-AppxPackage -Name $identity | Where-Object IsDevelopmentMode | Remove-AppxPackage
}

$layout = Join-Path $crate $(if ($Pack) { "target\appx-pack" } else { "target\appx" })
if (Test-Path $layout) { Remove-Item -Recurse -Force $layout }
New-Item -ItemType Directory -Force (Join-Path $layout "Assets") | Out-Null
Copy-Item $exe.FullName (Join-Path $layout $exeName) -Force
Get-ChildItem $exe.Directory -Filter *.dll | Copy-Item -Destination $layout -Force

# Plain placeholder logos; the manifest requires them.
Add-Type -AssemblyName System.Drawing
foreach ($size in 44, 50, 150) {
  $bitmap = New-Object System.Drawing.Bitmap $size, $size
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.Clear([System.Drawing.Color]::FromArgb(255, 37, 99, 235))
  $bitmap.Save((Join-Path $layout "Assets\Logo$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose(); $bitmap.Dispose()
}

$escape = { param($value) [System.Security.SecurityElement]::Escape($value) }
# The Store rejects a DisplayName other than the reserved app name.
$displayName = if ($env:OPENIAP_MS_DISPLAY_NAME) { $env:OPENIAP_MS_DISPLAY_NAME } else { $description }
$manifest = @"
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:uap5="http://schemas.microsoft.com/appx/manifest/uap/windows10/5"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap uap5 rescap">
  <Identity Name="$(& $escape $identity)" Publisher="$(& $escape $env:OPENIAP_MS_IDENTITY_PUBLISHER)" Version="$Version" ProcessorArchitecture="$arch" />
  <Properties>
    <DisplayName>$(& $escape $displayName)</DisplayName>
    <PublisherDisplayName>$(& $escape $env:OPENIAP_MS_PUBLISHER_DISPLAY_NAME)</PublisherDisplayName>
    <Logo>Assets\Logo50.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Resources>
    <Resource Language="en-us" />
  </Resources>
  <Applications>
    <Application Id="StoreSample" Executable="$exeName" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="$(& $escape $displayName)" Description="$description"
        BackgroundColor="transparent" Square150x150Logo="Assets\Logo150.png" Square44x44Logo="Assets\Logo44.png" />
      <Extensions>
        <uap5:Extension Category="windows.appExecutionAlias" Executable="$exeName" EntryPoint="Windows.FullTrustApplication">
          <uap5:AppExecutionAlias>
            <uap5:ExecutionAlias Alias="$alias" />
          </uap5:AppExecutionAlias>
        </uap5:Extension>
      </Extensions>
    </Application>
  </Applications>
  <Capabilities>
    <rescap:Capability Name="runFullTrust" />
  </Capabilities>
</Package>
"@
[System.IO.File]::WriteAllText((Join-Path $layout "AppxManifest.xml"), $manifest, (New-Object System.Text.UTF8Encoding($false)))

if ($Pack) {
  $makeappx = if ($env:MAKEAPPX) { $env:MAKEAPPX } else { "makeappx.exe" }
  if (-not (Get-Command $makeappx -ErrorAction SilentlyContinue)) { throw "makeappx.exe not found; put the Windows SDK bin folder on PATH or set MAKEAPPX to its full path" }
  $sha = git -C $root rev-parse --short HEAD
  if ($LASTEXITCODE -ne 0) { throw "git rev-parse failed" }
  $dirty = if (git -C $root status --porcelain) { "-dirty" } else { "" }
  $msix = Join-Path $crate "target\$identity-$Version-$kind-$sha$dirty.msix"
  & $makeappx pack /o /d $layout /p $msix
  if ($LASTEXITCODE -ne 0) { throw "makeappx pack failed" }
  Write-Output "packed $msix ($arch, unsigned; Partner Center signs it)"
  return
}
try {
  Add-AppxPackage -Register (Join-Path $layout "AppxManifest.xml") -ForceApplicationShutdown
} catch {
  if ($installed) { throw "Registration failed while the Store-installed $(($installed | Select-Object -First 1).Version) of this identity is present; uninstall it first. $_" }
  throw
}
$package = Get-AppxPackage -Name $identity | Where-Object IsDevelopmentMode
$usage = if ($Example) { $alias } else { "$alias [--auto] [--purchase]" }
Write-Output "registered $($package.PackageFamilyName) $Version; run: $usage"
if ($Example) {
  # The alias keeps the caller's environment; a Store or Start-menu launch has none, so IAPKit stays off there.
  $iapkit = if ($env:OPENIAP_IAPKIT_API_KEY) { "found in .env.local; set them in the shell that runs $alias" } else { "not set; verification stays off" }
  Write-Output "IAPKit (OPENIAP_IAPKIT_API_KEY, OPENIAP_IAPKIT_BASE_URL): $iapkit"
}
