$ErrorActionPreference = "Stop"

$Repo = "kockers-development/context-monitor"
$PluginDir = Join-Path $HOME ".gemini\config\plugins\context-monitor"

function Require-Node {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js 20+ не найден в PATH. Установи Node.js и повтори запуск."
  }
  $major = [int]((node -v).TrimStart('v').Split('.')[0])
  if ($major -lt 20) {
    throw "Требуется Node.js 20 или новее (найдена $(node -v))."
  }
}

Require-Node

New-Item -ItemType Directory -Force -Path (Split-Path $PluginDir) | Out-Null

if ((Get-Command git -ErrorAction SilentlyContinue) -and (Test-Path (Join-Path $PluginDir ".git"))) {
  Write-Host "Обновляю context-monitor..."
  git -C $PluginDir pull --ff-only
} elseif ((Get-Command git -ErrorAction SilentlyContinue) -and (-not (Test-Path $PluginDir))) {
  Write-Host "Устанавливаю context-monitor из GitHub..."
  git clone --depth 1 "https://github.com/$Repo.git" $PluginDir
} else {
  $zipPath = Join-Path $env:TEMP "context-monitor-main.zip"
  $extractDir = Join-Path $env:TEMP "context-monitor-extract"
  try {
    Write-Host "Скачиваю архив context-monitor..."
    Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/$Repo/archive/refs/heads/main.zip" -OutFile $zipPath
    if (Test-Path $extractDir) { Remove-Item $extractDir -Recurse -Force }
    Expand-Archive -Path $zipPath -DestinationPath $extractDir -Force
    $src = Join-Path $extractDir "context-monitor-main"
    New-Item -ItemType Directory -Force -Path "$PluginDir\assets", "$PluginDir\dist" | Out-Null
    Copy-Item "$src\plugin.json", "$src\mcp_config.json", "$src\hooks.json", "$src\README.md", "$src\LICENSE", "$src\SECURITY.md" "$PluginDir\" -Force
    Copy-Item "$src\assets\logo.svg" "$PluginDir\assets\" -Force
    Copy-Item "$src\dist\app.html", "$src\dist\server.mjs", "$src\dist\hook.mjs" "$PluginDir\dist\" -Force
  } finally {
    Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
    Remove-Item $extractDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}

Write-Host "Готово: $PluginDir"
Write-Host "Открой боковую панель в Antigravity: кнопка '+' -> Context."
