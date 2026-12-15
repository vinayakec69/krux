$ErrorActionPreference = "Stop"

npm run build
npx cap sync android

if (-not $env:JAVA_HOME) {
    Write-Host "JAVA_HOME is not set; using default system Java."
}

Push-Location android
try {
    ./gradlew assembleDebug
} finally {
    Pop-Location
}
