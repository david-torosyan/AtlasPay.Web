$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot

try {
    if (!(Test-Path 'ClientApp/node_modules/.bin/vite.cmd')) {
        npm.cmd --prefix ClientApp ci
        if ($LASTEXITCODE) { throw 'UI dependency installation failed.' }
    }
    npm.cmd --prefix ClientApp run build
    if ($LASTEXITCODE) { throw 'UI build failed.' }

    node ClientApp/start-backend.mjs
    if ($LASTEXITCODE) { throw 'AtlasPay.Web failed to run.' }
}
finally {
    Pop-Location
}
