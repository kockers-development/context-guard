import { App, applyDocumentTheme } from '@modelcontextprotocol/ext-apps';
import { fmtNum, fmtTokensRu, formatSteps, plural } from './format.mjs';

const VERSION = typeof __PLUGIN_VERSION__ === 'string' ? __PLUGIN_VERSION__ : '1.0.0';
const app = new App({ name: 'Context Monitor', version: VERSION }, {});

let latestSnapshot = null;
let inFlight = false;
let pollTimer = null;
let pollIntervalMs = 3000;
let canSendMessage = false;
let canOpenLinks = false;
let customInputFocused = false;
let refreshFeedbackTimer = null;
let tooltipHideTimer = null;
let lastStatsKey = '';

const sessionDotEl = document.getElementById('sessionDot');
const sessionTitleEl = document.getElementById('sessionTitle');
const sessionModelEl = document.getElementById('sessionModel');
const refreshBtnEl = document.getElementById('refreshBtn');
const refreshIconEl = document.getElementById('refreshIcon');
const refreshDoneIconEl = document.getElementById('refreshDoneIcon');
const heroContentEl = document.getElementById('heroContent');
const statsCardEl = document.getElementById('statsCard');
const controlsCardEl = document.getElementById('controlsCard');
const updateBarEl = document.getElementById('updateBar');

function notify(text, iconName) {
  if (window.Kockers?.toast) {
    window.Kockers.toast(text, { icon: iconName || 'check', life: 3200 });
  }
}

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

function phaseMeta(u, s) {
  switch (u.phase) {
    case 'compacted':
      return {
        barClass: 'ok',
        dotClass: 't-dot',
        text: 'Контекст сжат',
        chipClass: 't-chip',
        chipDot: 't-dot',
        chipLabel: 'Сжато',
        pctStyle: '',
      };
    case 'over_limit':
      return {
        barClass: 'danger',
        dotClass: 't-dot err',
        text: `Лимит ${fmtTokensRu(s.window)} превышен — сожми контекст`,
        chipClass: 't-chip ac',
        chipDot: 't-dot err',
        chipLabel: 'Лимит превышен',
        pctStyle: 'style="background: var(--danger-soft); color: var(--danger);"',
      };
    case 'warn':
      return {
        barClass: 'warn',
        dotClass: 't-dot ac',
        text: `Заполнено ${u.pct}% — сожми контекст`,
        chipClass: 't-chip ac',
        chipDot: 't-dot ac',
        chipLabel: 'Близко к лимиту',
        pctStyle: 'style="background: var(--accent-soft); color: var(--accent-text);"',
      };
    default:
      return {
        barClass: 'ok',
        dotClass: 't-dot',
        text: `Свободно ${fmtTokensRu(u.remainingTokens)} из ${fmtTokensRu(s.window)}`,
        chipClass: 't-chip',
        chipDot: 't-dot',
        chipLabel: 'В норме',
        pctStyle: '',
      };
  }
}

function fmtStepToken(n) {
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) >= 1000000) return fmtTokensRu(n);
  return fmtNum(n);
}

function renderHeader(snap) {
  const session = snap?.session;
  const model = snap?.usage?.model || '';
  const isRunning = Boolean(session?.isRunning);
  sessionDotEl.className = isRunning ? 't-dot cm-dot-pulse' : 't-dot idle';
  if (session?.projectName) {
    sessionTitleEl.textContent = session.projectName;
    sessionTitleEl.title = session.title || session.projectName;
  } else if (session?.title) {
    sessionTitleEl.textContent = session.title;
    sessionTitleEl.title = session.title;
  } else {
    sessionTitleEl.textContent = 'Контекст сессии';
    sessionTitleEl.title = '';
  }
  if (model) {
    sessionModelEl.textContent = `· ${model}`;
    sessionModelEl.title = model;
    sessionModelEl.hidden = false;
  } else {
    sessionModelEl.textContent = '';
    sessionModelEl.hidden = true;
  }
}

function renderUpdateBar(update) {
  if (!update?.hasUpdate || !update.releaseUrl) {
    updateBarEl.hidden = true;
    return;
  }
  updateBarEl.hidden = false;
  updateBarEl.innerHTML = `
    <span class="cm-update-text">Вышла версия ${esc(update.latestVersion)}</span>
    ${canOpenLinks ? '<button id="openReleaseBtn" class="t-btn cm-update-btn" type="button">Открыть релиз</button>' : ''}
  `;
  const btn = document.getElementById('openReleaseBtn');
  if (btn) {
    btn.addEventListener('click', async () => {
      try {
        await app.openLink({ url: update.releaseUrl });
      } catch {
        const copied = await copyText(update.releaseUrl);
        notify(copied ? 'Ссылка на релиз скопирована' : 'Не удалось открыть ссылку', copied ? 'copy' : 'alert');
      }
    });
  }
}

