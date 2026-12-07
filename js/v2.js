/* ============================================================
   AccuMold — v2
   The scanner is the site. Everything else gets out of its way.
   ============================================================ */
(function () {
  'use strict';

  const $  = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* =========================================================
     1. THE SCANNER
     A moisture field nobody can see, rendered as survey
     contours. The lens is the only thing that makes it real.
     ========================================================= */
  const field = $('[data-field]');
  if (field) initScanner(field);

  function initScanner(root) {
    const cv = $('canvas', root);
    const ctx = cv.getContext('2d');
    const hero = root.closest('.hero');
    const lens = $('.lens', hero);
    const tags = $$('.tag', hero);
    const outX = $('[data-out-x]', hero);
    const outY = $('[data-out-y]', hero);
    const outLv = $('[data-out-lv]', hero);
    const outRh = $('[data-out-rh]', hero);
    const label = $('[data-lens-label]', hero);

    const BLUE = '5,114,233';

    // Colonies sit at fixed points and stay clear of the headline.
    const HOT = tags.map((t) => ({
      x: parseFloat(t.dataset.x), y: parseFloat(t.dataset.y),
      r: parseFloat(t.dataset.r || '0.13'), el: t
    }));

    // Spores: a wireframe sphere with knobbed spikes, the way mold is drawn
    // under a microscope. Each colony gets a handful at different sizes.
    function makeSpore(cx, cy, scale) {
      const spikes = [];
      const n = 15 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) {                       // fibonacci sphere
        const y = 1 - (i / (n - 1)) * 2;
        const rad = Math.sqrt(Math.max(0, 1 - y * y));
        const th = i * 2.399963;
        spikes.push([Math.cos(th) * rad, y, Math.sin(th) * rad]);
      }
      return {
        cx, cy, scale, spikes,
        rot: Math.random() * 6.283,
        spin: (Math.random() * 0.5 + 0.25) * (Math.random() < 0.5 ? -1 : 1),
        tilt: Math.random() * 0.7 - 0.35,
        dx: (Math.random() - 0.5) * 0.004,
        dy: (Math.random() - 0.5) * 0.004,
        ph: Math.random() * 6.283
      };
    }

    const COLONIES = HOT.map((h) => {
      const list = [makeSpore(h.x, h.y, 1)];
      for (let i = 0; i < 9; i++) {
        list.push(makeSpore(
          h.x + (Math.random() - 0.5) * 0.20,
          h.y + (Math.random() - 0.5) * 0.26,
          0.20 + Math.random() * 0.34));
      }
      return list;
    });

    function project(p, rot, tilt) {
      const cr = Math.cos(rot), sr = Math.sin(rot);
      let x = p[0] * cr - p[2] * sr;
      let z = p[0] * sr + p[2] * cr;
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      const y = p[1] * ct - z * st;
      z = p[1] * st + z * ct;
      return [x, y, z];
    }

    // one spore, drawn as latitude/longitude wireframe plus knobbed spikes
    function drawSpore(s, R, t, alpha) {
      const cx = s.px, cy = s.py;
      const rot = s.rot + t * s.spin;
      const LAT = 6, LON = 10, SEG = 44;

      ctx.lineWidth = Math.max(0.5, R * 0.013);
      for (let i = 1; i < LAT; i++) {
        const phi = (Math.PI * i) / LAT;
        ctx.beginPath();
        for (let k = 0; k <= SEG; k++) {
          const th = (k / SEG) * 6.283185;
          const p = project([Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)], rot, s.tilt);
          const X = cx + p[0] * R, Y = cy + p[1] * R;
          k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
        }
        ctx.strokeStyle = 'rgba(' + BLUE + ',' + (alpha * 0.6) + ')';
        ctx.stroke();
      }
      for (let i = 0; i < LON; i++) {
        const lam = (Math.PI * i) / LON;
        ctx.beginPath();
        for (let k = 0; k <= SEG; k++) {
          const th = (k / SEG) * 6.283185;
          const p = project([Math.sin(th) * Math.cos(lam), Math.cos(th), Math.sin(th) * Math.sin(lam)], rot, s.tilt);
          const X = cx + p[0] * R, Y = cy + p[1] * R;
          k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
        }
        ctx.strokeStyle = 'rgba(' + BLUE + ',' + (alpha * 0.44) + ')';
        ctx.stroke();
      }

      // spikes with a rounded knob on the end
      const grow = 1 + Math.sin(t * 1.4 + s.ph) * 0.03;
      s.spikes.forEach((sp) => {
        const a = project(sp, rot, s.tilt);
        const depth = (a[2] + 1) / 2;                 // 0 back, 1 front
        const al = alpha * (0.4 + depth * 0.6);
        const x0 = cx + a[0] * R * 0.94, y0 = cy + a[1] * R * 0.94;
        const L = R * 1.42 * grow;
        const x1 = cx + a[0] * L, y1 = cy + a[1] * L;
        ctx.strokeStyle = 'rgba(' + BLUE + ',' + (al * 0.75) + ')';
        ctx.lineWidth = Math.max(0.6, R * 0.05 * (0.6 + depth * 0.4));
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        const kr = R * 0.15 * (0.7 + depth * 0.5);
        ctx.beginPath(); ctx.arc(x1, y1, kr, 0, 6.283185);
        ctx.strokeStyle = 'rgba(' + BLUE + ',' + al + ')';
        ctx.lineWidth = Math.max(0.5, R * 0.02);
        ctx.stroke();
      });
    }

    let W = 0, H = 0, dpr = 1;
    let px = 0.5, py = 0.5, tx = 0.5, ty = 0.42;
    let lensR = 0.17, visible = true, hasPointer = false;

    new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { threshold: 0 }).observe(root);

    function size() {
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = root.clientWidth; H = root.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lens.style.setProperty('--d', Math.min(W, H) * lensR * 2 + 'px');
    }
    addEventListener('resize', size);

    root.addEventListener('pointermove', (e) => {
      const r = root.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width;
      ty = (e.clientY - r.top) / r.height;
      hasPointer = true;
    });
    root.addEventListener('pointerleave', () => { hasPointer = false; });

    function frame(now) {
      requestAnimationFrame(frame);
      if (!visible) return;
      const t = now * 0.001;

      if (!hasPointer && !reduced) {
        tx = 0.5 + Math.cos(t * 0.30) * 0.35;
        ty = 0.47 + Math.sin(t * 0.44) * 0.27;
      }
      px = lerp(px, tx, reduced ? 1 : 0.15);
      py = lerp(py, ty, reduced ? 1 : 0.15);

      const ar = W / H;
      const half = Math.min(W, H) * lensR;

      let hit = -1;
      HOT.forEach((s, i) => {
        const dx = (px - s.x) * ar, dy = py - s.y;
        const on = Math.sqrt(dx * dx + dy * dy) < s.r;
        if (on) hit = i;
        s.el.classList.toggle('on', on);
        s.el.style.left = s.x * 100 + '%';
        s.el.style.top = s.y * 100 + '%';
      });

      ctx.clearRect(0, 0, W, H);

      // Nothing exists until the scanner is over it.
      ctx.save();
      ctx.beginPath();
      ctx.rect(px * W - half, py * H - half, half * 2, half * 2);
      ctx.clip();

      COLONIES.forEach((colony) => {
        colony.forEach((s) => {
          s.cx += s.dx * 0.0016; s.cy += s.dy * 0.0016;
          s.px = s.cx * W; s.py = s.cy * H;
          const R = half * 0.56 * s.scale;
          // fade in near the edge of the frame so they arrive, not pop
          const d = Math.max(Math.abs(s.px - px * W), Math.abs(s.py - py * H)) / half;
          const a = 1 - clamp((d - 0.55) / 0.5, 0, 1);
          if (a > 0.01) drawSpore(s, R, t, a);
        });
      });
      ctx.restore();

      lens.style.left = px * 100 + '%';
      lens.style.top = py * 100 + '%';
      if (outX) outX.textContent = (px * 100).toFixed(0).padStart(2, '0');
      if (outY) outY.textContent = (py * 100).toFixed(0).padStart(2, '0');
      if (outRh) outRh.textContent = (52 + Math.sin(t * 0.6) * 4 + (hit >= 0 ? 16 : 0)).toFixed(0) + '%';
      if (outLv) {
        outLv.textContent = hit >= 0 ? 'Detected' : 'Clear';
        outLv.dataset.lv = hit >= 0 ? 'found' : 'clear';
      }
      if (label) {
        label.textContent = hit >= 0 ? 'Mold detected' : 'Analyzing with AccuMold AI…';
        label.dataset.hit = hit >= 0 ? '1' : '0';
      }
    }
    size();
    requestAnimationFrame(frame);
  }

  /* =========================================================
     2. STEPS — one idea on screen at a time
     ========================================================= */
  $$('[data-steps]').forEach((root) => {
    const steps = $$('.step', root);
    const shots = $$('.phone-s img', root);
    const ghost = $('.ghost', root);
    const dots = $$('.dots button', root);
    const figure = $('.steps-figure', root);
    const n = steps.length;
    let i = 0, timer = null, touched = false;

    const go = (k) => {
      i = (k + n) % n;
      steps.forEach((s, m) => s.classList.toggle('on', m === i));
      shots.forEach((s, m) => s.classList.toggle('on', m === i));
      dots.forEach((d, m) => d.setAttribute('aria-current', String(m === i)));
      if (ghost) ghost.textContent = String(i + 1);
    };
    const play = () => { clearInterval(timer); if (!reduced && !touched) timer = setInterval(() => go(i + 1), 4600); };
    const stop = () => { touched = true; clearInterval(timer); };

    dots.forEach((d, k) => d.addEventListener('click', () => { stop(); go(k); }));

    // Drag or swipe the phone to move between steps.
    if (figure) {
      figure.classList.add('drag');
      let x0 = null;
      figure.addEventListener('pointerdown', (e) => { x0 = e.clientX; figure.setPointerCapture(e.pointerId); });
      figure.addEventListener('pointerup', (e) => {
        if (x0 === null) return;
        const dx = e.clientX - x0; x0 = null;
        if (Math.abs(dx) > 34) { stop(); go(i + (dx < 0 ? 1 : -1)); }
      });
      figure.addEventListener('pointercancel', () => { x0 = null; });
    }

    // Arrow keys once the section has been interacted with or focused.
    root.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { stop(); go(i + 1); }
      if (e.key === 'ArrowLeft') { stop(); go(i - 1); }
    });

    go(0);
    new IntersectionObserver((e) => { if (e[0].isIntersecting) play(); else clearInterval(timer); },
      { threshold: 0.3 }).observe(root);
  });

  /* =========================================================
     3. Nav picks up the color of whatever is behind it
     ========================================================= */
  const nav = $('.nav');
  const links = $('.links');
  const burger = $('.burger');

  if (burger) {
    burger.addEventListener('click', () => {
      const open = burger.getAttribute('aria-expanded') === 'true';
      burger.setAttribute('aria-expanded', String(!open));
      links.classList.toggle('open', !open);
      document.body.style.overflow = !open ? 'hidden' : '';
    });
    links.addEventListener('click', (e) => {
      if (e.target.closest('a')) {
        burger.setAttribute('aria-expanded', 'false');
        links.classList.remove('open');
        document.body.style.overflow = '';
      }
    });
  }

  if (nav) {
    const blues = $$('.blue');
    let queued = false;
    const check = () => {
      const probe = nav.offsetHeight * 0.5;
      let on = 'white';
      for (const b of blues) {
        const r = b.getBoundingClientRect();
        if (r.top <= probe && r.bottom > probe) { on = 'blue'; break; }
      }
      nav.dataset.on = on;
      nav.classList.toggle('scrolled', scrollY > 8);
    };
    const q = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; check(); }); };
    addEventListener('scroll', q, { passive: true });
    addEventListener('resize', q);
    check();
  }

  /* =========================================================
     3a. Who it's for — pick a person
     ========================================================= */
  $$('[data-who]').forEach((root) => {
    const picks = $$('.who-pick button', root);
    const cards = $$('.who-card', root);
    let i = 0, timer = null, touched = false;
    const go = (n) => {
      i = n;
      picks.forEach((p, k) => p.setAttribute('aria-current', String(k === n)));
      cards.forEach((c, k) => c.classList.toggle('on', k === n));
    };
    const play = () => { clearInterval(timer); if (!reduced && !touched) timer = setInterval(() => go((i + 1) % cards.length), 5200); };
    picks.forEach((p, n) => p.addEventListener('click', () => { touched = true; clearInterval(timer); go(n); }));
    go(0);
    new IntersectionObserver((e) => { if (e[0].isIntersecting) play(); else clearInterval(timer); },
      { threshold: 0.3 }).observe(root);
  });

  /* =========================================================
     3b. About: video
     ========================================================= */
  $$('[data-video]').forEach((root) => {
    const vid = $('video', root);
    const btn = $('.vbtn', root);
    // controls stay off until it is playing, so the poster is just a poster
    btn.addEventListener('click', () => { vid.controls = true; vid.play(); });
    vid.addEventListener('play', () => root.classList.add('playing'));
    // give the poster and the big button back once it finishes
    vid.addEventListener('ended', () => root.classList.remove('playing'));
  });

  /* =========================================================
     3c. Prices, walked sideways by the scrollbar
     The stage is tall, the row pins inside it, and vertical scroll becomes
     horizontal travel. Height comes from the row's real overflow, so where
     the cards already fit this switches itself off entirely.
     ========================================================= */
  $$('[data-hscroll]').forEach((stage) => {
    const stick = $('.plans-stick', stage);
    const row = $('.plans', stage);
    const rail = $('.ph-rail i', stage.parentElement);
    const small = matchMedia('(max-width:900px)');
    let travel = 0, queued = false;

    if (reduced) return;                       // CSS leaves it a plain swipe
    document.documentElement.classList.add('hs');

    function measure() {
      if (!small.matches) {
        stage.style.height = '';
        stick.style.position = '';
        stick.style.height = '';
        row.style.transform = '';
        travel = 0;
        return;
      }
      row.style.transform = '';
      travel = Math.max(0, row.scrollWidth - stick.clientWidth);
      if (!travel) { stage.style.height = ''; return; }
      const vh = window.innerHeight - 74;       // clear the fixed nav
      stick.style.position = 'sticky';
      stick.style.top = '74px';
      stick.style.height = vh + 'px';
      stick.style.display = 'flex';
      stick.style.alignItems = 'center';
      stage.style.height = (vh + travel) + 'px';
      update();
    }

    function update() {
      if (!travel) return;
      const r = stage.getBoundingClientRect();
      const p = clamp(-(r.top - 74) / travel, 0, 1);
      row.style.transform = 'translate3d(' + (-p * travel) + 'px,0,0)';
      if (rail) rail.style.width = (p * 100) + '%';
    }

    const q = () => {
      if (queued) return;
      queued = true;
      const run = () => { queued = false; update(); };
      document.hidden ? run() : requestAnimationFrame(run);
    };
    addEventListener('scroll', q, { passive: true });
    addEventListener('resize', measure);
    small.addEventListener('change', measure);
    addEventListener('load', measure);
    measure();
  });

  /* =========================================================
     3d. The film
     Scroll opens it: the frame widens from a card to the full viewport as you
     travel past the stage. The width is capped in CSS by the height available
     at 16:9, so growing it can never crop the picture. It waits on its poster
     until someone presses play, and then it plays with sound — pressing play
     is the permission, so no separate sound toggle is needed.
     ========================================================= */
  $$('[data-reel]').forEach((stage) => {
    const stick = $('.reel-stick', stage);
    const vid   = $('video', stage);
    const reel  = stage.closest('.reel') || stage;
    if (!vid) return;
    const navH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 0;

    /* --- the scroll-driven open --- */
    let p = -1;
    const draw = () => {
      const travel = stage.offsetHeight - stick.offsetHeight;
      const gone   = -stage.getBoundingClientRect().top + navH();
      // full open three quarters of the way through, so it holds there a while
      const n = travel > 0 ? clamp(gone / (travel * .75), 0, 1) : 1;
      if (Math.abs(n - p) < .002) return;
      p = n;
      stage.style.setProperty('--p', n.toFixed(4));
      stage.style.setProperty('--w', (34 + 66 * n).toFixed(2) + 'vw');
    };
    let queued = false;
    const q = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; draw(); }); };
    addEventListener('scroll', q, { passive: true });
    addEventListener('resize', q);
    draw();

    /* --- click anywhere on the frame to play or pause ---
       The button is inside the frame, so its own click bubbles here and it
       needs no separate handler. Sound comes on with the first press: pressing
       play is the permission. If the browser refuses audio anyway, fall back to
       muted rather than not playing at all. */
    const frame = $('.reel-frame', stage);
    if (frame) frame.addEventListener('click', () => {
      if (!vid.paused) { vid.pause(); return; }
      vid.preload = 'auto';
      vid.muted = false;
      vid.play().catch(() => { vid.muted = true; vid.play().catch(() => {}); });
    });
    vid.addEventListener('play',  () => reel.classList.add('playing'));
    vid.addEventListener('pause', () => reel.classList.remove('playing'));
    // at the end it settles back on the closing card, which is the poster
    vid.addEventListener('ended', () => { reel.classList.remove('playing'); });

    // never keeps talking off screen
    new IntersectionObserver((es) => {
      es.forEach((e) => { if (!e.isIntersecting && !vid.paused) vid.pause(); });
    }, { threshold: 0 }).observe(stage);
  });

  /* =========================================================
     3e. About: the vision, walked by the scrollbar
     .v-stage is tall and .v-stick pins inside it, so the distance you scroll
     past the stage maps onto the four steps. Plain scroll maths rather than
     an observer per step — it gives an exact position, not a threshold.
     ========================================================= */
  $$('[data-vision]').forEach((root) => {
    const stage = $('.v-stage', root);
    const steps = $$('.v-steps li', root);
    const fill = $('.v-rail i', root);
    const count = $('[data-v-count]', root);
    const small = matchMedia('(max-width:900px)');
    let queued = false, last = -1;

    function update() {
      if (small.matches) {                       // stage collapsed, all steps open
        steps.forEach((s) => s.classList.add('on'));
        return;
      }
      const r = stage.getBoundingClientRect();
      const travel = r.height - innerHeight;     // how far it stays pinned
      const p = travel > 0 ? clamp(-r.top / travel, 0, 1) : 0;
      // nudge so the last step lands before the stage lets go
      const i = clamp(Math.floor(p * steps.length * 1.04), 0, steps.length - 1);
      fill.style.width = (p * 100) + '%';
      if (i === last) return;
      last = i;
      steps.forEach((s, n) => s.classList.toggle('on', n === i));
      count.innerHTML = '0' + (i + 1) + ' \u2014 0' + steps.length;
    }

    // rAF batches the layout read while the tab is visible; a hidden tab never
    // fires one, so fall through and run it, or the section is still showing
    // step one when you come back to it
    const q = () => {
      if (queued) return;
      queued = true;
      const run = () => { queued = false; update(); };
      document.hidden ? run() : requestAnimationFrame(run);
    };
    addEventListener('scroll', q, { passive: true });
    addEventListener('resize', q);
    addEventListener('visibilitychange', () => { last = -1; q(); });
    small.addEventListener('change', () => { last = -1; update(); });
    update();
  });

  /* =========================================================
     3f. Accordions and the consultation form
     ========================================================= */
  $$('.acc-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      const panel = btn.nextElementSibling;
      btn.setAttribute('aria-expanded', String(!open));
      panel.style.maxHeight = open ? '0px' : panel.scrollHeight + 'px';
    });
  });

  // No endpoint is wired yet — this only confirms to the person filling it in.
  /* The form actually sends. It posts to whatever endpoint the markup names in
     data-endpoint and only claims success when the request succeeds. If no
     endpoint is configured, or the request fails, it says so and offers the
     email address instead rather than swallowing the message. */
  $$('form[data-capture]').forEach((f) => {
    const status = $('[data-form-status]', f) || (() => {
      const p = document.createElement('p');
      p.setAttribute('data-form-status', '');
      p.className = 'form-status';
      f.appendChild(p);
      return p;
    })();
    const mail = f.dataset.email || '';
    const mailLink = mail ? ' <a href="mailto:' + mail + '">' + mail + '</a>' : '';

    const say = (kind, html) => { status.className = 'form-status ' + kind; status.innerHTML = html; };

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = f.dataset.endpoint;
      const btn = $('button[type="submit"]', f);

      // No endpoint configured: rather than dead-ending, hand the typed
      // message to the visitor's mail client already filled in, and show the
      // address as text so it still works where mailto does nothing.
      if (!url) {
        if (!mail) { say('err', 'This form is not connected yet.'); return; }
        const v = (n) => (f.elements[n] && f.elements[n].value || '').trim();
        const body = [
          'Name: '  + v('name'),
          'Email: ' + v('email'),
          v('phone') ? 'Phone: ' + v('phone') : '',
          f.elements.consent && f.elements.consent.checked ? 'Consent to contact: Yes' : '',
          '', v('detail')
        ].filter((l) => l !== null).join('\n');
        say('ok', '<strong>Opening your email app.</strong> If nothing happens, write to' + mailLink + '.');
        location.href = 'mailto:' + mail
          + '?subject=' + encodeURIComponent('Inquiry from accumold.app')
          + '&body=' + encodeURIComponent(body);
        return;
      }

      btn.disabled = true;
      const label = btn.textContent;
      btn.textContent = 'Sending…';
      say('', '');

      // JSON rather than FormData: the intake function reads a JSON body,
      // and the honeypot travels with it so the server can drop bots.
      const payload = {};
      $$('input, textarea', f).forEach((el) => {
        if (!el.name) return;
        payload[el.name] = (el.type === 'checkbox' || el.type === 'radio')
          ? (el.checked ? (el.value || 'Yes') : '')
          : el.value;
      });

      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(payload)
        });
        let out = null;
        try { out = await res.json(); } catch (e) { /* no body is fine on a 2xx */ }
        if (!res.ok || (out && out.ok === false)) {
          throw new Error((out && out.error) || ('HTTP ' + res.status));
        }
        $$('label, button', f).forEach((el) => { el.style.display = 'none'; });
        say('ok', '<strong>Thanks, that\'s with us.</strong> We\'ll come back to you shortly.');
      } catch (err) {
        // Keep what they typed and give them a route that works, rather
        // than losing the message to a delivery problem they cannot see.
        btn.disabled = false;
        btn.textContent = label;
        say('err', 'That did not send. Please try again, or email us' + (mail ? ' at' + mailLink : '') + '.');
      }
    });
  });

  /* =========================================================
     3g. Count-up stats
     One counter, used both by the stats that run once on scroll and by the
     cycling market panel below, so a number always rises the same way.
     ========================================================= */
  // ends is an array: one number, or two for a range that counts together.
  function countTo(el, ends, o) {
    o = o || {};
    const dec = o.dec || 0, join = o.join || '', pre = o.pre || '', suf = o.suf || '';
    const dur = o.dur || 1500;
    const fmt = (v) => v.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const at = (vals) => { el.textContent = pre + vals.map(fmt).join(join) + suf; };
    const final = () => at(ends);
    if (el._countStop) el._countStop();          // a cycle may interrupt the last one
    if (reduced) { final(); return; }
    at(ends.map(() => 0));
    const t0 = performance.now();
    let dead = false;
    const done = () => { dead = true; el._countStop = null; final(); };
    // rAF stops while the tab is hidden, which would strand a partial number.
    // The timer finishes the job and kills the loop with it, so a frame that
    // arrives late cannot paint a half-counted number over the settled one.
    const settle = setTimeout(done, dur + 120);
    el._countStop = () => { dead = true; clearTimeout(settle); };
    (function tick(now) {
      if (dead) return;
      const p = clamp((now - t0) / dur, 0, 1);
      const e = 1 - Math.pow(1 - p, 3);
      at(ends.map((v) => v * e));
      if (p < 1) requestAnimationFrame(tick);
      else { clearTimeout(settle); done(); }
    })(t0);
  }

  const cio = new IntersectionObserver((es) => {
    es.forEach((en) => {
      if (!en.isIntersecting) return;
      const el = en.target;
      cio.unobserve(el);
      countTo(el, el.dataset.count.split('|').map(parseFloat), {
        dec: parseInt(el.dataset.dec || '0', 10),
        join: el.dataset.join || '',
        pre: el.dataset.pre || '',
        suf: el.dataset.suf || ''
      });
    });
  }, { threshold: 0.4 });
  $$('[data-count]').forEach((el) => cio.observe(el));

  /* =========================================================
     3h. The market panel, two states in turn
     Figures all come from one source so the two states are comparable:
     FDP Mold Remediation, "Mold Risk Across America". Florida is first of
     forty-nine on their index; Pennsylvania is mid-table on climate but
     a quarter of its housing predates 1939, which is the point of showing it.
     ========================================================= */
  $$('[data-cycle]').forEach((root) => {
    const STATES = [
      { stats: [ { v: [72],    suf: '%' },
                 { v: [24, 48], join: '\u2013' },
                 { v: [38.76], dec: 2 } ] },
      { stats: [ { v: [65.5],  dec: 1, suf: '%' },
                 { v: [24, 48], join: '\u2013' },
                 { v: [33.37], dec: 2 } ] }
    ];
    const lines = $$('.cyc-lines span', root);
    const dots  = $$('.cyc-dots i', root);
    const nums  = STATES[0].stats.map((_, i) => $('[data-cyc="' + i + '"]', root));
    if (!lines.length || nums.some((n) => !n)) return;

    let i = 0, timer = null;

    const paint = (n) => {
      lines.forEach((l, k) => l.classList.toggle('on', k === n));
      dots.forEach((d, k) => d.classList.toggle('on', k === n));
      STATES[n].stats.forEach((s, k) => countTo(nums[k], s.v, s));
    };

    // Only while it is on screen: it should always be seen from Florida, and
    // there is no sense counting numbers nobody is looking at.
    const stop = () => { clearInterval(timer); timer = null; };
    const start = () => {
      if (timer) return;
      i = 0; paint(0);
      timer = setInterval(() => { i = (i + 1) % STATES.length; paint(i); }, 6200);
    };

    new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? start() : stop()));
    }, { threshold: 0.35 }).observe(root);
  });

  /* =========================================================
     4. Reveals
     ========================================================= */
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.06 });
  $$('[data-r]').forEach((el) => io.observe(el));
})();

