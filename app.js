/**
 * IronRank prototype
 * - Demo-only ranking logic (bodyweight ratios, not a medical/official standard)
 * - Handles nav, calculator, rank reveal, next-rank targets, and leaderboard
 */
(() => {
  'use strict';

  // ---------- DATA ----------
  const TIERS = [
    { name: 'Iron',    min: 0,  color: '#A6A8AA', key: 'iron' },
    { name: 'Bronze',  min: 20, color: '#C47A4B', key: 'bronze' },
    { name: 'Silver',  min: 40, color: '#CED5DC', key: 'silver' },
    { name: 'Gold',    min: 60, color: '#F2C14E', key: 'gold' },
    { name: 'Diamond', min: 80, color: '#65DDEB', key: 'diamond' },
    { name: 'Titan',   min: 95, color: '#F05A37', key: 'titan' },
  ];

  // Ratio targets at score 100 (elite reference), scaled by sex.
  const ELITE = {
    male:   { bench: 1.60, squat: 2.30, deadlift: 2.80, ohp: 1.05 },
    female: { bench: 1.05, squat: 1.85, deadlift: 2.25, ohp: 0.70 },
  };

  const LIFT_META = {
    bench:    { label: 'BENCH PRESS',    short: 'Bench',    weight: 0.25 },
    squat:    { label: 'SQUAT',          short: 'Squat',    weight: 0.30 },
    deadlift: { label: 'DEADLIFT',       short: 'Deadlift', weight: 0.30 },
    ohp:      { label: 'OVERHEAD PRESS', short: 'OHP',      weight: 0.15 },
  };
  const LIFT_KEYS = ['bench', 'squat', 'deadlift', 'ohp'];

  // Seed demo leaderboard (overall scores)
  // No fake or seeded lifters. The leaderboard is populated only by Supabase profiles.

  // ---------- STATE ----------
  const state = {
    unit: 'kg',
    sex: 'male',
    profile: null,
    lifts: { bodyweight: 0, bench: 0, squat: 0, deadlift: 0, ohp: 0 },
    result: null,
    leaderboard: [],
    userEntry: null,
  };

  const PROFILE_STORAGE_KEY = 'ironrank_profile_v2';
  const LEGACY_PROFILE_STORAGE_KEY = 'ironrank_profile';
  let supabase = null;
  let authUser = null;

  async function calculateServerRank(inputKg, sex) {
    if (!supabase) return null;
    const { data, error } = await supabase.rpc('ironrank_calculate', {
      p_bodyweight_kg: inputKg.bodyweight,
      p_bench_kg: inputKg.bench,
      p_squat_kg: inputKg.squat,
      p_deadlift_kg: inputKg.deadlift,
      p_ohp_kg: inputKg.ohp,
      p_sex: sex,
    });
    if (error) throw error;
    return Array.isArray(data) ? data[0] : data;
  }

  function getSupabaseConfig() {
    const config = window.IRONRANK_CONFIG || {};
    return {
      url: config.SUPABASE_URL || config.supabaseUrl || '',
      anonKey: config.SUPABASE_ANON_KEY || config.supabaseAnonKey || '',
    };
  }

  function initSupabase() {
    const { url, anonKey } = getSupabaseConfig();
    if (!window.supabase?.createClient) {
      console.error('[IronRank] Supabase SDK failed to load. Check the CDN script in index.html.');
      authUser = null;
      return null;
    }
    if (!url || !anonKey) {
      console.error('[IronRank] Supabase URL or anon/publishable key is missing. Check config.js.');
      authUser = null;
      return null;
    }
    try {
      supabase = window.supabase.createClient(url, anonKey);
      return supabase;
    } catch (error) {
      supabase = null;
      return null;
    }
  }
  const DEMO_PROFILE = {
    name: 'Iron Malek',
    handle: 'IronMalek',
    sex: 'male',
    unit: 'kg',
    best: { bodyweight: 82, bench: 105, squat: 150, deadlift: 188, ohp: 67 },
  };

  // ---------- UTIL ----------
  const KG_PER_LB = 0.45359237;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const round1 = (n) => Math.round(n * 10) / 10;
  const toKg = (val, unit) => unit === 'lb' ? val * KG_PER_LB : val;
  const fromKg = (kg, unit) => unit === 'lb' ? kg / KG_PER_LB : kg;

  // Display weights in training-friendly increments: 0.5 kg or 1 lb.
  function roundWeightDisplay(kg, unit) {
    const value = fromKg(kg, unit);
    if (unit === 'kg') return Math.round(value * 2) / 2;
    return Math.max(1, Math.round(value));
  }

  const fmtWeight = (kg, unit) => {
    const rounded = roundWeightDisplay(kg, unit);
    return `${formatNumber(rounded)} ${unit.toUpperCase()}`;
  };
  const formatNumber = (n) => {
    const rounded = unitSafeRound(n);
    return rounded % 1 === 0 ? String(rounded) : rounded.toFixed(1);
  };
  const unitSafeRound = (n) => Math.round(n * 10) / 10;
  const stripTrailing = (n) => formatNumber(n);
  const fmtRatio = (n) => `${n.toFixed(2)}x`;

  function tierForScore(score) {
    let t = TIERS[0];
    for (const tier of TIERS) { if (score >= tier.min) t = tier; }
    return t;
  }
  function nextTierForScore(score) {
    for (const tier of TIERS) { if (score < tier.min) return tier; }
    return null; // maxed
  }
  function tierProgress(score) {
    const current = tierForScore(score);
    const next = nextTierForScore(score);
    if (!next) return 100;
    const span = next.min - current.min;
    return clamp(((score - current.min) / span) * 100, 0, 100);
  }

  // ---------- RANKING ----------
  function calcLiftScore(liftKg, bwKg, liftKey, sex) {
    if (bwKg <= 0) return { ratio: 0, score: 0 };
    const ratio = liftKg / bwKg;
    const elite = ELITE[sex][liftKey];
    // Score 0..100 scaled against an elite reference, eased slightly at top end.
    const raw = (ratio / elite) * 100;
    const score = clamp(raw, 0, 120); // allow slight overflow for display; cap later
    return { ratio, score };
  }

  function computeResult(inputKg, sex) {
    const bw = inputKg.bodyweight;
    const perLift = {};
    let overall = 0;
    let totalLifted = 0;

    for (const key of LIFT_KEYS) {
      const lifted = inputKg[key];
      totalLifted += lifted;
      const { ratio, score } = calcLiftScore(lifted, bw, key, sex);
      const capped = clamp(score, 0, 100);
      perLift[key] = { kg: lifted, ratio, score: capped };
      overall += capped * LIFT_META[key].weight;
    }

    overall = round1(clamp(overall, 0, 100));
    const tier = tierForScore(overall);
    const next = nextTierForScore(overall);
    const percentile = calcPercentile(overall);
    const totalRatio = bw > 0 ? totalLifted / bw : 0;

    return { bw, sex, overall, tier, next, percentile, perLift, totalLifted, totalRatio };
  }

  // Demo percentile curve: makes mid scores feel earned, top rare.
  function calcPercentile(score) {
    // Piecewise curve tuned for the demo distribution.
    const p = 100 / (1 + Math.exp(-(score - 52) / 11));
    return clamp(Math.round(p), 1, 99);
  }

  function nextTargets(result) {
    const { bw, sex, next } = result;
    if (!next) {
      return LIFT_KEYS.map((key) => ({
        key,
        label: LIFT_META[key].label,
        current: result.perLift[key].kg,
        target: result.perLift[key].kg,
        hit: true,
      }));
    }
    // Compute the lift weight needed to reach "next.min" score on that lift alone.
    return LIFT_KEYS.map((key) => {
      const elite = ELITE[sex][key];
      const targetRatio = (next.min / 100) * elite;
      const exactTargetKg = targetRatio * bw;
      // Round upward so the displayed target is never weaker than the displayed plate increment.
      const targetKg = state.unit === 'kg'
        ? Math.ceil(exactTargetKg * 2) / 2
        : Math.ceil(exactTargetKg / KG_PER_LB);
      const current = result.perLift[key].kg;
      return {
        key,
        label: LIFT_META[key].label,
        current,
        target: targetKg,
        hit: current >= targetKg - 0.01,
        delta: Math.max(0, targetKg - current),
      };
    });
  }

  // ---------- LEADERBOARD ----------
  function buildLeaderboard() {
    const entries = state.userEntry ? [state.userEntry] : [];
    entries.sort((a, b) => b.overall - a.overall || b.ratio - a.ratio);
    entries.forEach((entry, index) => { entry.rank = index + 1; });
    state.leaderboard = entries;
  }

  function getFilteredLeaderboard(skipRemoteFilters = false) {
    const rawLift = document.getElementById('filterLift').value;
    const rawTier = document.getElementById('filterTier').value;
    const lift = isAllowedLiftFilter(rawLift) ? rawLift : 'overall';
    const tier = isAllowedTierFilter(rawTier) ? rawTier : 'all';
    const q = sanitizeSearch(document.getElementById('searchName').value).toLowerCase();

    let list = [...state.leaderboard];

    // When filtering by lift, recompute a display score for that lift.
    if (lift !== 'overall') {
      list = list.map((e) => {
        const sex = e.sex || 'male';
        const bw = e.bw;
        const { ratio, score } = calcLiftScore(e.lifts[lift], bw, lift, sex);
        const s = round1(clamp(score, 0, 100));
        const t = tierForScore(s);
        return { ...e, displayScore: s, displayTier: t.name, displayColor: t.color, displayRatio: ratio, displayLiftKg: e.lifts[lift] };
      }).sort((a, b) => b.displayScore - a.displayScore || b.displayRatio - a.displayRatio)
        .map((e, i) => ({ ...e, rank: i + 1 }));
    } else {
      list = list.map((e) => ({ ...e, displayScore: e.overall, displayTier: e.tier, displayColor: e.color, displayRatio: e.ratio, displayLiftKg: e.total }));
    }

    if (tier !== 'all') list = list.filter((e) => e.displayTier === tier);
    if (q) list = list.filter((e) => e.name.toLowerCase().includes(q));
    return list;
  }

  // ---------- RENDER ----------
  function renderTiers() {
    const grid = document.getElementById('tiersGrid');
    const labels = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    const ranges = ['0 - 19', '20 - 39', '40 - 59', '60 - 79', '80 - 94', '95 - 100'];
    grid.innerHTML = TIERS.map((t, i) => `
      <div class="tier-card" style="--tc:${t.color}">
        <div class="tier-icon"><span>${labels[i]}</span></div>
        <div class="tier-name">${t.name.toUpperCase()}</div>
        <div class="tier-range">${ranges[i]} SCORE</div>
      </div>
    `).join('');
  }

  function renderBoardTable(containerId, list, limit) {
    const el = document.getElementById(containerId);
    const rows = (typeof limit === 'number' ? list.slice(0, limit) : list);
    if (!rows.length) {
      el.innerHTML = `
        <div class="empty-board">
          <div>
            <p>No lifters ranked yet. Be the first to log your lifts!</p>
            <button type="button" class="btn btn-primary empty-board-action" data-nav="calculator">Calculate My Rank</button>
          </div>
        </div>
      `;
      el.querySelector('[data-nav="calculator"]')?.addEventListener('click', () => showPage('calculator'));
      return;
    }

    const liftFilter = document.getElementById('filterLift')?.value || 'overall';
    const liftLabels = {
      overall: 'TOTAL', bench: 'BENCH', squat: 'SQUAT', deadlift: 'DEADLIFT', ohp: 'OHP'
    };

    el.innerHTML = `
      <table class="board-table">
        <thead>
          <tr>
            <th class="rank-col">#</th>
            <th>LIFTER</th>
            <th>CATEGORY</th>
            <th>TIER</th>
            <th>SCORE</th>
            <th>${liftLabels[liftFilter] || 'TOTAL'}</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((e) => {
            const selectedLiftKg = liftFilter === 'overall'
              ? e.total
              : (e.lifts[liftFilter] || 0);
            const category = `${e.sex === 'female' ? 'Female' : 'Male'} · ${fmtWeight(e.bw, state.unit)} BW`;
            return `
              <tr ${e.isUser ? 'style="background:rgba(240,90,55,.06);"' : ''}>
                <td class="rank-col">${String(e.rank).padStart(2, '0')}</td>
                <td>
                  <div class="lifter-cell">
                    <span class="avatar" style="${e.isUser ? 'border-color:rgba(240,90,55,.6);color:var(--titan);' : ''}">${initials(e.name)}</span>
                    <span class="lifter-name">${escapeHtml(e.name)}</span>
                    ${e.isUser ? '<span class="you-badge">YOU</span>' : ''}
                  </div>
                </td>
                <td class="category-cell">${escapeHtml(category)}</td>
                <td>
                  <span class="tier-pill" style="color:${e.displayColor || e.color}">
                    <span class="pdot"></span>${(e.displayTier || e.tier).toUpperCase()}
                  </span>
                </td>
                <td class="score-cell">${Number(e.displayScore ?? e.overall).toFixed(1)}</td>
                <td>${liftFilter === 'overall' ? fmtWeight(selectedLiftKg, state.unit) : fmtWeight(selectedLiftKg, state.unit)}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }

  function initials(name) {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('');
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }

  function sanitizeDisplayName(value) {
    return String(value || 'Iron Lifter')
      .replace(/[^a-zA-Z0-9 _.-]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 32) || 'Iron Lifter';
  }

  function sanitizeSearch(value) {
    return String(value || '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 64);
  }

  function isAllowedLiftFilter(value) {
    return ['overall', 'bench', 'squat', 'deadlift', 'ohp'].includes(value);
  }

  function isAllowedTierFilter(value) {
    return ['all', 'Iron', 'Bronze', 'Silver', 'Gold', 'Diamond', 'Titan'].includes(value);
  }

  function refreshBoards() {
    buildLeaderboard();
    const full = getFilteredLeaderboard();
    renderBoardTable('leaderboardTable', full);
    // Home shows top 5 overall regardless of filters
    const overall = [...state.leaderboard].map(e => ({ ...e, displayScore: e.overall, displayTier: e.tier, displayColor: e.color, displayLiftKg: e.total }));
    renderBoardTable('homeBoard', overall, 5);
  }

  // ---------- NAV ----------
  function showPage(name) {
    document.querySelectorAll('.page').forEach(p => p.classList.toggle('page-active', p.dataset.page === name));
    document.querySelectorAll('[data-nav]').forEach(btn => {
      if (btn.classList.contains('nav-link')) btn.classList.toggle('active', btn.dataset.nav === name);
    });
    // close mobile menu
    document.getElementById('mainNav').classList.remove('open');
    document.getElementById('menuToggle').setAttribute('aria-expanded', 'false');
    window.scrollTo({ top: 0, behavior: prefersReduced() ? 'auto' : 'smooth' });

    // refresh home board when landing there
    if (name === 'home' || name === 'leaderboard') refreshBoards();
  }

  function prefersReduced() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // ---------- CALCULATOR ----------
  function readInputs() {
    const bw = parseFloat(document.getElementById('bodyweight').value);
    const bench = parseFloat(document.getElementById('bench').value);
    const squat = parseFloat(document.getElementById('squat').value);
    const deadlift = parseFloat(document.getElementById('deadlift').value);
    const ohp = parseFloat(document.getElementById('ohp').value);
    const sex = document.getElementById('sex').value;
    return { bw, bench, squat, deadlift, ohp, sex };
  }

  function validate(v) {
    const fields = [
      ['bodyweight', v.bw, 'Bodyweight', 30, 300],
      ['bench', v.bench, 'Bench press', 1, 600],
      ['squat', v.squat, 'Squat', 1, 600],
      ['deadlift', v.deadlift, 'Deadlift', 1, 600],
      ['ohp', v.ohp, 'Overhead press', 1, 600],
    ];

    document.querySelectorAll('#bodyweight, #bench, #squat, #deadlift, #ohp').forEach((el) => {
      el.setAttribute('aria-invalid', 'false');
      el.removeAttribute('aria-describedby');
    });

    for (const [id, val, label, minKg, maxKg] of fields) {
      if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) {
        return { ok: false, msg: `Enter a valid ${label.toLowerCase()} greater than 0.`, id };
      }
      const kg = toKg(val, state.unit);
      if (!Number.isFinite(kg)) {
        return { ok: false, msg: `${label} contains an invalid number.`, id };
      }
      if (kg < minKg || kg > maxKg) {
        const min = state.unit === 'kg' ? minKg : Math.round(minKg / KG_PER_LB);
        const max = state.unit === 'kg' ? maxKg : Math.round(maxKg / KG_PER_LB);
        return { ok: false, msg: `${label} must be between ${min} and ${max} ${state.unit.toUpperCase()}.`, id };
      }
    }
    return { ok: true };
  }

  function showError(msg, focusId) {
    const el = document.getElementById('formError');
    el.textContent = msg || '';
    if (focusId && msg) {
      const field = document.getElementById(focusId);
      if (field) {
        field.setAttribute('aria-invalid', 'true');
        field.setAttribute('aria-describedby', 'formError');
        field.focus({ preventScroll: false });
      }
    }
  }

  function gatherKg() {
    const v = readInputs();
    return {
      bodyweight: toKg(v.bw, state.unit),
      bench: toKg(v.bench, state.unit),
      squat: toKg(v.squat, state.unit),
      deadlift: toKg(v.deadlift, state.unit),
      ohp: toKg(v.ohp, state.unit),
      sex: v.sex,
    };
  }

  function updatePreview() {
    const v = readInputs();
    const ready = [v.bw, v.bench, v.squat, v.deadlift, v.ohp].every(n => Number.isFinite(n) && n > 0);
    const scoreEl = document.getElementById('previewScore');
    const bar = document.getElementById('previewBar');
    const tierEl = document.getElementById('previewTier');
    if (!ready) {
      scoreEl.textContent = '0.0';
      bar.style.width = '0%';
      bar.style.background = 'linear-gradient(90deg, #C47A4B, #F2C14E)';
      tierEl.textContent = 'Enter your numbers to see a live estimate.';
      return;
    }
    const kg = gatherKg();
    const r = computeResult(kg, kg.sex);
    scoreEl.textContent = r.overall.toFixed(1);
    bar.style.width = r.overall + '%';
    bar.style.background = `linear-gradient(90deg, ${r.tier.color}, ${r.next ? r.next.color : r.tier.color})`;
    const next = r.next ? `Next: ${r.next.name} at ${r.next.min}.` : 'Top tier reached.';
    tierEl.innerHTML = `<span style="color:${r.tier.color};font-weight:700">${r.tier.name}</span> tier estimate. ${next}`;
  }

  async function handleCalculate() {
    const v = readInputs();
    const check = validate(v);
    if (!check.ok) { showError(check.msg, check.id); return; }
    showError('');

    const btn = document.getElementById('calcBtn');
    btn.classList.add('loading');
    btn.disabled = true;
    btn.querySelector('.btn-label').textContent = 'Calculating...';

    // Short dramatic pause (skipped for reduced motion).
    const delay = prefersReduced() ? 0 : 900;
    await new Promise(res => setTimeout(res, delay));

    const kg = gatherKg();
    const result = computeResult(kg, kg.sex);
    state.result = result;
    state.lifts = { bodyweight: kg.bodyweight, bench: kg.bench, squat: kg.squat, deadlift: kg.deadlift, ohp: kg.ohp };
    state.sex = kg.sex;

    renderResult(result);

    btn.classList.remove('loading');
    btn.disabled = false;
    btn.querySelector('.btn-label').textContent = 'Recalculate';

    const section = document.getElementById('resultSection');
    section.classList.remove('hidden');
    // animate reveal elements inside result
    section.querySelectorAll('.reveal').forEach(el => el.classList.remove('visible'));
    requestAnimationFrame(() => {
      section.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
      section.scrollIntoView({ behavior: prefersReduced() ? 'auto' : 'smooth', block: 'start' });
    });
  }

  function renderResult(r) {
    document.documentElement.style.setProperty('--tier-color', r.tier.color);
    document.getElementById('resultTier').textContent = r.tier.name.toUpperCase();
    document.getElementById('resultTier').style.color = r.tier.color;
    document.getElementById('resultScore').textContent = r.overall.toFixed(1);
    document.getElementById('resultPercentile').innerHTML = `Stronger than <strong>${r.percentile}%</strong> of lifters (demo estimate)`;
    document.getElementById('resultTotal').textContent = fmtWeight(r.totalLifted, state.unit);
    document.getElementById('resultRatio').textContent = fmtRatio(r.totalRatio);
    document.getElementById('resultBw').textContent = `BW: ${fmtWeight(r.bw, state.unit).toUpperCase()}`;

    // ring
    const circumference = 2 * Math.PI * 96;
    const offset = circumference - (r.overall / 100) * circumference;
    const ring = document.getElementById('ringProgress');
    ring.style.strokeDasharray = `${circumference}`;
    ring.style.strokeDashoffset = prefersReduced() ? offset : circumference;
    if (!prefersReduced()) {
      requestAnimationFrame(() => { ring.style.transition = 'stroke-dashoffset 900ms cubic-bezier(.2,.8,.2,1)'; ring.style.strokeDashoffset = offset; });
    }

    // breakdown
    const breakdown = document.getElementById('liftBreakdown');
    breakdown.innerHTML = LIFT_KEYS.map((key) => {
      const meta = LIFT_META[key];
      const d = r.perLift[key];
      const pct = clamp(d.score, 0, 100);
      return `
        <div class="lift-row">
          <div class="lift-row-top">
            <span class="lift-name">${meta.label}</span>
            <span class="lift-val">${fmtWeight(d.kg, state.unit)} <span>${fmtRatio(d.ratio)}</span></span>
          </div>
          <div class="lift-bar"><div class="lift-bar-fill" data-width="${pct}" style="width:0%"></div></div>
          <div class="lift-target">Lift score: ${d.score.toFixed(1)} / 100</div>
        </div>
      `;
    }).join('');
    // animate bars
    requestAnimationFrame(() => {
      breakdown.querySelectorAll('.lift-bar-fill').forEach((el) => { el.style.width = el.dataset.width + '%'; });
    });

    // next targets
    const next = r.next;
    document.getElementById('nextTierPill').textContent = next ? next.name.toUpperCase() : 'MAXED';
    document.getElementById('nextTierPill').style.color = next ? next.color : r.tier.color;
    document.getElementById('nextTierPill').style.borderColor = next ? next.color : r.tier.color;
    document.getElementById('nextIntro').textContent = next
      ? `To reach ${next.name}, push these lifts toward the targets below (based on your bodyweight).`
      : 'You hit the top tier in this demo. Keep building and defend your spot.';

    const targets = nextTargets(r);
    document.getElementById('nextTargets').innerHTML = targets.map((t) => {
      const pct = clamp((t.current / t.target) * 100, 0, 100);
      const delta = t.hit ? 'HIT' : `+${stripTrailing(fromKg(t.delta, state.unit))} ${state.unit}`;
      return `
        <div class="next-row">
          <span class="next-name">${LIFT_META[t.key].short.toUpperCase()}</span>
          <div class="next-bar"><div class="next-bar-fill ${t.hit ? 'hit' : ''}" style="width:${pct}%"></div></div>
          <span class="next-val">${stripTrailing(fromKg(t.target, state.unit))} <small>${state.unit} ${t.hit ? '✓' : ''}</small></span>
        </div>
      `;
    }).join('') + (!next ? '' : `<p class="lift-target" style="margin-top:8px;">Focus area: ${suggestFocus(r, targets)}</p>`);

    // store/update user entry for leaderboard
    state.userEntry = {
      name: 'You',
      sex: r.sex,
      bw: r.bw,
      overall: r.overall,
      tier: r.tier.name,
      color: r.tier.color,
      total: r.totalLifted,
      ratio: r.totalRatio,
      lifts: { bench: r.perLift.bench.kg, squat: r.perLift.squat.kg, deadlift: r.perLift.deadlift.kg, ohp: r.perLift.ohp.kg },
      isUser: true,
    };
    refreshBoards();
  }

  function suggestFocus(r, targets) {
    // biggest relative gap
    let worst = null; let worstGap = -1;
    for (const t of targets) {
      const gap = (t.target - t.current) / Math.max(t.target, 1);
      if (gap > worstGap) { worstGap = gap; worst = t; }
    }
    if (!worst || worstGap <= 0) return 'All lifts are on target. Keep progressing evenly.';
    return `${LIFT_META[worst.key].short} gives you the biggest jump to the next rank.`;
  }

  // ---------- SHARE / SAVE (demo) ----------
  async function handleShare() {
    if (!state.result) return;
    const r = state.result;
    const text = [
      `IronRank: ${r.tier.name} — ${r.overall.toFixed(1)}/100`,
      `Bench ${fmtWeight(r.perLift.bench.kg, state.unit)} · Squat ${fmtWeight(r.perLift.squat.kg, state.unit)} · Deadlift ${fmtWeight(r.perLift.deadlift.kg, state.unit)} · Overhead Press ${fmtWeight(r.perLift.ohp.kg, state.unit)}`,
      `Bodyweight ${fmtWeight(r.bw, state.unit)} · Demo ranking`,
    ].join('\n');
    const msg = document.getElementById('shareMsg');

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const copied = document.execCommand('copy');
        ta.remove();
        if (!copied) throw new Error('Clipboard copy was rejected');
      }
      msg.textContent = 'Rank summary copied to clipboard.';
    } catch (error) {
      msg.textContent = 'Could not copy automatically. Select the summary and copy it manually.';
    }

    setTimeout(() => { msg.textContent = ''; }, 3500);
  }

  async function handleSave() {
    if (!state.result) return;
    const msg = document.getElementById('shareMsg');
    try {
      const handleInput = document.getElementById('profileHandle');
      const handle = sanitizeDisplayName(handleInput.value);
      if (!state.profile) state.profile = {};

      const existing = state.profile.history || [];
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: new Date().toISOString(),
        sex: state.sex,
        unit: state.unit,
        bestKg: { ...state.lifts },
        score: state.result.overall,
        tier: state.result.tier.name,
      };

      state.profile = {
        name: handle,
        handle,
        sex: state.sex,
        unit: state.unit,
        best: { ...state.lifts },
        history: [entry, ...existing].slice(0, 50),
        updatedAt: entry.timestamp,
      };

      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(state.profile));
      handleInput.value = handle;
      state.userEntry = buildUserEntry();

      if (authUser && supabase) {
        const serverRank = await calculateServerRank(state.lifts, state.sex);
        if (!serverRank) throw new Error('IronRank ranking function returned no result');

        const row = {
          user_id: authUser.id,
          display_name: handle,
          sex: state.sex,
          preferred_unit: state.unit,
          bodyweight_kg: state.lifts.bodyweight,
          bench_kg: state.lifts.bench,
          squat_kg: state.lifts.squat,
          deadlift_kg: state.lifts.deadlift,
          ohp_kg: state.lifts.ohp,
          total_kg: serverRank.total_kg,
          relative_ratio: serverRank.relative_ratio,
          ironrank_score: serverRank.ironrank_score,
          tier: serverRank.tier,
          verification_status: 'unverified',
          updated_at: entry.timestamp,
        };

        const profileWrite = await supabase.from('profiles').upsert(row, { onConflict: 'user_id' });
        if (profileWrite.error) throw profileWrite.error;

        const logWrite = await supabase.from('lift_logs').insert({
          user_id: authUser.id,
          bodyweight_kg: state.lifts.bodyweight,
          bench_kg: state.lifts.bench,
          squat_kg: state.lifts.squat,
          deadlift_kg: state.lifts.deadlift,
          ohp_kg: state.lifts.ohp,
          ironrank_score: serverRank.ironrank_score,
          tier: serverRank.tier,
          logged_at: entry.timestamp,
        });
        if (logWrite.error) throw logWrite.error;

        await loadSupabaseHistory();
        await refreshLiveLeaderboard();
        msg.textContent = 'Profile and lift log saved to IronRank.';
      } else {
        refreshBoards();
        renderHistory();
        msg.textContent = 'Demo profile and lift log saved in this browser.';
      }
    } catch (error) {
      msg.textContent = 'Could not save in this browser.';
    }
    setTimeout(() => { if (msg.textContent) msg.textContent = ''; }, 3500);
  }

  function loadSaved() {
    try {
      let raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) raw = localStorage.getItem(LEGACY_PROFILE_STORAGE_KEY);
      if (!raw) return;
      const profile = JSON.parse(raw);
      const normalized = profile.liftsKg
        ? { ...profile, best: profile.liftsKg, bestKg: profile.liftsKg, handle: 'Iron Lifter', history: [] }
        : profile;
      if (!normalized || !normalized.best) return;
      applyProfile(normalized);
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(normalized));
    } catch (error) {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
    }
  }

  function applyProfile(profile) {
    state.profile = profile;
    state.unit = profile.unit === 'lb' ? 'lb' : 'kg';
    state.sex = profile.sex === 'female' ? 'female' : 'male';
    syncUnitButtons();

    const handleInput = document.getElementById('profileHandle');
    if (handleInput) handleInput.value = profile.handle || profile.name || 'Iron Lifter';
    document.getElementById('sex').value = state.sex;

    const bestKg = profile.bestKg || profile.best;
    if (!bestKg) return;
    const validKeys = ['bodyweight', 'bench', 'squat', 'deadlift', 'ohp'];
    if (validKeys.some((key) => !Number.isFinite(Number(bestKg[key])) || Number(bestKg[key]) <= 0)) {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
      state.profile = null;
      renderHistory();
      return;
    }
    document.getElementById('bodyweight').value = stripTrailing(fromKg(bestKg.bodyweight, state.unit));
    document.getElementById('bench').value = stripTrailing(fromKg(bestKg.bench, state.unit));
    document.getElementById('squat').value = stripTrailing(fromKg(bestKg.squat, state.unit));
    document.getElementById('deadlift').value = stripTrailing(fromKg(bestKg.deadlift, state.unit));
    document.getElementById('ohp').value = stripTrailing(fromKg(bestKg.ohp, state.unit));

    state.lifts = {
      bodyweight: toKg(parseFloat(document.getElementById('bodyweight').value), state.unit),
      bench: toKg(parseFloat(document.getElementById('bench').value), state.unit),
      squat: toKg(parseFloat(document.getElementById('squat').value), state.unit),
      deadlift: toKg(parseFloat(document.getElementById('deadlift').value), state.unit),
      ohp: toKg(parseFloat(document.getElementById('ohp').value), state.unit),
    };
    state.userEntry = buildUserEntry();
    updatePreview();
    renderHistory();
    refreshBoards();
  }

  function buildUserEntry() {
    const bestKg = state.profile && (state.profile.bestKg || state.profile.best);
    const sourceKg = bestKg || state.lifts;
    if (!sourceKg || !sourceKg.bodyweight) return null;
    const result = computeResult(sourceKg, state.sex);
    return {
      name: state.profile?.handle || state.profile?.name || 'You',
      sex: state.sex,
      bw: sourceKg.bodyweight,
      overall: result.overall,
      tier: result.tier.name,
      color: result.tier.color,
      total: result.totalLifted,
      ratio: result.totalRatio,
      lifts: {
        bench: sourceKg.bench,
        squat: sourceKg.squat,
        deadlift: sourceKg.deadlift,
        ohp: sourceKg.ohp,
      },
      isUser: true,
    };
  }

  // ---------- UNITS ----------
  function syncUnitButtons() {
    document.querySelectorAll('.unit-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.unit === state.unit));
    document.querySelectorAll('[data-unit-tag]').forEach(el => el.textContent = state.unit.toUpperCase());
  }

  function setUnit(next) {
    if (next !== 'kg' && next !== 'lb') return;
    if (next === state.unit) return;

    document.querySelectorAll('#bodyweight, #bench, #squat, #deadlift, #ohp').forEach((el) => {
      el.setAttribute('aria-invalid', 'false');
      el.removeAttribute('aria-describedby');
    });
    document.getElementById('formError').textContent = '';

    // convert visible input values
    const ids = ['bodyweight', 'bench', 'squat', 'deadlift', 'ohp'];
    ids.forEach(id => {
      const el = document.getElementById(id);
      const v = parseFloat(el.value);
      if (!Number.isFinite(v) || v <= 0) return;
      const kg = toKg(v, state.unit);
      const converted = fromKg(kg, next);
      el.value = stripTrailing(converted);
    });
    state.unit = next;
    syncUnitButtons();
    updatePreview();
    // if a result is shown, re-render with new unit
    if (state.result) renderResult(state.result);
    refreshBoards();
  }

  // ---------- ANIMATIONS ----------
  function initReveal() {
    const items = document.querySelectorAll('.reveal');
    if (prefersReduced()) { items.forEach(el => el.classList.add('visible')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) { entry.target.classList.add('visible'); io.unobserve(entry.target); }
      });
    }, { threshold: 0.12 });
    items.forEach(el => io.observe(el));
  }

  function animateCounters() {
    const nums = document.querySelectorAll('[data-count]');
    if (prefersReduced()) {
      nums.forEach(el => { el.textContent = Number(el.dataset.count).toLocaleString(); });
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const target = Number(el.dataset.count);
        const duration = 1400;
        const start = performance.now();
        const tick = (now) => {
          const t = clamp((now - start) / duration, 0, 1);
          const eased = 1 - Math.pow(1 - t, 3);
          el.textContent = Math.round(target * eased).toLocaleString();
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        io.unobserve(el);
      });
    }, { threshold: 0.4 });
    nums.forEach(el => io.observe(el));
  }

  // ---------- WIRE UP ----------
  function setAuthUi() {
    const openBtn = document.getElementById('authOpenBtn');
    const signOutBtn = document.getElementById('signOutBtn');
    if (!openBtn || !signOutBtn) return;

    if (authUser) {
      openBtn.textContent = 'Account';
      signOutBtn.classList.remove('hidden');
    } else {
      openBtn.textContent = 'Sign In';
      signOutBtn.classList.add('hidden');
    }
  }

  async function loadAuthProfile() {
    if (!authUser || !supabase) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', authUser.id)
      .maybeSingle();

    if (error) throw error;
    if (!data) return;

    applyProfile({
      name: data.display_name,
      handle: data.display_name,
      sex: data.sex,
      unit: data.preferred_unit,
      bestKg: {
        bodyweight: Number(data.bodyweight_kg), bench: Number(data.bench_kg),
        squat: Number(data.squat_kg), deadlift: Number(data.deadlift_kg), ohp: Number(data.ohp_kg),
      },
      history: [],
    });
  }

  function normalizeAuthError(error) {
    const message = String(error?.message || '').toLowerCase();
    if (message.includes('invalid login credentials')) return 'Email or password is incorrect.';
    if (message.includes('email not confirmed')) return 'Please confirm your email before signing in.';
    if (message.includes('rate limit')) return 'Too many attempts. Wait a moment and try again.';
    if (message.includes('fetch') || message.includes('network')) return 'Network error. Check your connection and try again.';
    if (message.includes('missing') || message.includes('supabase')) return 'Supabase is not configured correctly.';
    if (message.includes('unsupported provider') || message.includes('provider is not enabled') || message.includes('provider not enabled')) {
      return 'This sign-in method is not enabled. Please enable Google/Facebook in Supabase Auth settings.';
    }
    if (message.includes('oauth') && message.includes('not enabled')) {
      return 'OAuth provider not configured. Enable Google/Facebook in Supabase Auth settings.';
    }
    if (message.includes('redirect')) return 'Redirect URL mismatch. Check Supabase Auth URL configuration.';
    return error?.message || 'Could not complete authentication. Please try again.';
  }

  async function applyAuthSession(session) {
    authUser = session?.user || null;
    setAuthUi();

    if (!authUser) {
      state.profile = null;
      state.userEntry = null;
      renderHistory();
      await refreshLiveLeaderboard().catch(() => refreshBoards());
      return;
    }

    await ensureProfileRow(authUser);
    await loadAuthProfile().catch(() => {});
    await loadSupabaseHistory().catch(() => {});
    await refreshLiveLeaderboard().catch(() => refreshBoards());
  }

  async function ensureProfileRow(user) {
    if (!supabase || !user) return;
    const handle = sanitizeDisplayName(user.user_metadata?.display_name || user.email?.split('@')[0] || 'Iron Lifter');
    const { error } = await supabase.from('profiles').upsert({
      user_id: user.id,
      display_name: handle,
      sex: 'male',
      preferred_unit: 'kg',
      bodyweight_kg: 80,
      bench_kg: 1,
      squat_kg: 1,
      deadlift_kg: 1,
      ohp_kg: 1,
      total_kg: 4,
      relative_ratio: 0.05,
      ironrank_score: 0,
      tier: 'Iron',
      verification_status: 'unverified',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id', ignoreDuplicates: true });
    if (error && error.code !== '23505') throw error;
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    if (!supabase) {
      document.getElementById('authStatus').textContent = 'Supabase is not configured. Demo Mode is still available.';
      return;
    }

    const emailInput = document.getElementById('authEmail');
    const passwordInput = document.getElementById('authPassword');
    const status = document.getElementById('authStatus');
    const button = document.getElementById('authSignInBtn');
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    if (!email || !password.trim()) {
      status.textContent = 'Enter your email and password.';
      (email ? passwordInput : emailInput).focus();
      return;
    }
    if (password.trim().length < 8) {
      status.textContent = 'Password must be at least 8 characters.';
      passwordInput.focus();
      return;
    }

    emailInput.value = email;
    passwordInput.setAttribute('autocomplete', 'current-password');
    button.disabled = true;
    button.querySelector('.auth-submit-label').textContent = 'Signing in…';
    button.classList.add('loading');
    status.textContent = 'Signing in…';

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      await ensureProfileRow(data.user);
      await applyAuthSession({ user: data.user, access_token: data.session?.access_token });
      status.textContent = 'Signed in.';
      document.getElementById('authDialog').close?.();
    } catch (error) {
      status.textContent = normalizeAuthError(error);
    } finally {
      button.disabled = false;
      button.classList.remove('loading');
      button.querySelector('.auth-submit-label').textContent = 'Sign In';
    }
  }

  async function handleAuthSignUp() {
    if (!supabase) {
      document.getElementById('authStatus').textContent = 'Supabase is not configured. Demo Mode is still available.';
      return;
    }

    const emailInput = document.getElementById('authEmail');
    const passwordInput = document.getElementById('authPassword');
    const status = document.getElementById('authStatus');
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    if (!email || password.trim().length < 8) {
      status.textContent = password.trim().length < 8
        ? 'Password must be at least 8 characters.'
        : 'Enter your email address.';
      (email ? passwordInput : emailInput).focus();
      return;
    }

    emailInput.value = email;
    passwordInput.setAttribute('autocomplete', 'new-password');
    status.textContent = 'Creating account…';
    const signUpButton = document.getElementById('authSignUpBtn');
    signUpButton.disabled = true;

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin + window.location.pathname },
      });
      if (error) throw error;

      if (data.session) {
        await applyAuthSession(data.session);
        status.textContent = 'Account created and signed in.';
        document.getElementById('authDialog').close?.();
      } else {
        status.textContent = 'Account created. Confirm the email we sent, then sign in.';
      }
    } catch (error) {
      status.textContent = normalizeAuthError(error);
    } finally {
      signUpButton.disabled = false;
    }
  }

  async function signInWithProvider(provider) {
    if (!supabase) {
      document.getElementById('authStatus').textContent = 'Supabase is not configured.';
      return;
    }

    const status = document.getElementById('authStatus');
    const button = provider === 'google'
      ? document.getElementById('googleSignInBtn')
      : document.getElementById('facebookSignInBtn');
    button.disabled = true;
    status.textContent = `Connecting to ${provider === 'google' ? 'Google' : 'Facebook'}…`;

    try {
      const redirectTo = window.location.origin + window.location.pathname;
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });
      if (error) throw error;
      console.log(`[IronRank] OAuth redirect initiated for ${provider}`);
    } catch (error) {
      console.error(`[IronRank] OAuth error for ${provider}:`, error);
      status.textContent = normalizeAuthError(error);
    } finally {
      button.disabled = false;
    }
  }

  async function handleSignOut() {
    const status = document.getElementById('authStatus');
    try {
      if (supabase) {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      }
    } catch (error) {
      status.textContent = normalizeAuthError(error);
      return;
    }

    await applyAuthSession(null);
    state.profile = null;
    state.userEntry = null;
    state.result = null;
    state.lifts = { bodyweight: 0, bench: 0, squat: 0, deadlift: 0, ohp: 0 };
    status.textContent = '';
    document.getElementById('authPassword').value = '';
    document.getElementById('shareMsg').textContent = '';
    setAuthUi();
    renderHistory();
  }

  function bind() {
    // nav
    document.querySelectorAll('[data-nav]').forEach(el => {
      el.addEventListener('click', (e) => {
        const name = el.dataset.nav;
        if (name) { e.preventDefault(); showPage(name); }
      });
    });

    // mobile menu
    const toggle = document.getElementById('menuToggle');
    toggle.addEventListener('click', () => {
      const nav = document.getElementById('mainNav');
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      if (open) nav.querySelector('button')?.focus();
    });

    toggle.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        const nav = document.getElementById('mainNav');
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-label', 'Open menu');
        toggle.focus();
      }
    });

    // unit toggle
    document.querySelectorAll('.unit-btn').forEach(btn => {
      btn.addEventListener('click', () => setUnit(btn.dataset.unit));
    });

    // inputs -> live preview
    ['bodyweight','bench','squat','deadlift','ohp','sex'].forEach(id => {
      const el = document.getElementById(id);
      el.addEventListener('input', updatePreview);
      el.addEventListener('change', updatePreview);
    });

    // calc
    document.getElementById('calcBtn').addEventListener('click', handleCalculate);

    // share/save
    document.getElementById('shareBtn').addEventListener('click', handleShare);
    document.getElementById('saveBtn').addEventListener('click', handleSave);
    document.getElementById('demoProfileBtn').addEventListener('click', () => {
      const demo = JSON.parse(JSON.stringify(DEMO_PROFILE));
      demo.bestKg = { ...demo.best };
      demo.history = (state.profile?.history || []).slice(0, 50);
      applyProfile(demo);
      showPage('calculator');
      const msg = document.getElementById('shareMsg');
      msg.textContent = 'Demo lifter loaded. Save it to keep this profile in your browser.';
      setTimeout(() => { if (msg.textContent) msg.textContent = ''; }, 3500);
    });

    document.getElementById('clearHistoryBtn').addEventListener('click', () => {
      deleteHistory().catch(() => {
        const msg = document.getElementById('shareMsg');
        if (msg) msg.textContent = 'Could not clear the remote lift history.';
      });
    });

    // auth dialog
    const authDialog = document.getElementById('authDialog');
    document.getElementById('authOpenBtn').addEventListener('click', () => {
      if (typeof authDialog.showModal === 'function') authDialog.showModal();
      else authDialog.setAttribute('open', '');
    });
    document.getElementById('authCloseBtn').addEventListener('click', () => {
      if (typeof authDialog.close === 'function') authDialog.close();
      else authDialog.removeAttribute('open');
    });
    document.getElementById('authForm').addEventListener('submit', handleAuthSubmit);
    document.getElementById('authSignUpBtn').addEventListener('click', handleAuthSignUp);
    document.getElementById('signOutBtn').addEventListener('click', handleSignOut);

    document.getElementById('passwordToggle')?.addEventListener('click', () => {
      const input = document.getElementById('authPassword');
      const toggle = document.getElementById('passwordToggle');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(show));
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      toggle.classList.toggle('showing', show);
    });

    document.getElementById('googleSignInBtn')?.addEventListener('click', () => signInWithProvider('google'));
    document.getElementById('facebookSignInBtn')?.addEventListener('click', () => signInWithProvider('facebook'));

    // leaderboard filters
    ['filterLift', 'filterTier', 'searchName'].forEach(id => {
      const el = document.getElementById(id);
      const refresh = () => {
        if (supabase) refreshLiveLeaderboard().catch(() => refreshBoards());
        else refreshBoards();
      };
      el.addEventListener('input', refresh);
      el.addEventListener('change', refresh);
    });

    // close mobile nav on outside click
    document.addEventListener('click', (e) => {
      const nav = document.getElementById('mainNav');
      const toggle = document.getElementById('menuToggle');
      if (!nav.classList.contains('open')) return;
      if (nav.contains(e.target) || toggle.contains(e.target)) return;
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open menu');
    });

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      const nav = document.getElementById('mainNav');
      const toggle = document.getElementById('menuToggle');
      if (!nav.classList.contains('open')) return;
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open menu');
      toggle.focus();
    });
  }

  async function loadSupabaseHistory() {
    if (!authUser || !supabase) return;
    const { data, error } = await supabase
      .from('lift_logs')
      .select('id,bodyweight_kg,bench_kg,squat_kg,deadlift_kg,ohp_kg,ironrank_score,tier,logged_at')
      .eq('user_id', authUser.id)
      .order('logged_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    state.profile = {
      ...(state.profile || {}),
      history: (data || []).map((row) => ({
        id: row.id,
        timestamp: row.logged_at,
        unit: state.unit,
        sex: state.sex,
        tier: row.tier,
        score: row.ironrank_score,
        bestKg: {
          bodyweight: Number(row.bodyweight_kg), bench: Number(row.bench_kg),
          squat: Number(row.squat_kg), deadlift: Number(row.deadlift_kg), ohp: Number(row.ohp_kg),
        },
      })),
    };
    renderHistory();
  }

  async function refreshLiveLeaderboard() {
    if (!supabase) {
      refreshBoards();
      return;
    }

    const rawLift = document.getElementById('filterLift')?.value || 'overall';
    const rawTier = document.getElementById('filterTier')?.value || 'all';
    const lift = isAllowedLiftFilter(rawLift) ? rawLift : 'overall';
    const tier = isAllowedTierFilter(rawTier) ? rawTier : 'all';
    const queryText = sanitizeSearch(document.getElementById('searchName')?.value || '');

    let query = supabase
      .from('profiles')
      .select('user_id,display_name,sex,preferred_unit,bodyweight_kg,bench_kg,squat_kg,deadlift_kg,ohp_kg,total_kg,relative_ratio,ironrank_score,tier,updated_at')
      .limit(250);

    if (tier !== 'all') query = query.eq('tier', tier);
    if (queryText) query = query.ilike('display_name', `%${queryText}%`);

    if (lift === 'bench') query = query.order('bench_kg', { ascending: false });
    else if (lift === 'squat') query = query.order('squat_kg', { ascending: false });
    else if (lift === 'deadlift') query = query.order('deadlift_kg', { ascending: false });
    else if (lift === 'ohp') query = query.order('ohp_kg', { ascending: false });
    else query = query.order('ironrank_score', { ascending: false });

    const { data, error } = await query;
    if (error) throw error;

    const remoteEntries = (data || []).map((row) => ({
      name: row.display_name || 'Iron Lifter',
      sex: row.sex === 'female' ? 'female' : 'male',
      bw: Number(row.bodyweight_kg),
      overall: Number(row.ironrank_score),
      tier: row.tier,
      color: TIERS.find((item) => item.name === row.tier)?.color || '#A6A8AA',
      total: Number(row.total_kg),
      ratio: Number(row.relative_ratio),
      lifts: {
        bench: Number(row.bench_kg), squat: Number(row.squat_kg),
        deadlift: Number(row.deadlift_kg), ohp: Number(row.ohp_kg),
      },
      isUser: authUser?.id === row.user_id,
    }));

    remoteEntries.sort((a, b) => {
      if (lift === 'overall') return b.overall - a.overall;
      return (b.lifts[lift] || 0) - (a.lifts[lift] || 0);
    }).forEach((entry, index) => { entry.rank = index + 1; });

    state.leaderboard = remoteEntries;
    renderBoardTable('leaderboardTable', getFilteredLeaderboard(true));

    const preview = remoteEntries.slice(0, 5).map((entry) => ({
      ...entry,
      displayScore: entry.overall,
      displayTier: entry.tier,
      displayColor: entry.color,
      displayLiftKg: entry.total,
    }));
    renderBoardTable('homeBoard', preview, 5);
  }

  function renderHistory() {
    const container = document.getElementById('profileHistory');
    if (!container) return;
    const history = state.profile?.history || [];
    if (!history.length) {
      container.innerHTML = '<p class="history-empty">No saved lifts yet.</p>';
      return;
    }

    container.replaceChildren();
    history.forEach((entry) => {
      const parsedDate = new Date(entry.timestamp);
      const date = Number.isNaN(parsedDate.getTime())
        ? 'Unknown date'
        : new Intl.DateTimeFormat(undefined, {
            year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
          }).format(parsedDate);
      const best = entry.bestKg || entry.best || {};
      const unit = entry.unit === 'lb' ? 'lb' : 'kg';

      const article = document.createElement('article');
      article.className = 'history-entry';

      const head = document.createElement('div');
      head.className = 'history-entry-head';
      const title = document.createElement('div');
      const tier = document.createElement('strong');
      tier.textContent = String(entry.tier || 'Recorded rank');
      const time = document.createElement('time');
      if (!Number.isNaN(parsedDate.getTime())) time.dateTime = parsedDate.toISOString();
      time.textContent = date;
      title.append(tier, time);

      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'history-delete';
      deleteButton.textContent = 'Delete';
      deleteButton.setAttribute('aria-label', `Delete saved lift entry from ${date}`);
      deleteButton.addEventListener('click', () => {
        deleteHistoryEntry(String(entry.id || '')).catch(() => {
          const msg = document.getElementById('shareMsg');
          if (msg) msg.textContent = 'Could not delete that remote lift log.';
        });
      });
      head.append(title, deleteButton);

      const lifts = document.createElement('div');
      lifts.className = 'history-entry-lifts';
      const liftLabels = [
        ['B', best.bench], ['S', best.squat], ['D', best.deadlift], ['OHP', best.ohp]
      ];
      liftLabels.forEach(([label, weight]) => {
        const span = document.createElement('span');
        span.textContent = `${label} ${formatNumber(roundWeightDisplay(Number(weight) || 0, unit))}${unit.toUpperCase()}`;
        lifts.append(span);
      });

      article.append(head, lifts);
      container.append(article);
    });
  }

  async function deleteHistoryEntry(id) {
    if (!state.profile?.history) return;

    if (authUser && supabase) {
      const { error } = await supabase
        .from('lift_logs')
        .delete()
        .eq('id', id)
        .eq('user_id', authUser.id);
      if (error) throw error;
      await loadSupabaseHistory();
    } else {
      state.profile.history = state.profile.history.filter((entry) => entry.id !== id);
      state.profile.updatedAt = new Date().toISOString();
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(state.profile));
      renderHistory();
    }
  }

  async function deleteHistory() {
    if (!state.profile) return;

    if (authUser && supabase) {
      const { error } = await supabase
        .from('lift_logs')
        .delete()
        .eq('user_id', authUser.id);
      if (error) throw error;
      await loadSupabaseHistory();
    } else {
      state.profile.history = [];
      state.profile.updatedAt = new Date().toISOString();
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(state.profile));
      renderHistory();
    }
  }

  async function init() {
    renderTiers();
    buildLeaderboard();
    syncUnitButtons();
    loadSaved();
    bind();

    initSupabase();
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      authUser = data?.session?.user || null;
      setAuthUi();
      if (authUser) {
        await ensureProfileRow(authUser).catch(() => {});
        await loadAuthProfile().catch(() => {});
        await loadSupabaseHistory().catch(() => {});
      }
      await refreshLiveLeaderboard().catch(() => refreshBoards());
    } else {
      setAuthUi();
      refreshBoards();
    }

    renderHistory();
    initReveal();
    animateCounters();

    supabase?.auth?.onAuthStateChange?.((_event, session) => {
      applyAuthSession(session).catch((error) => {
        document.getElementById('authStatus').textContent = normalizeAuthError(error);
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
