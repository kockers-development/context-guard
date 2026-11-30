import { fmtTokensRu } from './format.mjs';

const ALERT_PHASES = new Set(['warn', 'over_limit']);

export function buildContextNotice(snap, prevState = {}) {
  const usage = snap?.usage;
  const window = snap?.settings?.window;
  const userInputMs = Number(snap?.session?.lastUserInputMs) || 0;
  const prevInputMs = Number(prevState?.userInputMs) || 0;
  const prevWarned = Boolean(prevState?.warned);
  if (!usage || !window) return { notice: null, state: { userInputMs: prevInputMs, warned: prevWarned } };

  const newTurn = userInputMs > 0 && userInputMs !== prevInputMs;
  const alert = ALERT_PHASES.has(usage.phase);
  const warnedThisTurn = newTurn ? false : prevWarned;
  const show = alert && !warnedThisTurn;
  const state = { userInputMs: userInputMs || prevInputMs, warned: warnedThisTurn || show };
  if (!show) return { notice: null, state };

  const used = fmtTokensRu(usage.currentContext);
  const limit = fmtTokensRu(window);
  const agentMessage =
    usage.phase === 'over_limit'
      ? `Контекст сессии превысил лимит: ${used} из ${limit} (${usage.pct}%). Заверши текущий шаг, сохрани состояние работы (HANDOFF и память, если они есть в проекте) и предложи пользователю выполнить /compact.`
      : `Контекст сессии заполнен на ${usage.pct}% (${used} из ${limit}). Заверши текущий шаг, сохрани состояние работы (HANDOFF и память, если они есть в проекте) и предложи пользователю выполнить /compact.`;
  return { notice: { agentMessage }, state };
}
