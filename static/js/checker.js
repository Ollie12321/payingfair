/* Paying Fair energy checker: everything runs in the browser. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const gbp = v => '£' + Math.round(v).toLocaleString('en-GB');
  const kwh = v => Math.round(v / 100) * 100;
  const ONS = { E12000001: 'North East England', E12000002: 'North West England', E12000003: 'Yorkshire and the Humber', E12000004: 'East Midlands', E12000005: 'West Midlands', E12000006: 'East of England', E12000007: 'London', E12000008: 'South East England', E12000009: 'South West England', W92000004: 'Wales', S92000003: 'Scotland' };
  const SCOT = 'S92000003';
  const TYPE = ['Detached house', 'Semi-detached house', 'Mid-terrace house', 'End-terrace house', 'Bungalow', 'Flat'];
  const AGE = ['Built before 1930', 'Built 1930 to 1972', 'Built 1973 to 1999', 'Built 2000 or later'];
  const FLOOR = ['Up to 50 m²', '51 to 100 m²', '101 to 150 m²', '151 to 200 m²', 'Over 200 m²'];
  const EPC = ['EPC A or B', 'EPC C', 'EPC D', 'EPC E', 'EPC F or G', 'EPC not sure'];
  const STEPS = ['pc', 'type', 'age', 'floor', 'gas', 'epc', 'ctax', 'bill'];
  const CAP_UP = 2166 / 1723; // Ofgem typical bill, January 2027 against October 2026
  // NEED 2024 table A13/A14 medians (kWh) by number of adults, all homes
  const ADULTS = { 1: [1950, 8480], 2: [2810, 10540], 3: [3240, 11500], 4: [3690, 12660], 5: [4070, 14400] };
  const GB = { elec: 32.69, gas: 10.96 };
  const S = { step: 0, pc: null, dno: null, ons: null, type: null, age: null, floor: null, gas: null, epc: null, ctax: null };
  let POST = null, RATES = null, GRID = null, gridFor = null;
  const reduced = document.documentElement.classList.contains('reduced');

  const load = (u, bin) => fetch(u).then(r => { if (!r.ok) throw new Error(u); return bin ? r.arrayBuffer() : r.json(); });
  const ready = Promise.all([load('/static/data/postcodes.json'), load('/static/data/rates_2027q1.json')]).then(([p, r]) => { POST = p; RATES = r.rates; });
  async function ensureGrid(ons) {
    if (gridFor === ons && GRID) return GRID;
    const buf = await load(`/static/data/grid/${ons}.bin`, true);
    GRID = new Uint16Array(buf); gridFor = ons; return GRID;
  }
  // grid order: type(6) age(4) floor(5) epc(6) gas(2: 1,0) ctax(10) -> 7 values
  const idx = (t, a, f, e, g, c) => (((((t * 4 + a) * 5 + f) * 6 + e) * 2 + g) * 10 + c) * 7;
  function cell(t, a, f, e, gas, c) { const i = idx(t, a, f, e, gas === 1 ? 0 : 1, c); return Array.from(GRID.subarray(i, i + 7)); }
  // average over unknown answers (for the live preview)
  function blend() {
    const dims = [S.type ?? [0, 1, 2, 3, 4, 5], S.age ?? [0, 1, 2, 3], S.floor ?? [0, 1, 2, 3, 4], S.epc ?? [5], S.gas ?? [1], S.ctax ?? [9]].map(v => Array.isArray(v) ? v : [v]);
    const acc = [0, 0, 0, 0, 0, 0, 0]; let n = 0;
    for (const t of dims[0]) for (const a of dims[1]) for (const f of dims[2]) for (const e of dims[3]) for (const g of dims[4]) for (const c of dims[5]) {
      const v = cell(t, a, f, e, g, c); for (let k = 0; k < 7; k++) acc[k] += v[k]; n++;
    }
    return acc.map(x => x / n);
  }
  function priced(v, pay, gas) {
    const r = RATES[pay][S.dno];
    const e50 = v[5], g50 = gas === 1 ? v[6] : 0;
    const gbUnit = e50 * GB.elec + g50 * GB.gas, myUnit = e50 * r.elec_unit_p + g50 * r.gas_unit_p;
    const f = gbUnit > 0 ? myUnit / gbUnit : 1;
    const standing = (r.elec_sc_p + (gas === 1 ? r.gas_sc_p : 0)) * 365 / 100;
    return { q: v.slice(0, 5).map(x => x * f + standing), elec: e50, gas: g50, standing, r };
  }
  // percentile of x given quantiles at 10/25/50/75/90
  function pctOf(x, q) {
    const P = [10, 25, 50, 75, 90];
    if (x <= q[0]) { const s = (q[1] - q[0]) / 15 || 1; return Math.max(1, 10 - (q[0] - x) / s); }
    if (x >= q[4]) { const s = (q[4] - q[3]) / 15 || 1; return Math.min(99, 90 + (x - q[4]) / s); }
    for (let i = 0; i < 4; i++) if (x <= q[i + 1]) return P[i] + (x - q[i]) / (q[i + 1] - q[i] || 1) * (P[i + 1] - P[i]);
    return 50;
  }
  function atPct(p, q) {
    const P = [10, 25, 50, 75, 90];
    if (p <= 10) return Math.max(0, q[0] - (10 - p) * (q[1] - q[0]) / 15);
    if (p >= 90) return q[4] + (p - 90) * (q[4] - q[3]) / 15;
    for (let i = 0; i < 4; i++) if (p <= P[i + 1]) return q[i] + (p - P[i]) / (P[i + 1] - P[i]) * (q[i + 1] - q[i]);
  }

  // ---------- postcode ----------
  function outward(raw) {
    const s = (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.length >= 5 && /\d[A-Z]{2}$/.test(s)) return s.slice(0, -3);
    return s;
  }
  async function checkPc(show = true) {
    await ready;
    const inp = $('#w-pc'), msg = $('#pc-msg'), ok = $('#pc-ok');
    const o = outward(inp.value);
    msg.classList.remove('err'); ok.hidden = true; S.pc = null;
    if (!o) { if (show) { msg.textContent = 'Enter the first half of your postcode, like M1 or SW1A.'; msg.classList.add('err'); } return false; }
    if (/^BT/.test(o)) { msg.textContent = "Northern Ireland has a different energy market, so we can't cover it yet. Sorry!"; msg.classList.add('err'); return false; }
    if (/^(GY|JE|IM)/.test(o)) { msg.textContent = "The Channel Islands and Isle of Man aren't covered by the GB price cap."; msg.classList.add('err'); return false; }
    const hit = POST[o];
    if (!hit) { if (show) { msg.textContent = `We couldn't find ${o}. Check it and try again.`; msg.classList.add('err'); } return false; }
    S.pc = o; S.dno = hit[0]; S.ons = hit[1] === 'SCO' ? SCOT : hit[1];
    if (S.ons === SCOT) S.ctax = 9; // Scottish council tax bands aren't comparable with the English ones the model learned
    ok.hidden = false;
    msg.textContent = `${o}: ${hit[0]} price region. Got it.`;
    ensureGrid(S.ons).then(live);
    return true;
  }

  // ---------- wizard ----------
  const wiz = $('#wiz');
  function show(i, dir = 1) {
    const cur = $$('.st', wiz)[S.step], nxt = $$('.st', wiz)[i];
    S.step = i;
    $('#wiz-prog').style.width = (i / STEPS.length * 100) + '%';
    $('#wiz-count').textContent = `Step ${i + 1} of ${STEPS.length}`;
    $('#wiz-back').hidden = i === 0;
    if (cur === nxt) { nxt.classList.add('on'); return; }
    const G = window.gsap;
    if (G && !reduced) {
      G.to(cur, { x: -40 * dir, opacity: 0, duration: .22, ease: 'power2.in', onComplete: () => {
        cur.classList.remove('on'); G.set(cur, { clearProps: 'all' });
        nxt.classList.add('on');
        G.fromTo(nxt, { x: 40 * dir, opacity: 0 }, { x: 0, opacity: 1, duration: .38, ease: 'power3.out' });
        if ($$('.opt', nxt).length) G.fromTo($$('.opt', nxt), { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: .4, stagger: .03, ease: 'power2.out', delay: .05 });
        focusStep(nxt);
      } });
    } else { cur.classList.remove('on'); nxt.classList.add('on'); focusStep(nxt); }
    if (STEPS[i] === 'bill') $('.kwh-gas').style.display = S.gas === 0 ? 'none' : '';
  }
  function focusStep(st) {
    const f = st.querySelector('input:checked') || st.querySelector('input');
    if (f && STEPS[S.step] !== 'pc' && matchMedia('(hover:hover)').matches) f.focus({ preventScroll: true });
    if (STEPS[S.step] === 'pc') $('#w-pc').focus({ preventScroll: true });
    const top = wiz.getBoundingClientRect().top;
    if (top < 60 || top > innerHeight * .6) (window.__lenis ? window.__lenis.scrollTo(wiz, { offset: -90 }) : wiz.scrollIntoView({ behavior: 'smooth' }));
  }
  wiz.addEventListener('click', e => {
    const t = e.target; if (t.tagName !== 'INPUT' || t.type !== 'radio') return;
    S[t.name] = +t.value;
    if (t.name === 'when') { $('#when-msg').textContent = ''; return; }
    live();
    setTimeout(() => { if (STEPS[S.step] === t.name) show(skip(S.step + 1, 1)); }, 260);
  });
  $('[data-next]', wiz).addEventListener('click', async () => { if (await checkPc()) show(1); });
  $('#w-pc').addEventListener('keydown', async e => { if (e.key === 'Enter') { e.preventDefault(); if (await checkPc()) show(1); } });
  $('#w-pc').addEventListener('input', () => { clearTimeout(window.__pct); window.__pct = setTimeout(() => checkPc(false), 350); });
  $('#wiz-back').addEventListener('click', () => show(skip(Math.max(0, S.step - 1), -1), -1));
  function skip(i, dir) { return STEPS[i] === 'ctax' && S.ons === SCOT ? i + dir : i; }
  $$('.bill-tabs button').forEach(b => b.addEventListener('click', () => {
    $$('.bill-tabs button').forEach(x => x.classList.toggle('on', x === b));
    $$('.bill-mode').forEach(m => m.classList.toggle('on', m.dataset.mode === b.dataset.mode));
  }));
  wiz.addEventListener('submit', e => e.preventDefault());
  $('[data-go]', wiz).addEventListener('click', () => result(true));
  $('[data-skip]', wiz).addEventListener('click', () => result(false));
  $('#again').addEventListener('click', () => { $('#result').hidden = true; show(1, -1); });

  // ---------- live side panel ----------
  let shown = 0;
  function live() {
    const chips = [];
    if (S.pc) chips.push(`${S.pc} · ${S.dno}`);
    if (S.type != null) chips.push(TYPE[S.type]);
    if (S.age != null) chips.push(AGE[S.age]);
    if (S.floor != null) chips.push(FLOOR[S.floor]);
    if (S.gas != null) chips.push(S.gas ? 'Gas heating' : 'Electric heating');
    if (S.epc != null) chips.push(EPC[S.epc]);
    if (S.ctax != null && S.ons !== SCOT) chips.push(S.ctax === 9 ? 'Council tax: not sure' : `Council tax ${'ABCDEFGHI'[S.ctax]}`);
    $('#side-chips').innerHTML = chips.map(c => `<li>${c}</li>`).join('');
    if (!GRID || gridFor !== S.ons) return;
    const p = priced(blend(), $('#w-pay').value, S.gas ?? 1);
    const target = p.q[2];
    const el = $('#side-big'), G = window.gsap, o = { v: shown || target };
    if (G && !reduced) G.to(o, { v: target, duration: .8, ease: 'power2.out', onUpdate: () => el.textContent = gbp(o.v) + '/yr' });
    else el.textContent = gbp(target) + '/yr';
    shown = target;
    const n = chips.length;
    $('#side-sub').textContent = n < 4 ? `Rough guess so far. The middle half pay ${gbp(p.q[1])} to ${gbp(p.q[3])}. Keep going to narrow it down.`
      : `Typical yearly bill for homes like yours. The middle half pay ${gbp(p.q[1])} to ${gbp(p.q[3])}.`;
  }
  $('#w-pay').addEventListener('change', live);

  // ---------- result ----------
  async function result(withBill) {
    await ensureGrid(S.ons);
    const pay = $('#w-pay').value;
    const p = priced(cell(S.type, S.age, S.floor, S.epc ?? 5, S.gas, S.ctax ?? 9), pay, S.gas);
    let you = null, mode = null;
    if (withBill) {
      const kwhMode = $('.bill-tabs .on').dataset.mode === 'kwh';
      if (kwhMode) {
        const ke = +$('#w-ke').value || 0, kg = S.gas ? (+$('#w-kg').value || 0) : 0;
        if (ke > 0) { you = (ke * p.r.elec_unit_p + kg * p.r.gas_unit_p) / 100 + p.standing; mode = 'kwh'; S.ke = ke; S.kg = kg; }
      } else {
        const dd = +$('#w-dd').value || 0;
        if (dd > 0) {
          if (!S.when) { const m = $('#when-msg'); m.textContent = 'Tell us if that includes January\u2019s price rise, so the comparison is fair.'; m.classList.add('err'); $('#w-when').scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
          S.dd = dd; you = dd * 12 * (S.when === 1 ? CAP_UP : 1); mode = 'dd';
        }
      }
      if (!you) { const i = kwhMode ? $('#w-ke') : $('#w-dd'); i.focus(); i.closest('.money, label').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 300 }); return; }
    }
    render(p, you, mode, pay);
  }

  function render(p, you, mode, pay) {
    const q = p.q, med = q[2], R = $('#result');
    const region = ONS[S.ons];
    let verdict = 'none', pct = null, diff = null;
    if (you != null) { pct = pctOf(you, q); diff = you - med; verdict = pct >= 65 ? 'more' : pct <= 35 ? 'less' : 'fair'; }
    const pill = $('#res-pill'), title = $('#res-title'), lede = $('#res-lede');
    pill.className = 'verdict-pill ' + (verdict === 'none' ? '' : verdict);
    if (verdict === 'none') {
      pill.textContent = 'Your benchmark';
      title.textContent = `Homes like yours pay about ${gbp(med)} a year`;
      lede.textContent = `That's the typical bill for a ${TYPE[S.type].toLowerCase()} like yours in ${region}, at January 2027 prices. The middle half pay between ${gbp(q[1])} and ${gbp(q[3])}. Add your bill to see where you stand.`;
    } else {
      const before = mode === 'dd' && S.when === 1, fixed = mode === 'dd' && S.when === 3;
      const pays = before ? 'You\u2019re set to pay' : 'You pay';
      const what = mode === 'kwh' ? 'At January\u2019s prices, your usage costs' : 'You pay';
      pill.textContent = verdict === 'more' ? 'Paying more' : verdict === 'less' ? 'Paying less' : 'Paying fair';
      title.textContent = verdict === 'more' ? `${pays} ${gbp(Math.abs(diff))} more than homes like yours`
        : verdict === 'less' ? `${pays} ${gbp(Math.abs(diff))} less than homes like yours`
        : `${pays} about the same as homes like yours`;
      lede.textContent = (before ? `£${S.dd} a month hasn\u2019t caught up with January\u2019s 26% rise. Once it does, expect roughly ${gbp(you / 12)} a month, or ${gbp(you)} a year.` : `${what} about ${gbp(you)} a year${fixed ? ' on your fixed deal' : ''}.`) + ` Homes like yours in ${region} typically pay ${gbp(med)}. That's more than ${Math.round(pct)}% of them${verdict === 'more' ? '.' : verdict === 'less' ? '. Nice work.' : ', right in the normal range.'}`;
    }
    people(you, p);
    $('#r-med').textContent = gbp(med); $('#r-med-s').textContent = `a year for a home like yours in ${region}`;
    $('#r-iqr').textContent = `${gbp(q[1])} to ${gbp(q[3])}`;
    $('#r-elec').textContent = kwh(p.elec).toLocaleString('en-GB') + ' kWh'; $('#r-elec-s').textContent = S.ke ? `you: ${S.ke.toLocaleString('en-GB')} kWh` : 'electricity a year';
    $('#r-gas').textContent = S.gas ? kwh(p.gas).toLocaleString('en-GB') + ' kWh' : 'No gas'; $('#r-gas-s').textContent = S.gas ? (S.kg ? `you: ${S.kg.toLocaleString('en-GB')} kWh` : 'gas a year') : 'electric heating';
    const r = p.r, payName = { direct_debit: 'Direct Debit', prepayment: 'prepayment', standard_credit: 'pay on receipt' }[pay];
    $('#res-rates').innerHTML = `<h3>Your price cap rates, ${S.dno} (${payName})</h3><div class="rates-mini">
      <div><b>${r.elec_unit_p.toFixed(2)}p</b><span>electricity per kWh</span></div><div><b>${r.elec_sc_p.toFixed(2)}p</b><span>electricity per day</span></div>
      ${S.gas ? `<div><b>${r.gas_unit_p.toFixed(2)}p</b><span>gas per kWh</span></div><div><b>${r.gas_sc_p.toFixed(2)}p</b><span>gas per day</span></div>` : ''}</div>
      <p class="small muted" style="margin:12px 0 0">1 January to 31 March 2027, including VAT. If your tariff's rates are higher than these, you're paying more than the cap allows on a standard tariff, so it's worth checking.</p>`;
    receipt(p, you, verdict, mode, region);
    $('#todo').innerHTML = todos(verdict, mode, diff, pct, pay).map(t => `<li><b>${t[0]}</b><p>${t[1]}</p>${t[2] ? `<span class="save">${t[2]}</span>` : ''}</li>`).join('');
    R.hidden = false;
    street(q, you, verdict);
    $('#street-axis').innerHTML = `<span>${gbp(atPct(1, q))}</span><span>Typical ${gbp(med)}</span><span>${gbp(atPct(99, q))}</span>`;
    drawShare(verdict, you, med, diff, pct);
    document.dispatchEvent(new CustomEvent('pf:result', { detail: { id: 'result' } }));
    requestAnimationFrame(() => { if (window.__lenis) { window.__lenis.resize(); window.__lenis.scrollTo(R, { offset: -64, duration: 1 }); } else R.scrollIntoView({ behavior: 'smooth' }); });
    const G = window.gsap;
    if (G && !reduced) {
      G.fromTo('.res-head > *, .res-receipt', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: .8, stagger: .1, ease: 'power3.out', delay: .3 });
      G.fromTo('.res-box, .res-cols > *, .res-rates', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: .8, stagger: .07, ease: 'power3.out', delay: .9 });
    }
    if (verdict === 'less' && window.confetti && !reduced) setTimeout(() => confetti({ particleCount: 140, spread: 80, origin: { y: .35 }, colors: ['#b8f2c9', '#ffcf5a', '#18b06b', '#ffffff'] }), 1300);
  }

  // official usage by number of adults, shown next to the result (NEED has no table that also splits by home size, so it never changes the verdict)
  function people(you, p) {
    const box = $('#res-people'), n = +$('#w-adults').value;
    box.hidden = !n; if (!n) return;
    const [e, g] = ADULTS[n], who = n === 1 ? 'one adult' : n === 5 ? 'five or more adults' : `${['', '', 'two', 'three', 'four'][n]} adults`;
    const hi = n >= 3, lo = n === 1;
    box.innerHTML = `<h3>How many of you live there matters</h3><p>Across England and Wales, homes with ${who} typically use ${e.toLocaleString('en-GB')} kWh of electricity${S.gas ? ` and ${g.toLocaleString('en-GB')} kWh of gas` : ''} a year, against 2,540${S.gas ? ' and 10,010' : ''} for all homes. ${hi ? 'So being a bit above homes like yours can be normal for you.' : lo ? 'So living alone, you\u2019d expect to come in below homes like yours. If you don\u2019t, it\u2019s worth a closer look.' : 'So you\u2019re close to the usual household size.'}</p><p class="small muted">DESNZ, NEED 2026 (2024 readings). Bigger households also tend to live in bigger homes, so we show this as context and don\u2019t change your result with it.</p>`;
  }

  function todos(verdict, mode, diff, pct, pay) {
    const t = [];
    if (mode === 'dd' && S.when === 1) t.push(['Expect your Direct Debit to go up', `Your supplier must tell you before it changes. A current meter reading helps keep the new amount right.`, `Roughly ${gbp(S.dd * (CAP_UP - 1))} a month more, if your usage stays the same`]);
    if (verdict === 'more' && mode === 'dd') t.push(['Check your Direct Debit isn\u2019t set too high', 'Monthly payments are your supplier\u2019s estimate, not your real usage. Send a meter reading, then ask them to review your payment. If you\u2019re well in credit, you can ask for money back.', `Could free up around ${gbp(Math.abs(diff) / 12)} a month`]);
    if (verdict === 'more' && mode === 'kwh') t.push(['You use more than most homes like yours', 'The biggest wins are usually heating: turn your combi boiler\u2019s flow temperature down to about 60°C, use a timer, and draught-proof doors and windows.', `Matching a typical home like yours would cost about ${gbp(Math.abs(diff))} a year less`]);
    if (S.epc != null && S.epc >= 2 && S.epc <= 4) t.push(['See what help you can get with insulation', 'The Great British Insulation Scheme has closed to new applications, though some suppliers may still take them. GOV.UK lists the energy grants that are open now. <a href="https://www.gov.uk/government/collections/find-energy-grants-for-you-home-help-to-heat" target="_blank" rel="noopener">Check on GOV.UK</a>.', '']);
    if (mode === 'dd' && S.when === 3) t.push(['Note when your fixed deal ends', 'After that you usually move to your supplier\u2019s standard variable rate, which is now at January\u2019s higher prices. Start comparing a few weeks before.', '']);
    else t.push(['Compare tariffs before you\u2019re stuck', 'Prices rose 26% on 1 January. If you\u2019re on a standard variable tariff, compare fixed deals on an Ofgem-accredited comparison site, and check exit fees before you switch.', '']);
    if (pay === 'standard_credit') t.push(['Switch to Direct Debit', 'Paying on receipt of bill costs more than Direct Debit under the cap. Switching how you pay is usually free and quick.', '']);
    if (pay === 'prepayment') t.push(['Check the Warm Home Discount', 'If you get certain benefits you may get £150 off your bill each winter, often automatically. <a href="https://www.gov.uk/the-warm-home-discount-scheme" target="_blank" rel="noopener">Check on GOV.UK</a>.', '']);
    if (verdict === 'less') t.unshift(['Keep doing what you\u2019re doing', 'You\u2019re cheaper to run than most homes like yours. Keep sending meter readings so your Direct Debit stays accurate.', '']);
    if (verdict === 'none') t.unshift(['Add your bill to get a verdict', 'Find your monthly Direct Debit, or your yearly kWh in your supplier\u2019s app, and run the check again.', '']);
    return t.slice(0, 5);
  }

  // ---------- the street of 100 homes ----------
  function street(q, you, verdict) {
    const box = $('#street-viz'), W = box.clientWidth || 900, H = box.clientHeight || 300;
    const lo = atPct(1, q), hi = Math.max(atPct(99, q), you || 0);
    const cols = Math.max(14, Math.min(26, Math.floor(W / 38)));
    const binW = W / cols, stacks = new Array(cols).fill(0), houses = [];
    const bin = v => Math.max(0, Math.min(cols - 1, Math.floor((v - lo) / (hi - lo) * cols)));
    for (let i = 0; i < 100; i++) { const v = atPct(i + .5, q), b = bin(v); houses.push({ b, h: stacks[b]++, v }); }
    const maxStack = Math.max(...stacks, 1), hw = Math.min(binW * .78, 34), hh = Math.min((H - 70) / maxStack, hw * .95);
    const youBin = you != null ? bin(you) : bin(q[2]);
    const col = verdict === 'more' ? '#ff6a4d' : verdict === 'less' ? '#34d399' : '#ffcf5a';
    const house = (x, y, w, h, fill, op, cls) => `<g class="${cls}" opacity="${op}" transform="translate(${x},${y})"><path d="M0 ${h * .42} L${w / 2} 0 L${w} ${h * .42} V${h} H0Z" fill="${fill}"/><rect x="${w * .38}" y="${h * .62}" width="${w * .24}" height="${h * .38}" fill="#0b2e22" opacity=".35"/></g>`;
    let s = '';
    houses.forEach((o, i) => {
      const x = o.b * binW + (binW - hw) / 2, y = H - (o.h + 1) * hh;
      const near = o.b === youBin;
      s += house(x, y, hw, hh * .9, near ? '#dcf9e4' : '#b8f2c9', near ? 1 : .55, 'sh');
    });
    const yx = youBin * binW + binW / 2, yTop = H - (stacks[youBin] + 1) * hh - 8;
    const lab = you != null ? `You ${gbp(you)}` : `Typical ${gbp(q[2])}`;
    const lw = lab.length * 8.6 + 26;
    s += `<g class="you" transform="translate(${yx},${yTop})">${house(-hw * .7, -hh * 1.4, hw * 1.4, hh * 1.4, col, 1, '')}
      <g transform="translate(0,${-hh * 1.4 - 18})"><rect x="${-lw / 2}" y="-30" width="${lw}" height="32" rx="10" fill="#fff"/><path d="M-7 1 L0 9 L7 1Z" fill="#fff"/><text x="0" y="-9" text-anchor="middle" font-family="Atkinson Hyperlegible,sans-serif" font-weight="700" font-size="15" fill="#0a231a">${lab}</text></g></g>`;
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${s}</svg>`;
    const G = window.gsap;
    if (G && !reduced) {
      G.from($$('.sh', box), { y: 40, opacity: 0, duration: .5, stagger: { each: .012, from: 'start' }, ease: 'back.out(2)', delay: .5 });
      G.from($('.you', box), { y: -260, duration: 1.1, ease: 'bounce.out', delay: 1.9 });
    }
  }

  // ---------- receipt + stamp ----------
  function receipt(p, you, verdict, mode, region) {
    const r = p.r, e = kwh(p.elec), g = S.gas ? kwh(p.gas) : 0;
    const ec = e * r.elec_unit_p / 100, gc = g * r.gas_unit_p / 100, sc = p.standing;
    const short = { 0: 'Detached', 1: 'Semi', 2: 'Mid terrace', 3: 'End terrace', 4: 'Bungalow', 5: 'Flat' }[S.type] || 'Home';
    const scale = Math.max(0, p.q[2] - sc) / Math.max(1, ec + gc); // unit costs scaled so lines add to the model's median
    const L = (a, b, cls = '') => `<div class="rc-line ${cls}"><span>${a}</span><span>${b}</span></div>`;
    $('#res-receipt').innerHTML = `<div class="rc-head"><b>Homes like yours</b>Energy, per year</div>
      <p class="rc-meta">${short} · ${region} · Jan 2027</p><hr class="rc-hr">
      ${L('Electricity used', gbp(ec * scale))}
      ${S.gas ? L('Gas used', gbp(gc * scale)) : L('Gas', 'none', 'dim')}
      ${L(`Standing charges <small>365 days</small>`, gbp(sc))}<hr class="rc-hr">
      <div class="rc-total"><span>TYPICAL</span><span>${gbp(p.q[2])}</span></div>
      ${L('Middle half', `${gbp(p.q[1])} to ${gbp(p.q[3])}`, 'dim')}
      <div class="rc-you ${verdict}"><span>${mode === 'dd' && S.when === 1 ? 'YOU, FROM JAN' : 'YOU'}</span><b>${you != null ? gbp(you) : '£????'}</b></div>
      <div class="rc-bar"></div><div class="rc-foot">PAYINGFAIR.CO.UK</div>`;
    const st = $('#res-stamp');
    if (verdict === 'none') { st.classList.remove('on'); st.innerHTML = ''; return; }
    const col = verdict === 'more' ? '#d9381e' : verdict === 'less' ? '#17854a' : '#1f4fa3';
    const big = verdict === 'more' ? 'PAYING MORE' : verdict === 'less' ? 'PAYING LESS' : 'PAYING FAIR';
    const small = verdict === 'fair' ? 'BANG ON AVERAGE' : `${gbp(Math.abs(you - p.q[2]))} A YEAR`;
    st.innerHTML = `<svg viewBox="0 0 260 120"><rect x="5" y="5" width="250" height="110" rx="14" fill="none" stroke="${col}" stroke-width="6"/><rect x="15" y="15" width="230" height="90" rx="8" fill="none" stroke="${col}" stroke-width="2"/>
      <text x="130" y="66" text-anchor="middle" font-family="'Young Serif',serif" font-size="${big.length > 10 ? 27 : big.length > 9 ? 28 : 32}" fill="${col}" letter-spacing=".5"${big.length > 9 ? ' textLength="214" lengthAdjust="spacingAndGlyphs"' : ''}>${big}</text>
      <text x="130" y="92" text-anchor="middle" font-family="'IBM Plex Mono',monospace" font-weight="600" font-size="17" fill="${col}" letter-spacing="1.5">${small}</text></svg>`;
    const G = window.gsap;
    st.classList.remove('on');
    if (G && !reduced) {
      G.set(st, { opacity: 0, scale: 2.6, rotate: -26 });
      G.to(st, { opacity: .92, scale: 1, rotate: -14, duration: .32, ease: 'power4.in', delay: 1.5, onComplete: () => {
        st.classList.add('on');
        G.fromTo('.res-receipt', { y: 0 }, { y: 6, duration: .07, yoyo: true, repeat: 1, ease: 'power1.out' });
        if (navigator.vibrate) try { navigator.vibrate(18); } catch (e) {}
      } });
      G.from('#res-receipt > *', { opacity: 0, x: -6, duration: .2, stagger: .07, ease: 'none', delay: .5 });
    } else st.classList.add('on');
  }

  // ---------- share card ----------
  async function drawShare(verdict, you, med, diff, pct) {
    const c = $('#share-canvas'), x = c.getContext('2d'), W = 1080, H = 1350;
    try { await document.fonts.ready; } catch (e) {}
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#145a41'); g.addColorStop(1, '#0a2a1f');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(184,242,201,.08)'; x.beginPath(); x.arc(940, 120, 340, 0, Math.PI * 2); x.fill();
    // logo
    x.fillStyle = '#b8f2c9'; roundRect(x, 80, 80, 76, 76, 20); x.fill();
    x.strokeStyle = '#0f3d2e'; x.lineWidth = 9; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath(); x.moveTo(98, 120); x.lineTo(112, 134); x.lineTo(139, 104); x.stroke();
    x.fillStyle = '#fff'; x.font = '400 52px "Young Serif", serif'; x.fillText('Paying', 178, 136);
    const pw = x.measureText('Paying').width; x.fillStyle = '#b8f2c9'; x.fillText('Fair', 178 + pw, 136);
    // headline
    const col = verdict === 'more' ? '#ff6a4d' : verdict === 'less' ? '#34d399' : '#ffcf5a';
    const tag = verdict === 'more' ? 'PAYING MORE' : verdict === 'less' ? 'PAYING LESS' : verdict === 'fair' ? 'PAYING FAIR' : 'MY BENCHMARK';
    x.font = '800 34px "Atkinson Hyperlegible", sans-serif'; const tw = x.measureText(tag).width + 60;
    x.fillStyle = col; roundRect(x, 80, 260, tw, 66, 33); x.fill();
    x.fillStyle = verdict === 'fair' || verdict === 'none' ? '#0a231a' : '#fff'; x.fillText(tag, 110, 305);
    const head = verdict === 'more' ? `I pay ${gbp(Math.abs(diff))} more than homes like mine`
      : verdict === 'less' ? `I pay ${gbp(Math.abs(diff))} less than homes like mine`
      : verdict === 'fair' ? `My energy bill is bang on for a home like mine`
      : `Homes like mine pay ${gbp(med)} a year`;
    x.fillStyle = '#fff'; x.font = '400 96px "Young Serif", serif';
    wrap(x, head, 80, 450, 920, 110);
    // street
    const n = 13, bw = 920 / n;
    for (let i = 0; i < n; i++) {
      const h = 90 + Math.sin(i * 1.7) * 24 + (i % 3) * 12, isYou = i === (verdict === 'more' ? 11 : verdict === 'less' ? 1 : 6);
      const bx = 80 + i * bw + 6, by = 1050 - h, w = bw - 12;
      x.fillStyle = isYou ? col : 'rgba(184,242,201,.55)';
      x.beginPath(); x.moveTo(bx, by + h * .4); x.lineTo(bx + w / 2, by); x.lineTo(bx + w, by + h * .4); x.lineTo(bx + w, 1050); x.lineTo(bx, 1050); x.closePath(); x.fill();
      if (isYou) { x.fillStyle = '#fff'; x.font = '800 30px "Atkinson Hyperlegible", sans-serif'; x.textAlign = 'center'; x.fillText('ME', bx + w / 2, by - 18); x.textAlign = 'left'; }
    }
    x.fillStyle = 'rgba(184,242,201,.25)'; x.fillRect(80, 1050, 920, 4);
    x.fillStyle = '#cfe9dc'; x.font = '600 38px "Atkinson Hyperlegible", sans-serif';
    x.fillText(pct != null ? `More than ${Math.round(pct)}% of similar homes` : 'Real meter readings, 3.4 million homes', 80, 1130);
    x.fillStyle = '#fff'; x.font = '400 44px "Young Serif", serif'; x.fillText('Check yours free: payingfair.co.uk', 80, 1240);
    c.toBlob(b => { cardBlob = b; const im = $('#share-img'); if (im.src) URL.revokeObjectURL(im.src); im.src = URL.createObjectURL(b); }, 'image/png');
  }
  function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  function wrap(x, text, a, b, maxW, lh) { const words = text.split(' '); let line = ''; for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { x.fillText(line, a, b); line = w; b += lh; } else line = t; } x.fillText(line, a, b); }
  let cardBlob = null; const blob = () => Promise.resolve(cardBlob);
  $('#dl-btn').addEventListener('click', async () => { window.PFtrack && PFtrack('result_share', { checker: 'energy', method: 'download' }); const b = await blob(), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'paying-fair-result.png'; a.click(); });
  $('#share-btn').addEventListener('click', async () => {
    const b = await blob(), f = new File([b], 'paying-fair-result.png', { type: 'image/png' });
    const data = { title: 'Paying Fair', text: 'Are you paying more than homes like yours? Check free:', url: 'https://payingfair.co.uk/energy/?utm_source=share&utm_medium=result' };
    window.PFtrack && PFtrack('result_share', { checker: 'energy' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ ...data, files: [f] }); } catch (e) {} }
    else if (navigator.share) { try { await navigator.share(data); } catch (e) { if (e && e.name !== 'AbortError') $('#dl-btn').click(); } }
    else $('#dl-btn').click();
  });

  // ---------- prefill from URL ----------
  const qs = new URLSearchParams(location.search);
  if (qs.get('t') != null && /^[0-5]$/.test(qs.get('t'))) { S.type = +qs.get('t'); const r = $(`input[name=type][value="${S.type}"]`); if (r) r.checked = true; }
  if (window.PFpc) {
    $('#w-pc').value = window.PFpc;
    checkPc().then(ok => { if (ok) setTimeout(() => show(S.type != null ? 2 : 1), 500); });
  } else ready.then(() => $('#w-pc').focus({ preventScroll: true }));
  show(0);
})();
