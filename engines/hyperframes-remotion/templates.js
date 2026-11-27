import {
  clamp01,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  escapeHtml,
  formatNumber,
  lerp,
  springOut,
  subProgress,
} from './easing.js';

function headerBlock(visual, p, theme, fallbackKicker = 'PHÂN TÍCH') {
  const kicker = visual.kicker || fallbackKicker;
  const kp = easeOutCubic(subProgress(p, 0.0, 0.22));
  const hp = easeOutCubic(subProgress(p, 0.04, 0.30));
  const subHtml = visual.subheadline
    ? `<div class="subheadline" data-qa-text style="color:${theme.muted}; opacity:${hp}; transform:translateY(${lerp(14, 0, hp)}px);">${escapeHtml(visual.subheadline)}</div>`
    : '';
  return `
    <div class="scene-header" data-qa-box>
      <div class="kicker-pill" style="background:${theme.accentSoft}; color:${theme.accent}; border:1px solid ${theme.accent}44; opacity:${kp}; transform:translateY(${lerp(10, 0, kp)}px);">
        <span class="kicker-dot" style="background:${theme.accent};"></span>
        <span>${escapeHtml(kicker)}</span>
      </div>
      ${visual.headline ? `<h1 class="headline" data-qa-text style="color:${theme.text}; opacity:${hp}; transform:translateY(${lerp(18, 0, hp)}px);">${escapeHtml(visual.headline)}</h1>` : ''}
      ${subHtml}
    </div>
  `;
}

function footerStrip(text, p, theme, delay = 0.55) {
  if (!text) return '';
  const fp = easeOutCubic(subProgress(p, delay, Math.min(0.95, delay + 0.26)));
  return `
    <div class="footer-note" data-qa-box data-qa-text style="background:${theme.card}; border:1px solid ${theme.border}; color:${theme.text}; opacity:${fp}; transform:translateY(${lerp(16, 0, fp)}px);">
      <span class="footer-bar" style="background:${theme.accent};"></span>
      <span>${escapeHtml(text)}</span>
    </div>
  `;
}

function renderHookStat({ visual, p, t, theme }) {
  const m = visual.metric || { from: 0, to: 72, suffix: '', label: 'Chỉ số' };
  const fromVal = Number(m.from ?? 0);
  const toVal = Number(m.to ?? 0);
  const numProg = easeOutCubic(subProgress(p, 0.10, 0.62));
  const curVal = lerp(fromVal, toVal, numProg);
  const displayVal = formatNumber(curVal, {
    decimals: m.decimals ?? (Number.isInteger(toVal) && Number.isInteger(fromVal) ? 0 : 1),
    prefix: m.prefix ?? '',
    suffix: m.suffix ?? '',
  });

  const cardP = springOut(subProgress(p, 0.08, 0.42));
  const badgeP = easeOutBack(subProgress(p, 0.36, 0.65));
  const ringSweep = easeInOutCubic(subProgress(p, 0.08, 0.72));
  const radius = 152;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ringSweep * 0.82);
  const pulse = 1 + Math.sin(t * 3.2) * 0.014;

  const series = Array.isArray(visual.series) && visual.series.length >= 2 ? visual.series : [18, 26, 23, 39, 48, 62, 72];
  const minS = Math.min(...series);
  const maxS = Math.max(...series);
  const spanS = Math.max(1e-6, maxS - minS);
  const spW = 640;
  const spH = 110;
  const spPts = series.map((v, i) => {
    const x = (i / (series.length - 1)) * spW;
    const y = spH - 12 - ((v - minS) / spanS) * (spH - 28);
    return [x, y];
  });
  const spPath = spPts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const spArea = `${spPath} L${spW},${spH} L0,${spH} Z`;
  const sparkDraw = easeOutCubic(subProgress(p, 0.22, 0.78));

  return `
    <div class="tpl-wrap">
      ${headerBlock(visual, p, theme, 'CON SỐ CỐT LÕI')}
      <div class="glass-card hero-stat-card" data-qa-box style="background:${theme.card}; border:1px solid ${theme.border}; transform:scale(${lerp(0.92, 1, cardP)}); opacity:${clamp01(cardP * 1.4)};">
        <div class="ring-stage">
          <svg width="350" height="350" viewBox="0 0 350 350" style="transform:scale(${pulse.toFixed(4)});">
            <defs>
              <linearGradient id="hookRingGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="${theme.accent}" />
                <stop offset="100%" stop-color="${theme.accent2}" />
              </linearGradient>
            </defs>
            <circle cx="175" cy="175" r="${radius}" fill="none" stroke="${theme.border}" stroke-width="14" />
            <circle
              cx="175" cy="175" r="${radius}"
              fill="none"
              stroke="url(#hookRingGrad)"
              stroke-width="14"
              stroke-linecap="round"
              stroke-dasharray="${circumference.toFixed(1)}"
              stroke-dashoffset="${dashOffset.toFixed(1)}"
              transform="rotate(-90 175 175)"
            />
          </svg>
          <div class="ring-center">
            <div class="hero-number" data-qa-text style="color:${theme.text};">${escapeHtml(displayVal)}</div>
            ${m.label ? `<div class="hero-label" data-qa-text style="color:${theme.muted};">${escapeHtml(m.label)}</div>` : ''}
          </div>
        </div>

        ${visual.badge ? `
          <div class="delta-badge" data-qa-text style="background:${theme.accent2Soft}; color:${theme.accent2}; border:1px solid ${theme.accent2}55; transform:scale(${lerp(0.75, 1, badgeP)}); opacity:${clamp01(badgeP)};">
            ${escapeHtml(visual.badge)}
          </div>
        ` : ''}

        <div class="spark-box">
          <svg width="100%" height="110" viewBox="0 0 ${spW} ${spH}" preserveAspectRatio="none">
            <defs>
              <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.34" />
                <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0.0" />
              </linearGradient>
              <clipPath id="sparkClip">
                <rect x="0" y="0" width="${(spW * sparkDraw).toFixed(1)}" height="${spH}" />
              </clipPath>
            </defs>
            <g clip-path="url(#sparkClip)">
              <path d="${spArea}" fill="url(#sparkFill)" />
              <path d="${spPath}" fill="none" stroke="${theme.accent}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
            </g>
          </svg>
        </div>
      </div>
      ${footerStrip(visual.footerNote, p, theme, 0.56)}
    </div>
  `;
}

