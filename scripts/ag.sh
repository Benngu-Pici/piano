#!/usr/bin/env bash
# Chạy 1 job Antigravity headless trong worktree ../pianoear-ag
# Dùng: scripts/ag.sh JOB-001 [AG-Designer|AG-Tester] [--short]
set -euo pipefail
JOB_ID="$1"; ROLE="${2:-}"; SHORT="${3:-}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WT="$(dirname "$ROOT")/pianoear-ag"
JOB_FILE="$WT/docs/ag_jobs/$JOB_ID.md"
[ -d "$WT" ] || { echo "Worktree $WT chưa có"; exit 1; }
[ -f "$JOB_FILE" ] || { echo "Thiếu $JOB_FILE (merge main vào ag/ui trước)"; exit 1; }
if [ -z "$ROLE" ]; then ROLE="$(grep -oE 'AG-(Designer|Tester)' "$JOB_FILE" | head -1 || true)"; ROLE="${ROLE:-AG-Designer}"; fi
if [ "$SHORT" = "--short" ]; then
  PROMPT="Bạn là $ROLE của PianoEar. Làm theo docs/ag_jobs/$JOB_ID.md. Xong thì ghi docs/ag_jobs/$JOB_ID.result.md và commit lên ag/ui."
else
  PROMPT="Bạn là $ROLE của dự án PianoEar. Đọc và làm đúng theo docs/ag_jobs/$JOB_ID.md. Khi xong, BẮT BUỘC ghi báo cáo vào docs/ag_jobs/$JOB_ID.result.md theo mẫu trong job file, rồi commit lên branch ag/ui."
fi
cd "$WT"
agy -p "$PROMPT" --dangerously-skip-permissions > "docs/ag_jobs/$JOB_ID.log" 2>&1
