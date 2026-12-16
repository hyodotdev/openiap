# Starts stripe listen and the sample server, then opens the web example in the default browser; Ctrl+C stops both.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
$env:PATH = "$env:USERPROFILE\.bun\bin;$env:PATH"
$logs = Join-Path (Get-Location) '.data\logs'
$project = if ($env:STRIPE_PROJECT_NAME) { $env:STRIPE_PROJECT_NAME } else { 'openiap-poc' }

if (-not (Test-Path .env.local)) { throw 'packages/web/.env.local is missing; see README "Stripe sandbox".' }
$missing = 'node', 'stripe' | Where-Object { -not (Get-Command $_ -ErrorAction SilentlyContinue) }
if ($missing) { throw "Not on PATH: $($missing -join ', '). See README `"Run it`"." }
# The server and everything pointed at it use one port, also when .env.local changes it.
$port = & node "--env-file-if-exists=.env.local" -p 'process.env.PORT || 8787'
$owner = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($owner) { throw "Port $port is in use by process $($owner.OwningProcess); stop it, or set another PORT in packages/web/.env.local." }

New-Item -ItemType Directory -Force $logs | Out-Null
$started = @()
$savedPort, $savedPublicUrl = $env:PORT, $env:PUBLIC_URL
try {
  Write-Host "Starting stripe listen (log: $logs\stripe.log)..."
  $stripe = Start-Process (Get-Command stripe).Source -PassThru -WindowStyle Hidden `
    -ArgumentList 'listen', '--project-name', $project, '--forward-to', "localhost:$port/v1/webhooks/stripe", '--events', 'checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,invoice.paid,invoice.payment_failed,subscription_schedule.updated,subscription_schedule.released,subscription_schedule.completed,subscription_schedule.canceled,charge.refunded,charge.dispute.created,charge.dispute.closed' `
    -RedirectStandardOutput "$logs\stripe.log" -RedirectStandardError "$logs\stripe.err.log"
  $started += $stripe

  Write-Host "Starting the sample server on http://localhost:$port ..."
  $env:SANDBOX_RENEWAL = '1'
  $env:PORT = $port
  $env:PUBLIC_URL = "http://localhost:$port"
  $server = Start-Process (Get-Command node).Source -PassThru -NoNewWindow `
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

  Start-Process "http://localhost:$port/?account=dev-account"
  Write-Host 'Opened the web example. Press Ctrl+C to stop.'
  while (-not $server.HasExited -and -not $stripe.HasExited) { Start-Sleep -Seconds 1 }
  if ($stripe.HasExited) { throw "stripe listen stopped; see $logs\stripe.log and stripe.err.log." }
} finally {
  $ErrorActionPreference = 'Continue'
  $env:PORT = $savedPort
  $env:PUBLIC_URL = $savedPublicUrl
  foreach ($process in $started | Where-Object { -not $_.HasExited }) { & taskkill.exe /PID $process.Id /T /F | Out-Null }
  Write-Host 'Stopped stripe listen and the sample server.'
}