function renderBarChart({ visual, p, theme }) {
  const bars = Array.isArray(visual.bars) ? visual.bars : [];
  const maxBar = Math.max(1e-6, ...bars.map((b) => Number(b.value) || 0), Number(visual.benchmark?.value) || 0);
  const yMax = maxBar * 1.16;

  const svgW = 860;
  const svgH = 520;
  const padL = 56;
  const padR = 36;
  const padT = 62;
  const padB = 82;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const baseY = padT + plotH;

  const slotW = plotW / Math.max(1, bars.length);
  const barW = Math.min(118, slotW * 0.56);

  const gridLines = [0.25, 0.5, 0.75, 1.0].map((frac) => {
    const gy = baseY - frac * plotH;
    return `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${svgW - padR}" y2="${gy.toFixed(1)}" stroke="${theme.grid}" stroke-width="2" stroke-dasharray="6 6" />`;
  }).join('');

  let benchmarkSvg = '';
  if (visual.benchmark && Number.isFinite(Number(visual.benchmark.value))) {
    const bp = easeOutCubic(subProgress(p, 0.35, 0.70));
    const by = baseY - (Number(visual.benchmark.value) / yMax) * plotH;
    benchmarkSvg = `
      <g opacity="${bp.toFixed(3)}">
        <line x1="${padL}" y1="${by.toFixed(1)}" x2="${svgW - padR}" y2="${by.toFixed(1)}" stroke="${theme.danger}" stroke-width="3" stroke-dasharray="10 8" />
        <rect x="${svgW - padR - 210}" y="${(by - 34).toFixed(1)}" width="210" height="28" rx="8" fill="${theme.danger}" />
        <text x="${svgW - padR - 105}" y="${(by - 15).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="800">${escapeHtml(visual.benchmark.label || '')}</text>
      </g>
    `;
  }

  const barsSvg = bars.map((bar, idx) => {
    const startAt = 0.10 + idx * 0.09;
    const bp = springOut(subProgress(p, startAt, Math.min(0.86, startAt + 0.40)));
    const val = Number(bar.value) || 0;
    const targetH = (val / yMax) * plotH;
    const curH = Math.max(4, targetH * bp);
    const x = padL + idx * slotW + (slotW - barW) / 2;
    const y = baseY - curH;
    const fill = bar.color || (bar.highlight ? theme.accent : theme.accent2);
    const curNum = val * clamp01(bp);
    const valText = bar.display && bp > 0.92
      ? bar.display
      : `${formatNumber(curNum, { decimals: Number.isInteger(val) ? 0 : 1 })}${visual.unit ? ` ${visual.unit}` : ''}`;

    return `
      <g>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${curH.toFixed(1)}" rx="14" fill="${fill}" opacity="${bar.highlight ? '1' : '0.88'}" />
        ${bar.highlight ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="8" rx="4" fill="#ffffff" opacity="0.45" />` : ''}
        <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 16).toFixed(1)}" text-anchor="middle" fill="${bar.highlight ? theme.accent : theme.text}" font-size="28" font-weight="900" style="font-variant-numeric:tabular-nums;">
          ${escapeHtml(valText)}
        </text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${(baseY + 40).toFixed(1)}" text-anchor="middle" fill="${theme.muted}" font-size="23" font-weight="700">
          ${escapeHtml(bar.label)}
        </text>
      </g>
    `;
  }).join('');

  return `
    <div class="tpl-wrap">
      ${headerBlock(visual, p, theme, 'SO SÁNH DỮ LIỆU')}
      <div class="glass-card chart-card" data-qa-box style="background:${theme.card}; border:1px solid ${theme.border};">
        <div class="chart-top-row">
          <span class="chart-title" data-qa-text style="color:${theme.muted};">${escapeHtml(visual.badge || visual.unit || 'Biểu đồ so sánh')}</span>
          ${visual.unit ? `<span class="unit-pill" style="background:${theme.accentSoft}; color:${theme.accent};">${escapeHtml(visual.unit)}</span>` : ''}
        </div>
        <svg width="100%" viewBox="0 0 ${svgW} ${svgH}" style="display:block; overflow:visible;">
          ${gridLines}
          <line x1="${padL}" y1="${baseY}" x2="${svgW - padR}" y2="${baseY}" stroke="${theme.border}" stroke-width="2.5" />
          ${barsSvg}
          ${benchmarkSvg}
        </svg>
      </div>
      ${footerStrip(visual.footerNote, p, theme, 0.58)}
    </div>
  `;
}

function renderLineChart({ visual, p, theme }) {
  const points = Array.isArray(visual.points) ? visual.points : [];
  const vals = points.map((pt) => Number(pt.value) || 0);
  const minV = Math.min(0, ...vals);
  const maxV = Math.max(1e-6, ...vals) * 1.14;
  const spanV = Math.max(1e-6, maxV - minV);

  const svgW = 860;
  const svgH = 510;
  const padL = 62;
  const padR = 50;
  const padT = 66;
  const padB = 76;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const baseY = padT + plotH;

  const coords = points.map((pt, idx) => {
    const x = padL + (idx / Math.max(1, points.length - 1)) * plotW;
    const y = baseY - ((Number(pt.value) - minV) / spanV) * plotH;
    return { x, y, pt, frac: idx / Math.max(1, points.length - 1) };
  });

  const drawP = easeOutCubic(subProgress(p, 0.08, 0.84));
  const segFloat = drawP * Math.max(1, coords.length - 1);
  const segIdx = Math.min(coords.length - 2, Math.floor(segFloat));
  const segLocal = segFloat - segIdx;
  const curX = coords.length > 1 ? lerp(coords[segIdx].x, coords[segIdx + 1].x, segLocal) : coords[0]?.x ?? padL;
  const curY = coords.length > 1 ? lerp(coords[segIdx].y, coords[segIdx + 1].y, segLocal) : coords[0]?.y ?? baseY;
  const curVal = coords.length > 1 ? lerp(Number(coords[segIdx].pt.value), Number(coords[segIdx + 1].pt.value), segLocal) : Number(coords[0]?.pt.value ?? 0);

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${coords[coords.length - 1]?.x.toFixed(1) ?? padL},${baseY} L${coords[0]?.x.toFixed(1) ?? padL},${baseY} Z`;

  const gridLines = [0.25, 0.5, 0.75, 1.0].map((frac) => {
    const gy = baseY - frac * plotH;
    return `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${svgW - padR}" y2="${gy.toFixed(1)}" stroke="${theme.grid}" stroke-width="2" stroke-dasharray="6 6" />`;
  }).join('');

  const milestonesSvg = coords.map((c) => {
    const passed = drawP >= c.frac - 0.02;
    const mp = passed ? springOut(clamp01((drawP - (c.frac - 0.02)) / 0.14)) : 0;
    const xLabel = `<text x="${c.x.toFixed(1)}" y="${(baseY + 42).toFixed(1)}" text-anchor="middle" fill="${theme.muted}" font-size="21" font-weight="700">${escapeHtml(c.pt.label)}</text>`;
    if (!c.pt.milestone && c.frac > 0 && c.frac < 1) {
      return `${xLabel}<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${(6 * mp).toFixed(1)}" fill="${theme.accent2}" />`;
    }
    const labelText = c.pt.note || formatNumber(c.pt.value, { decimals: 0, suffix: visual.unit ? ` ${visual.unit}` : '' });
    return `
      ${xLabel}
      <g opacity="${mp.toFixed(3)}">
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="9" fill="${theme.accent}" stroke="#ffffff" stroke-width="3" />
        <rect x="${(c.x - 66).toFixed(1)}" y="${(c.y - 52).toFixed(1)}" width="132" height="34" rx="10" fill="${theme.cardStrong}" stroke="${theme.accent}" stroke-width="2" />
        <text x="${c.x.toFixed(1)}" y="${(c.y - 29).toFixed(1)}" text-anchor="middle" fill="${theme.text}" font-size="18" font-weight="800">${escapeHtml(labelText)}</text>
      </g>
    `;
  }).join('');

  const liveReadout = formatNumber(curVal, { decimals: 0, suffix: visual.unit ? ` ${visual.unit}` : '' });

  return `
    <div class="tpl-wrap">
      ${headerBlock(visual, p, theme, 'TĂNG TRƯỞNG KÉP')}
      <div class="glass-card chart-card" data-qa-box style="background:${theme.card}; border:1px solid ${theme.border};">
        <div class="chart-top-row">
          <span class="chart-title" data-qa-text style="color:${theme.muted};">${escapeHtml(visual.badge || 'Quỹ đạo theo thời gian')}</span>
          <span class="live-pill" style="background:${theme.accentSoft}; color:${theme.accent}; border:1px solid ${theme.accent}66;">${escapeHtml(liveReadout)}</span>
        </div>
        <svg width="100%" viewBox="0 0 ${svgW} ${svgH}" style="display:block; overflow:visible;">
          <defs>
            <linearGradient id="lineAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${theme.accent2}" stop-opacity="0.38" />
              <stop offset="100%" stop-color="${theme.accent2}" stop-opacity="0.02" />
            </linearGradient>
            <clipPath id="lineClip">
              <rect x="0" y="0" width="${(curX + 6).toFixed(1)}" height="${svgH}" />
            </clipPath>
          </defs>
          ${gridLines}
          <line x1="${padL}" y1="${baseY}" x2="${svgW - padR}" y2="${baseY}" stroke="${theme.border}" stroke-width="2.5" />
          <g clip-path="url(#lineClip)">
            <path d="${areaPath}" fill="url(#lineAreaGrad)" />
            <path d="${linePath}" fill="none" stroke="${theme.accent2}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />
          </g>
          ${milestonesSvg}
          <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="15" fill="${theme.accent}" opacity="0.28" />
          <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="8" fill="${theme.accent}" stroke="#ffffff" stroke-width="3" />
        </svg>
      </div>
      ${footerStrip(visual.footerNote, p, theme, 0.58)}
    </div>
  `;
}

