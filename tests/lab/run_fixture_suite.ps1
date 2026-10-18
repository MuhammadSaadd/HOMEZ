$ErrorActionPreference = 'Stop'

$env:NEXT_PUBLIC_SUPABASE_URL = 'https://homex-offline-fixture.supabase.co'
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = 'offline-anon-key-not-real'
$env:SUPABASE_SERVICE_ROLE_KEY = 'offline-service-key-not-real'
$env:NEXT_PUBLIC_APP_URL = 'http://localhost:4000'
$env:ADMIN_USERNAME = 'localtester'
$env:ADMIN_PASSWORD = 'local-only-test-password-123'
$env:ADMIN_SESSION_SECRET = 'local-only-session-secret-0123456789abcdef0123456789'
$env:ADMIN_BASE_PATH = '/control-room-localtest'
$env:NEXT_PUBLIC_ADMIN_BASE_PATH = '/control-room-localtest'
$env:BASE = 'http://localhost:4000'

npm.cmd run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$server = Start-Process -FilePath 'npm.cmd' -ArgumentList @('run', 'start', '--', '-p', '4000') -PassThru -WindowStyle Hidden
try {
  $ready = $false
  for ($attempt = 0; $attempt -lt 60; $attempt += 1) {
    try {
      Invoke-WebRequest -Uri $env:BASE -UseBasicParsing -TimeoutSec 2 | Out-Null
      $ready = $true
      break
    } catch {
      Start-Sleep -Milliseconds 500
    }
  }
  if (-not $ready) { throw 'homeX test server did not become ready on port 4000.' }
  python tests/lab/verify.py
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  if ($server -and -not $server.HasExited) {
    Stop-Process -Id $server.Id -Force
  }
}