function renderSnapshot(snap) {
  if (!snap) return;
  latestSnapshot = snap;
  renderHeader(snap);
  renderUpdateBar(snap.update);
  updatePollCadence(Boolean(snap.session?.isRunning));

  if (!snap.session || !snap.usage) {
    heroContentEl.innerHTML = `
      <div class="t-empty">
        <div class="circ"><i data-icon="activity" data-size="20"></i></div>
        <b>Замеров нет</b>
        <span>Отправь запрос в чат — здесь появятся заполнение контекста и расход токенов</span>
      </div>
    `;
    statsCardEl.hidden = true;
    controlsCardEl.hidden = true;
    window.Kockers?.mountIcons?.(heroContentEl);
    return;
  }

  const u = snap.usage;
  const s = snap.settings;
  const meta = phaseMeta(u, s);
  const pctWidth = Math.min(100, Math.max(0, u.pct));
  const warnPct = Math.round((s.warnRatio || 0.85) * 100);
  const windowK = Math.round(s.window / 1000);

  heroContentEl.innerHTML = `
    <div class="cm-hero">
      <div class="cm-hero-num">
        <b>${esc(fmtTokensRu(u.currentContext))}</b>
        <span class="cm-hero-cap">/ ${esc(fmtTokensRu(s.window))}</span>
      </div>
      <span class="t-chip num" ${meta.pctStyle}>${u.pct}%</span>
    </div>

    <div class="cm-progress-wrap">
      <div class="cm-progress">
        <i class="${meta.barClass}" style="width: ${pctWidth}%;"></i>
      </div>
      <div class="cm-marker" style="left: ${warnPct}%;" title="Предупреждение с ${warnPct}% лимита"></div>
    </div>

    <div class="t-pocket">
      <div class="cm-status-row">
        <span class="cm-status-text">${esc(meta.text)}</span>
        <span class="${meta.chipClass} cm-status-chip"><span class="${meta.chipDot}"></span>${esc(meta.chipLabel)}</span>
      </div>
    </div>
  `;

  statsCardEl.hidden = false;
  const statsKey = `${u.turnsCount}|${u.cacheReadTokens}|${u.inputTokens}|${u.outputTokens}|${u.totalCacheRead}`;
  if (statsKey !== lastStatsKey) {
    lastStatsKey = statsKey;
    statsCardEl.innerHTML = `
    <div class="cm-section-head">
      <h3 class="cm-section-title">Расход <b>токенов</b></h3>
      <span class="t-chip s22 num">${esc(formatSteps(u.turnsCount))}</span>
    </div>

    <div class="cm-grid-wrap">
      <div id="statsTooltip" class="cm-grid-tooltip" role="tooltip" aria-hidden="true"></div>
      <div class="cm-grid">
        <div class="t-tile cm-tile" tabindex="0" data-tip="История переписки, которую модель перечитала из кэша на последнем шаге">
          <div class="cm-tile-head">
            <span class="cm-tile-label">Из кэша</span>
            <span class="cm-help-dot" aria-hidden="true">?</span>
          </div>
          <span class="cm-tile-val">${esc(fmtStepToken(u.cacheReadTokens))}</span>
        </div>

        <div class="t-tile cm-tile" tabindex="0" data-tip="Свежие данные на последнем шаге: сообщение, файлы и ответы инструментов">
          <div class="cm-tile-head">
            <span class="cm-tile-label">Новое за шаг</span>
            <span class="cm-help-dot" aria-hidden="true">?</span>
          </div>
          <span class="cm-tile-val">${esc(fmtStepToken(u.inputTokens))}</span>
        </div>

        <div class="t-tile cm-tile" tabindex="0" data-tip="Токены, которые модель сгенерировала в последнем ответе">
          <div class="cm-tile-head">
            <span class="cm-tile-label">Ответ модели</span>
            <span class="cm-help-dot" aria-hidden="true">?</span>
          </div>
          <span class="cm-tile-val">${esc(fmtStepToken(u.outputTokens))}</span>
        </div>

        <div class="t-tile cm-tile" tabindex="0" data-tip="Всего прочитано из кэша за сессию: ${esc(fmtNum(u.totalCacheRead))} ${plural(u.totalCacheRead, 'токен', 'токена', 'токенов')}">
          <div class="cm-tile-head">
            <span class="cm-tile-label">Кэш за сессию</span>
            <span class="cm-help-dot" aria-hidden="true">?</span>
          </div>
          <span class="cm-tile-val">${esc(fmtTokensRu(u.totalCacheRead))}</span>
        </div>
      </div>
    </div>
  `;
    bindStatsTooltips();
  }

  const presets = [
    { k: 150, label: '150 тыс.' },
    { k: 250, label: '250 тыс.' },
    { k: 400, label: '400 тыс.' },
    { k: 1000, label: '1 млн' },
  ];
  const segHtml = presets
    .map((p) => {
      const active = windowK === p.k;
      return `<button type="button" data-window-k="${p.k}" aria-pressed="${active}">${p.label}</button>`;
    })
    .join('');

  const compactPrimary = u.phase === 'warn' || u.phase === 'over_limit';
  const compactBtnClass = compactPrimary ? 't-btn p cm-primary-action' : 't-btn cm-primary-action';

  if (!customInputFocused) {
    controlsCardEl.hidden = false;
    controlsCardEl.innerHTML = `
      <div class="cm-section-head">
        <h3 class="cm-section-title">Лимит <b>контекста</b></h3>
        <label class="t-field cm-field-num" title="Предупреждение с ${warnPct}% лимита">
          <input id="customWindowInput" type="number" inputmode="numeric" min="20" max="2000" step="10" value="${windowK}" aria-label="Свой лимит в тысячах токенов" />
          <span class="cm-unit">тыс.</span>
        </label>
      </div>

      <div class="t-seg cm-seg-full" role="group" aria-label="Готовые лимиты">
        ${segHtml}
      </div>

      <div class="cm-actions">
        <button id="compactBtn" class="${compactBtnClass}" type="button">
          <i data-icon="send" data-size="15"></i>
          <span>Сжать контекст</span>
        </button>
        <button id="copyCompactBtn" class="t-btn ib cm-copy-icon" type="button" title="Скопировать /compact" aria-label="Скопировать /compact">
          <i data-icon="copy" data-size="15"></i>
        </button>
      </div>
    `;

    window.Kockers?.mountIcons?.(controlsCardEl);

    controlsCardEl.querySelectorAll('[data-window-k]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = Number(btn.getAttribute('data-window-k'));
        updateLimit(k * 1000);
      });
    });

    const customInput = document.getElementById('customWindowInput');
    if (customInput) {
      const commitCustom = () => {
        const k = Number(customInput.value);
        if (Number.isFinite(k) && k >= 20 && k <= 2000) {
          if (Math.round(k * 1000) !== s.window) {
            updateLimit(Math.round(k * 1000));
          }
        } else {
          customInput.value = String(windowK);
          notify('Укажи лимит от 20 до 2 000 тыс.', 'alert');
        }
      };
      customInput.addEventListener('focus', () => { customInputFocused = true; });
      customInput.addEventListener('blur', () => {
        customInputFocused = false;
        commitCustom();
      });
      customInput.addEventListener('change', commitCustom);
      customInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          customInput.blur();
        }
      });
    }

    const compactBtn = document.getElementById('compactBtn');
    if (compactBtn) {
      compactBtn.addEventListener('click', async () => {
        if (canSendMessage) {
          compactBtn.disabled = true;
          try {
            const res = await app.sendMessage({
              role: 'user',
              content: [{ type: 'text', text: '/compact' }],
            });
            if (!res?.isError) {
              notify('Команда /compact отправлена в чат', 'check');
              setTimeout(() => refreshSnapshot(false), 1500);
              return;
            }
          } catch {
          } finally {
            compactBtn.disabled = false;
          }
        }
        const copied = await copyText('/compact');
        notify(
          copied ? 'Команда /compact скопирована — вставь в чат' : 'Введи /compact в чат',
          copied ? 'copy' : 'alert',
        );
      });
    }

    const copyCompactBtn = document.getElementById('copyCompactBtn');
    if (copyCompactBtn) {
      copyCompactBtn.addEventListener('click', async () => {
        const copied = await copyText('/compact');
        notify(
          copied ? 'Команда /compact скопирована' : 'Введи /compact в чат',
          copied ? 'copy' : 'alert',
        );
      });
    }
  }
}