function renderComparisonSplit({ visual, p, theme }) {
  const lp = springOut(subProgress(p, 0.08, 0.44));
  const rp = springOut(subProgress(p, 0.22, 0.58));
  const vsP = easeOutBack(subProgress(p, 0.30, 0.58));
  const deltaP = easeOutCubic(subProgress(p, 0.56, 0.82));

  const toneStyle = (tone) => {
    if (tone === 'positive') return { color: theme.accent2, bg: theme.accent2Soft, border: `${theme.accent2}66` };
    if (tone === 'negative') return { color: theme.danger, bg: theme.dangerSoft, border: `${theme.danger}66` };
    return { color: theme.accent, bg: theme.accentSoft, border: `${theme.accent}66` };
  };

  const renderSide = (side, prog, slideFrom) => {
    if (!side) return '';
    const ts = toneStyle(side.tone);
    const ptsHtml = Array.isArray(side.points) && side.points.length
      ? `<ul class="split-points">${side.points.slice(0, 3).map((pt) => `<li data-qa-text style="color:${theme.muted};">• ${escapeHtml(pt)}</li>`).join('')}</ul>`
      : '';
    return `
      <div class="glass-card split-card" data-qa-box data-qa-item style="background:${theme.card}; border:2px solid ${ts.border}; transform:translateX(${lerp(slideFrom, 0, clamp01(prog))}px); opacity:${clamp01(prog * 1.4)};">
        ${side.tag ? `<div class="split-tag" style="background:${ts.bg}; color:${ts.color};">${escapeHtml(side.tag)}</div>` : ''}
        <div class="split-title" data-qa-text style="color:${theme.text};">${escapeHtml(side.title)}</div>
        <div class="split-value" data-qa-text style="color:${ts.color};">${escapeHtml(side.value)}</div>
        ${side.subtext ? `<div class="split-sub" data-qa-text style="color:${theme.muted};">${escapeHtml(side.subtext)}</div>` : ''}
        ${ptsHtml}
      </div>
    `;
  };

  return `
    <div class="tpl-wrap">
      ${headerBlock(visual, p, theme, 'ĐỐI CHIẾU HAI BÊN')}
      <div class="split-stack">
        ${renderSide(visual.left, lp, -20)}
        <div class="vs-pill-wrap">
          <div class="vs-pill" style="background:${theme.accent}; color:#0f172a; transform:scale(${lerp(0.6, 1, clamp01(vsP))}); opacity:${clamp01(vsP)};">VS</div>
        </div>
        ${renderSide(visual.right, rp, 20)}
      </div>
      ${visual.delta ? `
        <div class="delta-banner" data-qa-box data-qa-text style="background:${theme.accentSoft}; border:1px solid ${theme.accent}66; color:${theme.accent}; opacity:${deltaP}; transform:translateY(${lerp(16, 0, deltaP)}px);">
          ${escapeHtml(visual.delta)}
        </div>
      ` : footerStrip(visual.footerNote, p, theme, 0.58)}
    </div>
  `;
}

