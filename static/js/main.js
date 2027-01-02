/* Paying Fair: shared behaviour (header, menu, smooth scroll, reveals, count-ups) */
(() => {
  const reduced = document.documentElement.classList.contains('reduced');
  const hdr = document.getElementById('hdr');
  const onScroll = () => hdr && hdr.classList.toggle('scrolled', window.scrollY > 20);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const burger = document.getElementById('burger'), nav = document.getElementById('nav');
  burger && burger.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    burger.setAttribute('aria-expanded', open);
  });

  const fmt = (v, f) => f === 'gbp' ? '£' + Math.round(v).toLocaleString('en-GB')
    : f === 'm' ? (v / 1e6).toFixed(1) + 'm'
    : f === 'pct' ? '+' + Math.round(v) + '%'
    : Math.round(v).toLocaleString('en-GB');

  function plugins() {
    if (window.lucide) lucide.createIcons();
    if (window.tippy) tippy('[data-tip]', { content: el => el.dataset.tip, theme: 'pf', maxWidth: 280, touch: ['hold', 300] });
    if (window.Swiper && document.querySelector('.homes-sw')) new Swiper('.homes-sw', { slidesPerView: 'auto', spaceBetween: 18, grabCursor: true, freeMode: { enabled: true, sticky: false }, navigation: { nextEl: '.sw-next', prevEl: '.sw-prev' }, mousewheel: { forceToAxis: true } });
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { setTimeout(() => e.target.classList.add('on'), 250); io.unobserve(e.target); } }), { threshold: .8 });
    document.querySelectorAll('.mark, .hl').forEach(m => io.observe(m));
  }
  function start() {
    plugins();
    const G = window.gsap;
    if (!G || reduced) { document.querySelectorAll('.rv').forEach(e => { e.style.opacity = 1; e.style.transform = 'none'; }); document.querySelectorAll('.mark,.hl').forEach(m => m.classList.add('on')); return; }
    G.registerPlugin(window.ScrollTrigger);
    if (window.Lenis) {
      const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
      window.__lenis = lenis;
      lenis.on('scroll', ScrollTrigger.update);
      G.ticker.add(t => lenis.raf(t * 1000));
      G.ticker.lagSmoothing(0);
    }
    // hero entrance: headline words rise out of a mask, the rest fades up
    const heroIn = [...document.querySelectorAll('.hero-in')];
    const h1 = document.querySelector('.hero h1, .phead h1, .ck-hero h1');
    if (h1 && window.SplitText) {
      G.registerPlugin(SplitText);
      const sp = SplitText.create(h1, { type: 'lines,words', mask: 'lines', linesClass: 'sl' });
      G.from(sp.words, { yPercent: 110, duration: .9, stagger: .045, ease: 'power4.out', delay: .1 });
    }
    const rest = heroIn.filter(e => e !== h1);
    if (rest.length) G.fromTo(rest, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .9, stagger: .08, ease: 'power3.out', delay: .35 });
    // hero receipt prints out line by line
    const rc = document.querySelector('.hero-receipt');
    if (rc) {
      G.from(rc, { yPercent: 40, opacity: 0, rotate: -4, duration: 1.1, ease: 'power3.out', delay: .9 });
      G.from(rc.querySelectorAll('.rc-head, .rc-meta, .rc-line, .rc-hr, .rc-total, .rc-you, .rc-bar, .rc-foot'), { opacity: 0, x: -6, duration: .25, stagger: .12, ease: 'none', delay: 1.4 });
    }
    // section headings: words slide up when they scroll in
    if (window.SplitText) document.querySelectorAll('.sec-head h2, .cap h2, .cta-band h2').forEach(h => {
      const sp = SplitText.create(h, { type: 'lines,words', mask: 'lines', linesClass: 'sl' });
      G.from(sp.words, { yPercent: 105, duration: .8, stagger: .03, ease: 'power3.out', scrollTrigger: { trigger: h, start: 'top 88%', once: true } });
    });
    const scr = document.querySelector('.scribble');
    if (scr) { const L = scr.getTotalLength(); G.fromTo(scr, { strokeDasharray: L, strokeDashoffset: L }, { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut', delay: .9 }); }
    // reveals
    ScrollTrigger.batch('.rv', {
      start: 'top 88%', once: true,
      onEnter: els => G.to(els, { opacity: 1, y: 0, duration: .9, stagger: .08, ease: 'power3.out', overwrite: true })
    });
    // count-ups
    document.querySelectorAll('[data-count]').forEach(el => {
      const end = +el.dataset.count, f = el.dataset.fmt, o = { v: 0 };
      ScrollTrigger.create({ trigger: el, start: 'top 92%', once: true, onEnter: () => G.to(o, { v: end, duration: 1.6, ease: 'power2.out', onUpdate: () => el.textContent = fmt(o.v, f) }) });
    });
    // tables: subtle row stagger
    document.querySelectorAll('.tbl tbody').forEach(tb => {
      ScrollTrigger.create({ trigger: tb, start: 'top 90%', once: true, onEnter: () => G.from(tb.children, { opacity: 0, x: -12, duration: .5, stagger: .025, ease: 'power2.out' }) });
    });
  }
  const go = () => (document.fonts ? Promise.race([Promise.all(['400 1em "Young Serif"', '400 1em "Atkinson Hyperlegible"', '500 1em "IBM Plex Mono"'].map(f => document.fonts.load(f))).then(() => document.fonts.ready), new Promise(r => setTimeout(r, 2500))]) : Promise.resolve()).then(start);
  if (document.readyState === 'complete') go(); else addEventListener('load', go);
  window.PF = { fmt };
})();

/* Cookie consent for analytics (GA4 only loads on the live domain; see ga_snippet in build.py) */
(() => {
  const box = document.getElementById('consent');
  if (!box) return;
  const live = /(^|\.)payingfair\.co\.uk$/.test(location.hostname);
  if (!localStorage.getItem('pf_consent') && (live || location.search.indexOf('consent') > -1)) box.hidden = false;
  box.addEventListener('click', ev => {
    const b = ev.target.closest('[data-consent]');
    if (!b) return;
    const v = b.getAttribute('data-consent');
    localStorage.setItem('pf_consent', v);
    if (v === 'yes') { if (window.pfAnalytics) window.pfAnalytics(); if (window.pfGaOn) gtag('consent', 'update', { analytics_storage: 'granted' }); }
    else {
      if (window.pfGaOn) gtag('consent', 'update', { analytics_storage: 'denied' });
      document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(c => c.startsWith('_ga')).forEach(c => { ['', ';domain=' + location.hostname, ';domain=.payingfair.co.uk'].forEach(d => { document.cookie = c + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/' + d; }); });
    }
    box.hidden = true;
  });
  const reset = document.getElementById('consent-reset');
  if (reset) reset.addEventListener('click', () => { localStorage.removeItem('pf_consent'); box.hidden = false; });
})();

/* Home page postcode box: send only the first half, and only in the #fragment, which never reaches a server */
(() => {
  const f = document.querySelector('.pc-form'); if (!f) return;
  f.addEventListener('submit', e => {
    e.preventDefault();
    const s = f.pc.value.toUpperCase().replace(/[^A-Z0-9]/g, ''), o = s.length >= 5 && /\d[A-Z]{2}$/.test(s) ? s.slice(0, -3) : s.slice(0, 4);
    location.href = '/energy/' + (o.length >= 2 ? '#pc=' + o : '');
  });
})();
