#!/usr/bin/env sh
set -eu

REPO="kockers-development/context-monitor"
PLUGIN_DIR="${HOME}/.gemini/config/plugins/context-monitor"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20+ не найден в PATH. Установи Node.js и повтори запуск." >&2
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Требуется Node.js 20 или новее (найдена $(node -v))." >&2
  exit 1
fi

mkdir -p "$(dirname "$PLUGIN_DIR")"

if command -v git >/dev/null 2>&1; then
  if [ -d "$PLUGIN_DIR/.git" ]; then
    echo "Обновляю context-monitor..."
    git -C "$PLUGIN_DIR" pull --ff-only
  else
    rm -rf "$PLUGIN_DIR"
    echo "Устанавливаю context-monitor из GitHub..."
    git clone --depth 1 "https://github.com/${REPO}.git" "$PLUGIN_DIR"
  fi
else
  TMP_DIR="$(mktemp -d)"
  trap 'rm -rf "$TMP_DIR"' EXIT
  echo "Скачиваю архив context-monitor..."
  curl -fsSL "https://github.com/${REPO}/archive/refs/heads/main.tar.gz" | tar -xz -C "$TMP_DIR"
  rm -rf "$PLUGIN_DIR"
  mv "$TMP_DIR/context-monitor-main" "$PLUGIN_DIR"
fi

echo "Готово: $PLUGIN_DIR"
echo "Перезапусти Antigravity — хук автоматически предупредит агента на 85% лимита контекста."
