/* Paying Fair: type-ahead lists, share cards for every checker, "check next" links and anonymous usage events */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  // Only fires if the visitor accepted analytics. Sends the checker's name and nothing typed or shown in the result.
  const track = window.PFtrack = (name, params) => { if (window.pfGaOn && window.gtag) gtag('event', name, params); };

  // ---------- type-ahead ----------
  const ALIAS = {
    'nurse': ['Other nursing professionals', 'Specialist nurses', 'Community nurses', 'Mental health nurses', "Children's nurses"],
    'teacher': ['Secondary education teaching professionals', 'Primary education teaching professionals', 'Special needs education teaching professionals', 'Further education teaching professionals'],
    'teaching assistant ta': ['Teaching assistants', 'Higher level teaching assistants'],
    'lecturer professor': ['Higher education teaching professionals', 'Further education teaching professionals'],
    'software engineer developer programmer coder': ['Programmers and software development professionals', 'Web design professionals'],
    'web developer designer': ['Web design professionals', 'Programmers and software development professionals'],
    'data analyst scientist engineer analytics': ['Data analysts', 'IT business analysts, architects and systems designers', 'Actuaries, economists and statisticians'],
    'business analyst': ['IT business analysts, architects and systems designers', 'Management consultants and business analysts'],
    'it support helpdesk': ['IT user support technicians', 'IT operations technicians'],
    'project manager': ['Business and financial project management professionals', 'IT project managers', 'Construction project managers and related professionals'],
    'doctor gp': ['Generalist medical practitioners', 'Specialist medical practitioners'],
    'healthcare assistant hca': ['Nursing auxiliaries and assistants', 'Care workers and home carers'],
    'carer support worker': ['Care workers and home carers', 'Senior care workers'],
    'midwife': ['Midwifery nurses'],
    'accountant': ['Chartered and certified accountants', 'Financial and accounting technicians', 'Book-keepers, payroll managers and wages clerks'],
    'payroll bookkeeper': ['Book-keepers, payroll managers and wages clerks'],
    'hr recruiter recruitment': ['Human resources and industrial relations officers', 'Human resource managers and directors', 'Human resources administrative occupations'],
    'marketing executive social media manager': ['Marketing associate professionals', 'Marketing and commercial managers'],
    'sales executive rep': ['Business sales executives', 'Sales accounts and business development managers'],
    'shop assistant retail supermarket': ['Sales and retail assistants', 'Retail cashiers and check-out operators', 'Sales supervisors - retail and wholesale'],
    'shop store manager': ['Managers and directors in retail and wholesale', 'Sales supervisors - retail and wholesale'],
    'barista cafe': ['Coffee shop workers'],
    'waiter waitress server': ['Waiters and waitresses'],
    'bartender pub bar': ['Bar staff', 'Catering and bar managers'],
    'kitchen porter': ['Kitchen and catering assistants'],
    'plumber gas heating engineer': ['Plumbers and heating and ventilating installers and repairers'],
    'mechanic': ['Vehicle technicians, mechanics and electricians'],
    'builder labourer': ['Construction and building trades (other)', 'Elementary construction occupations (other)', 'Groundworkers'],
    'hgv lorry driver': ['Large goods vehicle drivers'],
    'van driver courier amazon': ['Delivery drivers and couriers'],
    'warehouse picker packer': ['Warehouse operatives', 'Packers, bottlers, canners and fillers'],
    'police officer': ['Police officers (sergeant and below)', 'Police community support officers'],
    'firefighter': ['Fire service officers (watch manager and below)'],
    'prison officer': ['Prison service officers (below principal officer)'],
    'solicitor lawyer paralegal': ['Solicitors and lawyers', 'Legal associate professionals'],
    'admin administrator office': ['Other administrative occupations (other)', 'Sales administrators', 'Office managers'],
    'civil servant': ['National government administrative occupations'],
    'council worker': ['Local government administrative occupations'],
    'call centre customer service': ['Call and contact centre occupations', 'Customer service occupations (other)'],
    'personal trainer pt gym': ['Fitness and wellbeing instructors', 'Sports coaches, instructors and officials'],
    'hairdresser barber': ['Hairdressers and barbers'],
    'nail technician beauty therapist': ['Beauticians and related occupations'],
    'nursery worker': ['Early education and childcare practitioners', 'Early education and childcare assistants'],
    'cleaner': ['Cleaners and domestics'], 'security': ['Security guards and related occupations'],
    'graphic designer': ['Graphic and multimedia designers'], 'journalist': ['Newspaper and periodical journalists and reporters'],
    'welder fabricator': ['Welding trades', 'Sheet metal workers'], 'radiographer': ['Medical radiographers'], 'pharmacy': ['Pharmacists', 'Pharmaceutical technicians', 'Pharmacy and optical dispensing assistants'],
    'postman royal mail': ['Postal workers, mail sorters and messengers'], 'vet': ['Veterinarians', 'Veterinary nurses'], 'tutor': ['Teaching professionals (other)'],
    'ceo': ['Chief executives and senior officials'], 'scaffolder': ['Scaffolders, stagers and riggers'], 'economist': ['Actuaries, economists and statisticians']
  };
  window.PFalias = ALIAS;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function combo(inp, aliases) {
    const dl = inp && document.getElementById(inp.getAttribute('list')); if (!dl) return;
    const names = [...dl.options].map(o => o.value);
    inp.removeAttribute('list');
    const ul = document.createElement('ul'); ul.className = 'combo'; ul.id = inp.id + '-opts'; ul.setAttribute('role', 'listbox'); ul.hidden = true;
    inp.parentNode.insertBefore(ul, inp.nextSibling);
    Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': ul.id, spellcheck: 'false', autocapitalize: 'off' }).forEach(([k, v]) => inp.setAttribute(k, v));
    let at = -1, items = [];
    const close = () => { ul.hidden = true; at = -1; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); };
    function search(q) {
      const words = q.split(/\s+/), out = [];
      if (aliases) for (const [k, v] of Object.entries(aliases)) { const ks = k.split(' '); if (words.every(w => ks.some(x => x.startsWith(w)))) out.push(...v); }
      const low = names.map(n => [n, n.toLowerCase()]);
      out.push(...low.filter(x => x[1].startsWith(q)).map(x => x[0]));
      out.push(...low.filter(x => words.every(w => x[1].split(/[^a-z']+/).some(t => t.startsWith(w)))).map(x => x[0]));
      if (q.length > 2) out.push(...low.filter(x => x[1].includes(q)).map(x => x[0]));
      return [...new Set(out)].filter(n => names.includes(n)).slice(0, 8);
    }
    function open() {
      const q = inp.value.trim().toLowerCase();
      if (q.length < 2 || names.some(n => n.toLowerCase() === q)) return close();
      items = search(q); at = -1;
      ul.innerHTML = items.length ? items.map((n, i) => `<li role="option" id="${ul.id}-${i}">${esc(n)}</li>`).join('')
        : `<li class="none">${inp.id === 'sal-job' ? 'No match. Try a simpler job title.' : inp.id === 'rent-area' && 'london'.startsWith(q) ? 'For London, type your borough, e.g. Croydon.' : 'No match. Try your council\'s name.'}</li>`;
      ul.hidden = false; inp.setAttribute('aria-expanded', 'true');
    }
    const pick = n => { inp.value = n; close(); inp.dispatchEvent(new Event('change', { bubbles: true })); };
    inp.addEventListener('input', open); inp.addEventListener('focus', open);
    inp.addEventListener('blur', () => setTimeout(close, 180));
    inp.addEventListener('keydown', e => {
      if (ul.hidden || !items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        [...ul.children].forEach((l, i) => l.setAttribute('aria-selected', i === at)); inp.setAttribute('aria-activedescendant', `${ul.id}-${at}`);
        ul.children[at].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') { e.preventDefault(); pick(items[Math.max(0, at)]); } else if (e.key === 'Escape') close();
    });
    ul.addEventListener('mousedown', e => e.preventDefault());
    ul.addEventListener('click', e => { e.preventDefault(); const i = [...ul.children].indexOf(e.target.closest('li')); if (items[i]) pick(items[i]); });
  }
  combo($('#sal-job'), ALIAS); combo($('#rent-area')); combo($('#ct-council'));

  // ---------- share card ----------
  const CK = {
    mot: { key: 'mot', path: '/mot/', next: ['car-costs', 'energy', 'salary'] }, ct: { key: 'council-tax', path: '/council-tax/', next: ['energy', 'broadband', 'rent'] },
    rent: { key: 'rent', path: '/rent/', next: ['energy', 'broadband', 'salary'] }, sal: { key: 'salary', path: '/salary/', next: ['rent', 'energy', 'mobile'] },
    cc: { key: 'car-costs', path: '/car-costs/', next: ['mot', 'energy', 'salary'] }, sol: { key: 'solar', path: '/solar/', next: ['energy', 'council-tax', 'broadband'] },
    bb: { key: 'broadband', path: '/broadband/', next: ['mobile', 'energy', 'rent'] }, mob: { key: 'mobile', path: '/mobile/', next: ['broadband', 'energy', 'salary'] },
    energy: { key: 'energy', path: '/energy/', next: ['council-tax', 'broadband', 'mobile'] }
  };
  const NAMES = { energy: ['Energy', 'Is your bill normal for your home?'], broadband: ['Broadband', 'What others pay for your package'], mobile: ['Mobile', 'Are you paying for data you don\'t use?'], mot: ['MOT', 'Will your car pass first time?'],
    'council-tax': ['Council tax', 'Which band are homes like yours in?'], rent: ['Rent', 'Your rent against your area'], salary: ['Salary', 'Your pay against the same job'], 'car-costs': ['Car costs', 'What your car really costs a year'], solar: ['Solar', 'Would panels pay off on your roof?'] };
  // "You pay 22% more than homes like yours" -> "I pay 22% more than homes like mine"
  const mine = t => t.replace(/\blike yours\b/g, 'like mine').replace(/\blike you\b/g, 'like me').replace(/\bYou['’]re\b/g, 'I\'m').replace(/\byou['’]ve\b/g, 'I\'ve').replace(/\byou['’]re\b/g, 'I\'m')
    .replace(/\bYour\b/g, 'My').replace(/\byour\b/g, 'my').replace(/\bYou\b/g, 'I').replace(/\byou\b/g, 'I');
  window.PFmine = mine;
  const rr = (x, a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
  async function draw(c, ck, pill, title, tone) {
    const x = c.getContext('2d'), W = 1080, H = 1350, body = '"Atkinson Hyperlegible", sans-serif', disp = '"Young Serif", serif';
    try { await document.fonts.ready; } catch (e) {}
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#145a41'); g.addColorStop(1, '#0a2a1f'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(184,242,201,.08)'; x.beginPath(); x.arc(940, 120, 340, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#b8f2c9'; rr(x, 80, 80, 76, 76, 20); x.fill();
    x.strokeStyle = '#0f3d2e'; x.lineWidth = 9; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(98, 120); x.lineTo(112, 134); x.lineTo(139, 104); x.stroke();
    x.fillStyle = '#fff'; x.font = '400 52px ' + disp; x.fillText('Paying', 178, 136); const pw = x.measureText('Paying').width; x.fillStyle = '#b8f2c9'; x.fillText('Fair', 178 + pw, 136);
    const col = tone === 'bad' ? '#ff6a4d' : tone === 'good' ? '#34d399' : '#ffcf5a', tag = pill.toUpperCase();
    x.font = '800 34px ' + body; const tw = x.measureText(tag).width + 60; x.fillStyle = col; rr(x, 80, 260, tw, 66, 33); x.fill();
    x.fillStyle = tone === 'bad' ? '#3b0d04' : '#0a231a'; x.fillText(tag, 110, 305);
    let size = 96, lines;
    for (; size > 48; size -= 6) { x.font = `400 ${size}px ${disp}`; lines = []; let l = ''; for (const w of title.split(' ')) { const t = l ? l + ' ' + w : w; if (x.measureText(t).width > 920 && l) { lines.push(l); l = w; } else l = t; } lines.push(l); if (lines.length <= 5) break; }
    x.fillStyle = '#fff'; lines.forEach((l, i) => x.fillText(l, 80, 450 + i * size * 1.14));
    for (let i = 0; i < 13; i++) { const h = 70 + i * 9 + Math.sin(i * 1.7) * 14; x.fillStyle = `rgba(184,242,201,${.22 + i * .025})`; rr(x, 80 + i * 71, 1080 - h, 58, h, 10); x.fill(); }
    x.fillStyle = 'rgba(184,242,201,.25)'; x.fillRect(80, 1080, 920, 4);
    x.fillStyle = '#cfe9dc'; x.font = '600 38px ' + body; x.fillText('Checked against official UK data', 80, 1150);
    x.fillStyle = '#fff'; x.font = '400 46px ' + disp; x.fillText('Check yours free:', 80, 1222); x.fillStyle = '#ffcf5a'; x.fillText('payingfair.co.uk' + ck.path.replace(/\/$/, ''), 80, 1282);
  }
  // ---------- share link ----------
  // Each headline has its own small page (/s/salary/43/) so the chat shows the result. Slugs must match share_pages.py.
  const inR = (n, lo, hi, pre = '') => n >= lo && n <= hi ? pre + n : null;
  function slugOf(pre, t) {
    t = t.replace(/’/g, "'"); let m;
    const num = s => +s.replace(/,/g, '');
    if (pre === 'sal') return /top 10%/.test(t) ? 'top-10' : /less than about 90%/.test(t) ? 'bottom-10' : (m = t.match(/more than about (\d+)% of/)) ? inR(+m[1], 1, 99) : null;
    if (pre === 'rent') return (m = t.match(/asked for ([\d.]+)% more/)) ? inR(Math.round(+m[1]), 1, 60, 'rise-') : (m = t.match(/^You pay (\d+)% (more|less)/)) ? (m[2] === 'more' ? inR(+m[1], 1, 100, 'above-') : inR(+m[1], 1, 70, 'below-')) : /^Your rent is about average/.test(t) ? 'average' : null;
    if (pre === 'ct') return (m = t.match(/^(\d+)% .* (lower|higher) band/)) ? inR(+m[1], 1, 100, m[2] + '-') : /is normal for/.test(t) ? 'normal' : null;
    if (pre === 'mot') return (m = t.match(/^(\d+)%/)) ? inR(+m[1], 1, 100) : null;
    if (pre === 'cc') return (m = t.match(/^About £([\d,]+) a year to run/)) ? inR(Math.round(num(m[1]) / 100) * 100, 200, 10000) : null;
    if (pre === 'sol') return (m = t.match(/in about (\d+) years/)) ? inR(+m[1], 1, 40) : /struggle to pay back/.test(t) ? 'no' : null;
    if (pre === 'bb') return (m = t.match(/^You pay £([\d.,]+) a month (more|less)/)) ? inR(Math.round(num(m[1])), 1, m[2] === 'more' ? 100 : 60, m[2] + '-') : /^You pay about what/.test(t) ? 'typical' : null;
    if (pre === 'mob') return (m = t.match(/^You pay £([\d.,]+) a month more/)) ? inR(Math.round(num(m[1])), 1, 100, 'more-') : /pay less than the average/.test(t) ? 'less' : /about the average/.test(t) ? 'typical' : null;
    if (pre === 'energy') return (m = t.match(/pay £([\d,]+) (more|less) than/)) ? inR(Math.max(50, Math.round(num(m[1]) / 50) * 50), 50, m[2] === 'more' ? 3000 : 2000, m[2] + '-') : /about the same as/.test(t) ? 'typical' : null;
    return null;
  }
  window.PFslug = slugOf;
  const linkOf = (pre, ck, title) => { const s = slugOf(pre, title); return { own: !!s, url: 'https://payingfair.co.uk' + (s ? `/s/${ck.key}/${s}/` : ck.path) }; };
  const WA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.7-6.1c-.3-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-1.5-.8-2.5-1.4-3.5-3.1-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.3.3-.9.9-.9 2.2s.9 2.5 1.1 2.7c.1.2 1.9 2.9 4.5 4 1.7.7 2.3.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.2-.3-.2-.6-.4z"/></svg>';
  // fills [data-share] with the buttons; getImg gives the picture's blob, S.link / S.text are refreshed on every result
  function shareButtons(box, ck, getImg) {
    const S = {}, name = `paying-fair-${ck.key}.png`;
    box.innerHTML = `<div class="share-btns"><a class="btn btn-wa" data-wa target="_blank" rel="noopener">${WA} WhatsApp</a><button class="btn" type="button" data-copy>Copy link</button><button class="btn btn-ghost" type="button" data-more>More apps</button><button class="btn btn-ghost" type="button" data-dl>Save picture</button></div><p class="small muted" data-note role="status"></p>`;
    const ev = method => track('result_share', { checker: ck.key, method });
    const save = async () => { const b = await getImg(); if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); };
    const copy = $('[data-copy]', box), more = $('[data-more]', box), note = $('[data-note]', box);
    let tm;
    $('[data-wa]', box).addEventListener('click', () => ev('whatsapp'));
    $('[data-dl]', box).addEventListener('click', () => { ev('download'); save(); });
    copy.addEventListener('click', async () => {
      ev('copy'); let ok = false;
      try { await navigator.clipboard.writeText(S.link); ok = true; } catch (e) {
        const i = document.createElement('textarea'); i.value = S.link; i.setAttribute('readonly', ''); i.style.cssText = 'position:fixed;opacity:0'; document.body.append(i); i.select(); try { ok = document.execCommand('copy'); } catch (e2) {} i.remove();
      }
      copy.textContent = ok ? 'Copied' : 'Copy link'; note.textContent = ok ? 'Link copied. Paste it into any chat.' : S.link;
      clearTimeout(tm); tm = setTimeout(() => { copy.textContent = 'Copy link'; note.textContent = S.note; }, ok ? 3000 : 15000);
    });
    if (!navigator.share) more.hidden = true;
    // the link goes on its own, without the picture: some apps drop the link when both are sent
    more.addEventListener('click', async () => { ev('share'); try { await navigator.share({ text: S.text, url: S.link }); } catch (e) { if (e && e.name !== 'AbortError') copy.click(); } });
    return (link, text, own) => {
      S.link = link; S.text = text; clearTimeout(tm); copy.textContent = 'Copy link';
      S.note = note.textContent = own ? 'The link shows this headline, rounded, and nothing else you typed.' : 'The link opens this checker. It doesn\'t include your result.';
      $('[data-wa]', box).href = 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + link);
    };
  }
  function refresh(set, ck, pre, title) {
    const l = linkOf(pre, ck, title);
    set(l.url, l.own ? 'This is how I compare. Check yours free:' : `${NAMES[ck.key][1]} Check yours free:`, l.own);
  }
  const INTRO = '<h3>Share your result</h3><p class="muted">Send it to someone who\'d find it useful. They\'ll see your headline and can check their own.</p>';
  const TIP = '<p class="small muted">Inside TikTok or Instagram? Press and hold the picture to save it.</p>';
  function sharePanel(R, ck, pre) {
    const pill = $(`#${pre}-pill`), title = $(`#${pre}-title`); if (!pill || !title) return;
    let card = $('.share-strip', R);
    // never offer to share a minimum wage warning
    if (/minimum wage/.test(title.textContent)) { if (card) card.hidden = true; return; }
    if (!card) {
      card = document.createElement('div'); card.className = 'card share-strip';
      card.innerHTML = `<div>${INTRO}<div data-share></div>${TIP}</div><img alt="" width="1080" height="1350">`;
      const foot = $('.res-foot', R); foot ? foot.before(card) : $('.wrap', R).append(card);
      card.pfSet = shareButtons($('[data-share]', card), ck, () => card.pfBlob);
    }
    card.hidden = false; refresh(card.pfSet, ck, pre, title.textContent);
    const t = mine(title.textContent), c = document.createElement('canvas'), im = $('img', card); c.width = 1080; c.height = 1350; im.alt = `Share card: ${t}`; card.pfBlob = null;
    draw(c, ck, pill.textContent, t, pill.classList.contains('bad') ? 'bad' : pill.classList.contains('good') ? 'good' : 'mid')
      .then(() => new Promise(r => c.toBlob(r, 'image/png'))).then(b => { card.pfBlob = b; if (im.src) URL.revokeObjectURL(im.src); im.src = URL.createObjectURL(b); });
  }
  let eSet = null;
  function energyShare(R, ck) {
    const box = $('.share-card [data-share]', R), im = $('#share-img'); if (!box) return;
    if (!eSet) eSet = shareButtons(box, ck, () => im.src ? fetch(im.src).then(r => r.blob()) : null);
    refresh(eSet, ck, 'energy', $('#res-title').textContent);
  }

  // ---------- arrived from a shared link: keep what they were sent next to what they get (this tab only) ----------
  let sent = null;
  try { sent = JSON.parse(sessionStorage.getItem('pf_sent')); } catch (e) {}
  if (sent && (typeof sent.t !== 'string' || sent.c !== location.pathname.split('/')[1])) sent = null;
  const sentLine = (cls, label) => { const p = document.createElement('p'); p.className = cls; const b = document.createElement('b'); b.textContent = label; p.append(b, ' ' + sent.t); return p; };
  if (sent) { const f = $('#wiz') || $('.ck2-form'); if (f) f.before(sentLine('sent-note', 'Shared with you:')); }
  function nextPanel(R, ck) {
    if ($('.next-strip', R)) return;
    const n = document.createElement('nav'); n.className = 'next-strip'; n.setAttribute('aria-label', 'Check something else');
    n.innerHTML = '<h3>What else are you paying too much for?</h3><div>' + ck.next.map(k => `<a href="/${k}/"><b>${NAMES[k][0]}</b><span>${NAMES[k][1]}</span></a>`).join('') + '</div>';
    $('.wrap', R).append(n);
  }
  let last = 0;
  document.addEventListener('pf:result', e => {
    const id = e.detail.id, pre = id === 'result' ? 'energy' : id.replace('-result', ''), ck = CK[pre], R = document.getElementById(id); if (!ck || !R) return;
    // results finish filling in just after they're shown
    setTimeout(() => { if (pre !== 'energy') sharePanel(R, ck, pre); else energyShare(R, ck); nextPanel(R, ck);
      const ld = $(pre === 'energy' ? '#res-lede' : `#${pre}-lede`); if (sent && ld && !$('.sent-line', R)) ld.after(sentLine('sent-line', 'The result you were sent:')); }, 60);
    if (Date.now() - last > 1500) { last = Date.now(); track('checker_result', { checker: ck.key, from_share: sent ? 'yes' : 'no' }); }
  });
  const form = $('.ck2-form, #wiz');
  if (form) form.addEventListener('input', () => track('checker_start', { checker: location.pathname.split('/')[1] }), { once: true });
})();