function renderTimelineSteps({ visual, p, theme }) {
  const steps = Array.isArray(visual.steps) ? visual.steps : [];
  const railFill = easeOutCubic(subProgress(p, 0.08, 0.82));

  const stepsHtml = steps.map((st, idx) => {
    const threshold = 0.08 + (idx / Math.max(1, steps.length)) * 0.62;
    const sp = springOut(subProgress(p, threshold, Math.min(0.95, threshold + 0.24)));
    const active = p >= threshold + 0.04;
    const accent = st.highlight ? theme.accent : theme.accent2;
    return `
      <div class="tl-step" data-qa-item style="opacity:${clamp01(sp * 1.4)}; transform:translateX(${lerp(20, 0, clamp01(sp))}px);">
        <div class="tl-node" style="background:${active ? accent : theme.cardStrong}; border:3px solid ${active ? accent : theme.border}; color:${active ? '#0f172a' : theme.muted};">
          ${escapeHtml(st.stepLabel || String(idx + 1))}
        </div>
        <div class="glass-card tl-card" data-qa-box style="background:${theme.card}; border:1px solid ${st.highlight && active ? accent : theme.border};">
          <div class="tl-title" data-qa-text style="color:${st.highlight ? accent : theme.text};">${escapeHtml(st.title)}</div>
          ${st.detail ? `<div class="tl-detail" data-qa-text style="color:${theme.muted};">${escapeHtml(st.detail)}</div>` : ''}
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="tpl-wrap">
      ${headerBlock(visual, p, theme, 'LỘ TRÌNH TỪNG BƯỚC')}
      <div class="tl-list" data-qa-box>
        <div class="tl-rail-bg" style="background:${theme.border};">
          <div class="tl-rail-fill" style="background:${theme.accent2}; height:${(railFill * 100).toFixed(1)}%;"></div>
        </div>
        ${stepsHtml}
      </div>
      ${footerStrip(visual.footerNote, p, theme, 0.62)}
    </div>
  `;
}

function renderNewsCard({ visual, p, t, theme }) {
  const cardP = springOut(subProgress(p, 0.06, 0.36));
  const hlP = easeOutCubic(subProgress(p, 0.22, 0.62));
  const quoteP = easeOutCubic(subProgress(p, 0.42, 0.72));
  const dotPulse = 0.55 + Math.sin(t * 6) * 0.45;

  return `
    <div class="tpl-wrap">
      ${headerBlock(visual, p, theme, 'TIN ĐIỂM NÓNG')}
      <div class="glass-card news-card" data-qa-box style="background:${theme.card}; border:1px solid ${theme.border}; transform:scale(${lerp(0.94, 1, clamp01(cardP))}); opacity:${clamp01(cardP * 1.4)};">
        <div class="news-masthead" style="border-bottom:1px solid ${theme.border};">
          <div class="news-source" data-qa-text style="color:${theme.text};">
            <span class="live-dot" style="background:${theme.danger}; opacity:${dotPulse.toFixed(2)};"></span>
            <span>${escapeHtml(visual.source || 'BẢN TIN TÀI CHÍNH')}</span>
          </div>
          <div class="news-date" style="color:${theme.muted};">${escapeHtml(visual.date || 'CẬP NHẬT')}</div>
        </div>

        ${visual.highlightText ? `
          <div class="news-highlight-box" data-qa-text style="color:${theme.text};">
            <span class="hl-wrap">
              <span class="hl-bg" style="background:${theme.accentSoft}; border-bottom:4px solid ${theme.accent}; width:${(hlP * 100).toFixed(1)}%;"></span>
              <span class="hl-fg">${escapeHtml(visual.highlightText)}</span>
            </span>
          </div>
        ` : ''}

        ${visual.quote ? `
          <div class="news-quote" data-qa-text style="border-left:5px solid ${theme.accent2}; color:${theme.muted}; opacity:${quoteP}; transform:translateY(${lerp(12, 0, quoteP)}px);">
            "${escapeHtml(visual.quote)}"
          </div>
        ` : ''}

        ${visual.badge ? `
          <div class="news-badge-row">
            <span class="delta-badge" style="background:${theme.accentSoft}; color:${theme.accent}; border:1px solid ${theme.accent}55;">${escapeHtml(visual.badge)}</span>
          </div>
        ` : ''}
      </div>
      ${footerStrip(visual.footerNote, p, theme, 0.58)}
    </div>
  `;
}

function renderPieDonut({ visual, p, theme }) {
  const slices = Array.isArray(visual.slices) ? visual.slices : [];
  const total = Math.max(1e-6, slices.reduce((acc, s) => acc + Math.max(0, Number(s.value) || 0), 0));
  const palette = [theme.accent, theme.accent2, '#38bdf8', '#a78bfa', theme.danger, '#f472b6'];

  const r = 165;
  const c = 2 * Math.PI * r;
  const sweep = easeOutCubic(subProgress(p, 0.08, 0.72));

  let accLen = 0;
  const arcsSvg = slices.map((sl, idx) => {
    const val = Math.max(0, Number(sl.value) || 0);
    const len = (val / total) * c;
    const visLen = Math.max(0, Math.min(len, c * sweep - accLen));
    const offset = -accLen;
    accLen += len;
    const color = sl.color || palette[idx % palette.length];
    return `
      <circle
        cx="230" cy="230" r="${r}"
        fill="none"
        stroke="${color}"
        stroke-width="${sl.highlight ? 56 : 46}"
        stroke-dasharray="${visLen.toFixed(2)} ${(c + 10).toFixed(2)}"
        stroke-dashoffset="${offset.toFixed(2)}"
        transform="rotate(-90 230 230)"
      />
    `;
  }).join('');

  const legendHtml = slices.map((sl, idx) => {
    const color = sl.color || palette[idx % palette.length];
    const pct = Math.round(((Number(sl.value) || 0) / total) * 100);
    const lp = easeOutCubic(subProgress(p, 0.24 + idx * 0.08, Math.min(0.92, 0.48 + idx * 0.08)));
    return `
      <div class="legend-item" data-qa-item style="background:${theme.cardStrong}; border:1px solid ${sl.highlight ? color : theme.border}; opacity:${lp}; transform:translateY(${lerp(12, 0, lp)}px);">
        <span class="legend-dot" style="background:${color};"></span>
        <span class="legend-label" data-qa-text style="color:${theme.text};">${escapeHtml(sl.label)}</span>
        <span class="legend-pct" style="color:${color};">${pct}%</span>
      </div>
    `;
  }).join('');

  return `
    <div class="tpl-wrap">
      ${headerBlock(visual, p, theme, 'CƠ CẤU TỶ TRỌNG')}
      <div class="glass-card donut-card" data-qa-box style="background:${theme.card}; border:1px solid ${theme.border};">
        <div class="donut-stage">
          <svg width="460" height="460" viewBox="0 0 460 460">
            <circle cx="230" cy="230" r="${r}" fill="none" stroke="${theme.border}" stroke-width="46" />
            ${arcsSvg}
          </svg>
          <div class="donut-center">
            <div class="donut-val" data-qa-text style="color:${theme.text};">${escapeHtml(visual.centerValue || '100%')}</div>
            ${visual.centerLabel ? `<div class="donut-lbl" style="color:${theme.muted};">${escapeHtml(visual.centerLabel)}</div>` : ''}
          </div>
        </div>
        <div class="legend-grid">${legendHtml}</div>
      </div>
      ${footerStrip(visual.footerNote, p, theme, 0.62)}
    </div>
  `;
}

function renderTakeawayCta({ visual, p, theme }) {
  const heroP = springOut(subProgress(p, 0.06, 0.40));
  const bullets = Array.isArray(visual.bullets) ? visual.bullets : [];
  const ctaP = easeOutBack(subProgress(p, 0.56, 0.86));

  const bulletsHtml = bullets.map((b, idx) => {
    const bp = easeOutCubic(subProgress(p, 0.22 + idx * 0.10, Math.min(0.88, 0.46 + idx * 0.10)));
    return `
      <div class="bullet-pill" data-qa-item data-qa-text style="background:${theme.cardStrong}; border:1px solid ${theme.border}; color:${theme.text}; opacity:${bp}; transform:translateX(${lerp(-28, 0, bp)}px);">
        <span class="bullet-num" style="background:${theme.accent}; color:#0f172a;">${idx + 1}</span>
        <span>${escapeHtml(b)}</span>
      </div>
    `;
  }).join('');

  return `
    <div class="tpl-wrap">
      ${headerBlock(visual, p, theme, 'CÔNG THỨC GHI NHỚ')}
      <div class="glass-card cta-card" data-qa-box style="background:${theme.card}; border:2px solid ${theme.accent}66; transform:scale(${lerp(0.93, 1, clamp01(heroP))}); opacity:${clamp01(heroP * 1.4)};">
        ${visual.formula ? `
          <div class="formula-box" data-qa-text style="background:${theme.accentSoft}; border:1px solid ${theme.accent}88; color:${theme.accent};">
            ${escapeHtml(visual.formula)}
          </div>
        ` : ''}
        <div class="bullets-stack">${bulletsHtml}</div>
        ${visual.cta ? `
          <div class="cta-pill" data-qa-text style="background:${theme.accent2}; color:#04120c; transform:scale(${lerp(0.84, 1, clamp01(ctaP))}); opacity:${clamp01(ctaP)};">
            ${escapeHtml(visual.cta)}
          </div>
        ` : ''}
      </div>
      ${footerStrip(visual.footerNote, p, theme, 0.62)}
    </div>
  `;
}

export function renderTemplateScene(ctx) {
  const visual = ctx.visual || ctx.scene?.visual || {};
  switch (visual.template) {
    case 'hook_stat':
      return renderHookStat(ctx);
    case 'bar_chart':
      return renderBarChart(ctx);
    case 'line_chart':
      return renderLineChart(ctx);
    case 'comparison_split':
      return renderComparisonSplit(ctx);
    case 'timeline_steps':
      return renderTimelineSteps(ctx);
    case 'news_card':
      return renderNewsCard(ctx);
    case 'pie_donut':
      return renderPieDonut(ctx);
    case 'takeaway_cta':
      return renderTakeawayCta(ctx);
    default:
      return renderHookStat(ctx);
  }
}
