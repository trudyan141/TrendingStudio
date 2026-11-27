export function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, v) {
  if (Math.abs(b - a) < 1e-9) return 0;
  return clamp01((v - a) / (b - a));
}

export function subProgress(p, start, end) {
  if (end <= start) return p >= end ? 1 : 0;
  return clamp01((p - start) / (end - start));
}

export function easeOutCubic(t) {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutExpo(t) {
  const x = clamp01(t);
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export function easeOutBack(t) {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/**
 * Deterministic damped spring curve mapping [0, 1] -> [0, 1] with subtle overshoot.
 */
export function springOut(t) {
  const x = clamp01(t);
  if (x === 0) return 0;
  if (x === 1) return 1;
  const omega = 13.5;
  const decay = 7.2;
  const val = 1 - Math.exp(-decay * x) * (Math.cos(omega * x) + (decay / omega) * Math.sin(omega * x));
  return Math.max(0, Math.min(1.08, val));
}

export function formatNumber(val, opts = {}) {
  const { decimals = 0, prefix = '', suffix = '', locale = 'vi-VN' } = opts;
  const num = Number(val);
  if (!Number.isFinite(num)) return `${prefix}${val ?? ''}${suffix}`;
  const formatted = num.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${prefix}${formatted}${suffix}`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
