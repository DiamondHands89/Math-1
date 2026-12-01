// Digit Dash: a rapid-fire math arcade. Sprint, Survival, Daily Dash and Practice, K–12.
import { Classroom, creditsFor, creditCap, gradeLabel, gradeShort, fmtNum, dayKey } from './classroom.js';
import { $, $$, esc, pick, store, Sfx, buzz, confetti, toast, gradePicker, show, muteButton, withSeed } from './kit.js';
import { TOPICS, topicsFor, sameNum, GRADE_COURSES } from './mathlib.js';

Classroom.init({ id: 'digit-dash', subject: 'math', title: 'Digit Dash' });
const db = store('digitdash');

/* ───────────── saved state ───────────── */

const state = {
  grade: db.get('grade', null),
  coins: db.get('coins', 0),
  xp: db.get('xp', 0),
  theme: db.get('theme', 'neon'),
  owned: db.get('owned', ['neon']),
  badges: db.get('badges', {}),
  bests: db.get('bests', {}), // { 'sprint-7': 2450 }
  stats: db.get('stats', { rounds: 0, dailies: 0, credits: 0, answered: 0 }),
  daily: db.get('daily', {}), // { '2026-12-01': { 7: 1840 } }
};
const save = () => Object.entries(state).forEach(([k, v]) => db.set(k, v));

/* ───────────── levels, themes, badges ───────────── */

const xpFor = lvl => 400 * lvl + 100 * lvl * lvl; // total XP to reach level lvl+1
function levelOf(xp) {
  let l = 1;
  while (xp >= xpFor(l)) l++;
  return { level: l, into: xp - (l > 1 ? xpFor(l - 1) : 0), need: xpFor(l) - (l > 1 ? xpFor(l - 1) : 0) };
}

const THEMES = [
  { id: 'neon', name: 'Neon Night', cost: 0, sw: ['#ffb03b', '#4ff0ff', '#0d0a24'] },
  { id: 'sunset', name: 'Sunset Strip', cost: 150, sw: ['#ff7a59', '#ffd35e', '#2a0f24'] },
  { id: 'ocean', name: 'Deep Ocean', cost: 300, sw: ['#3df2c4', '#5aa9ff', '#04192b'] },
  { id: 'forest', name: 'Glow Forest', cost: 450, sw: ['#9dff6a', '#ffd35e', '#0b1d10'] },
  { id: 'candy', name: 'Candy Rush', cost: 650, sw: ['#ff6fb5', '#8fd3ff', '#2b0b2e'] },
  { id: 'gold', name: 'Gold Rush', cost: 1000, sw: ['#ffd35e', '#fff2c0', '#1c1405'] },
];

const BADGES = [
  { id: 'first', icon: '🏁', name: 'First Dash', desc: 'Finish your first timed round.' },
  { id: 'combo3', icon: '🔥', name: 'On Fire', desc: 'Reach a ×3 combo.' },
  { id: 'combo5', icon: '☄️', name: 'Unstoppable', desc: 'Reach the ×5 max combo.' },
  { id: 'perfect', icon: '💎', name: 'Flawless', desc: 'Answer 10+ in a round without a miss.' },
  { id: 'speed', icon: '⚡', name: 'Lightning', desc: 'Answer 20 correctly in one Sprint.' },
  { id: 'survivor', icon: '🛡️', name: 'Survivor', desc: 'Answer 25 correctly in one Survival run.' },
  { id: 'daily3', icon: '📅', name: 'Regular', desc: 'Finish 3 Daily Dashes.' },
  { id: 'high', icon: '🎓', name: 'High Schooler', desc: 'Finish a round at Grade 9 or above.' },
  { id: 'credits1k', icon: '◆', name: 'Credit Collector', desc: 'Earn 1,000 Classroom Credits.' },
  { id: 'coins1k', icon: '🪙', name: 'Coin Hoard', desc: 'Hold 1,000 Dash Coins at once.' },
  { id: 'level5', icon: '🚀', name: 'Climber', desc: 'Reach player level 5.' },
  { id: 'hundred', icon: '💯', name: 'Century', desc: 'Answer 100 problems in total.' },
];

