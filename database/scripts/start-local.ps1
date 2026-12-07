$ErrorActionPreference = 'Stop'

$databaseDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dataDir = Join-Path $databaseDir 'data'
$envPath = Join-Path $databaseDir '.env'
$logPath = Join-Path $databaseDir 'postgres.log'

function Find-PostgresTool([string]$name) {
  $tool = Get-Command $name -ErrorAction SilentlyContinue
  if (-not $tool) {
    throw "PostgreSQL tool '$name' was not found on PATH. Install PostgreSQL server tools and retry."
  }
  return $tool.Source
}

function Get-EnvValue([string]$content, [string]$name) {
  $line = $content -split "`r?`n" | Where-Object { $_ -match "^\s*$([regex]::Escape($name))=" } | Select-Object -First 1
  if (-not $line) { return $null }
  return ($line -split '=', 2)[1].Trim().Trim('"').Trim("'")
}

$initdb = Find-PostgresTool 'initdb'
$pgCtl = Find-PostgresTool 'pg_ctl'
$pgIsReady = Find-PostgresTool 'pg_isready'
$psql = Find-PostgresTool 'psql'
$config = $null

if (Test-Path $envPath) {
  $config = Get-Content $envPath -Raw
}

$hasExistingData = Test-Path (Join-Path $dataDir 'PG_VERSION')
if (-not $config) {
  if ($hasExistingData) {
    throw 'Existing database files were found without database/.env. Restore the local credentials before starting; data was not changed.'
  }

  $password = & node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))"
  if ($LASTEXITCODE -ne 0 -or -not $password) {
    throw 'Could not generate a local PostgreSQL password.'
  }
  $escapedPassword = [uri]::EscapeDataString($password)
  $config = @"
POSTGRES_USER=dclub
POSTGRES_DB=dclub
POSTGRES_PASSWORD=$password
DATABASE_URL=postgresql://dclub:$escapedPassword@127.0.0.1:5432/dclub
"@
  [System.IO.File]::WriteAllText($envPath, $config + "`r`n", [System.Text.UTF8Encoding]::new($false))
}

$icacls = Find-PostgresTool 'icacls'
$currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
& $icacls $envPath /inheritance:r /grant:r "${currentUser}:(F)" | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw 'Could not restrict access to database/.env.'
}

$user = Get-EnvValue $config 'POSTGRES_USER'
$database = Get-EnvValue $config 'POSTGRES_DB'
$password = Get-EnvValue $config 'POSTGRES_PASSWORD'
if (-not $user -or -not $database -or -not $password) {
  throw 'database/.env must define POSTGRES_USER, POSTGRES_DB, and POSTGRES_PASSWORD.'
}
if ($user -notmatch '^[A-Za-z_][A-Za-z0-9_]*$' -or $database -notmatch '^[A-Za-z_][A-Za-z0-9_]*$') {
  throw 'POSTGRES_USER and POSTGRES_DB must contain only simple SQL identifiers.'
}

if (-not $hasExistingData) {
  New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
  $passwordFile = Join-Path $env:TEMP "dclub-postgres-password-$([guid]::NewGuid().ToString('N')).txt"
  try {
    [System.IO.File]::WriteAllText($passwordFile, $password, [System.Text.UTF8Encoding]::new($false))
    & $initdb --pgdata $dataDir --username $user --auth-local=scram-sha-256 --auth-host=scram-sha-256 --pwfile $passwordFile --encoding=UTF8
    if ($LASTEXITCODE -ne 0) {
      throw "PostgreSQL initialization failed with exit code $LASTEXITCODE."
    }
  } finally {
    Remove-Item -LiteralPath $passwordFile -Force -ErrorAction SilentlyContinue
  }
}

& $pgCtl --pgdata $dataDir status *> $null
if ($LASTEXITCODE -ne 0) {
  & $pgCtl --pgdata $dataDir --log $logPath --options '-h 127.0.0.1 -p 5432' --wait start
  if ($LASTEXITCODE -ne 0) {
    throw "PostgreSQL failed to start. Check $logPath."
  }
}

$previousPassword = $env:PGPASSWORD
$env:PGPASSWORD = $password
try {
  $databaseExists = & $psql --host 127.0.0.1 --port 5432 --username $user --dbname postgres --tuples-only --no-align --command "SELECT 1 FROM pg_database WHERE datname = '$database'"
  if ($LASTEXITCODE -ne 0) {
    throw 'Could not inspect local PostgreSQL databases.'
  }
  if ($databaseExists -notcontains '1') {
    & $psql --host 127.0.0.1 --port 5432 --username $user --dbname postgres --command "CREATE DATABASE `"$database`" OWNER `"$user`""
    if ($LASTEXITCODE -ne 0) {
      throw "Could not create the local database '$database'."
    }
  }
} finally {
  $env:PGPASSWORD = $previousPassword
}

& $pgIsReady --host 127.0.0.1 --port 5432 --username $user --dbname $database
if ($LASTEXITCODE -ne 0) {
  throw 'PostgreSQL started but did not become ready on 127.0.0.1:5432.'
}

Write-Output "Local PostgreSQL is ready at 127.0.0.1:5432/$database."
