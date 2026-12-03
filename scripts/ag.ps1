# Chạy 1 job Antigravity headless trong worktree ../pianoear-ag
# Dùng: powershell -File scripts/ag.ps1 -JobId JOB-001 [-Role AG-Designer] [-Short]
param(
  [Parameter(Mandatory = $true)][string]$JobId,
  [string]$Role = '',
  [switch]$Short
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$wt = Join-Path (Split-Path -Parent $root) 'pianoear-ag'
if (-not (Test-Path $wt)) { throw "Worktree $wt chưa có. Chạy: git worktree add ../pianoear-ag -b ag/ui" }
$jobFile = Join-Path $wt "docs/ag_jobs/$JobId.md"
if (-not (Test-Path $jobFile)) { throw "Thiếu $jobFile (merge main vào ag/ui trước)" }
if (-not $Role) {
  $m = Select-String -Path $jobFile -Pattern 'Role:\s*\**\s*(AG-\w+)' | Select-Object -First 1
  $Role = if ($m) { $m.Matches[0].Groups[1].Value } else { 'AG-Designer' }
}
if ($Short) {
  $prompt = "Bạn là $Role của PianoEar. Làm theo docs/ag_jobs/$JobId.md. Xong thì ghi docs/ag_jobs/$JobId.result.md và commit lên ag/ui."
} else {
  $prompt = "Bạn là $Role của dự án PianoEar. Đọc và làm đúng theo docs/ag_jobs/$JobId.md. Khi xong, BẮT BUỘC ghi báo cáo vào docs/ag_jobs/$JobId.result.md theo mẫu trong job file, rồi commit lên branch ag/ui."
}
Push-Location $wt
try {
  agy -p $prompt --dangerously-skip-permissions *> (Join-Path $wt "docs/ag_jobs/$JobId.log")
} finally { Pop-Location }
