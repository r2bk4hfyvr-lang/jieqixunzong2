/* =========================================================
   节气灵犀 · 应用逻辑
   ========================================================= */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  // 兜底：任何未捕获错误都记一个标记，便于现场排查（不影响界面）
  window.addEventListener('error', function (e) {
    try { document.body.dataset.err = (e && e.message) || 'error'; } catch (_) { }
  });
  const LS = 'jq_lingxi_v2';
  // ?reset=1 清空本机进度（摊位演示机换人时用）
  try {
    const qs = new URLSearchParams(location.search);
    if (qs.has('reset')) {
      localStorage.removeItem(LS);
      // 只摘掉 reset，保留 spot/go/demo 等其它参数
      const u = new URL(location.href);
      u.searchParams.delete('reset');
      history.replaceState(null, '', u.pathname + (u.search || '') + (u.hash || ''));
    }
  } catch (e) { }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- 状态 ---------------- */
  const S = {
    found: {},        // spotId -> true
    traits: [],
    birth: '',
    gen: null,        // 生成的守护神数据
    lucky: null,      // 抽奖结果
    luckyAt: 0
  };
  try {
    const raw = localStorage.getItem(LS);
    if (raw) Object.assign(S, JSON.parse(raw));
  } catch (e) { }
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { } };

  const MAIN = SPOTS.filter(s => !s.hidden);
  const EXTRA = SPOTS.filter(s => s.hidden);
  const foundCount = () => MAIN.filter(s => S.found[s.id]).length;
  const bonusCount = () => EXTRA.filter(s => S.found[s.id]).length;

  /* ---------------- 工具 ---------------- */
  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('on'), ms || 2200);
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  /* ---------------- 节气日期（寿星公式） ---------------- */
  const TERM_C = [3.87, 18.73, 5.63, 20.646, 4.81, 20.1, 5.52, 21.04, 5.678, 21.37, 7.108, 22.83,
    7.5, 23.13, 7.646, 23.042, 8.318, 23.438, 7.438, 22.36, 7.18, 21.94, 5.4055, 20.12];
  const TERM_M = [2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 1, 1];
  const SMALL = { 22: 1, 23: 1, 0: 1, 1: 1 }; // 小寒 大寒 立春 雨水

  function termDate(year, i) {
    const y = year % 100;
    const L = Math.floor((SMALL[i] ? y - 1 : y) / 4);
    const d = Math.floor(y * 0.2422 + TERM_C[i]) - L;
    return new Date(year, TERM_M[i] - 1, d);
  }

  function termOf(date) {
    const y = date.getFullYear();
    const list = [];
    for (const yy of [y - 1, y]) {
      for (let i = 0; i < 24; i++) {
        const d = termDate(yy, i);
        if (d.getFullYear() === yy) list.push({ i, d });
      }
    }
    list.sort((a, b) => a.d - b.d);
    let cur = list[0];
    for (const it of list) { if (it.d <= date) cur = it; else break; }
    const next = list[list.indexOf(cur) + 1];
    return { idx: cur.i, start: cur.d, next: next ? next.d : null, gap: Math.floor((date - cur.d) / 864e5) + 1 };
  }

  /* ---------------- 生成守护神 ---------------- */
  const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const ZOD = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];

  function buildGod(birthStr, traits, wish) {
    const parts = birthStr.split('-').map(Number);
    const date = new Date(parts[0], parts[1] - 1, parts[2]);
    const ti = termOf(date);
    const term = TERMS[ti.idx];
    const wu = WU[term.wu];
    const seed = hashStr(birthStr + '|' + traits.join(',') + '|' + (wish || ''));
    const rnd = mulberry32(seed);
    const gz = GAN[((parts[0] - 4) % 10 + 10) % 10] + ZHI[((parts[0] - 4) % 12 + 12) % 12];
    const zod = ZOD[((parts[0] - 4) % 12 + 12) % 12];

    return {
      birth: birthStr,
      year: parts[0], month: parts[1], day: parts[2],
      term, wu, ti,
      seed, rnd,
      godName: wu.pre + '·' + term.beast,
      gz, zod,
      traits: traits.slice(),
      wish: wish || '',
      no: String(seed % 9000 + 1000),
      lucky: {
        color: wu.colorName,
        dir: wu.dir,
        num: (seed % 9) + 1,
        aroma: wu.aroma
      }
    };
  }

  /* ---------------- 音效（WebAudio 实时合成，不依赖任何音频文件） ---------------- */
  const sfx = (function () {
    let ac = null, on = true;
    try { on = localStorage.getItem('jq_sound') !== '0'; } catch (e) { }
    function ctx() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ac = new AC(); } catch (e) { return null; }
      }
      if (ac.state === 'suspended') { try { ac.resume(); } catch (e) { } }
      return ac;
    }
    function tone(freq, dur, type, gain, delay) {
      if (!on) return;
      const c = ctx(); if (!c) return;
      const t0 = c.currentTime + (delay || 0);
      const o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || .12, t0 + .025);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t0); o.stop(t0 + dur + .06);
    }
    return {
      get on() { return on; },
      toggle() { on = !on; try { localStorage.setItem('jq_sound', on ? '1' : '0'); } catch (e) { } return on; },
      tap() { tone(680, .1, 'sine', .05); },
      capture() {
        tone(196, .95, 'sine', .10); tone(294, 1.1, 'sine', .055, .05);
        tone(880, .7, 'triangle', .05, .18); tone(1320, .6, 'sine', .035, .30);
      },
      summon() {
        [0, .18, .36, .54, .72].forEach((d, i) => tone(196 * Math.pow(2, i / 5), 1.5, 'sine', .065, d));
      },
      reveal() { tone(523, .55, 'triangle', .07); tone(784, .7, 'sine', .05, .07); tone(1046, .9, 'sine', .04, .14); },
      win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, .55, 'triangle', .055, i * .1)); }
    };
  })();

  /* ---------------- 背景流萤 ---------------- */
  function initFx() {
    const cv = $('#fx'); if (!cv) return;
    const ctx = cv.getContext('2d');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches;
    let W = 0, H = 0, raf = 0, t = 0, ps = [];
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    function mote(rand) {
      return {
        x: Math.random() * W,
        y: rand ? Math.random() * H : H + 10,
        r: .5 + Math.random() * 1.5,
        vy: -.1 - Math.random() * .32,
        vx: (Math.random() - .5) * .16,
        a: .16 + Math.random() * .46,
        ph: Math.random() * 6.28
      };
    }
    function resize() {
      W = document.documentElement.clientWidth || window.innerWidth;
      H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = reduce ? 10 : (W < 420 ? 22 : 34);
      ps = []; for (let i = 0; i < n; i++) ps.push(mote(true));
    }
    function loop() {
      t += .016;
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.x += p.vx; p.y += p.vy;
        if (p.y < -12) { p.y = H + 8; p.x = Math.random() * W; }
        if (p.x < -12) p.x = W + 8; else if (p.x > W + 12) p.x = -8;
        const al = p.a * (.5 + .5 * Math.sin(t * 1.5 + p.ph));
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.284);
        ctx.fillStyle = 'rgba(241,221,176,' + al.toFixed(3) + ')';
        ctx.fill();
      }
      raf = requestAnimationFrame(loop);
    }
    let tm = 0;
    window.addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(resize, 220); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
      else if (!raf) loop();
    });
    resize();
    if (!reduce) loop();
  }

  /* ---------------- 封面主视觉：廿四节气星环 ---------------- */
  function initCoverFx() {
    const cv = $('#coverFx'); if (!cv) return;
    const ctx = cv.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0, H = 0, img = null;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const im = new Image();
    im.onload = () => { img = im; size(); paint(0); if (!reduce) loop(); };
    im.onerror = () => {};
    im.src = 'assets/terms/lichun.jpg';

    function size() {
      W = cv.clientWidth || 390;
      H = cv.clientHeight || Math.round((window.innerHeight || 800) * .62);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function paint(t) {
      if (!W) size();
      ctx.clearRect(0, 0, W, H);
      if (!img || !img.naturalWidth) return;
      const drift = reduce ? 0 : .03 * (.5 + .5 * Math.sin(t / 9000));
      const k = Math.max(W / img.width, H / img.height) * (1 + drift);
      const dw = img.width * k, dh = img.height * k;
      const dx = (W - dw) / 2, dy = H - dh + (reduce ? 0 : Math.sin(t / 11000) * 5);
      ctx.drawImage(img, dx, dy, dw, dh);
      const g1 = ctx.createLinearGradient(0, 0, 0, H * .46);
      g1.addColorStop(0, 'rgba(247,242,231,.99)');
      g1.addColorStop(.5, 'rgba(247,242,231,.66)');
      g1.addColorStop(1, 'rgba(247,242,231,0)');
      ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H * .46);
      const g2 = ctx.createLinearGradient(0, H * .52, 0, H);
      g2.addColorStop(0, 'rgba(247,242,231,0)');
      g2.addColorStop(1, 'rgba(247,242,231,.95)');
      ctx.fillStyle = g2; ctx.fillRect(0, H * .52, W, H * .48);
    }
    function loop() { requestAnimationFrame(function step(ts) { paint(ts); requestAnimationFrame(step); }); }
    addEventListener('resize', () => { size(); paint(performance.now()); });
  }

  function confetti() {
    const cv = $('#fx2'); if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = window.innerWidth, H = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const cols = ['#D7B571', '#6FD8BF', '#E85E4C', '#E6DCC0', '#8AE06A', '#9FC4E8'];
    const ps = [];
    for (let i = 0; i < 64; i++) {
      ps.push({
        x: W * .5 + (Math.random() - .5) * 140, y: H * .40 + (Math.random() - .5) * 30,
        vx: (Math.random() - .5) * 8, vy: -4.5 - Math.random() * 7,
        w: 2 + Math.random() * 3.4, h: 5 + Math.random() * 6,
        a: Math.random() * 6.283, va: (Math.random() - .5) * .3,
        c: cols[(Math.random() * cols.length) | 0]
      });
    }
    const t0 = performance.now(), dur = 2400;
    (function frame(now) {
      const el = now - t0;
      if (el > dur) { ctx.clearRect(0, 0, W, H); return; }
      ctx.clearRect(0, 0, W, H);
      const k = 1 - el / dur;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.vy += .22; p.vx *= .992; p.x += p.vx; p.y += p.vy; p.a += p.va;
        ctx.save();
        ctx.globalAlpha = Math.max(0, k);
        ctx.translate(p.x, p.y); ctx.rotate(p.a);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      requestAnimationFrame(frame);
    })(performance.now());
  }

  /* ---------------- 按钮水波 ---------------- */
  function initRipple() {
    document.addEventListener('click', e => {
      const b = e.target && e.target.closest ? e.target.closest('.btn') : null;
      if (!b) return;
      const r = b.getBoundingClientRect();
      const s = Math.max(r.width, r.height) * 2.1;
      const sp = document.createElement('span');
      sp.className = 'rip';
      sp.style.width = sp.style.height = s + 'px';
      sp.style.left = (e.clientX - r.left) + 'px';
      sp.style.top = (e.clientY - r.top) + 'px';
      b.appendChild(sp);
      setTimeout(() => { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 700);
    });
  }

  /* ---------------- 捕获粒子 ---------------- */
  function burstCap(color) {
    const cv = $('#capFx'); if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = window.innerWidth, H = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = W / 2, cy = H * 0.40;
    const N = window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 54;
    const ps = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * 6.283, r0 = 140 + Math.random() * 150;
      ps.push({
        a, r: r0, r0,
        sp: .8 + Math.random() * .5,
        sz: .7 + Math.random() * 1.8,
        ph: Math.random() * 6.283
      });
    }
    const t0 = performance.now(), dur = 1400;
    (function frame(now) {
      const p = Math.min(1, (now - t0) / dur);
      ctx.clearRect(0, 0, W, H);
      const ease = 1 - Math.pow(1 - p, 2.6);
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 210 * (0.6 + ease * .8));
      glow.addColorStop(0, hexA(color, .20 * (1 - p * .5)));
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
      for (const q of ps) {
        const r = q.r0 * (1 - ease * .92);
        const a = q.a + ease * 1.5;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * .92;
        ctx.beginPath(); ctx.arc(x, y, q.sz * (1 - p * .35), 0, 6.284);
        ctx.fillStyle = 'rgba(255,245,220,' + (.85 * (1 - p)).toFixed(3) + ')';
        ctx.fill();
      }
      if (p < 1) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, W, H);
    })(t0);
  }

  /* ---------------- 召唤过场 ---------------- */
  let ritualRunning = false, ritualTimer = null, ritualDone = null;

  function runRitual(g, done) {
    const el = $('#ritual');
    if (!el || ritualRunning) { done(); return; }
    ritualRunning = true;
    ritualDone = done;
    sfx.summon();
    el.classList.add('on');
    $('#rtTerm').textContent = g.term.n;
    $('#rtBeast').textContent = g.term.beast;
    $('#rtBeast').style.color = '#F5EBD5';
    $('#rtTip').textContent = '';

    const steps = [
      '正在推演你的时令',
      '命盘锁定 · ' + g.term.n + ' 生人',
      g.wu.name + '气入位 · 五灵合鸣',
      '守护神 正在显形'
    ];
    let i = 0;
    const stepEl = $('#rtStep');
    stepEl.textContent = steps[0];
    stepEl.style.color = ''; stepEl.style.letterSpacing = '';
    clearInterval(ritualTimer);
    ritualTimer = setInterval(() => {
      i++;
      if (i < steps.length) { stepEl.textContent = steps[i]; sfx.tap(); }
      if (i === 2) $('#rtTip').textContent = '「' + g.term.hou + '」';
      if (i >= steps.length) clearInterval(ritualTimer);
    }, 780);

    // 光晕粒子
    const cv = $('#ritualFx');
    if (cv) {
      const ctx = cv.getContext('2d');
      const W = window.innerWidth, H = window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = W * dpr; cv.height = H * dpr;
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cx = W / 2, cy = H / 2;
      let raf2 = 0, tt = 0;
      (function ring() {
        tt += .016;
        ctx.clearRect(0, 0, W, H);
        for (let k = 0; k < 3; k++) {
          const ph = (tt * .42 + k / 3) % 1;
          ctx.beginPath(); ctx.arc(cx, cy, 70 + ph * 190, 0, 6.284);
          ctx.strokeStyle = hexA(g.term.c, .34 * (1 - ph));
          ctx.lineWidth = 1.2; ctx.stroke();
        }
        const gl = ctx.createRadialGradient(cx, cy, 0, cx, cy, 280);
        gl.addColorStop(0, hexA(g.term.c, .10 + .05 * Math.sin(tt * 2)));
        gl.addColorStop(.55, hexA(g.term.c, .04));
        gl.addColorStop(1, 'transparent');
        ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
        raf2 = requestAnimationFrame(ring);
      })();
      el._raf = () => cancelAnimationFrame(raf2);
    }

    clearTimeout(runRitual._t1);
    runRitual._t1 = setTimeout(() => {
      sfx.reveal();
      stepEl.textContent = '『 ' + g.godName + ' 』';
      stepEl.style.color = '#F5EBD5';
      stepEl.style.letterSpacing = '.16em';
      $('#rtTip').textContent = g.term.poem || '';
      clearTimeout(runRitual._t2);
      runRitual._t2 = setTimeout(endRitual, 1500);
    }, 3300);
  }

  function endRitual() {
    if (!ritualRunning) return;
    ritualRunning = false;
    clearInterval(ritualTimer);
    clearTimeout(runRitual._t1);
    clearTimeout(runRitual._t2);
    const el = $('#ritual');
    if (el) {
      if (el._raf) { el._raf(); el._raf = null; }
      el.classList.remove('on');
    }
    const cb = ritualDone; ritualDone = null;
    if (cb) cb();
  }

  /* ---------------- 导航 ---------------- */
  const screens = { cover: 's-cover', hunt: 's-hunt', ai: 's-ai', card: 's-card', lucky: 's-lucky' };
  let curScreen = 'cover';
  let cardReady = false;

  function go(name, force) {
    if (!force) {
      if (name === 'ai' && foundCount() < 5) { toast('先集齐五只节气精灵'); return; }
      if (name === 'card' && !S.gen) { toast('先唤醒守护神'); return; }
      if (name === 'lucky' && !S.gen) { toast('先唤醒守护神'); return; }
    }
    curScreen = name;
    // 刷新/重开页面后回到守护神页：按已有数据重画一次（画布不会被浏览器恢复）
    if (name === 'card' && S.gen && !cardReady) {
      try { drawCard(S.gen); renderReading(S.gen); cardReady = true; } catch (e) { }
    }
    $$('.screen').forEach(el => el.classList.remove('on'));
    const el = document.getElementById(screens[name]);
    if (el) el.classList.add('on');
    window.scrollTo(0, 0);
    syncTabs();
  }

  function syncTabs() {
    $$('.tab').forEach(t => {
      const g = t.dataset.go;
      t.classList.toggle('on', g === curScreen || (curScreen === 'cover' && g === 'hunt'));
      const locked =
        (g === 'ai' && foundCount() < 5) ||
        ((g === 'card' || g === 'lucky') && !S.gen);
      t.classList.toggle('lock', !!locked);
    });
  }

  /* ---------------- 寻踪 ---------------- */
  function renderSlots() {
    const box = $('#slots');
    box.innerHTML = '';
    MAIN.forEach(sp => {
      const has = !!S.found[sp.id];
      const el = document.createElement('div');
      el.className = 'slot ' + (has ? 'found' : 'locked');
      el.style.setProperty('--g', sp.c1);
      el.innerHTML = `
        <div class="medal">${has ? `<img class="mth" src="${imgOf(sp.term)}" alt=""><span class="mtxt">${sp.term}</span>` : '?'}</div>
        <div class="meta">
          <div class="nm">${has ? sp.term + ' · ' + sp.beast : '？？？ · 灵息未现'}</div>
          <div class="zn">${has ? sp.zone + ' · ' + sp.hint : sp.zone + ' · ' + sp.hint}</div>
        </div>
        <div class="st">${has ? '已寻回' : '扫码解锁'}</div>`;
      el.addEventListener('click', () => {
        if (has) showCap(sp, true); else toast('到「' + sp.zone + '」扫那里的二维码');
      });
      box.appendChild(el);
    });

    /* 隐藏彩蛋：只显示已经找到的，其余留一行提示 */
    if (EXTRA.length) {
      const got = EXTRA.filter(s => S.found[s.id]);
      if (got.length) {
        const dv = document.createElement('div');
        dv.className = 'slot-div';
        dv.innerHTML = '隐藏彩蛋 · 已遇 <b>' + got.length + '</b> / ' + EXTRA.length;
        box.appendChild(dv);
        got.forEach(sp => {
          const el = document.createElement('div');
          el.className = 'slot found bonus';
          el.style.setProperty('--g', sp.c1);
          el.innerHTML = `
            <div class="medal"><img class="mth" src="${imgOf(sp.term)}" alt=""><span class="mtxt">${sp.term}</span></div>
            <div class="meta">
              <div class="nm">${sp.term} · ${sp.beast}</div>
              <div class="zn">${sp.zone} · 不在名册上</div>
            </div>
            <div class="st">彩蛋</div>`;
          el.addEventListener('click', () => showCap(sp, true));
          box.appendChild(el);
        });
      }
      if (got.length < EXTRA.length) {
        const h = document.createElement('div');
        h.className = 'slot-hint';
        h.textContent = '场里还藏着 ' + (EXTRA.length - got.length) + ' 只没上名册的家伙——找到它们，图鉴才算齐。';
        box.appendChild(h);
      }
    }
    $('#foundNum').textContent = foundCount();
    // 老用户回到封面时，按钮直接告诉他已经走到哪一步
    const n = foundCount(), st = $('#btnStart');
    if (st) st.textContent = !n ? '开 始 寻 踪'
      : (n >= 5 ? '查看五灵图鉴 · 5 / 5' : '继续寻踪 · 已寻回 ' + n + ' / 5');
    syncTabs();
  }

  let capAuto = null;
  let introBusy = false;
  function termIntro(sp, done) {
    const box = $('#termIntro');
    if (!box || introBusy) { done(); return; }
    introBusy = true;
    $('#tiName').textContent = sp.term;
    $('#tiBeast').textContent = sp.beast;
    $('#tiZone').textContent = sp.hidden ? '隐藏彩蛋' : '第 ' + foundCount() + ' / 5 只';
    const art = $('#tiArt');
    const src = imgOf(sp.term);
    art.style.backgroundImage = src ? 'url("' + src + '")' : 'none';
    box.classList.remove('on', 'out');
    void box.offsetWidth;
    box.classList.add('on');
    try { sfx.reveal(); } catch (e) {}
    setTimeout(function () {
      box.classList.add('out');
      setTimeout(function () {
        box.classList.remove('on', 'out');
        introBusy = false;
        done();
      }, 380);
    }, 1080);
  }

  function showCap(sp, preview) {
    const cap = $('#cap');
    const medal = $('#capMedal');
    const T = TERMS.find(t => t.n === sp.term);
    medal.style.setProperty('--g', sp.c1);
    medal.style.color = '#080D1A';
    medal.textContent = sp.term;
    const art = $('#capArt');
    if (art) {
      const src = imgOf(sp.term);
      if (src && art.getAttribute('src') !== src) art.setAttribute('src', src);
      art.style.display = src ? 'block' : 'none';
    }
    $('#capName').textContent = sp.beast;
    $('#capZone').textContent = sp.hidden
      ? (preview ? '隐藏彩蛋 · ' + sp.zone : sp.zone + ' · 不在名册上')
      : (preview ? '已收入图鉴 · ' + sp.zone : sp.zone + ' · 第 ' + foundCount() + ' / 5 只');
    $('#capPoem').textContent = T ? (preview ? T.poem : '「' + T.hou + '」') : '';
    $('#capOk').textContent = sp.hidden ? (preview ? '关 闭' : '收 下 彩 蛋') : (preview ? '关 闭' : '收 入 图 鉴');
    const t1 = document.querySelector('#cap .t1');
    if (t1) t1.textContent = sp.hidden ? '彩 蛋 现 身' : '灵 息 捕 获';

    // 重播 CSS 动画
    cap.classList.remove('on');
    void cap.offsetWidth;
    cap.classList.add('on');

    if (!preview) { sfx.capture(); burstCap(sp.c1); }

    clearTimeout(capAuto);
    if (preview) capAuto = setTimeout(() => cap.classList.remove('on'), 2000);
  }

  function unlock(id, fromScan) {
    const sp = SPOTS.find(s => s.id === id);
    if (!sp) return false;
    const isNew = !S.found[id];
    S.found[id] = true;
    save();
    renderSlots();
    if (isNew) {
      termIntro(sp, function () { showCap(sp, false); });
      if (sp.hidden) {
        setTimeout(() => toast('彩蛋 · ' + sp.term + '「' + sp.beast + '」记住了你'), 500);
      } else if (foundCount() === 5) {
        setTimeout(() => { if (foundCount() === 5) toast('五灵归位 · 前往「守护神」'); }, 400);
      }
    } else if (fromScan) {
      toast(sp.hidden ? '这只彩蛋你已经收下了' : '这只精灵已经在图鉴里了');
    }
    return true;
  }

  /* ---------------- AI 终端 ---------------- */
  function renderChips() {
    const box = $('#chips');
    box.innerHTML = '';
    TRAITS.forEach(t => {
      const el = document.createElement('div');
      el.className = 'chip' + (S.traits.includes(t.k) ? ' on' : '');
      el.textContent = t.k;
      el.addEventListener('click', () => {
        const i = S.traits.indexOf(t.k);
        if (i >= 0) S.traits.splice(i, 1);
        else {
          if (S.traits.length >= 3) { toast('最多选 3 个'); return; }
          S.traits.push(t.k);
        }
        save();
        renderChips();
        $('#traitTip').textContent = S.traits.length ? '已选 ' + S.traits.length + ' / 3' : '选 2–3 个';
      });
      box.appendChild(el);
    });
    $('#traitTip').textContent = S.traits.length ? '已选 ' + S.traits.length + ' / 3' : '选 2–3 个';
    if (S.birth) $('#birth').value = S.birth;
  }

  function generate() {
    if (ritualRunning) return;
    const b = $('#birth').value;
    if (!b) { toast('请选择出生日期'); return; }
    if (S.traits.length < 2) { toast('请至少选择 2 个性格关键词'); return; }
    S.birth = b;
    const wish = ($('#wish').value || '').trim();
    S.gen = buildGod(b, S.traits, wish);
    S.lucky = null;
    save();
    drawCard(S.gen);
    cardReady = true;
    renderReading(S.gen);
    runRitual(S.gen, () => {
      go('card', true);
      syncTabs();
      window.scrollTo(0, 0);
    });
  }

  function renderReading(g) {
    const box = $('#reading');
    const traitLines = g.traits.map(k => {
      const t = TRAITS.find(x => x.k === k);
      return '「' + k + '」—— ' + (t ? t.line : '');
    }).join('<br>');

    let sign = '此节气宜守不宜急：把手上的一件事做完整，比开十件事更接近好运。';
    if (g.wish) {
      const w = esc(g.wish);
      const pool = [
        '你求的「' + w + '」，答案在「' + g.term.n + '」的节奏里：先扎根，再出声。',
        '关于「' + w + '」：不必求快，' + g.term.n + '的' + g.wu.name + '气本就是慢慢养出来的。',
        '「' + w + '」这件事，' + g.term.n + '给你的提示是——先把该做的做完，剩下的交给时令。'
      ];
      sign = pool[g.seed % pool.length];
    }

    const L = (window.LORE || {})[g.term.i] || {};
    const WORD = window.WORD || {};
    const pool = WORD[g.wu.name] || [];
    const word = pool.length ? pool[g.seed % pool.length] : '';
    const hou = String(g.term.hou || '').split('·').map(s => s.trim()).filter(Boolean);
    const HOU_LB = ['初候', '二候', '三候'];
    const kw = L.kw || g.wu.name;
    const wide = 'style="flex:1;min-width:0"';

    box.innerHTML = `
      <div class="row"><div class="tag">天命</div><div class="txt">${g.term.bless}</div></div>
      <div class="row"><div class="tag">天赋</div><div class="txt">${g.term.gift}</div></div>
      <div class="row"><div class="tag">阴影</div><div class="txt">${g.term.shadow}</div></div>
      <div class="row"><div class="tag">相处</div><div class="txt">${g.term.bond}</div></div>
      <div class="row"><div class="tag">合鸣</div><div class="txt">${traitLines}</div></div>
      ${L.lore ? `<div class="row hl"><div class="tag">传说</div><div class="txt"><span class="lore">${L.lore}</span></div></div>` : ''}
      ${hou.length ? `<div class="row hl"><div class="tag">三候</div><div class="txt" ${wide}>
        <div class="hou-grid">${hou.slice(0, 3).map((h, i) => `<div><b>${HOU_LB[i]}</b><span>${h}</span></div>`).join('')}</div>
      </div></div>` : ''}
      <div class="row hl"><div class="tag">今岁</div><div class="txt" ${wide}>
        <div class="kwbig"><b>${kw}</b><span>今岁关键词 · ${g.wu.name}气当令</span></div>
      </div></div>
      <div class="row hl"><div class="tag">宜忌</div><div class="txt" ${wide}>
        <div class="yiji">
          <div class="line"><span class="k yi">宜</span><span class="w">${(L.yi || []).join(' <i>·</i> ')}</span></div>
          <div class="line"><span class="k ji">忌</span><span class="w">${(L.ji || []).join(' <i>·</i> ')}</span></div>
        </div>
      </div></div>
      <div class="row"><div class="tag">签文</div><div class="txt"><em>${sign}</em></div></div>
      <div class="row"><div class="tag">幸运</div><div class="txt">幸运色 <em>${g.lucky.color}</em>　幸运方位 <em>${g.lucky.dir}</em>　灵数 <em>${g.lucky.num}</em>　灵息 <em>${g.lucky.aroma}</em></div></div>
      ${word ? `<div class="row hl"><div class="tag">与你说</div><div class="txt"><em>${word}</em></div></div>` : ''}`;
  }

  /* ---------------- 卡片绘制 ---------------- */
  const CW = 1080, CH = 1800;

  /* ---------- 节气海报资源 ---------- */
  const TERM_ID = {
    '立春': 'lichun', '雨水': 'yushui', '惊蛰': 'jingzhe', '春分': 'chunfen',
    '清明': 'qingming', '谷雨': 'guyu', '立夏': 'lixia', '小满': 'xiaoman',
    '芒种': 'mangzhong', '夏至': 'xiazhi', '小暑': 'xiaoshu', '大暑': 'dashu',
    '立秋': 'liqiu', '处暑': 'chushu', '白露': 'bailu', '秋分': 'qiufen',
    '寒露': 'hanlu', '霜降': 'shuangjiang', '立冬': 'lidong', '小雪': 'xiaoxue',
    '大雪': 'daxue', '冬至': 'dongzhi', '小寒': 'xiaohan', '大寒': 'dahan'
  };
  const TERM_IMG = {};
  function imgOf(term) {
    const id = TERM_ID[term];
    return id ? 'assets/terms/' + id + '.jpg' : '';
  }
  function loadTermImg(i, cb) {
    if (TERM_IMG[i]) {
      if (TERM_IMG[i].complete && TERM_IMG[i].naturalWidth) { cb && cb(); }
      else if (cb) { TERM_IMG[i].addEventListener('load', cb, { once: true }); }
      return TERM_IMG[i];
    }
    const t = TERMS[i]; if (!t) return null;
    const im = new Image();
    im.onload = () => { cb && cb(); };
    im.src = imgOf(t.n);
    TERM_IMG[i] = im;
    return im;
  }
  function preloadTerms() { TERMS.forEach((t, i) => { setTimeout(() => loadTermImg(i), 60 + i * 40); }); }



  function wrapCJK(ctx, text, maxW) {
    const lines = [];
    let line = '';
    for (const ch of text) {
      if (ch === '\n') { lines.push(line); line = ''; continue; }
      const test = line + ch;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = ch; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawCard(g) {
    const cv = $('#cardCanvas');
    cv.width = CW; cv.height = CH;
    const ctx = cv.getContext('2d');
    const song = '"Songti SC","STSong","Source Han Serif SC","SimSun",serif';
    const sans = '"PingFang SC","Microsoft YaHei",sans-serif';
    const INK = '#2B2622', SUB = '#6E6558', MUT = '#8C8375';
    const LINE = 'rgba(58,48,38,.20)', RED = '#A5342A', GOLD = '#8B6B3A', PAPER = '#F7F2E7';
    const c = g.term.c || '#4E7A63';

    // —— 纸
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, CW, CH);
    const bg = ctx.createLinearGradient(0, 0, 0, CH);
    bg.addColorStop(0, '#FCF8F0'); bg.addColorStop(.5, '#F7F2E7'); bg.addColorStop(1, '#F0E8D7');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, CW, CH);

    // —— 节气海报（画心用图，未加载完时先留白并挂一次重绘）
    let im = TERM_IMG[g.term.i];
    if (!im) im = loadTermImg(g.term.i);
    if (im && !im.complete) {
      im.addEventListener('load', () => { try { drawCard(g); } catch (e) {} }, { once: true });
    }

    // —— 边框
    ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.strokeRect(34, 34, CW - 68, CH - 68);
    ctx.strokeStyle = 'rgba(58,48,38,.10)'; ctx.lineWidth = 1; ctx.strokeRect(46, 46, CW - 92, CH - 92);
    [[34, 34, 1, 1], [CW - 34, 34, -1, 1], [34, CH - 34, 1, -1], [CW - 34, CH - 34, -1, -1]].forEach(function (p) {
      ctx.strokeStyle = hexA(RED, .5); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(p[0], p[1] + p[3] * 26); ctx.lineTo(p[0], p[1]); ctx.lineTo(p[0] + p[2] * 26, p[1]); ctx.stroke();
    });

    // —— 顶部
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = INK; ctx.font = '600 28px ' + song;
    ctx.fillText('节 气 守 护 神', 540, 92);
    ctx.fillStyle = GOLD; ctx.font = '13px ' + sans;
    ctx.fillText('2 4   S O L A R   T E R M S   ·   A I   O R A C L E', 540, 128);

    // —— 画心：节气海报
    const ix = 70, iy = 168, iw = CW - 140, ih = 552;
    if (im && im.complete && im.naturalWidth) {
      ctx.save();
      ctx.beginPath(); ctx.rect(ix, iy, iw, ih); ctx.clip();
      const sh = im.height * .62, sy = im.height - sh;
      const kk = Math.max(iw / im.width, ih / sh);
      const dw = im.width * kk, dh = sh * kk;
      ctx.drawImage(im, 0, sy, im.width, sh, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh);
      const gd = ctx.createLinearGradient(0, iy + ih * .50, 0, iy + ih);
      gd.addColorStop(0, 'rgba(247,242,231,0)');
      gd.addColorStop(.60, 'rgba(247,242,231,.34)');
      gd.addColorStop(1, 'rgba(247,242,231,.96)');
      ctx.fillStyle = gd; ctx.fillRect(ix, iy + ih * .50, iw, ih * .50);
      const gt = ctx.createLinearGradient(0, iy, 0, iy + ih * .26);
      gt.addColorStop(0, 'rgba(250,246,238,.46)'); gt.addColorStop(1, 'rgba(250,246,238,0)');
      ctx.fillStyle = gt; ctx.fillRect(ix, iy, iw, ih * .26);
      ctx.restore();
    } else {
      ctx.fillStyle = '#EFE7D6'; ctx.fillRect(ix, iy, iw, ih);
    }
    ctx.strokeStyle = 'rgba(58,48,38,.10)'; ctx.lineWidth = 1;
    ctx.strokeRect(ix - 7, iy - 7, iw + 14, ih + 14);
    ctx.strokeStyle = 'rgba(58,48,38,.24)'; ctx.lineWidth = 1.4;
    ctx.strokeRect(ix, iy, iw, ih);

    // —— 节气名（竖排，压在画心左侧）
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 44px ' + song;
    Array.from(g.term.n).forEach(function (ch, i2) {
      const yy = iy + 58 + i2 * 50;
      ctx.fillStyle = 'rgba(255,255,255,.72)'; ctx.fillText(ch, ix + 59, yy + 2);
      ctx.fillStyle = INK; ctx.fillText(ch, ix + 57, yy);
    });

    // —— 朱印
    ctx.save(); ctx.translate(ix + iw - 66, iy + 86); ctx.rotate(-7 * Math.PI / 180);
    ctx.strokeStyle = hexA(RED, .92); ctx.lineWidth = 3.2;
    roundRect(ctx, -28, -28, 56, 56, 3); ctx.stroke();
    ctx.fillStyle = hexA(RED, .95); ctx.font = '600 22px ' + song;
    ctx.fillText('时', 0, 1);
    ctx.restore();

    // —— 神名
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = INK; ctx.font = '600 54px ' + song;
    ctx.fillText(g.godName, 540, 792);

    // —— 生辰
    ctx.font = '21px ' + sans; ctx.fillStyle = SUB;
    const born = g.gz + '年 · 属' + g.zod + ' · ' + g.month + '月' + g.day + '日生 · ' + g.term.n + '第' + Math.max(1, g.ti.gap) + '日';
    ctx.fillText(born, 540, 842);

    // —— 判词
    ctx.font = '26px ' + song; ctx.fillStyle = SUB;
    const poem = wrapCJK(ctx, g.term.poem, 760);
    const pn = Math.min(poem.length, 2);
    poem.slice(0, pn).forEach(function (ln, i2) { ctx.fillText(ln, 540, 900 + i2 * 38); });

    // —— 分隔
    const dy = 900 + pn * 38 + 16;
    ctx.strokeStyle = hexA(INK, .22); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(392, dy); ctx.lineTo(466, dy); ctx.moveTo(614, dy); ctx.lineTo(688, dy); ctx.stroke();
    ctx.fillStyle = hexA(RED, .85); ctx.fillRect(534, dy - 4, 12, 12);

    // —— 文本块
    const LD = (window.LORE || {})[g.term.i] || {};
    const hou = String(g.term.hou || '').split('·').map(function (x) { return x.trim(); }).filter(Boolean);
    let y = dy + 52;
    [['天赋', g.term.gift], ['相处', g.term.bond]].forEach(function (row) {
      ctx.textAlign = 'left';
      ctx.font = '600 19px ' + song; ctx.fillStyle = RED;
      ctx.fillText(row[0], 118, y + 4);
      ctx.font = '23px ' + song; ctx.fillStyle = INK;
      const ls = wrapCJK(ctx, row[1], 740).slice(0, 2);
      ls.forEach(function (ln, i2) { ctx.fillText(ln, 196, y + i2 * 34); });
      y += Math.max(1, ls.length) * 34 + 28;
    });

    if (hou.length) {
      ctx.textAlign = 'left';
      ctx.font = '600 17px ' + song; ctx.fillStyle = GOLD;
      ctx.fillText('三候', 118, y + 20);
      ctx.font = '20px ' + song; ctx.fillStyle = SUB;
      ctx.fillText(hou.slice(0, 3).join('　·　'), 196, y + 20);
      y += 50;
    }
    if (LD.kw) {
      ctx.textAlign = 'left';
      ctx.font = '600 17px ' + song; ctx.fillStyle = GOLD;
      ctx.fillText('今岁', 118, y + 21);
      ctx.font = '600 22px ' + song; ctx.fillStyle = RED;
      ctx.fillText(LD.kw, 196, y + 21);
      const kwW = ctx.measureText(LD.kw).width;
      ctx.font = '14px ' + sans; ctx.fillStyle = MUT;
      ctx.fillText('关键词', 196 + kwW + 14, y + 22);
      y += 46;
    }
    if (LD.yi) {
      ctx.textAlign = 'left';
      ctx.font = '600 17px ' + song; ctx.fillStyle = '#4E7A63';
      ctx.fillText('宜', 118, y + 19);
      ctx.font = '19px ' + song; ctx.fillStyle = SUB;
      ctx.fillText(LD.yi.join('　·　'), 196, y + 19);
      y += 34;
      ctx.font = '600 17px ' + song; ctx.fillStyle = RED;
      ctx.fillText('忌', 118, y + 19);
      ctx.font = '19px ' + song; ctx.fillStyle = SUB;
      ctx.fillText((LD.ji || []).join('　·　'), 196, y + 19);
    }

    // —— 所求（把心愿印在卡上）
    if (g.wish) {
      const wy = Math.min(Math.max(y + 96, 1392), 1520);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '20px ' + sans; ctx.fillStyle = MUT;
      ctx.fillText('所　求', 540, wy);
      ctx.font = '27px "STKaiti","KaiTi","Kaiti SC","楷体",' + song; ctx.fillStyle = INK;
      const ws = wrapCJK(ctx, g.wish, 620).slice(0, 1);
      ctx.fillText(ws[0] || '', 540, wy + 46);
      ctx.strokeStyle = hexA(INK, .16); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(380, wy + 46); ctx.lineTo(452, wy + 46);
      ctx.moveTo(628, wy + 46); ctx.lineTo(700, wy + 46); ctx.stroke();
    }

    // —— 底部
    const by = 1650;
    const dvy = Math.max(by - 46, y + 34);
    ctx.strokeStyle = hexA(INK, .16); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(118, dvy); ctx.lineTo(962, dvy); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '20px ' + sans; ctx.fillStyle = SUB;
    ctx.fillText('幸运色 ' + g.lucky.color + '　·　幸运方位 ' + g.lucky.dir + '　·　灵数 ' + g.lucky.num + '　·　灵息 ' + g.lucky.aroma, 540, by);
    ctx.font = '17px ' + sans; ctx.fillStyle = MUT;
    ctx.fillText('NO.' + g.no + '　·　特色团日 · 路演项目一', 540, by + 40);
    ctx.font = '15px ' + song; ctx.fillStyle = hexA(GOLD, .8);
    ctx.fillText('舞 蹈 表 演 2601 · 未 来 技 术 2604 · 集 成 电 路 2601', 540, by + 76);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  /* ---------------- 抽奖 ---------------- */
  const SECTORS = [
    { k: '定制节气书签', t: '节气书签', c: 0 },
    { k: '谢谢参与', t: '谢谢参与', c: 1 },
    { k: '再来一次', t: '再来一次', c: 0 },
    { k: '科技小摆件', t: '科技摆件', c: 1 },
    { k: '定制节气书签', t: '节气书签', c: 1 },
    { k: '谢谢参与', t: '谢谢参与', c: 0 },
    { k: '芯片造型U盘', t: '芯片U盘', c: 1 },
    { k: '谢谢参与', t: '谢谢参与', c: 0 }
  ];
  let wheelRot = 0, spinning = false;

  function drawWheel(rot) {
    const cv = $('#wheel');
    const SZ = 640;
    if (cv.width !== SZ) { cv.width = SZ; cv.height = SZ; }
    const ctx = cv.getContext('2d');
    const cx = SZ / 2, cy = SZ / 2, R = SZ / 2 - 6;
    ctx.clearRect(0, 0, SZ, SZ);
    const seg = Math.PI * 2 / SECTORS.length;

    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
    SECTORS.forEach(function (s, i) {
      const a0 = -Math.PI / 2 + i * seg, a1 = a0 + seg;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a1); ctx.closePath();
      const gr = ctx.createRadialGradient(0, 0, 40, 0, 0, R);
      if (s.c === 0) { gr.addColorStop(0, '#FCF8EF'); gr.addColorStop(1, '#F4ECDA'); }
      else { gr.addColorStop(0, '#F7F0E1'); gr.addColorStop(1, '#EEE4CF'); }
      ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = 'rgba(58,48,38,.14)'; ctx.lineWidth = 1.5; ctx.stroke();
    });
    SECTORS.forEach(function (s, i) {
      const a = -Math.PI / 2 + (i + .5) * seg;
      const rr = R * .655;
      ctx.save();
      ctx.translate(Math.cos(a) * rr, Math.sin(a) * rr);
      ctx.rotate(-rot);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const hot = s.k.indexOf('U盘') >= 0;
      ctx.fillStyle = hot ? '#A5342A' : '#4A423A';
      ctx.font = (hot ? '600 ' : '') + '23px "Songti SC","STSong","SimSun",serif';
      ctx.fillText(s.t || s.k, 0, 0);
      ctx.restore();
    });
    ctx.restore();

    ctx.beginPath(); ctx.arc(cx, cy, R - 1, 0, 7);
    ctx.strokeStyle = 'rgba(58,48,38,.32)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R - 9, 0, 7);
    ctx.strokeStyle = 'rgba(165,52,42,.22)'; ctx.lineWidth = 1; ctx.stroke();
  }

  function pickIndex() {
    const total = SECTORS.length;
    return Math.floor(Math.random() * total) % total;
  }

  // 刷新后把上次的抽奖结果摆回原位（否则用户看不到自己抽到了什么）
  function paintLucky(p) {
    const idx = SECTORS.findIndex(s => s.k === p);
    if (idx < 0) return;
    const seg = Math.PI * 2 / SECTORS.length;
    wheelRot = -(idx + .5) * seg;
    drawWheel(wheelRot);
    $('#hub').textContent = '完成';
    $('#prizeTxt').textContent = p === '谢谢参与' ? '谢谢参与 · 感谢体验，下次再来' : '恭喜获得 · ' + p;
  }

  function spin() {
    if (spinning) return;
    if (!S.gen) { toast('先唤醒守护神'); return; }
    if (S.lucky) { toast('本次机会已用完'); return; }
    spinning = true;
    $('#hub').textContent = '···';
    $('#prizeTxt').textContent = '';
    const idx = pickIndex();
    const prize = SECTORS[idx].k;
    const seg = Math.PI * 2 / SECTORS.length;
    const jitter = (Math.random() - .5) * seg * .55;
    const target = Math.PI * 2 * 7 - (idx + .5) * seg + jitter;
    const from = wheelRot % (Math.PI * 2);
    const dur = 4200, t0 = performance.now();

    function frame(t) {
      const p = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3.2);
      wheelRot = from + (target - from) * e;
      drawWheel(wheelRot);
      if (p < 1) requestAnimationFrame(frame);
      else {
        spinning = false;
        $('#hub').textContent = '完成';
        $('#prizeTxt').textContent = prize === '谢谢参与' ? '谢谢参与 · 感谢体验，下次再来' : '恭喜获得 · ' + prize;
        S.lucky = prize; S.luckyAt = Date.now(); save();
        if (prize !== '谢谢参与') { sfx.win(); confetti(); }
        if (prize === '再来一次') {
          setTimeout(() => {
            toast('再来一次！');
            S.lucky = null; save();
            $('#hub').textContent = '再转';
          }, 1400);
        }
      }
    }
    requestAnimationFrame(frame);
  }

  /* ---------------- 保存图片 ---------------- */
  function saveImg() {
    const cv = $('#cardCanvas');
    const url = cv.toDataURL('image/png');
    $('#saveImg').src = url;
    $('#imgview').classList.add('on');
    try {
      const a = document.createElement('a');
      a.download = '节气守护神-' + (S.gen ? S.gen.term.n : '') + '.png';
      a.href = url;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) { }
  }

  /* ---------------- 分享文案 ---------------- */
  function shareText() {
    if (!S.gen) { toast('先唤醒守护神'); return; }
    const g = S.gen;
    const t = '我的节气守护神是「' + g.godName + '」——' + g.term.n + '生人，'
      + g.gz + '年属' + g.zod + '。' + g.term.bless
      + ' 来「节气灵犀」，唤醒你自己的那一位。';
    const ok = () => toast('已复制，去粘贴给朋友吧');
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = t;
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); ok(); } catch (e) { toast('复制失败，可以直接保存图片'); }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(ok, fallback);
    } else fallback();
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    // 导航
    $$('.tab').forEach(t => t.addEventListener('click', () => {
      const g = t.dataset.go;
      if (g === 'ai' && foundCount() < 5) { toast('先集齐五只节气精灵'); return; }
      if (g === 'lucky' && !S.gen) { toast('先唤醒守护神'); return; }
      go(g === 'ai' ? 'ai' : g, false);
    }));

    $('#btnStart').addEventListener('click', () => {
      go('hunt', true);
      setTimeout(() => { if (foundCount() === 5) go('ai', true); }, 300);
    });

    renderSlots();
    renderChips();

    $('#birth').addEventListener('change', () => { S.birth = $('#birth').value; save(); });
    $('#btnGen').addEventListener('click', generate);
    $('#btnSave').addEventListener('click', saveImg);
    $('#btnToLucky').addEventListener('click', () => go('lucky', true));

    $('#hub').addEventListener('click', spin);

    drawWheel(0);

    // 手动输入
    $('#btnManual').addEventListener('click', () => $('#sheetCode').classList.add('on'));
    $$('[data-close]').forEach(el => el.addEventListener('click', () => {
      $('#' + el.dataset.close).classList.remove('on');
    }));
    $('#sheetCode').addEventListener('click', e => { if (e.target.id === 'sheetCode') e.currentTarget.classList.remove('on'); });
    $('#btnCodeOk').addEventListener('click', () => {
      const v = ($('#codeInput').value || '').trim();
      const sp = SPOTS.find(s => s.code === v);
      if (!sp) { toast('灵息码不对，再看看码牌'); return; }
      $('#sheetCode').classList.remove('on');
      $('#codeInput').value = '';
      unlock(sp.id, true);
    });

    $('#btnDemo').addEventListener('click', () => {
      SPOTS.forEach(s => S.found[s.id] = true);
      save(); renderSlots(); toast('已点亮全部精灵（演示）');
    });
    // 演示按钮：仅在 ?demo=1 时出现
    if (new URLSearchParams(location.search).get('demo')) {
      $('#btnDemo').style.display = 'block';
      // 便于彩排/截图调试：手动唤起过场或重绘卡面
      window.__jq = {
        ritual(seed) { const g = S.gen || buildGod('2004-03-06', ['热烈', '坚韧', '好奇'], ''); runRitual(g, () => { }); void seed; },
        cap(id) { unlock(id || 'lichun', true); },
        gen: () => S.gen,
        // 自动走一遍「填表 → 生成」，用于自动化回归
        make(birth, traits, wish) {
          $('#birth').value = birth || '2004-03-06';
          S.traits = (traits && traits.length) ? traits.slice(0, 3) : ['热烈', '坚韧'];
          if (wish != null) $('#wish').value = wish;
          generate();
          return true;
        },
        // 直接把抽奖结果摆回，用于回归刷新后的状态
        lucky(p) { S.lucky = p || '芯片U盘'; save(); paintLucky(S.lucky); return S.lucky; }
      };
    }

    $('#capOk').addEventListener('click', () => { sfx.tap(); $('#cap').classList.remove('on'); });
    // 自动化回归探针（仅 ?demo=1 环境，正常访问不触发）
    const probe = new URLSearchParams(location.search).get('probe');
    if (probe && new URLSearchParams(location.search).get('demo')) {
      setTimeout(() => {
        try {
          if (probe === 'gen') {
            SPOTS.forEach(s => S.found[s.id] = true);
            save(); renderSlots(); window.__jq.make();
          } else if (probe === 'xss') {
            SPOTS.forEach(s => S.found[s.id] = true);
            save(); renderSlots(); window.__jq.make('2004-03-06', ['热烈', '坚韧'], '<b>x</b>');
          } else if (probe === 'dates') {
            const out = ['2000-01-01', '2000-01-06', '2000-02-04', '2000-02-29', '2000-06-21',
              '2000-12-22', '2000-12-31', '1990-03-15', '2010-08-08', '2024-11-07'].map(s => {
                const p = s.split('-').map(Number);
                const t = termOf(new Date(p[0], p[1] - 1, p[2]));
                return s + '=' + TERMS[t.idx].n + '/' + t.gap;
              });
            document.body.setAttribute('data-dates', out.join(' '));
          } else if (probe === 'luckyset') {
            window.__jq.lucky('芯片造型U盘');
          }
        } catch (e) { document.body.setAttribute('data-err', e && e.message ? e.message : 'err'); }
      }, 300);
    }
    $('#imgview').addEventListener('click', () => $('#imgview').classList.remove('on'));
    $('#rtSkip').addEventListener('click', () => { sfx.tap(); endRitual(); });

    // 玩法说明 / 音效 / 分享
    $('#btnRule').addEventListener('click', () => { sfx.tap(); $('#sheetRule').classList.add('on'); });
    $('#btnSound').addEventListener('click', () => {
      const on = sfx.toggle();
      $('#btnSound').textContent = '音效：' + (on ? '开' : '关');
      if (on) sfx.tap();
    });
    $('#btnSound').textContent = '音效：' + (sfx.on ? '开' : '关');
    $('#btnShare').addEventListener('click', shareText);
    initFx();
    initCoverFx();
    preloadTerms();
    initRipple();

    // 深链：?spot=lichun
    const q = new URLSearchParams(location.search);
    const spot = q.get('spot');
    if (spot) {
      setTimeout(() => {
        if (spot === 'all') { SPOTS.forEach(s => S.found[s.id] = true); save(); renderSlots(); go('hunt', true); }
        else if (unlock(spot, true)) { go('hunt', true); }
        else { go('hunt', true); }
      }, 260);
    }

    // 深链：?go=rule|ai|lucky
    const goQ = q.get('go');
    if (goQ) {
      setTimeout(() => {
        if (goQ === 'rule') { $('#sheetRule').classList.add('on'); }
        else if (goQ === 'ai') {
          if (foundCount() < 5) { toast('还差 ' + (5 - foundCount()) + ' 只精灵，先去找它们'); go('hunt', true); }
          else { go('ai', true); }
        } else if (goQ === 'lucky') {
          if (!S.gen) { toast('先集齐五灵并唤醒守护神'); go('hunt', true); }
          else { go('lucky', true); }
        } else if (goQ === 'card' && S.gen) { go('card', true); }
      }, 320);
    }

    // 恢复上次生成
    if (S.gen && S.gen.term) {
      try {
        S.gen = buildGod(S.gen.birth, S.gen.traits, S.gen.wish);
      } catch (e) { S.gen = null; }
    }

    syncTabs();
    if (S.lucky) { try { paintLucky(S.lucky); } catch (e) { drawWheel(0); } } else { drawWheel(0); }
  }

  let booted = false;
  function boot() { if (booted) return; booted = true; init(); }
  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
})();