function award(id, fresh) {
  if (state.badges[id]) return;
  state.badges[id] = Date.now();
  fresh.push(BADGES.find(b => b.id === id));
}

/* ───────────── home ───────────── */

function renderHome() {
  document.body.dataset.theme = state.theme;
  $$('[data-coins]').forEach(el => (el.textContent = fmtNum(state.coins)));
  const lv = levelOf(state.xp);
  $('[data-level]').textContent = lv.level;
  $('[data-xpbar]').style.width = `${(lv.into / lv.need) * 100}%`;
  $('[data-xptext]').textContent = `${fmtNum(lv.into)} / ${fmtNum(lv.need)} XP to level ${lv.level + 1}`;
  $('[data-badge-count]').textContent = `${Object.keys(state.badges).length}/${BADGES.length}`;
  const doneToday = state.daily[dayKey(Date.now())]?.[state.grade];
  $('[data-daily-text]').textContent = doneToday != null
    ? `Done today: ${fmtNum(doneToday)} points. Play again for practice; the coin bonus is once a day.`
    : "Today's 60-second set, same for everyone at your grade. +100 bonus coins once a day.";
  $$('.mode').forEach(b => b.toggleAttribute('disabled', state.grade == null));
}

gradePicker($('[data-grades]'), {
  selected: state.grade,
  labels: GRADE_COURSES,
  onPick: g => { state.grade = g; save(); renderHome(); Sfx.tick(); },
});
muteButton($('[data-mute]'));
Classroom.mount($('[data-classroom]'));

