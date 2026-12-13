$ErrorActionPreference = "Stop"

$appPath = Join-Path (Get-Location) "frontend-web/src/App.tsx"
if (-not (Test-Path $appPath)) {
    throw "App.tsx not found. Run this script from the SMART-PARKING-2.0 project root."
}

$content = Get-Content $appPath -Raw

$importLine = 'import ManagementPage, {`r`n  ManagementModuleKey,`r`n} from "./pages/ManagementPages";'
if ($content -notmatch 'from "\./pages/ManagementPages";') {
    $anchor = 'import SensorsPage from "./pages/SensorsPage";'
    if (-not $content.Contains($anchor)) {
        throw "Could not locate the SensorsPage import. Add the ManagementPage import manually using docs/App.tsx-integration-patch.md."
    }
    $content = $content.Replace($anchor, $anchor + "`r`n" + $importLine.Replace('`r`n', "`r`n"))
}

$oldFallback = @'
          ) : (

            <div className="coming-soon panel">

              <div className="coming-icon">
                <SlidersHorizontal size={32} />
              </div>

              <h2>{activePage}</h2>

              <p>
                This module is being developed.
                It will be connected to the SMART PARKING backend.
              </p>

              <button
                className="primary-button"
                onClick={() => navigate("Dashboard")}
              >
                Return to Dashboard
              </button>

            </div>

          )}
'@

$newFallback = @'
          ) : (

            <ManagementPage page={activePage as ManagementModuleKey} />

          )}
'@

if ($content.Contains($oldFallback)) {
    $content = $content.Replace($oldFallback, $newFallback)
} elseif ($content -notmatch '<ManagementPage page=\{activePage as ManagementModuleKey\} />') {
    throw "Could not locate the exact placeholder branch. No App.tsx changes were written. Use docs/App.tsx-integration-patch.md for manual integration."
}

Set-Content -Path $appPath -Value $content -Encoding UTF8
Write-Host "Management pages integrated into App.tsx."
Write-Host "Existing Dashboard, Parking and Sensors branches were preserved."