function bindStatsTooltips() {
  const tipEl = document.getElementById('statsTooltip');
  const gridEl = statsCardEl.querySelector('.cm-grid');
  if (!tipEl || !gridEl) return;

  const showTip = (text) => {
    if (tooltipHideTimer) {
      clearTimeout(tooltipHideTimer);
      tooltipHideTimer = null;
    }
    tipEl.textContent = text;
    tipEl.setAttribute('aria-hidden', 'false');
    tipEl.classList.add('is-visible');
  };

  const scheduleHide = () => {
    if (tooltipHideTimer) clearTimeout(tooltipHideTimer);
    tooltipHideTimer = setTimeout(() => {
      tipEl.classList.remove('is-visible');
      tipEl.setAttribute('aria-hidden', 'true');
    }, 120);
  };

  gridEl.querySelectorAll('.cm-tile[data-tip]').forEach((tile) => {
    const text = tile.getAttribute('data-tip') || '';
    tile.addEventListener('pointerenter', () => showTip(text));
    tile.addEventListener('pointerleave', scheduleHide);
    tile.addEventListener('focus', () => showTip(text));
    tile.addEventListener('blur', scheduleHide);
  });
}

function showRefreshDone() {
  if (refreshFeedbackTimer) clearTimeout(refreshFeedbackTimer);
  refreshIconEl.hidden = true;
  refreshDoneIconEl.hidden = false;
  refreshBtnEl.classList.add('is-done');
  refreshFeedbackTimer = setTimeout(() => {
    refreshDoneIconEl.hidden = true;
    refreshIconEl.hidden = false;
    refreshBtnEl.classList.remove('is-done');
    refreshFeedbackTimer = null;
  }, 1100);
}