$$('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
function go(name) {
  if (name === 'shop') renderShop();
  if (name === 'badges') renderBadges();
  if (name === 'bests') renderBests();
  if (name === 'home') renderHome();
  show(name);
}

/* ───────────── a round ───────────── */

const MODES = {
  sprint: { label: 'Sprint', time: 60, credits: true, coins: true },
  daily: { label: 'Daily Dash', time: 60, credits: true, coins: true },
  survival: { label: 'Survival', lives: 3, credits: true, coins: true },
  practice: { label: 'Practice', credits: false, coins: false },
};
const TARGET = 12; // answers in a full round, for Classroom Credits

let R = null; // the round in progress

function pool(grade) {
  const quick = topicsFor(grade).filter(t => t.quick);
  const prev = grade > 0 ? topicsFor(grade - 1).filter(t => t.quick) : [];
  return { main: quick.length ? quick : topicsFor(grade), prev };
}

function nextProblem() {
  const { main, prev } = pool(R.grade);
  const make = () => {
    const topic = prev.length && Math.random() < 0.2 ? pick(prev) : pick(main);
    return { topic, ...topic.gen() };
  };
  let p = R.mode === 'daily' ? withSeed(`${R.seed}-${R.n}`, make) : make();
  // avoid repeating the exact same question back to back
  for (let i = 0; i < 4 && R.last && p.q === R.last.q; i++) p = make();
  return p;
}

function start(mode) {
  if (state.grade == null) return;
  const m = MODES[mode];
  R = {
    mode, m, grade: state.grade, seed: `${dayKey(Date.now())}-${state.grade}`,
    n: 0, score: 0, streak: 0, bestStreak: 0, correct: 0, answered: 0,
    lives: m.lives || 0, time: m.time || 0, started: performance.now(),
    perLimit: 12, perLeft: 12, missed: [], input: '', over: false,
  };
  document.body.dataset.playing = mode;
  $('[data-lives]').hidden = !m.lives;
  $('[data-clock-label]').textContent = m.time ? 'Time' : m.lives ? 'Answered' : 'Answered';
  $('[data-timer]').parentElement.hidden = mode === 'practice';
  buildKeypad();
  show('play');
  ask();
  R.tick = setInterval(tick, 100);
  R.lastT = performance.now();
}

function multiplier() { return Math.min(5, 1 + Math.floor(R.streak / 3) * 0.5); }

function ask() {
  R.cur = nextProblem();
  R.last = R.cur;
  R.n++;
  R.input = '';
  R.askedAt = performance.now();
  if (R.mode === 'survival') { R.perLimit = Math.max(5, 12 - Math.floor(R.streak / 4)); R.perLeft = R.perLimit; }
  const p = R.cur;
  $('[data-topic]').textContent = p.topic.title;
  const el = $('[data-problem]');
  el.innerHTML = p.q;
  el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
  el.classList.toggle('problem--long', p.q.replace(/<[^>]+>/g, '').length > 42);
  const choice = p.kind === 'choice';
  $('[data-answers]').hidden = !choice;
  $('[data-keypad]').hidden = choice;
  $('[data-entry]').hidden = choice;
  if (choice) {
    $('[data-answers]').innerHTML = p.choices.map((c, i) => `<button type="button" class="ans" data-ans="${i}"><kbd>${i + 1}</kbd><span>${c}</span></button>`).join('');
    $$('[data-ans]').forEach(b => b.addEventListener('click', () => answer(p.choices[+b.dataset.ans], b)));
  }
  drawInput();
  drawHud();
}

function drawInput() { $('[data-input]').textContent = R.input.replace(/-/g, '−'); }

function drawHud() {
  $('[data-score]').textContent = fmtNum(R.score);
  const mul = multiplier();
  $('[data-combo]').textContent = `×${mul % 1 ? mul.toFixed(1) : mul}`;
  $('[data-combo-wrap]').dataset.level = Math.min(4, Math.floor(R.streak / 3));
  if (R.m.time) $('[data-clock]').textContent = Math.ceil(R.time);
  else $('[data-clock]').textContent = R.answered;
  if (R.m.lives) $('[data-lives]').innerHTML = Array.from({ length: 3 }, (_, i) => `<span class="${i < R.lives ? '' : 'gone'}">❤️</span>`).join('');
  const t = $('[data-timer]');
  if (R.m.time) t.style.width = `${(R.time / R.m.time) * 100}%`;
  else if (R.m.lives) t.style.width = `${(R.perLeft / R.perLimit) * 100}%`;
  t.classList.toggle('low', R.m.time ? R.time < 10 : R.m.lives ? R.perLeft < 3 : false);
}

function tick() {
  if (!R || R.over) return;
  const now = performance.now(), dt = (now - R.lastT) / 1000;
  R.lastT = now;
  if (R.m.time) {
    const before = Math.ceil(R.time);
    R.time = Math.max(0, R.time - dt);
    if (R.time <= 5 && Math.ceil(R.time) !== before) Sfx.tick();
    if (R.time <= 0) return end();
  } else if (R.m.lives) {
    R.perLeft -= dt;
    if (R.perLeft <= 0) { miss('Time ran out'); if (!R.over) ask(); return; }
  }
  drawHud();
}

function answer(value, btn) {
  if (!R || R.over) return;
  const p = R.cur;
  const ok = p.kind === 'choice' ? value === p.a : sameNum(value, p.a);
  R.answered++;
  if (ok) {
    R.correct++;
    R.streak++;
    R.bestStreak = Math.max(R.bestStreak, R.streak);
    const secs = (performance.now() - R.askedAt) / 1000;
    const speed = Math.max(0, Math.round(50 - secs * 8));
    const gain = Math.round((100 + speed) * multiplier());
    R.score += gain;
    popup(`+${gain}${multiplier() > 1 ? ` ×${multiplier()}` : ''}`, 'good');
    flash('good', btn);
    Sfx.good(R.streak);
    buzz(12);
    if (R.streak > 0 && R.streak % 3 === 0 && multiplier() <= 5) setTimeout(() => popup(R.streak >= 12 ? 'MAX COMBO!' : `COMBO ×${multiplier()}`, 'combo'), 220);
    setTimeout(() => !R.over && ask(), 160);
  } else {
    miss('Wrong', btn, value);
    if (!R.over) setTimeout(() => !R.over && ask(), R.mode === 'practice' ? 1400 : 650);
  }
  drawHud();
}

function miss(why, btn, given) {
  const p = R.cur;
  if (why === 'Time ran out') R.answered++;
  R.streak = 0;
  R.missed.push({ q: p.q, a: p.a, given: given ?? '', explain: p.explain });
  flash('bad', btn);
  Sfx.bad();
  buzz([30, 40, 30]);
  if (p.kind === 'choice') $$('[data-ans]').forEach(b => { if (p.choices[+b.dataset.ans] === p.a) b.classList.add('is-right'); });
  else { $('[data-input]').innerHTML = `<s>${esc(R.input || '—')}</s> → ${esc(p.a.replace(/-/g, '−'))}`; }
  if (R.m.time) { R.time = Math.max(0, R.time - 3); popup('−3s', 'bad'); if (R.time <= 0) return end(); }
  if (R.m.lives) { R.lives--; popup('−1 ❤️', 'bad'); if (R.lives <= 0) return end(); }
  if (R.mode === 'practice') popup('Keep going', 'bad');
}

function flash(kind, btn) {
  const s = $('.stage');
  s.classList.remove('good', 'bad'); void s.offsetWidth; s.classList.add(kind);
  btn?.classList?.add(kind === 'good' ? 'is-right' : 'is-wrong');
}
function popup(text, kind) {
  const el = document.createElement('span');
  el.className = `pop__item pop__item--${kind}`;
  el.textContent = text;
  $('[data-pop]').appendChild(el);
  setTimeout(() => el.remove(), 900);
}

/* ───────────── keypad ───────────── */

function buildKeypad() {
  const g = state.grade;
  const extras = g <= 3 ? [] : g <= 5 ? ['.', '/'] : ['−', '.', '/'];
  const keys = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '⌫', '0', '✓'];
  $('[data-keypad]').innerHTML = `
    ${extras.length ? `<div class="keypad__extra">${extras.map(k => `<button type="button" class="key key--sym" data-key="${k}">${k}</button>`).join('')}</div>` : ''}
    <div class="keypad__grid">${keys.map(k => `<button type="button" class="key${k === '✓' ? ' key--go' : k === '⌫' ? ' key--del' : ''}" data-key="${k}" aria-label="${k === '✓' ? 'Submit' : k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>`;
  $$('[data-key]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); press(b.dataset.key); }));
}

function press(k) {
  if (!R || R.over || R.cur.kind === 'choice') return;
  if (k === '⌫') R.input = R.input.slice(0, -1);
  else if (k === '✓') { if (R.input) answer(R.input); return; }
  else if (k === '−') R.input = R.input.startsWith('-') ? R.input.slice(1) : `-${R.input}`;
  else if (R.input.length < 9) R.input += k;
  drawInput();
}

document.addEventListener('keydown', e => {
  if ($('[data-screen="play"]').hidden || !R || R.over) return;
  if (R.cur.kind === 'choice') {
    const i = +e.key - 1;
    if (i >= 0 && i < R.cur.choices.length) { e.preventDefault(); answer(R.cur.choices[i], $$('[data-ans]')[i]); }
    return;
  }
  if (/^[0-9./]$/.test(e.key)) press(e.key);
  else if (e.key === '-') press('−');
  else if (e.key === 'Backspace') press('⌫');
  else if (e.key === 'Enter') press('✓');
  else return;
  e.preventDefault();
});

$('[data-quit]').addEventListener('click', () => {
  if (R.mode === 'practice' || R.answered === 0 || confirm('End this round now? You keep what you\'ve earned so far.')) end();
});

/* ───────────── results ───────────── */

function end() {
  if (R.over) return;
  R.over = true;
  clearInterval(R.tick);
  const seconds = (performance.now() - R.started) / 1000;
  const fresh = [];
  const acc = R.answered ? R.correct / R.answered : 0;
  let credits = 0, coins = 0, xp = 0, note = '';

  if (R.m.credits && R.answered > 0) {
    const s = Classroom.record({ grade: R.grade, correct: R.correct, answered: R.answered, target: TARGET, seconds, mode: R.mode });
    credits = s.credits;
    state.stats.credits += credits;
  }
  if (R.m.coins) {
    coins = Math.floor(R.score / 100);
    if (R.mode === 'daily') {
      const k = dayKey(Date.now());
      state.daily[k] ||= {};
      if (state.daily[k][R.grade] == null) { coins += 100; state.stats.dailies++; note = 'Daily bonus: +100 coins. '; }
      state.daily[k][R.grade] = Math.max(state.daily[k][R.grade] || 0, R.score);
      // keep the daily log short
      Object.keys(state.daily).sort().slice(0, -14).forEach(d => delete state.daily[d]);
    }
    xp = Math.round(R.score / 10) + R.correct * 5;
  }
  const lvBefore = levelOf(state.xp).level;
  state.coins += coins;
  state.xp += xp;
  state.stats.answered += R.answered;

  let best = null, newBest = false;
  if (R.mode !== 'practice') {
    state.stats.rounds++;
    const key = `${R.mode === 'daily' ? 'sprint' : R.mode}-${R.grade}`;
    best = state.bests[key] || 0;
    if (R.score > best) { state.bests[key] = R.score; newBest = best > 0; best = R.score; }
    award('first', fresh);
    if (R.grade >= 9) award('high', fresh);
    if (R.correct === R.answered && R.answered >= 10) award('perfect', fresh);
    if ((R.mode === 'sprint' || R.mode === 'daily') && R.correct >= 20) award('speed', fresh);
    if (R.mode === 'survival' && R.correct >= 25) award('survivor', fresh);
  }
  if (R.bestStreak >= 6) award('combo3', fresh);
  if (R.bestStreak >= 12) award('combo5', fresh);
  if (state.stats.dailies >= 3) award('daily3', fresh);
  if (state.stats.credits >= 1000) award('credits1k', fresh);
  if (state.coins >= 1000) award('coins1k', fresh);
  if (levelOf(state.xp).level >= 5) award('level5', fresh);
  if (state.stats.answered >= 100) award('hundred', fresh);
  save();

  const lvAfter = levelOf(state.xp).level;
  $('[data-res-title]').textContent = R.mode === 'survival' ? (R.lives <= 0 ? 'Out of lives!' : 'Run ended') : R.mode === 'practice' ? 'Practice done' : "Time's up!";
  $('[data-res-sub]').textContent = `${R.m.label} · ${gradeLabel(R.grade)}${GRADE_COURSES[R.grade] ? ` (${GRADE_COURSES[R.grade]})` : ''}`;
  $('[data-res-score]').textContent = fmtNum(R.score);
  $('[data-res-best]').textContent = R.mode === 'practice' ? '' : newBest ? '🏆 New personal best!' : best ? `Best: ${fmtNum(best)}` : '';
  $('[data-res-acc]').textContent = `${Math.round(acc * 100)}%`;
  $('[data-res-right]').textContent = `${R.correct}/${R.answered}`;
  $('[data-res-combo]').textContent = R.bestStreak;
  countUp($('[data-res-credits]'), credits);
  countUp($('[data-res-coins]'), coins);
  countUp($('[data-res-xp]'), xp);
  if (!R.m.credits) note = 'Practice rounds don\'t earn credits, coins or XP. ';
  else if (credits < creditCap(R.grade)) note += `Up to ${fmtNum(creditCap(R.grade))} credits a round at this grade: answer ${TARGET}+ with no misses for the full amount. `;
  else note += 'Full credits! ';
  if (lvAfter > lvBefore) note += `Level up: you're level ${lvAfter}!`;
  $('[data-res-note]').textContent = note.trim();
  $('[data-res-badges]').innerHTML = fresh.length ? `<h3>New badges</h3><div class="badges badges--new">${fresh.map(badgeCard).join('')}</div>` : '';
  $('[data-review]').innerHTML = R.missed.length ? `
    <h3>Review your misses</h3>
    ${R.missed.slice(-8).map(m => `
      <div class="miss">
        <div class="miss__q">${m.q}</div>
        <div class="miss__a">${m.given ? `You said <s>${esc(String(m.given).replace(/-/g, '−'))}</s> · ` : ''}Answer: <b>${m.a.replace(/-/g, '−')}</b></div>
        <div class="miss__why">${m.explain}</div>
      </div>`).join('')}` : (R.answered ? '<p class="muted center">No misses. Clean run! 💎</p>' : '');
  show('results');
  if (credits > 0 || newBest || fresh.length) { confetti(); Sfx.win(); }
  if (lvAfter > lvBefore) setTimeout(() => toast(`⬆️ Level ${lvAfter}!`), 600);
}

function countUp(el, to) {
  const t0 = performance.now(), dur = 900;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    el.textContent = `+${fmtNum(to * (1 - (1 - k) ** 3))}`;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

$('[data-again]').addEventListener('click', () => start(R.mode));
$$('[data-mode]').forEach(b => b.addEventListener('click', () => start(b.dataset.mode)));

/* ───────────── shop, badges, bests ───────────── */

function renderShop() {
  $$('[data-coins]').forEach(el => (el.textContent = fmtNum(state.coins)));
  $('[data-shop]').innerHTML = THEMES.map(t => {
    const owned = state.owned.includes(t.id), on = state.theme === t.id;
    return `
      <div class="theme${on ? ' is-on' : ''}">
        <div class="theme__sw">${t.sw.map(c => `<span style="background:${c}"></span>`).join('')}</div>
        <b>${t.name}</b>
        ${on ? '<span class="tag">Equipped</span>'
          : owned ? `<button type="button" class="btn btn--sm" data-equip="${t.id}">Equip</button>`
            : `<button type="button" class="btn btn--sm btn--go" data-buy="${t.id}" ${state.coins < t.cost ? 'disabled' : ''}>🪙 ${fmtNum(t.cost)}</button>`}
      </div>`;
  }).join('');
  $$('[data-equip]').forEach(b => b.addEventListener('click', () => { state.theme = b.dataset.equip; save(); document.body.dataset.theme = state.theme; renderShop(); }));
  $$('[data-buy]').forEach(b => b.addEventListener('click', () => {
    const t = THEMES.find(x => x.id === b.dataset.buy);
    if (state.coins < t.cost) return;
    state.coins -= t.cost;
    state.owned.push(t.id);
    state.theme = t.id;
    save();
    Sfx.coin();
    document.body.dataset.theme = state.theme;
    toast(`${t.name} unlocked!`);
    renderShop();
  }));
}

const badgeCard = b => `<div class="badge${state.badges[b.id] ? ' is-on' : ''}"><span class="badge__icon">${b.icon}</span><b>${b.name}</b><span>${b.desc}</span></div>`;
function renderBadges() { $('[data-badges]').innerHTML = BADGES.map(badgeCard).join(''); }

function renderBests() {
  const rows = [];
  for (let g = 0; g <= 12; g++) {
    const s = state.bests[`sprint-${g}`], v = state.bests[`survival-${g}`];
    if (s || v) rows.push(`<tr><td>${gradeShort(g) === 'K' ? 'Kindergarten' : `Grade ${g}`}</td><td class="num">${s ? fmtNum(s) : '—'}</td><td class="num">${v ? fmtNum(v) : '—'}</td></tr>`);
  }
  const t = Classroom.totals();
  $('[data-bests]').innerHTML = `
    <div class="results__grid">
      <div><b>${fmtNum(state.stats.rounds)}</b><span>rounds</span></div>
      <div><b>${fmtNum(state.stats.answered)}</b><span>problems</span></div>
      <div><b>${fmtNum(t.all)}</b><span>credits</span></div>
    </div>
    ${rows.length ? `<table class="table"><thead><tr><th>Grade</th><th class="num">Sprint</th><th class="num">Survival</th></tr></thead><tbody>${rows.join('')}</tbody></table>` : '<p class="muted center">Finish a timed round to set your first best.</p>'}`;
}

/* ───────────── boot ───────────── */

renderHome();
show('home');
// For tests and curious teachers: how many topics this game draws from.
document.documentElement.dataset.topics = TOPICS.filter(t => t.quick).length;
