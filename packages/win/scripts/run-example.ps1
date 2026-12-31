# Builds the Windows example app, starts stripe listen and the web package's sample server it wraps, and stops both when the window closes.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$web = Join-Path (Split-Path $root) 'web'
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
# The Stripe sandbox's project name (packages/web/README.md "Stripe sandbox").
$stripeProject = if ($env:STRIPE_PROJECT_NAME) { $env:STRIPE_PROJECT_NAME } else { 'openiap-poc' }
$logs = Join-Path $root 'Example\target\logs'

if (-not (Test-Path (Join-Path $web '.env.local'))) { throw 'packages/web/.env.local is missing; see packages/web/README.md "Stripe sandbox".' }
$missing = 'node', 'stripe', 'cargo' | Where-Object { -not (Get-Command $_ -ErrorAction SilentlyContinue) }
if ($missing) { throw "Not on PATH: $($missing -join ', '). See README `"Run it`"." }
# The server and everything pointed at it use one port, also when .env.local changes it.
$port = & node "--env-file-if-exists=$web\.env.local" -p 'process.env.PORT || 8787'
$owner = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($owner) { throw "Port $port is in use by process $($owner.OwningProcess); stop it, or set another PORT in packages/web/.env.local." }
# Store add-on IDs and IAPKit settings for the app; values are loaded, never printed.
$envFile = Join-Path $root '.env.local'
if (Test-Path $envFile) {
  foreach ($line in Get-Content $envFile -Encoding UTF8) {
    if ($line -match '^\s*(OPENIAP_MS_STORE_IDS|OPENIAP_IAPKIT_API_KEY|OPENIAP_IAPKIT_BASE_URL)=(.*)$') { Set-Item "env:$($Matches[1])" $Matches[2].Trim() }
  }
}

Write-Host 'Building the example app...'
node (Join-Path $web 'scripts\export-page.ts') (Join-Path $root 'Example\dist')
if ($LASTEXITCODE) { throw 'exporting the web page failed (run bun install in the repository root first)' }
cargo build --manifest-path (Join-Path $root 'Example\Cargo.toml')
if ($LASTEXITCODE) { throw 'cargo build failed' }
$exe = Get-Item (Join-Path $root 'Example\target\debug\openiap-win-example.exe')
# The dev registration runs its own copy, which this build does not update.
$registered = Get-Item (Join-Path $root 'target\appx\openiap-win-example.exe') -ErrorAction SilentlyContinue
if ($registered -and $registered.LastWriteTime -lt $exe.LastWriteTime) {
  Write-Warning 'The registered copy (target\appx, alias openiap-win-example.exe) is older than this build; run "bun run store:register -Example" to update it.'
}

New-Item -ItemType Directory -Force $logs | Out-Null
$started = @()
$savedEnv = @{}
foreach ($name in 'PORT', 'PUBLIC_URL', 'SANDBOX_RENEWAL', 'SERVER_URL') { $savedEnv[$name] = [Environment]::GetEnvironmentVariable($name) }
try {
  Write-Host "Starting stripe listen (log: $logs\stripe.log)..."
  # Start-Process does not quote its arguments, and a project name can hold a space.
  $stripe = Start-Process (Get-Command stripe).Source -PassThru -WindowStyle Hidden `
    -ArgumentList 'listen', '--project-name', "`"$stripeProject`"", '--forward-to', "localhost:$port/v1/webhooks/stripe", '--events', 'checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,invoice.paid,invoice.payment_failed,subscription_schedule.updated,subscription_schedule.released,subscription_schedule.completed,subscription_schedule.canceled,charge.refunded,charge.dispute.created,charge.dispute.closed' `
    -RedirectStandardOutput "$logs\stripe.log" -RedirectStandardError "$logs\stripe.err.log"
  $started += $stripe

  Write-Host "Starting the web package's sample server on http://localhost:$port ..."
  $env:SANDBOX_RENEWAL = '1'
  $env:PORT = $port
  $env:PUBLIC_URL = "http://localhost:$port"
  $server = Start-Process (Get-Command node).Source -PassThru -NoNewWindow -WorkingDirectory $web `
    -ArgumentList '--env-file-if-exists=.env.local', 'src/server/main.ts'
  $started += $server
  $ready = $false
  $deadline = (Get-Date).AddSeconds(30)
  # Windows tries localhost's IPv6 address for about 2 s first, so a shorter timeout would never see the server.
  while (-not $ready -and -not $server.HasExited -and (Get-Date) -lt $deadline) {
    try { Invoke-WebRequest "http://localhost:$port/v1/products" -UseBasicParsing -TimeoutSec 5 | Out-Null; $ready = $true } catch { Start-Sleep -Milliseconds 500 }
  }
  if (-not $ready) { throw "The sample server did not answer on port $port; see the output above." }
  # Purchases also settle without webhooks, which would hide a missing listener until a refund or dispute.
  $listening = $false
  $deadline = (Get-Date).AddSeconds(30)
  while (-not $listening -and -not $stripe.HasExited -and (Get-Date) -lt $deadline) {
    $listening = [bool](Select-String -Path "$logs\stripe*.log" -Pattern 'Ready!' -SimpleMatch -Quiet)
    if (-not $listening) { Start-Sleep -Milliseconds 500 }
  }
  if (-not $listening) { throw "stripe listen did not become ready; see $logs\stripe.log and stripe.err.log." }

  $env:SERVER_URL = "http://localhost:$port"
  Write-Host 'Opening the Windows example. Close its window to stop.'
  # -Wait would also wait for a browser the app started.
  Start-Process $exe.FullName -PassThru | Wait-Process
} finally {
  $ErrorActionPreference = 'Continue'
  foreach ($name in $savedEnv.Keys) { [Environment]::SetEnvironmentVariable($name, $savedEnv[$name]) }
  foreach ($process in $started | Where-Object { -not $_.HasExited }) { & taskkill.exe /PID $process.Id /T /F | Out-Null }
  # stripe listen prints its webhook signing secret with "Ready!"; the log keeps the line without it.
  foreach ($log in Get-ChildItem "$logs\stripe*.log" -ErrorAction SilentlyContinue) {
    try { [IO.File]::WriteAllText($log.FullName, ([IO.File]::ReadAllText($log.FullName) -replace 'whsec_\w+', 'whsec_***')) }
    catch { Write-Warning "$($log.Name) may still hold the webhook signing secret; delete it." }
  }
  Write-Host 'Stopped stripe listen and the sample server.'
}
