# No external dependencies: basic structural + JavaScript syntax smoke check
$ErrorActionPreference = 'Stop'
$htmlPath = Join-Path $PSScriptRoot 'index.html'
$jsPath = Join-Path $PSScriptRoot 'app.js'
$cssPath = Join-Path $PSScriptRoot 'styles.css'
foreach ($p in @($htmlPath, $jsPath, $cssPath)) { if (-not (Test-Path $p)) { throw "Missing: $p" } }
$html = Get-Content $htmlPath -Raw
foreach ($id in @('page-home','page-calculator','page-leaderboard','calcBtn','resultSection','leaderboardTable','mainNav','profileHandle','profileHistory','clearHistoryBtn','filterLift','filterTier','searchName')) {
  if ($html -notmatch [regex]::Escape("id=`"$id`"")) { throw "Missing required id: $id" }
}
node --check $jsPath
node $PSScriptRoot/audit.js
Write-Output 'PASS: required files/IDs present; app.js syntax and audit valid'
