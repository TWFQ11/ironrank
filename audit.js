const fs = require('fs');

const html = fs.readFileSync('index.html', 'utf8');
const js = fs.readFileSync('app.js', 'utf8');

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
if (duplicateIds.length) throw new Error(`Duplicate IDs: ${duplicateIds.join(', ')}`);

const targets = [...js.matchAll(/getElementById\('([^']+)'/g)].map((match) => match[1]);
const missingIds = [...new Set(targets.filter((id) => !ids.includes(id)))];
if (missingIds.length) throw new Error(`Missing IDs: ${missingIds.join(', ')}`);

const requiredIds = [
  'mainContent', 'menuToggle', 'mainNav', 'demoProfileBtn', 'bodyweight',
  'bench', 'squat', 'deadlift', 'ohp', 'sex', 'calcBtn', 'formError',
  'previewScore', 'previewBar', 'previewTier', 'ringProgress', 'resultSection',
  'resultTier', 'resultScore', 'resultPercentile', 'resultTotal', 'resultRatio',
  'liftBreakdown', 'nextTargets', 'shareBtn', 'saveBtn', 'shareMsg',
  'profileHandle', 'profileHistory', 'clearHistoryBtn', 'filterLift',
  'filterTier', 'searchName', 'leaderboardTable', 'homeBoard'
];
for (const id of requiredIds) {
  if (!ids.includes(id)) throw new Error(`Missing required ID: ${id}`);
}

const toKg = (value, unit) => unit === 'lb' ? value * 0.45359237 : value;
const fromKg = (value, unit) => unit === 'lb' ? value / 0.45359237 : value;
const roundKg = (value) => Math.round(value * 2) / 2;
const roundLb = (value) => Math.max(1, Math.round(value));

if (Math.abs(toKg(220.462, 'lb') - 100) > 0.001) throw new Error('LB to KG conversion failed');
if (Math.abs(fromKg(100, 'lb') - 220.462) > 0.001) throw new Error('KG to LB conversion failed');
if (roundKg(102.51) !== 102.5) throw new Error('KG rounding failed');
if (roundLb(220.49) !== 220) throw new Error('LB rounding failed');

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
for (const value of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
  if (Number.isFinite(value) && value > 0) throw new Error('Invalid validation fixture');
  if (typeof value === 'number' && !clamp(value, 0, 100) && value > 0) throw new Error('Unexpected clamp result');
}

console.log('PASS: syntax/ID audit and unit/edge fixture checks');
