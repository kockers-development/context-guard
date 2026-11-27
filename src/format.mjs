export function plural(n, one, few, many) {
  const abs = Math.abs(Math.trunc(Number(n) || 0));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function fmtNum(n) {
  const val = Number(n);
  if (!Number.isFinite(val)) return '0';
  return Math.round(val).toLocaleString('ru-RU');
}

function formatDecimalRu(val) {
  const rounded = Math.round(val * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1).replace('.', ',');
}

export function fmtTokensRu(n) {
  const val = Number(n);
  if (!Number.isFinite(val) || val === 0) return '0';
  const sign = val < 0 ? '−' : '';
  const abs = Math.abs(val);

  if (abs < 1000) {
    return `${sign}${Math.round(abs)}`;
  }

  if (abs < 999500) {
    if (abs < 10000) {
      return `${sign}${formatDecimalRu(abs / 1000)}\u00A0тыс.`;
    }
    return `${sign}${Math.round(abs / 1000)}\u00A0тыс.`;
  }

  if (abs < 999500000) {
    return `${sign}${formatDecimalRu(abs / 1000000)}\u00A0млн`;
  }

  return `${sign}${formatDecimalRu(abs / 1000000000)}\u00A0млрд`;
}

export function formatSteps(n) {
  const count = Math.max(0, Math.trunc(Number(n) || 0));
  return `${fmtNum(count)} ${plural(count, 'шаг', 'шага', 'шагов')}`;
}
