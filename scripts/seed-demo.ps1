param(
    [string]$Container = 'hourlink_mysql',
    [string]$Database = 'hourlink_db',
    [string]$User = 'root',
    [string]$Password = 'root'
)

$ErrorActionPreference = 'Stop'
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

# Xac dinh thu muc goc du an tu vi tri script
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

Write-Host "=== HourLink Master Demo Seed ===" -ForegroundColor Cyan

# 1. Kiem tra container MySQL dang chay
$status = docker ps --filter "name=^/$Container$" --format "{{.Status}}"
if (-not $status) {
    Write-Error "Container MySQL '$Container' chua chay. Hay khoi dong Docker Compose truoc (docker compose -f BE/docker-compose.yml up -d mysql_db)."
    exit 1
}
Write-Host "MySQL container '$Container': $status" -ForegroundColor Green

# 2. Chay tuan tu 4 file seed idempotent (UTF-8 khong BOM)
$seedFiles = @(
    'BE/docs/data/seed_demo_balanced.sql',
    'BE/docs/data/seed_demo_community.sql',
    'BE/docs/data/seed_demo_availability.sql',
    'BE/docs/data/seed_demo_showcase.sql'
)

foreach ($relPath in $seedFiles) {
    $fullPath = Join-Path $RepoRoot $relPath
    if (-not (Test-Path $fullPath)) {
        Write-Error "Khong tim thay file seed: $fullPath"
        exit 1
    }
    Write-Host "-> Seeding $relPath ..." -ForegroundColor Yellow
    $sqlContent = Get-Content -Raw -Encoding UTF8 $fullPath
    # Dong bo collation ket noi utf8mb4_unicode_ci cho MySQL 8.0 (tranh loi 1267 voi seed_demo_balanced.sql)
    $sqlContent = $sqlContent -replace '(?m)^SET NAMES utf8mb4;\s*$', "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;`n"
    $sqlContent |
        docker exec -i $Container mysql --default-character-set=utf8mb4 "-u$User" "-p$Password" -D $Database
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Loi khi chay seed: $relPath (exit code $LASTEXITCODE)"
        exit $LASTEXITCODE
    }
}

# 3. Kiem tra tong so ban ghi sau seed
Write-Host "`n=== Tong hop du lieu sau seed ===" -ForegroundColor Cyan
$summarySql = @"
SELECT 'users_active' AS metric, COUNT(*) AS total FROM users WHERE is_deleted = 0
UNION ALL SELECT 'skills_visible', COUNT(*) FROM skill WHERE status = 'VISIBLE'
UNION ALL SELECT 'help_requests', COUNT(*) FROM help_request
UNION ALL SELECT 'appointments_total', COUNT(*) FROM appointment
UNION ALL SELECT 'appointments_completed', COUNT(*) FROM appointment WHERE status = 'COMPLETED'
UNION ALL SELECT 'appointments_upcoming', COUNT(*) FROM appointment WHERE status = 'UPCOMING'
UNION ALL SELECT 'disputes_open', COUNT(*) FROM dispute WHERE status = 'OPEN'
UNION ALL SELECT 'assignments', COUNT(*) FROM assignment WHERE is_deleted = 0
UNION ALL SELECT 'submissions', COUNT(*) FROM assignment_submission
UNION ALL SELECT 'community_activities', COUNT(*) FROM community_activity
UNION ALL SELECT 'availability_slots', COUNT(*) FROM user_availability_slot WHERE is_active = 1
UNION ALL SELECT 'quest_claims', COUNT(*) FROM user_quest_claim;
"@
docker exec $Container mysql --default-character-set=utf8mb4 "-u$User" "-p$Password" -D $Database -t -e $summarySql
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 4. Kiem tra bat bien vi (balance + held_amount == total_earned - total_used)
$mismatchRaw = docker exec $Container mysql "-u$User" "-p$Password" -D $Database -N -e "SELECT COUNT(*) FROM wallet WHERE ABS((balance + held_amount) - (total_earned - total_used)) > 0.009;"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$mismatches = [int]($mismatchRaw.Trim())

Write-Host "Kiem tra doi soat vi (mismatched_wallets): $mismatches" -ForegroundColor $(if ($mismatches -eq 0) { 'Green' } else { 'Red' })
if ($mismatches -ne 0) {
    Write-Error "PHAT HIEN $mismatches vi lech so cai!"
    exit 1
}

Write-Host "`nHoan tat! Tat ca du lieu demo da san sang (idempotent, 0 lech vi)." -ForegroundColor Green
