# Context Guard

Хук-плагин для Antigravity: следит за заполнением контекста в каждом чате и при достижении **85% лимита** напоминает агенту сохранить состояние работы (`HANDOFF` и память) и предложить `/compact`.

Работает полностью локально, без сетевых запросов и внешних зависимостей.

## Использование

1. Установи плагин и перезапусти Antigravity — дальше всё работает само.
2. Пока контекст ниже **85%** (по умолчанию лимит `250 тыс.` токенов) или только что сжат, хук молчит и не тратит токены.
3. На **85%** и **100%** агент автоматически получает системное напоминание один раз за ход, сохраняет контекст задачи и предлагает выполнить `/compact`.

## Установка

### Antigravity CLI (рекомендуется)

```bash
agy plugin install https://github.com/kockers-development/context-guard
```

### Windows (PowerShell)

```powershell
irm https://raw.githubusercontent.com/kockers-development/context-guard/main/scripts/install.ps1 | iex
```

### macOS и Linux

```bash
curl -fsSL https://raw.githubusercontent.com/kockers-development/context-guard/main/scripts/install.sh | sh
```

Требования: Antigravity (App, IDE или CLI) и Node.js 20+.

## Настройка лимита

По умолчанию используется окно `250 000` токенов. Чтобы изменить общий лимит или задать свой для проекта, отредактируй `${PLUGIN_DATA}/settings.json` (на Windows обычно `~/.gemini/antigravity/plugin_data/context-guard/settings.json`):

```json
{
  "defaultWindow": 250000,
  "byProject": {
    "path:c:/projects/my-app": {
      "window": 400000
    }
  }
}
```

Допустимый диапазон — от `20 000` до `2 000 000` токенов.

## Безопасность

Подробности — в [SECURITY.md](./SECURITY.md). Плагин читает только локальный `transcript.jsonl` текущей сессии (субагенты игнорируются), не ходит в сеть и не собирает телеметрию.

## Разработка

```bash
npm install
npm run build
npm test
```

Собранный `dist/hook.mjs` коммитится в репозиторий, чтобы установка работала без `npm install`.