/* ============================================================
   The scan demo — the phone is something you use, not a slideshow
   ============================================================ */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  $$('[data-demo]').forEach((root) => {
    const views = $$('.view', root);
    const tabs = $$('.track button', root);
    const tabView = tabs.map((t, k) => parseInt(t.dataset.view, 10) || k);
    const cap = $('.cap', root);
    const bar = $('.an2-bar i', root);
    const rows = $$('.an2-list div', root);
    const CAPS = [
      ['Everything starts here.', 'The app does three things, and the dashboard is the way into each of them. Tap one.'],
      ['Answer five quick questions.', 'What you can see about the surface, weighed alongside the photo.'],
      ['Take the photo.', 'Point the camera at the concern, eight to twelve inches out. Tap the shutter.'],
      ['It reads the surface.', 'AccuMold analyzes what you photographed against the conditions where you are.'],
      ['Get your report.', 'A clear result in plain English, and the two things you can do about it.'],
      ['Talk to a certified mold expert.', 'A live video consultation, a plan for what to do next, and your questions answered.'],
      ['Pick your length.', 'One flat price for the time you book, paid once, up front.'],
      ['Confirm and pay.', 'Card details go to Stripe, not to AccuMold. Then you pick a time.'],
      ['Find a pro near you.', 'BBB accredited mold and moisture professionals, filtered by distance.']
    ];
    let i = 0, timers = [];

    const clear = () => { timers.forEach(clearTimeout); timers = []; };

    function show(n) {
      clear();
      i = n;
      views.forEach((v, k) => v.classList.toggle('on', k === n));
        // four labels over six screens, so the current one is the last label at
      // or before this view — Scan stays lit through scanning and the report
      let active = 0;
      tabView.forEach((v, k) => { if (v <= n) active = k; });
      tabs.forEach((t, k) => t.setAttribute('aria-current', String(k === active)));
      if (cap) cap.innerHTML = '<h3>' + CAPS[n][0] + '</h3><p>' + CAPS[n][1] + '</p>';

      if (n === 3) timers.push(setTimeout(() => show(4), 2600));

    }

    tabs.forEach((t, k) => t.addEventListener('click', () => show(tabView[k])));

    // "Reporting" in the nav points here and opens on the report screen, since
    // that is what the label promises. It has no room of its own yet.
    const toReport = () => { if (location.hash === '#report') show(4); };
    addEventListener('hashchange', toReport);
    toReport();
    $$('[data-go]', root).forEach((el) => {
      el.addEventListener('click', () => show(parseInt(el.dataset.go, 10)));
      el.style.cursor = 'pointer';
    });

    // Answering marks your choice, then moves on — so it reads as a question
    // being answered rather than a button that jumps.
    $$('[data-pick]', root).forEach((el) => {
      el.style.cursor = 'pointer';
      el.addEventListener('click', () => {
        $$('[data-pick]', el.parentElement).forEach((o) => o.classList.remove('sel'));
        el.classList.add('sel');
        // a consultation length carries its own price through to Confirm & pay,
        // so the next screen bills what was actually chosen
        if (el.dataset.price) {
          $$('[data-pay-price]', root).forEach((n) => { n.textContent = el.dataset.price; });
          $$('[data-pay-mins]', root).forEach((n) => { n.textContent = el.dataset.mins; });
        }
        clear();
        timers.push(setTimeout(() => show(parseInt(el.dataset.next, 10)), 420));
      });
    });

    show(0);
    // pause the auto hand-off if the section scrolls away mid-scan
    new IntersectionObserver((e) => { if (!e[0].isIntersecting) clear(); },
      { threshold: 0.2 }).observe(root);
  });
})();
