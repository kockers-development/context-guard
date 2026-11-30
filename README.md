# Context Monitor

Лёгкий hook-плагин для Antigravity: следит за заполнением контекста в каждом чате и при приближении к лимиту предупреждает агента, чтобы он сохранил состояние работы (`HANDOFF` и память) и предложил выполнить `/compact`.

Работает полностью локально, без сетевых запросов и без внешних зависимостей в рантайме — после установки не требует `npm install`.

## Как работает

- На `PreInvocation` хук читает `transcript.jsonl` именно текущей сессии по её `conversationId` (субагенты игнорируются).
- По умолчанию лимит контекста — **250 тыс. токенов**, предупреждение срабатывает с **85% (212,5 тыс.)**, превышение — со **100%**.
- При достижении порога хук один раз за ход отправляет агенту системное напоминание: завершить шаг, сохранить `HANDOFF` / память (если они есть в проекте) и предложить пользователю `/compact`.
- Пока контекст ниже 85% или только что сжат (`CHECKPOINT`), хук молчит и не расходует токены.

## Требования

- Antigravity App, IDE или CLI
- Node.js 20 или новее

## Установка

### Через Antigravity CLI (рекомендуется)

```bash
agy plugin install https://github.com/kockers-development/context-monitor
```

### На Windows (PowerShell)

```powershell
irm https://raw.githubusercontent.com/kockers-development/context-monitor/main/scripts/install.ps1 | iex
```

### На macOS и Linux

```bash
curl -fsSL https://raw.githubusercontent.com/kockers-development/context-monitor/main/scripts/install.sh | sh
```

После установки перезапусти Antigravity — хук заработает автоматически во всех чатах.

## Настройка лимита

По умолчанию используется окно `250 000` токенов. Чтобы задать общий лимит или лимит для конкретного проекта, отредактируй файл `${PLUGIN_DATA}/settings.json` (на Windows обычно `~/.gemini/antigravity/plugin_data/context-monitor/settings.json`):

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

Подробности — в [SECURITY.md](./SECURITY.md). Плагин читает только локальный `transcript.jsonl` текущей сессии, не делает сетевых запросов и не отправляет телеметрию.

## Разработка

```bash
npm install
npm run build
npm test
```

Собранный файл `dist/hook.mjs` коммитится в репозиторий, чтобы установка работала без `npm install`.
