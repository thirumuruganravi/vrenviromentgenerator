$ErrorActionPreference = 'Stop'

$secretBytes = New-Object byte[] 32
$random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$random.GetBytes($secretBytes)
$env:JWT_SECRET = [Convert]::ToBase64String($secretBytes)
$env:SPRING_PROFILES_ACTIVE = 'dev'

$maven = Join-Path $env:USERPROFILE '.tools\apache-maven-3.10.3\bin\mvn.cmd'
if (-not (Test-Path $maven)) {
    throw 'Local Maven was not found. Install Maven 3.9+ or update the Maven path in this script.'
}

Push-Location $PSScriptRoot
try {
    & $maven --batch-mode spring-boot:run
}
finally {
    Pop-Location
    Remove-Item Env:\JWT_SECRET -ErrorAction SilentlyContinue
    Remove-Item Env:\SPRING_PROFILES_ACTIVE -ErrorAction SilentlyContinue
}