async function refreshSnapshot(manual = false) {
  if (inFlight) return;
  inFlight = true;
  const startedAt = Date.now();
  let ok = false;
  if (manual) {
    if (refreshFeedbackTimer) {
      clearTimeout(refreshFeedbackTimer);
      refreshFeedbackTimer = null;
    }
    refreshDoneIconEl.hidden = true;
    refreshIconEl.hidden = false;
    refreshBtnEl.classList.remove('is-done');
    refreshBtnEl.setAttribute('aria-busy', 'true');
    refreshIconEl.classList.add('cm-spin-once');
  }
  try {
    const result = await app.callServerTool({
      name: 'get_context_snapshot',
      arguments: {},
    });
    if (result?.structuredContent) {
      renderSnapshot(result.structuredContent);
      ok = true;
    }
  } catch {
    if (manual) notify('Не удалось обновить данные контекста', 'alert');
  } finally {
    if (manual) {
      const elapsed = Date.now() - startedAt;
      const minSpinMs = 420;
      if (elapsed < minSpinMs) {
        await new Promise((r) => setTimeout(r, minSpinMs - elapsed));
      }
      refreshIconEl.classList.remove('cm-spin-once');
      refreshBtnEl.removeAttribute('aria-busy');
      if (ok) showRefreshDone();
    }
    inFlight = false;
  }
}

async function updateLimit(windowTokens) {
  const projectKey = latestSnapshot?.session?.projectKey || '';
  try {
    const result = await app.callServerTool({
      name: 'set_limit',
      arguments: {
        window: windowTokens,
        ...(projectKey ? { projectKey } : {}),
      },
    });
    if (result?.structuredContent) {
      customInputFocused = false;
      renderSnapshot(result.structuredContent);
      notify(`Лимит сохранён: ${fmtTokensRu(windowTokens)}`, 'check');
    }
  } catch {
    notify('Не удалось сохранить лимит', 'alert');
  }
}

function updatePollCadence(isRunning) {
  const nextMs = isRunning ? 1500 : 3000;
  if (pollTimer && pollIntervalMs === nextMs) return;
  pollIntervalMs = nextMs;
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    if (!document.hidden) refreshSnapshot(false);
  }, pollIntervalMs);
}

window.addEventListener('focus', () => refreshSnapshot(false));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshSnapshot(false);
});
refreshBtnEl.addEventListener('click', () => refreshSnapshot(true));

app.ontoolinput = () => {};
app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    renderSnapshot(result.structuredContent);
  }
};
app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) {
    window.Kockers?.theme?.set?.(ctx.theme);
    applyDocumentTheme(ctx.theme);
  }
};

async function init() {
  window.Kockers?.keys?.();
  window.Kockers?.mountIcons?.(document.body);
  try {
    await app.connect();
    const ctx = app.getHostContext();
    if (ctx?.theme) {
      window.Kockers?.theme?.set?.(ctx.theme);
      applyDocumentTheme(ctx.theme);
    } else {
      window.Kockers?.theme?.follow?.();
    }
    const caps = app.getHostCapabilities();
    canSendMessage = Boolean(caps?.message);
    canOpenLinks = Boolean(caps?.openLinks);
    updatePollCadence(false);
    if (!latestSnapshot) {
      await refreshSnapshot(false);
    }
  } catch (err) {
    heroContentEl.innerHTML = `<div class="caption-12" style="color: var(--danger);">Нет связи с хостом: ${esc(err?.message || err)}</div>`;
  }
}

init();
