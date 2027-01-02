/* Paying Fair MOT and council tax checkers: everything runs in the browser. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const pct = v => Math.round(v * 100) + '%';
  const gbp = v => '£' + Math.round(v).toLocaleString('en-GB');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const load = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
  const qs = new URLSearchParams(location.search);
  const show = el => { el.hidden = false; document.dispatchEvent(new CustomEvent('pf:result', { detail: { id: el.id } })); el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
  const bar = (label, v, max, note, on) =>
    `<div class="ck2-bar${on ? ' on' : ''}"><span>${esc(label)}</span><i style="--w:${(max ? v / max * 100 : 0).toFixed(1)}%"></i><b>${pct(v)}</b>${note ? `<em>${note}</em>` : ''}</div>`;

  // ------------------------------------------------------------ MOT
  const TIPS = {
    'Lights and electrics': 'Check every bulb with the lights on, including the number plate light, and ask someone to watch the brake lights.',
    'Tyres': 'Tread at least 1.6mm across the middle three quarters (the outer band of a 20p should disappear), no cuts or bulges.',
    'Wipers, windscreen and mirrors': 'Wiper blades not split or smearing, screenwash topped up, no chip over 10mm in your line of sight.',
    'Brakes': 'Warning light on, pulling to one side or a soft pedal? Get the brakes looked at before the test.',
    'Suspension': 'Knocks over bumps can mean worn suspension parts; worth a garage check first.',
    'Exhaust and emissions': 'Engine warning light on is a fail on most newer cars; smoke or a loud exhaust are warning signs.',
    'Body and structure': 'Look for sharp edges, loose panels and rust on the sills and floor.',
    'Steering': 'Knocks when turning or play in the wheel mean worn parts; top up power steering fluid.',
    'Seat belts and airbags': 'Tug every belt to check it locks and isn\'t frayed; airbag light should go out.',
    'Number plates and VIN': 'Plates clean, readable, legal font and spacing.',
    'Wheels': 'No missing wheel nuts, no cracked wheels.'
  };
  const motForm = $('#mot-form');
  if (motForm) {
    let IDX = null, MAKE = null;
    const selMake = $('#mot-make'), selModel = $('#mot-model'), selFuel = $('#mot-fuel');
    const ready = load('/static/data/mot/index.json').then(d => { IDX = d; });
    async function pickMake(key, wantModel) {
      await ready;
      const m = IDX.makes.find(x => x.key === key);
      selModel.innerHTML = '<option value="">Choose model</option>'; selFuel.innerHTML = '<option value="">Choose model first</option>';
      selModel.disabled = !m; selFuel.disabled = true;
      if (!m) return;
      MAKE = await load(`/static/data/mot/${m.slug}.json`);
      selModel.innerHTML = '<option value="">Choose model</option>' + m.models.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('');
      if (wantModel) { selModel.value = wantModel; pickModel(); }
    }
    function pickModel() {
      const e = MAKE && MAKE.models[selModel.value];
      selFuel.disabled = !e;
      selFuel.innerHTML = e ? e.fuels.map(f => `<option>${f}</option>`).join('') : '<option value="">Choose model first</option>';
    }
    selMake.addEventListener('change', () => pickMake(selMake.value));
    selModel.addEventListener('change', pickModel);
    if (qs.get('make')) { selMake.value = qs.get('make'); pickMake(qs.get('make'), qs.get('model')); }

    function chance(g, age, miles) {
      const ages = g.ages, M = IDX.miles;
      const a = Math.min(Math.max(age, ages[0]), ages[ages.length - 1]);
      let i = ages.findIndex(x => x >= a); if (i < 0) i = ages.length - 1;
      const i0 = Math.max(0, ages[i] > a ? i - 1 : i), i1 = i;
      const ta = ages[i1] === ages[i0] ? 0 : (a - ages[i0]) / (ages[i1] - ages[i0]);
      const mi = Math.min(Math.max(miles, 0), M[M.length - 1]);
      const j0 = Math.min(Math.floor(mi / 10000), M.length - 2), tm = (mi - M[j0]) / 10000;
      const at = row => g.p[row][j0] * (1 - tm) + g.p[row][j0 + 1] * tm;
      return at(i0) * (1 - ta) + at(i1) * ta;
    }
    motForm.addEventListener('submit', ev => {
      ev.preventDefault();
      const e = MAKE && MAKE.models[selModel.value];
      $('#mot-msg').textContent = e ? '' : 'Choose a make and model.'; $('#mot-msg').classList.toggle('err', !e);
      if (!e) { (selMake.value ? selModel : selMake).focus(); return; }
      const fuel = selFuel.value || e.fuels[0], g = e.grid[fuel];
      const year = +$('#mot-year').value, now = new Date();
      const age = Math.max(3, now.getFullYear() - year + (now.getMonth() >= 6 ? 0.5 : 0));
      const lo = g.ages[0], hi = g.ages[g.ages.length - 1], ageC = Math.min(Math.max(age, lo), hi), gap = Math.abs(age - ageC) >= 1;
      const realY = Math.min(Math.floor(age), 25), ageY = gap ? Math.floor(ageC) : realY;
      const typ = e.miles[fuel] && (e.miles[fuel][Math.min(Math.max(ageY, g.ages[0]), g.ages[g.ages.length - 1])]);
      const milesIn = $('#mot-miles').value;
      const miles = milesIn === '' ? (typ || 8000 * age) : +milesIn;
      const p = chance(g, ageC, miles);
      const natP = IDX.national.by_age[ageY] ?? IDX.national.pass_rate;
      const name = `${MAKE.make} ${e.name}`;
      const diff = p - natP;
      $('#mot-pill').textContent = diff > 0.03 ? 'Better than most' : diff < -0.03 ? 'More likely to fail' : 'About average';
      $('#mot-pill').className = 'verdict-pill ' + (diff > 0.03 ? 'good' : diff < -0.03 ? 'bad' : 'mid');
      $('#mot-title').textContent = `${pct(p)} of cars like yours pass first time`;
      $('#mot-lede').textContent = (gap ? `We don't have enough ${realY}-year-old ${name}s to judge yours on its own, so this is for one aged ${ageY}, the closest we have. ` : '') + `${[8, 11, 18].includes(ageY) ? 'An' : 'A'} ${ageY}-year-old ${fuel.toLowerCase()} ${name} with ${Math.round(miles).toLocaleString('en-GB')} miles${milesIn === '' ? ' (typical for its age)' : ''}. ` +
        (diff > 0.03 ? `That's better than the ${pct(natP)} for all cars this age.` : diff < -0.03 ? `That's below the ${pct(natP)} for all cars this age, so the checks below are worth ten minutes.` : `That's in line with the ${pct(natP)} for all cars this age.`);
      $('#mot-p').textContent = pct(p);
      $('#mot-nat').textContent = pct(natP);
      $('#mot-avg').textContent = pct(e.pass_rate); $('#mot-avg-s').textContent = `${e.tests.toLocaleString('en-GB')} MOTs in 2024`;
      $('#mot-typ').textContent = typ ? typ.toLocaleString('en-GB') : 'n/a';
      const band = ageY <= 5 ? '3 to 5 years' : ageY <= 8 ? '6 to 8 years' : ageY <= 12 ? '9 to 12 years' : '13 years and over';
      const s = e.sections[band] || Object.values(e.sections)[0];
      const natS = IDX.national.sections[band] || {};
      const top = s ? Object.entries(s.areas).sort((x, y) => y[1] - x[1]).slice(0, 6) : [];
      const max = top.length ? top[0][1] : 1;
      $('#mot-areas-s').textContent = s ? `Share of ${name} MOTs at ${band} old that failed on each area, with all cars this age for comparison.` : '';
      $('#mot-areas').innerHTML = top.map(([k, v]) => bar(k, v, max, `${pct(natS[k] || 0)} all cars`)).join('');
      $('#mot-todo').innerHTML = top.slice(0, 4).map(([k]) => `<li><b>${esc(k)}.</b> ${esc(TIPS[k] || '')}</li>`).join('') +
        '<li><b>Book early.</b> You can have an MOT up to a month (minus a day) before the due date and keep the same renewal date.</li>';
      show($('#mot-result'));
    });
  }

  // ------------------------------------------------------------ council tax
  const ctForm = $('#ct-form');
  if (ctForm) {
    const C = JSON.parse($('#ct-councils').textContent);
    const inp = $('#ct-council');
    if (qs.get('council')) inp.value = qs.get('council');
    ctForm.addEventListener('submit', async ev => {
      ev.preventDefault();
      const code = C[inp.value.trim()] || C[Object.keys(C).find(k => k.toLowerCase() === inp.value.trim().toLowerCase())];
      const msg = $('#ct-msg');
      if (!code) { msg.textContent = 'Pick your council from the list.'; msg.classList.add('err'); inp.focus(); return; }
      msg.textContent = ''; msg.classList.remove('err');
      const d = await load(`/static/data/ctax/${code}.json`);
      const type = $('#ct-type').value, beds = $('#ct-beds').value, per = $('#ct-period').value, mine = $('#ct-band').value;
      let cell = d.cells[`${type}_${beds}`], fallback = false;
      if (!cell) { cell = d.cells[`${type}_all`]; fallback = true; }
      if (!cell) { msg.textContent = 'Not enough homes of that type in this council to compare. Try another type.'; msg.classList.add('err'); return; }
      let w = cell.map(x => x + 0.5);
      if (per && d.periods[per]) {   // combine with build period (naive Bayes on the council's own mix)
        const pv = d.periods[per], all = d.all;
        w = w.map((x, i) => x * ((pv[i] + 0.5) / (pv.reduce((a, b) => a + b, 0) + 4)) / ((all[i] + 0.5) / (all.reduce((a, b) => a + b, 0) + 4)));
      }
      const tot = w.reduce((a, b) => a + b, 0), dist = w.map(x => x / tot);
      const bands = d.bands, cost = d.cost;
      const top = dist.indexOf(Math.max(...dist));
      const expCost = cost ? dist.reduce((a, p, i) => a + p * (cost[i] || 0), 0) : null;
      const typeName = $('#ct-type').selectedOptions[0].textContent.toLowerCase();
      const what = `${beds === '6' ? '6+' : beds}-bed ${typeName}s${per ? ', built ' + $('#ct-period').selectedOptions[0].textContent.toLowerCase() : ''}`;
      const max = Math.max(...dist);
      $('#ct-dist-h').textContent = `Bands of ${what} in ${d.name}`;
      $('#ct-dist').innerHTML = dist.map((p, i) => bar(`Band ${bands[i]}`, p, max, cost && cost[i] ? gbp(cost[i]) + ' a year' : '', bands[i] === mine)).join('');
      $('#ct-dist-s').textContent = (fallback ? `Not enough ${beds}-bed homes of this type to show on their own, so this is all ${typeName}s in ${d.name}. ` : '') +
        `Based on ${cell.reduce((a, b) => a + b, 0).toLocaleString('en-GB')} homes.`;
      const pill = $('#ct-pill'), todo = [];
      if (mine && bands.includes(mine)) {
        const k = bands.indexOf(mine);
        const lower = dist.slice(0, k).reduce((a, b) => a + b, 0), higher = dist.slice(k + 1).reduce((a, b) => a + b, 0);
        const save = cost && k > 0 ? cost[k] - cost[k - 1] : null;
        if (lower >= 0.5) {
          pill.textContent = 'Worth checking'; pill.className = 'verdict-pill bad';
          $('#ct-title').textContent = `${pct(lower)} of homes like yours are in a lower band`;
          $('#ct-lede').textContent = `Most ${what} in ${d.name} are in band ${bands[top]}, below your band ${mine}.` + (save ? ` One band lower would be ${gbp(save)} a year less.` : '');
          todo.push('<li><b>Compare with your street.</b> Look up your neighbours\' bands on GOV.UK\'s <a href="https://www.gov.uk/council-tax-bands" target="_blank" rel="noopener">check your council tax band</a> page. Homes that are the same as yours tell you far more than council-wide figures.</li>');
          todo.push('<li><b>Ask for a review if they are.</b> If similar neighbours are in a lower band, you can ask the Valuation Office Agency (it covers England and Wales) to review your band. It\'s free; you don\'t need a paid "reclaim" company.</li>');
          todo.push('<li><b>Be careful.</b> A review looks at your home afresh, and a band can go up as well as down. Extensions since 1991 (2003 in Wales) don\'t count until the home is sold, but they can then.</li>');
        } else if (higher >= 0.5) {
          pill.textContent = 'Lower than most'; pill.className = 'verdict-pill good';
          $('#ct-title').textContent = `${pct(higher)} of homes like yours are in a higher band`;
          $('#ct-lede').textContent = `Your band ${mine} is lower than most ${what} in ${d.name}, where band ${bands[top]} is the most common.`;
          todo.push('<li><b>No action needed.</b> Your band looks good value for a home like yours.</li>');
          todo.push('<li><b>Don\'t ask for a review</b> unless something is clearly wrong, because a review can move a band up.</li>');
        } else {
          pill.textContent = 'In line'; pill.className = 'verdict-pill mid';
          $('#ct-title').textContent = `Band ${mine} is normal for a home like yours`;
          $('#ct-lede').textContent = `${pct(dist[k])} of ${what} in ${d.name} are in band ${mine}; ${pct(lower)} are lower and ${pct(higher)} higher.`;
          todo.push('<li><b>Looks right.</b> If your street has identical homes in a lower band, that\'s still worth a look on GOV.UK.</li>');
        }
      } else {
        pill.textContent = 'Homes like yours'; pill.className = 'verdict-pill mid';
        $('#ct-title').textContent = `Most homes like yours are band ${bands[top]}`;
        $('#ct-lede').textContent = `${pct(dist[top])} of ${what} in ${d.name} are in band ${bands[top]}.` + (expCost ? ` On average they pay about ${gbp(expCost)} a year (two adults).` : '');
        todo.push('<li><b>Find your band</b> on your council tax bill or on GOV.UK\'s <a href="https://www.gov.uk/council-tax-bands" target="_blank" rel="noopener">check your council tax band</a> page, then run the check again with it.</li>');
      }
      todo.push('<li><b>Live alone?</b> You can get 25% off for being the only adult. Students, carers and some others get discounts or exemptions too: ask your council.</li>');
      $('#ct-todo').innerHTML = todo.join('');
      show($('#ct-result'));
    });
  }
  // ------------------------------------------------------------ rent
  const rentForm = $('#rent-form');
  if (rentForm) {
    const A = JSON.parse($('#rent-areas').textContent), UK = A.__uk;
    const inp = $('#rent-area');
    if (qs.get('area')) inp.value = qs.get('area');
    const chart = (h, key) => {
      const ys = h[key].map((v, i) => [i, v]).filter(x => x[1]);
      if (ys.length < 2) return '<p class="muted">Not enough history to chart.</p>';
      const W = 560, H = 220, P = 36, min = Math.min(...ys.map(x => x[1])) * 0.95, max = Math.max(...ys.map(x => x[1])) * 1.03;
      const X = i => P + i / (h.months.length - 1) * (W - P - 10), Y = v => H - 24 - (v - min) / (max - min) * (H - 40);
      const pts = ys.map(([i, v]) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
      const ticks = [0, Math.floor((h.months.length - 1) / 2), h.months.length - 1].map(i =>
        `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${h.months[i].slice(0, 4)}</text>`).join('');
      const last = ys[ys.length - 1], first = ys[0];
      return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Average rent from ${gbp(first[1])} to ${gbp(last[1])} a month">
        <line x1="${P}" x2="${W - 10}" y1="${H - 24}" y2="${H - 24}" class="ax"/>
        <polyline points="${pts}" class="ln"/>
        <circle cx="${X(last[0])}" cy="${Y(last[1])}" r="5" class="dot"/>
        <text x="${X(first[0])}" y="${Y(first[1]) - 10}" class="lb">${gbp(first[1])}</text>
        <text x="${X(last[0])}" y="${Y(last[1]) - 12}" text-anchor="end" class="lb">${gbp(last[1])}</text>${ticks}</svg>`;
    };
    rentForm.addEventListener('submit', async ev => {
      ev.preventDefault();
      const msg = $('#rent-msg');
      const a = A[inp.value.trim()] || A[Object.keys(A).find(k => k.toLowerCase() === inp.value.trim().toLowerCase())];
      if (!a || !a.code) { msg.textContent = 'Pick your area from the list.'; msg.classList.add('err'); inp.focus(); return; }
      msg.textContent = ''; msg.classList.remove('err');
      const beds = $('#rent-beds').value, type = $('#rent-type').value, mine = +$('#rent-mine').value || 0, next = +$('#rent-new').value || 0;
      if (beds === 'studio' && !a.price.studio) { msg.textContent = `ONS has too few studio rents in ${a.name} to compare. Try 1 bedroom.`; msg.classList.add('err'); return; }
      if (next && !mine) { msg.textContent = 'Add what you pay now as well, so we can work out the rise.'; msg.classList.add('err'); $('#rent-mine').focus(); return; }
      let avg = a.price[beds] || a.price.all, note = a.price[beds] ? '' : ' (not enough data for this size, so all homes)';
      if (beds !== 'studio' && type && a.price[type] && a.price.all) avg = avg * a.price[type] / a.price.all;
      const chg = a.change[beds] ?? a.change.all;
      const bedName = beds === 'studio' ? 'studio' : beds === '4' ? '4+ bed' : `${beds}-bed`, typeName = ' ' + (beds === 'studio' ? 'flats' : { flat: 'flats', terraced: 'terraced houses', semi: 'semi-detached houses', detached: 'detached houses' }[type] || 'homes');
      const what = `${bedName}${typeName} in ${a.name}`;
      $('#rent-avg').textContent = gbp(avg);
      $('#rent-chg').textContent = chg == null ? 'n/a' : (chg >= 0 ? '+' : '') + chg.toFixed(1) + '%';
      $('#rent-chg-s').textContent = chg == null ? '' : `about ${gbp(Math.abs(avg - avg / (1 + chg / 100)))} a month ${chg >= 0 ? 'more' : 'less'} than a year ago`;
      $('#rent-all').textContent = gbp(a.price.all);
      $('#rent-uk').textContent = beds === 'studio' ? 'n/a' : gbp(UK.price[beds] || UK.price.all);
      const n = a.n && a.n[beds];
      $('#rent-n').textContent = n ? `ONS's figure for this size here rests on about ${n.toLocaleString('en-GB')} real rents.${n < 100 ? ' That\'s a small sample, so treat it as rough.' : ''}` : '';
      const eng = a.code[0] === 'E';
      const pill = $('#rent-pill'), todo = [];
      if (mine > 0) {
        const d = mine / avg - 1;
        if (d > 0.15) {
          pill.textContent = 'Above average'; pill.className = 'verdict-pill bad';
          $('#rent-title').textContent = `You pay ${Math.round(d * 100)}% more than the average for homes like yours`;
          $('#rent-lede').textContent = `The average for ${what} is ${gbp(avg)} a month${note}; you pay ${gbp(mine)}, ${gbp(mine - avg)} more. New lets cost more than the average, so a recent move explains some of the gap.`;
          todo.push('<li><b>Check what\'s advertised now.</b> Look at similar homes to let near you. If they\'re cheaper, that\'s your best evidence if you ask for less.</li>');
          todo.push('<li><b>Ask for a lower rent, or a smaller rise.</b> Landlords often prefer a reliable tenant to an empty month. Go in with two or three local examples.</li>');
        } else if (d < -0.15) {
          pill.textContent = 'Below average'; pill.className = 'verdict-pill good';
          $('#rent-title').textContent = `You pay ${Math.round(-d * 100)}% less than the average for homes like yours`;
          $('#rent-lede').textContent = `The average for ${what} is ${gbp(avg)} a month${note}; you pay ${gbp(mine)}.`;
          todo.push('<li><b>A good deal.</b> Long tenancies often sit below the market, so a rise may come. Budget for one.</li>');
        } else {
          pill.textContent = 'About average'; pill.className = 'verdict-pill mid';
          $('#rent-title').textContent = 'Your rent is about average for homes like yours';
          $('#rent-lede').textContent = `The average for ${what} is ${gbp(avg)} a month${note}; you pay ${gbp(mine)}.`;
          if (!next) todo.push('<li><b>In line with the area.</b> Check current listings before you agree to any rise.</li>');
        }
      } else {
        pill.textContent = 'Homes like yours'; pill.className = 'verdict-pill mid';
        $('#rent-title').textContent = `${what[0].toUpperCase() + what.slice(1)} average ${gbp(avg)} a month`;
        $('#rent-lede').textContent = 'Add your rent to see how you compare.' + note;
      }
      if (next && mine) {
        const rise = next / mine - 1, loc = chg == null ? null : chg / 100, r1 = (rise * 100).toFixed(1).replace(/\.0$/, '');
        if (rise <= 0) { pill.textContent = 'No rise'; pill.className = 'verdict-pill good'; $('#rent-title').textContent = 'Your rent isn\'t going up'; }
        else {
          const steep = loc != null && rise > loc + 0.02;
          pill.textContent = loc == null ? 'Rent rise' : steep ? 'Steeper than local rents' : 'In line with local rents'; pill.className = 'verdict-pill ' + (steep ? 'bad' : 'mid');
          $('#rent-title').textContent = `You're being asked for ${r1}% more` + (loc == null ? '' : `. Local rents ${chg >= 0 ? 'rose' : 'fell'} ${Math.abs(chg).toFixed(1)}%`);
          $('#rent-lede').textContent = `${gbp(mine)} to ${gbp(next)} is ${gbp(next - mine)} more a month, or ${gbp((next - mine) * 12)} a year. ` + (loc == null ? '' : `Moving with the area would make it about ${gbp(mine * (1 + loc))}. `) + `The average for ${what} is ${gbp(avg)} a month${note}, so the new rent would be ${Math.abs(next / avg - 1) < 0.03 ? 'about average' : `${Math.round(Math.abs(next / avg - 1) * 100)}% ${next > avg ? 'above' : 'below'} it`}.`;
          if (steep) todo.unshift(`<li><b>Suggest a smaller rise.</b> About ${gbp(mine * (1 + Math.max(0, loc)))} would match the ONS figure for your area. Show similar homes advertised for less if you can find them.</li>`);
        }
      }
      if (eng) todo.push('<li><b>Know the rules in England.</b> On most private tenancies your rent can only go up once a year, never in the first year, and with at least 2 months\' notice on the official form (4A). If the new rent is above the open market rate, a tribunal can look at it. See GOV.UK on <a href="https://www.gov.uk/assured-periodic-tenancies-tenants/rent-increases" target="_blank" rel="noopener">rent increases</a>.</li>');
      else todo.push('<li><b>Know your rights.</b> The rules on rent rises are different in Wales, Scotland and Northern Ireland. <a href="https://www.citizensadvice.org.uk/housing/" target="_blank" rel="noopener">Citizens Advice</a> covers Wales and Scotland, and <a href="https://www.nidirect.gov.uk/" target="_blank" rel="noopener">nidirect</a> covers Northern Ireland.</li>');
      todo.push('<li><b>Check your energy bill too.</b> Renters often get stuck on old tariffs. <a href="/energy/">See what homes like yours pay</a>.</li>');
      $('#rent-todo').innerHTML = todo.join('');
      try {
        const h = await load(`/static/data/rent/${a.code}.json`);
        const key = h[beds] && h[beds].some(Boolean) ? beds : 'all';
        $('#rent-chart-h').textContent = `Average rent for ${key === 'all' ? 'all homes' : bedName + ' homes'} in ${a.name}`;
        $('#rent-chart').innerHTML = chart(h, key);
      } catch (e) { $('#rent-chart').innerHTML = ''; }
      show($('#rent-result'));
    });
  }
  // ------------------------------------------------------------ salary
  const salForm = $('#sal-form');
  if (salForm) {
    let D = null;
    const jobInp = $('#sal-job');
    if (qs.get('job')) jobInp.value = qs.get('job');
    const ageLab = a => a.replace('-', ' to ').replace('60+', '60 or over');
    const THE = { 'North East': 1, 'North West': 1, 'East Midlands': 1, 'West Midlands': 1, 'South East': 1, 'South West': 1 };
    const inR = r => r === 'East' ? 'the East of England' : r === 'Yorkshire and The Humber' ? 'Yorkshire and the Humber' : (THE[r] ? 'the ' : '') + r;
    // [F, Fa, k]: scale pay above the minimum wage floor F (k), or all pay by k when F is 0
    const adj = (v, t) => !t[0] ? v * t[2] : v <= t[0] ? v * t[1] / t[0] : t[1] + (v - t[0]) * t[2];
    const where = (p, P, v) => {
      if (v < p[0]) return -1;
      if (v > p[p.length - 1]) return 101;
      for (let i = 0; i < p.length - 1; i++) if (v <= p[i + 1]) {
        const f = (Math.log(v) - Math.log(p[i])) / (Math.log(p[i + 1]) - Math.log(p[i]));
        return P[i] + f * (P[i + 1] - P[i]);
      }
      return 101;
    };
    const chart = (P, p, me, gbp) => {
      const W = Math.round(Math.max(300, Math.min(560, ($('#sal-chart').clientWidth || 560)))), L = 16, R = 16, lo = Math.min(p[0] * 0.85, me * 0.95), hi = Math.max(p[p.length - 1] * 1.08, me * 1.05);
      const X = v => L + (v - lo) / (hi - lo) * (W - L - R), at = q => p[P.indexOf(q)];
      const tight = Math.min(X(at(50)) - X(at(10)), X(at(90)) - X(at(50))) < 105, H = tight ? 168 : 150;
      const lbl = (v, t, y, anc) => `<text x="${X(v).toFixed(1)}" y="${y}" text-anchor="${anc || 'middle'}">${t}</text>`;
      const meX = X(me), anc = meX < 60 ? 'start' : meX > W - 60 ? 'end' : 'middle';
      return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pay range ${gbp(at(10))} to ${gbp(at(90))}, middle ${gbp(at(50))}, you ${gbp(me)}">
        <rect x="${X(at(10))}" y="60" width="${X(at(90)) - X(at(10))}" height="26" rx="13" class="sal-wide"/>
        <rect x="${X(at(25))}" y="60" width="${X(at(75)) - X(at(25))}" height="26" rx="13" class="sal-mid"/>
        <line x1="${X(at(50))}" x2="${X(at(50))}" y1="54" y2="92" class="sal-med"/>
        ${lbl(at(10), gbp(at(10)), 112)}${lbl(at(50), 'Middle ' + gbp(at(50)), tight ? 152 : 112)}${lbl(at(90), gbp(at(90)), 112)}
        ${lbl(at(10), 'Bottom 10%', 130)}${lbl(at(90), 'Top 10%', 130)}
        <line x1="${meX}" x2="${meX}" y1="30" y2="73" class="sal-you-l"/><circle cx="${meX}" cy="73" r="8" class="dot"/>
        <text x="${meX}" y="22" text-anchor="${anc}" class="lb">You ${gbp(me)}</text></svg>`;
    };
    salForm.addEventListener('submit', async ev => {
      ev.preventDefault();
      const msg = $('#sal-msg');
      $('#sal-result').hidden = true;
      try { D = D || await load('/static/data/salary/index.json'); } catch (e) { msg.textContent = 'Could not load the pay figures. Please try again.'; msg.classList.add('err'); return; }
      const q = jobInp.value.trim().toLowerCase();
      let job = D.jobs.find(j => j.name.toLowerCase() === q);
      if (!job && q.length > 2) { const hits = D.jobs.filter(j => j.name.toLowerCase().includes(q)); if (hits.length === 1) job = hits[0]; }
      if (!job) {
        const hits = q.length > 2 ? D.jobs.filter(j => j.name.toLowerCase().includes(q)).slice(0, 4).map(j => j.name) : [];
        msg.textContent = hits.length ? `Pick one from the list, for example: ${hits.join('; ')}.` : 'Pick your job from the list (start typing to see options).';
        msg.classList.add('err'); jobInp.focus(); return;
      }
      jobInp.value = job.name;
      const per = $('#sal-per').value, raw = +$('#sal-pay').value || 0, hours = +$('#sal-hours').value || 0;
      const pay = Math.round(raw * ({ year: 1, month: 12, week: 52.14, hour: (hours || 37.5) * 52.14 })[per]);
      if (pay && pay < 1000) { msg.textContent = `That works out at ${gbp(pay)} a year. Check the amount, and whether it's a year, month, week or hour.`; msg.classList.add('err'); return; }
      msg.textContent = ''; msg.classList.remove('err');
      const r = $('#sal-region').value, a = $('#sal-age').value, P = D.pcts, i50 = P.indexOf(50);
      const src = [];
      if (r && job.pub[r]) src.push(`ONS publishes this job in ${inR(r)}, so the middle figure is theirs.`);
      else if (r) src.push(`ONS doesn't publish this job in ${inR(r)} on its own, so we estimate it from how ${inR(r)} pays the wider job group.`);
      if (a) src.push(`The age adjustment comes from the wider job group aged ${ageLab(a)}.`);
      if (per === 'hour' && job.h) src.push('Hourly pay is compared with ONS hourly pay for full-time staff in the same job.');
      if (job.exact < 11) src.push('Some of the range is estimated, as ONS hides small samples.');
      const fitJ = (jb, v) => { if (r) v = adj(v, jb.rf[r]); if (a) v = adj(v, jb.af[a]); return v; };
      const fit = v => fitJ(job, v);
      const byHour = per === 'hour' && !!job.h, M = v => byHour ? (v > 0 && v < 1 ? Math.round(v * 100) + 'p' : '£' + v.toFixed(2)) : gbp(v), unit = byHour ? 'an hour' : 'a year';
      const p = byHour ? job.h.map((v, i) => v * fit(job.p[i]) / job.p[i]) : job.p.map(fit), at = qq => p[P.indexOf(qq)];
      const who = `people working as ${job.name.toLowerCase()}${r ? ' in ' + inR(r) : ''}${a ? ' aged ' + ageLab(a) : ''}`;
      ['med', 'iqr', 'p90', 'uk'].forEach(k => { const e = $('#sal-' + k).parentNode.querySelector('.s'); e.textContent = e.textContent.replace(/a year|an hour/, unit); });
      $('#sal-med').textContent = M(at(50));
      $('#sal-iqr').textContent = `${M(at(25))} to ${M(at(75))}`;
      $('#sal-p90').textContent = M(at(90));
      $('#sal-uk').textContent = M(byHour ? job.h[i50] : job.p[i50]);
      const pill = $('#sal-pill'), todo = [];
      pill.className = 'verdict-pill';
      const fte = byHour ? raw : hours && hours < 30 ? pay * 37.5 / hours : pay;
      const fteNote = !byHour && fte !== pay ? ` (${gbp(fte)} if it were full time at 37.5 hours)` : '';
      const pageLink = `<a href="/salary/${job.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}/">${esc(job.name)} pay by region and age</a>`;
      if (pay) {
        const w = where(p, P, fte), pc = Math.round(w);
        const hr = per === 'hour' ? raw : hours ? pay / (hours * 52.14) : 0, minW = a === '18-21' ? 10.85 : 12.71;
        const under = hr > 0 && hr < minW;
        if (under) { pill.textContent = 'Check this'; pill.classList.add('bad'); $('#sal-title').textContent = 'That looks like less than the minimum wage'; }
        else if (w < 10) { pill.textContent = 'Below most'; pill.classList.add('bad'); $('#sal-title').textContent = 'You\'re paid less than about 90% of people like you'; }
        else if (w > 90) { pill.textContent = 'Top 10%'; pill.classList.add('good'); $('#sal-title').textContent = 'You\'re in the top 10% of people like you'; }
        else {
          pill.textContent = w < 25 ? 'Below most' : w > 75 ? 'Above most' : 'Around the middle';
          pill.classList.add(w < 25 ? 'bad' : w > 75 ? 'good' : 'mid');
          $('#sal-title').textContent = `You're paid more than about ${pc}% of people like you`;
        }
        const diff = fte - at(50);
        $('#sal-lede').textContent = (under && !byHour ? `${gbp(pay)} for ${hours} hours a week is about £${hr.toFixed(2)} an hour. ` : '') +
          `For ${who}, the middle full-time earner gets ${M(at(50))} ${unit}. You earn ${byHour ? M(raw) : per === 'year' ? gbp(pay) : `about ${gbp(pay)} a year`}${per === 'hour' && !byHour && !hours ? ' (at 37.5 hours a week)' : ''}${fteNote}, ${M(Math.abs(diff))} ${diff >= 0 ? 'more' : 'less'}.`;
        show($('#sal-result'));
        $('#sal-chart').innerHTML = chart(P, p, fte, M);
        if (hr > 0 && hr < 13.21) todo.push(`<li><b>Check the minimum wage.</b> That's about £${hr.toFixed(2)} an hour. From April 2026 the legal minimum is £12.71 an hour at 21 or over and £10.85 at 18 to 20 (£8.00 for apprentices in their first year or under 19). On 1 April 2027 it goes up to £13.21 and £11.27. If you're under it, see GOV.UK's <a href="https://www.gov.uk/national-minimum-wage-rates" target="_blank" rel="noopener">minimum wage rates</a> or contact Acas for free, confidential advice.</li>`);
        if (w < 40) {
          todo.push(`<li><b>Ask for a pay review.</b> Go in with evidence: the middle pay for ${esc(who)} is ${M(at(50))} ${unit}, and the middle half earn ${M(at(25))} to ${M(at(75))}. Mention what you've taken on since your last rise.</li>`);
          const fam = D.jobs.filter(j => j.code.slice(0, 3) === job.code.slice(0, 3) && j.code !== job.code && j.p[i50] > job.p[i50] * 1.05).sort((x, y) => y.p[i50] - x.p[i50]).slice(0, 3);
          if (fam.length) todo.push(`<li><b>Related jobs pay more.</b> ${fam.map(j => `<a href="/salary/${j.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}/">${esc(j.name)}</a> (${gbp(fitJ(j, j.p[i50]))} a year)`).join(', ')}: worth a look if your skills overlap.</li>`);
        } else if (w > 75 && !under) {
          todo.push('<li><b>You\'re well paid for your job.</b> Pay is only part of it: check your pension match, holiday and any salary sacrifice schemes too.</li>');
        } else if (!under) {
          todo.push(`<li><b>Right in the pack.</b> To move up, the top quarter of ${esc(who)} earn over ${M(at(75))} ${unit}.</li>`);
        }
      } else {
        pill.textContent = 'Pay for this job'; pill.classList.add('mid');
        $('#sal-title').textContent = `Middle pay ${M(at(50))} ${unit}`;
        $('#sal-lede').textContent = `For ${who}. Add your pay to see where you sit.`;
        show($('#sal-result'));
        $('#sal-chart').innerHTML = chart(P, p, at(50), M);
      }
      const regs = D.regions.map(rg => [rg, job.pub[rg] || adj(job.p[i50], job.rf[rg])]).sort((x, y) => y[1] - x[1]);
      if (regs[0][1] > regs[2][1] * 1.01) todo.push(`<li><b>Where it pays most.</b> ${esc(inR(regs[0][0]))} (${gbp(regs[0][1])}) and ${esc(inR(regs[1][0]))} (${gbp(regs[1][1])}) top the table for this job, before any age adjustment. See ${pageLink}.</li>`);
      todo.push('<li><b>Work out take-home pay</b> with GOV.UK\'s <a href="https://www.gov.uk/estimate-income-tax" target="_blank" rel="noopener">income tax estimator</a>.</li>');
      $('#sal-todo').innerHTML = todo.join('');
      $('#sal-src').textContent = src.join(' ');
      show($('#sal-result'));
    });
  }
  // ------------------------------------------------------------ car running costs
  const ccForm = $('#cc-form');
  if (ccForm) {
    const NOW = new Date(), M = Array.from({ length: 21 }, (_, i) => i * 10000);
    const C = [{}, {}];
    let PR = null;
    const opt = (v, t, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(t)}</option>`;
    const near = (ys, y) => { let best = null; for (const k of Object.keys(ys)) { const d = Math.abs(+k - y); if (d <= 4 && (best === null || d < Math.abs(+best - y) || (d === Math.abs(+best - y) && +k < +best))) best = k; } return best; };
    function motChance(g, age, miles) {
      const ages = g.ages, a = Math.min(Math.max(age, ages[0]), ages[ages.length - 1]);
      let i = ages.findIndex(x => x >= a); if (i < 0) i = ages.length - 1;
      const i0 = Math.max(0, ages[i] > a ? i - 1 : i), i1 = i, ta = ages[i1] === ages[i0] ? 0 : (a - ages[i0]) / (ages[i1] - ages[i0]);
      const mi = Math.min(Math.max(miles, 0), M[M.length - 1]), j0 = Math.min(Math.floor(mi / 10000), M.length - 2), tm = (mi - M[j0]) / 10000;
      const at = row => g.p[row][j0] * (1 - tm) + g.p[row][j0 + 1] * tm;
      return at(i0) * (1 - ta) + at(i1) * ta;
    }
    const el = (k, i) => $(`#cc-${k}${i}`);
    function fillSizes(i) {
      const c = C[i], m = c.data && c.data.models[el('model', i).value], f = el('fuel', i).value, y = +el('year', i).value;
      const s = el('size', i);
      if (!m || !m.fuels[f]) { s.innerHTML = ''; s.disabled = true; return; }
      const k = near(m.fuels[f], y);
      if (!k) { s.innerHTML = '<option value="">No figures near this year</option>'; s.disabled = true; return; }
      const rows = m.fuels[f][k];
      s.innerHTML = f === 'Electric' ? opt('0', 'Electric') : rows.map(r => opt(r[0], r[0].toFixed(1) + ' litre')).join('');
      const common = rows.slice().sort((a, b) => b[3] - a[3])[0];
      if (f !== 'Electric') s.value = String(common[0]);
      s.disabled = f === 'Electric';
    }
    function fillFuels(i) {
      const c = C[i], m = c.data && c.data.models[el('model', i).value], s = el('fuel', i);
      if (!m) { s.innerHTML = ''; s.disabled = true; fillSizes(i); return; }
      const fs = Object.keys(m.fuels);
      s.innerHTML = fs.map(f => opt(f, f)).join(''); s.disabled = false;
      fillSizes(i);
    }
    async function pickMake(i, slug, model) {
      const sm = el('model', i);
      C[i] = {};
      if (!slug) { sm.innerHTML = opt('', 'Choose a make first'); sm.disabled = true; fillFuels(i); return; }
      try {
        const [d, mot] = await Promise.all([load(`/static/data/car/${slug}.json`), load(`/static/data/mot/${slug}.json`).catch(() => null)]);
        C[i] = { slug, data: d, mot };
        const ms = Object.entries(d.models).sort((a, b) => a[1].name.localeCompare(b[1].name));
        sm.innerHTML = ms.map(([k, v]) => opt(k, v.name, k === model)).join(''); sm.disabled = false;
      } catch (e) { sm.innerHTML = opt('', 'Could not load models'); }
      fillFuels(i);
    }
    for (const i of [0, 1]) {
      el('make', i).addEventListener('change', () => pickMake(i, el('make', i).value));
      el('model', i).addEventListener('change', () => fillFuels(i));
      el('fuel', i).addEventListener('change', () => fillSizes(i));
      el('year', i).addEventListener('change', () => fillSizes(i));
    }
    $('#cc-add').addEventListener('click', () => { const f = $('#cc-car1'); f.hidden = !f.hidden; $('#cc-add').textContent = f.hidden ? '+ Compare with another car' : '− Just one car'; });
    if (qs.get('make')) { el('make', 0).value = qs.get('make'); pickMake(0, qs.get('make'), qs.get('model')); }
    function cost(i, milesIn) {
      const c = C[i], m = c.data && c.data.models[el('model', i).value];
      if (!m) return { err: 'Choose a make and model.' };
      const f = el('fuel', i).value, y = +el('year', i).value, k = near(m.fuels[f] || {}, y);
      if (!k) return { err: `We don't have fuel figures for a ${f.toLowerCase()} ${m.name} near ${y}.` };
      const rows = m.fuels[f][k], size = +el('size', i).value || 0;
      const r = rows.find(x => x[0] === size) || rows[0];
      const age = Math.max(0, NOW.getFullYear() - y + (NOW.getMonth() >= 6 ? 0.5 : 0));
      const motm = c.mot && c.mot.models[el('model', i).value];
      const mf = motm && motm.grid[f] ? f : null;
      const typAge = Math.min(Math.max(Math.round(age), 3), 20);
      const typTotal = motm && mf && motm.miles[mf] ? motm.miles[mf][typAge] : null;
      const miles = milesIn != null ? milesIn : typTotal && age >= 3 ? typTotal / Math.max(age, 1) : 7000;
      let fuelCost, eff;
      if (f === 'Electric') { fuelCost = miles / r[1] * PR.elec / 100; eff = `${r[1]} miles a kWh (official)`; }
      else { const ppl = f === 'Diesel' ? PR.diesel : PR.petrol; fuelCost = miles / r[1] * 4.54609 * ppl / 100; eff = `about ${r[1].toFixed(0)} mpg in real driving`; }
      let tax, taxNote;
      const regDate = y;
      if (regDate >= 2017) {
        tax = PR.ved_2017; taxNote = 'flat rate for cars from April 2017';
        if (el('dear', i).checked && age < 6.5) { tax += PR.ved_2017_premium; taxNote += `, plus £${PR.ved_2017_premium} for cars over £40,000 new (five years)`; }
      } else if (regDate >= 2001) {
        const co2 = r[2];
        if (co2) { const b = PR.ved_bands.find(x => co2 <= x[0]); tax = b[1]; taxNote = `band ${b[2]}, ${co2}g/km CO2`; }
        else { tax = 200; taxNote = 'CO2 not listed, so a typical band'; }
      } else { tax = size <= 1.549 ? PR.ved_pre2001[0][1] : PR.ved_pre2001[1][1]; taxNote = 'by engine size'; }
      const motFee = age >= 3 ? PR.mot_fee : 0;
      let pass = null;
      if (motm && mf && motm.grid[mf] && age >= 3 && age > motm.grid[mf].ages[0] - 1 && age < motm.grid[mf].ages[motm.grid[mf].ages.length - 1] + 1) pass = motChance(motm.grid[mf], age, (typTotal && milesIn == null) ? typTotal : miles * Math.max(age, 1));
      const total = fuelCost + tax + motFee;
      return { name: `${C[i].data.make} ${m.name}`, link: `/mot/${C[i].slug}/${m.slug}/`, f, y, k, size: r[0], miles, typ: milesIn == null, fuelCost, eff, tax, taxNote, motFee, pass, total, age };
    }
    ccForm.addEventListener('submit', async ev => {
      ev.preventDefault();
      const msg = $('#cc-msg');
      $('#cc-result').hidden = true;
      try { PR = PR || await load('/static/data/car/prices.json'); } catch (e) { msg.textContent = 'Could not load prices. Please try again.'; msg.classList.add('err'); return; }
      PR = Object.assign({}, PR, { petrol: +$('#cc-petrol').value || PR.petrol_p, diesel: +$('#cc-diesel').value || PR.diesel_p, elec: +$('#cc-elec').value || PR.elec_p });
      const mIn = $('#cc-miles').value === '' ? null : Math.max(0, +$('#cc-miles').value);
      const two = !$('#cc-car1').hidden;
      const res = [cost(0, mIn)].concat(two ? [cost(1, mIn)] : []);
      const bad = res.find(r => r.err);
      if (bad) { msg.textContent = (two && res[1] === bad ? 'Second car: ' : '') + bad.err; msg.classList.add('err'); return; }
      msg.textContent = ''; msg.classList.remove('err');
      const box = r => `<div class="card cc-box"><span class="eyebrow">${esc(r.y + ' ' + r.name)}</span>
        <div class="cc-total">${gbp(r.total)}<small> a year</small></div><p class="muted">${gbp(r.total / 12)} a month · ${(r.total / r.miles * 100).toFixed(0)}p a mile</p>
        <div class="cc-rows">
          <div><span>Fuel</span><b>${gbp(r.fuelCost)}</b><em>${Math.round(r.miles).toLocaleString('en-GB')} miles${r.typ ? ' (typical for this car)' : ''}, ${esc(r.eff)}${r.size ? ', ' + r.size.toFixed(1) + ' litre' : ''}${r.k != r.y ? `, using ${r.k} figures` : ''}</em></div>
          <div><span>Car tax</span><b>${gbp(r.tax)}</b><em>${esc(r.taxNote)}</em></div>
          <div><span>MOT test</span><b>${r.motFee ? '£' + r.motFee.toFixed(2) : '£0'}</b><em>${r.motFee ? 'maximum fee; many garages charge less' : 'not due until the car is 3'}</em></div>
        </div>
        ${r.pass != null ? `<p class="cc-pass"><b>${pct(r.pass)}</b> of cars like this pass their MOT first time. <a href="${r.link}">MOT pass rates and common fails</a></p>` : ''}
      </div>`;
      $('#cc-res').innerHTML = res.map(box).join('');
      $('#cc-res').classList.toggle('two', res.length > 1);
      const todo = [];
      if (res.length > 1) {
        const d = res[1].total - res[0].total;
        $('#cc-title').textContent = Math.abs(d) < 50 ? 'These two cost about the same to run' : `The ${res[d > 0 ? 0 : 1].name} is ${gbp(Math.abs(d))} a year cheaper to run`;
        $('#cc-lede').textContent = `${gbp(res[0].total)} against ${gbp(res[1].total)} a year in fuel, tax and MOT${mIn == null ? ', at each car\'s typical mileage' : ` at ${mIn.toLocaleString('en-GB')} miles a year`}.`;
        $('#cc-pill').textContent = 'Comparison';
        if (mIn == null) todo.push('<li><b>Same miles for both?</b> Each car uses its own typical mileage. Enter your own miles a year for a like-for-like comparison.</li>');
      } else {
        const r = res[0];
        $('#cc-title').textContent = `About ${gbp(r.total)} a year to run`;
        $('#cc-lede').textContent = `A ${r.y} ${r.name} (${r.f.toLowerCase()}) costs about ${gbp(r.total / 12)} a month in fuel, tax and MOT, before insurance and servicing.`;
        $('#cc-pill').textContent = 'Running costs';
      }
      todo.push(`<li><b>Fuel prices move.</b> Petrol was ${PR.petrol_p}p and diesel ${PR.diesel_p}p a litre in the week of ${esc(PR.fuel_week)}, against ${PR.petrol_p_year_ago}p and ${PR.diesel_p_year_ago}p a year earlier. Shopping around stations nearby can save a few pence a litre.</li>`);
      if (res.some(r => r.f === 'Electric')) todo.push('<li><b>Charging at home on an EV tariff</b> can cost a fraction of the standard rate; public rapid chargers usually cost much more. Change the electricity price above to match how you charge.</li>');
      todo.push('<li><b>Not included:</b> insurance, servicing, tyres, repairs and depreciation. For a used car, insurance and repairs are often the biggest costs, so get quotes before you buy.</li>');
      $('#cc-todo').innerHTML = todo.join('');
      show($('#cc-result'));
    });
  }
  // ------------------------------------------------------------ solar
  const solForm = $('#sol-form');
  if (solForm) {
    let S = null, PC = null, RATES = null;
    const MON = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
    const bars = (vals) => {
      const W = 560, H = 200, P = 22, max = Math.max(...vals) * 1.12, bw = (W - P * 2) / 12;
      return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly generation from ${Math.round(Math.min(...vals))} to ${Math.round(Math.max(...vals))} kWh">` +
        vals.map((v, i) => { const h = v / max * (H - 44); return `<rect x="${(P + i * bw + 3).toFixed(1)}" y="${(H - 24 - h).toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${h.toFixed(1)}" rx="4" class="sol-bar"/>` +
          `<text x="${(P + i * bw + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${MON[i]}</text>` +
          (i === 5 || i === 11 ? `<text x="${(P + i * bw + bw / 2).toFixed(1)}" y="${(H - 30 - h).toFixed(1)}" text-anchor="middle" class="lb">${Math.round(v)}</text>` : ''); }).join('') + '</svg>';
    };
    const selfUse = (occ, use, gen, batt) => {
      const T = S.mcs[occ]; const bands = Object.keys(T).map(Number).sort((a, b) => a - b);
      const band = bands.filter(b => b <= use).pop() ?? bands[0];
      const row = Math.min(19, Math.max(0, Math.floor(gen / 300)));
      const col = batt < 1.1 ? 0 : Math.min(14, Math.floor(batt - 0.1));
      return T[band][row][col] ?? T[band][row][0];
    };
    solForm.addEventListener('submit', async ev => {
      ev.preventDefault();
      const msg = $('#sol-msg');
      $('#sol-result').hidden = true;
      try { [S, PC, RATES] = S ? [S, PC, RATES] : await Promise.all([load('/static/data/solar/solar.json'), load('/static/data/postcodes.json'), load('/static/data/rates_2027q1.json')]); }
      catch (e) { msg.textContent = 'Could not load the data. Please try again.'; msg.classList.add('err'); return; }
      const pc = $('#sol-pc').value.trim().toUpperCase().replace(/\s.*/, '');
      const d = S.districts[pc];
      if (!d) { msg.textContent = /^BT/.test(pc) ? 'Sorry, Northern Ireland isn\'t covered yet: its costs and prices work differently.' : 'Enter the first half of your postcode, like BS1 or LS6.'; msg.classList.add('err'); $('#sol-pc').focus(); return; }
      msg.textContent = ''; msg.classList.remove('err');
      const az = $('#sol-az').value, tilt = $('#sol-tilt').value, kw = +$('#sol-kw').value;
      const use = +$('#sol-use').value || 2700, occ = $('#sol-occ').value, exp = (+$('#sol-exp').value || 0) / 100;
      const rk = (S.rk && S.rk[d[1]]) || 1, monthly = S.cells[d[0]][`${tilt}_${az}`].map(v => v * kw * rk), gen = monthly.reduce((a, b) => a + b, 0);
      const ofg = PC[pc] && RATES.rates.direct_debit[PC[pc][0]];
      const price = (ofg ? ofg.elec_unit_p : 32.7) / 100;
      const f0 = selfUse(occ, use, gen, 0), used0 = Math.min(f0 * gen, use * 0.95);
      const save = used0 * price + (gen - used0) * exp;
      const reg = d[1], rc = S.costs.regions[reg] || {}, natc = S.costs.national, dom = S.costs.domestic;
      const band = kw <= 4 ? 'small' : 'mid';
      const perkw = (rc[band] || natc[band + '_mean']) * (dom[band + '_mean'] / natc[band + '_mean']);
      const cost = perkw * kw;
      let cum = 0, pb = null;
      for (let y = 1; y <= 40; y++) { cum += save * Math.pow(0.995, y - 1); if (cum >= cost) { pb = y - 1 + (cost - (cum - save * Math.pow(0.995, y - 1))) / (save * Math.pow(0.995, y - 1)); break; } }
      let life = 0; for (let y = 1; y <= 25; y++) life += save * Math.pow(0.995, y - 1);
      const f5 = selfUse(occ, use, gen, 5), used5 = Math.min(f5 * gen, use * 0.95), extra5 = (used5 - used0) * (price - exp);
      $('#sol-gen').textContent = Math.round(gen).toLocaleString('en-GB');
      $('#sol-save').textContent = gbp(save);
      $('#sol-save-s').textContent = `you'd use ${Math.round(f0 * 100)}% yourself, export the rest`;
      $('#sol-cost').textContent = gbp(cost);
      $('#sol-cost-s').textContent = `about ${gbp(perkw)} per kW${reg ? ' in ' + reg : ''}`;
      $('#sol-pb').textContent = pb ? `${pb.toFixed(0)} years` : 'over 40 years';
      const pill = $('#sol-pill'); pill.className = 'verdict-pill ' + (pb && pb <= 10 ? 'good' : pb && pb <= 15 ? 'mid' : 'bad');
      pill.textContent = pb && pb <= 10 ? 'Worth a look' : pb && pb <= 15 ? 'Pays back slowly' : 'Hard to justify';
      $('#sol-title').textContent = pb ? `Panels like this would pay for themselves in about ${pb.toFixed(0)} years` : 'At these numbers, panels would struggle to pay back';
      $('#sol-lede').textContent = `A ${kw} kW system on a ${({ 0: 'south', 45: 'south-east or south-west', 90: 'east or west' })[az]}-facing roof in ${pc} would make about ${Math.round(gen).toLocaleString('en-GB')} kWh a year, saving about ${gbp(save)} a year and around ${gbp(life - cost)} over 25 years after paying for itself.`;
      $('#sol-chart').innerHTML = bars(monthly);
      $('#sol-chart-s').textContent = reg && S.measured[reg] ? `For comparison, real systems in ${reg} made ${S.measured[reg].toLocaleString('en-GB')} kWh per kW a year on average (DESNZ, 2014 to 2025); yours works out at ${Math.round(gen / kw).toLocaleString('en-GB')} for this roof.` : '';
      const todo = [];
      todo.push('<li><b>Get three quotes from MCS-certified installers.</b> MCS certification is needed for export payments, and installers must give you a self-consumption estimate using the same tables we use. See the <a href="https://mcscertified.com/find-an-installer/" target="_blank" rel="noopener">MCS installer search</a>.</li>');
      if (extra5 > 20) todo.push(`<li><b>A battery would help.</b> A 5 kWh battery would raise the share you use yourself from ${Math.round(f0 * 100)}% to ${Math.round(f5 * 100)}%, worth about ${gbp(extra5)} more a year. Battery prices vary a lot, so compare that with quotes.</li>`);
      todo.push(`<li><b>Shop around for export payments.</b> Under the Smart Export Guarantee, suppliers set their own rates, from a few pence to about 15p a kWh. Each extra penny is worth about ${gbp((gen - used0) * 0.01)} a year to you.</li>`);
      if (use > 6000) todo.push('<li><b>High usage:</b> the MCS tables stop at 6,000 kWh a year, so we\'ve used the top band. Your real self-use could be higher.</li>');
      todo.push('<li><b>Check your roof:</b> shading from trees, chimneys or neighbouring buildings can cut output a lot. Most homes don\'t need planning permission, but listed buildings and conservation areas may.</li>');
      $('#sol-todo').innerHTML = todo.join('');
      show($('#sol-result'));
    });
  }

  // ------------------------------------------------------------ broadband and mobile (Ofcom)
  const gbp2 = v => '£' + v.toFixed(2);
  const pbar = (label, v, max, on) => `<div class="ck2-bar${on ? ' on' : ''}"><span>${esc(label)}</span><i style="--w:${(v / max * 100).toFixed(1)}%"></i><b>${gbp2(v)}</b></div>`;
  let BBP = null, BBLA = null, BBOC = null;
  const bbBase = () => BBP ? Promise.resolve() : Promise.all([load('/static/data/bb/prices.json'), load('/static/data/bb/la.json'), load('/static/data/bb/oc.json')]).then(([a, b, c]) => { BBP = a; BBLA = b; BBOC = c; });
  const laName = n => n.replace(/, (City|County) of$/, '');
  const bbForm = $('#bb-form');
  if (bbForm) {
    if (window.PFpc) $('#bb-pc').value = window.PFpc;
    const TIER = ['under 30 Mbit/s', '30 to 99 Mbit/s', '100 to 299 Mbit/s', '300 to 999 Mbit/s', '1 Gbit/s or more'];
    bbForm.addEventListener('submit', async ev => {
      ev.preventDefault();
      const msg = $('#bb-msg'); const err = t => { msg.textContent = t; msg.classList.add('err'); $('#bb-result').hidden = true; };
      msg.textContent = ''; msg.classList.remove('err');
      const raw = $('#bb-pc').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const bill = parseFloat($('#bb-bill').value);
      if (!/^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$/.test(raw)) return err('Enter your full postcode, e.g. BS1 4DJ.');
      if (!(bill > 0 && bill < 500)) return err('Enter what you pay a month.');
      const out = raw.slice(0, -3), inw = raw.slice(-3);
      try { await bbBase(); } catch (e) { return err('Could not load the figures. Try again in a moment.'); }
      let cov = null;
      try { const d = await load(`/static/data/bb/pc/${out}.json`); cov = d.p[inw] || (d.in.includes(inw) ? d.d : null); } catch (e) { cov = null; }
      const bundle = $('#bb-bundle').value, con = $('#bb-con').value, spd = $('#bb-speed').value;
      const S = BBP.spend[bundle], bname = $('#bb-bundle').selectedOptions[0].textContent.toLowerCase().replace(/\btv\b/, 'TV');
      const ref = S.in;
      const diff = bill - ref, save = Math.max(0, diff) * 12;
      $('#bb-you').textContent = gbp2(bill);
      $('#bb-in').textContent = gbp2(S.in);
      $('#bb-out').textContent = gbp2(S.out);
      $('#bb-save').textContent = save >= 12 ? gbp(save) : '£0';
      $('#bb-save-s').textContent = save >= 12 ? 'a year, at the typical in-contract price' : 'you\'re already at or below typical';
      const pill = $('#bb-pill');
      const band = diff > 3 ? 'bad' : diff < -3 ? 'good' : 'mid';
      pill.className = 'verdict-pill ' + band;
      pill.textContent = band === 'bad' ? 'Paying more than most' : band === 'good' ? 'Paying less than most' : 'About typical';
      $('#bb-title').textContent = band === 'bad' ? `You pay ${gbp2(diff)} a month more than the typical in-contract price` : band === 'good' ? `You pay ${gbp2(-diff)} a month less than the typical in-contract price` : 'You pay about what people with the same package pay';
      $('#bb-lede').textContent = `Ofcom found customers with ${bname} paid ${gbp2(S.in)} a month on average in contract and ${gbp2(S.out)} out of contract in 2025. ${S.out_share.toFixed(0)}% of them were out of contract.` + (band === 'bad' ? ` Matching the in-contract average would save about ${gbp(save)} a year.` : '');
      // coverage
      const la = BBOC[out] ? BBLA[BBOC[out]] : null;
      $('#bb-pc-h').textContent = `What ${raw.slice(0, -3)} ${inw} can get`;
      if (cov) {
        const [sf, u, g, bad] = cov;
        $('#bb-cov').innerHTML = '<div class="ck2-bars">' + [['Superfast (30 Mbit/s+)', sf], ['100 Mbit/s or more', u], ['Gigabit-capable', g]].map(([l, v]) => bar(l, v / 100, 1, '', false)).join('') + '</div><p class="small muted">Share of homes in your postcode that can order each speed (Ofcom, January 2026).</p>';
        $('#bb-cov-s').textContent = '';
      } else {
        $('#bb-cov').innerHTML = '<p class="muted">We don\'t have coverage for that postcode. New-build and business-only postcodes are sometimes missing.</p>';
        $('#bb-cov-s').textContent = '';
      }
      if (la) {
        const sl = laName(la.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const rows = [['Full fibre available', la.ff], ['Have taken full fibre, where available', la.ff_take], ['Good 4G indoors, all four networks', la.m4_all_in]].filter(r => r[1] != null);
        $('#bb-cov').insertAdjacentHTML('beforeend', `<h4 class="ck2-sub">Across ${esc(laName(la.name))}</h4><div class="ck2-bars">` + rows.map(([l, v]) => bar(l, v / 100, 1, '', false)).join('') + `</div><p class="small muted">Share of homes in the council area. <a href="/broadband/${sl}/">More on broadband and mobile in ${esc(laName(la.name))}</a></p>`);
      }
      // speed tiers
      const T = BBP.speed, mx = Math.max(...T.map(t => t[1]));
      $('#bb-tiers').innerHTML = '<div class="ck2-bars">' + T.map(([l, v], i) => pbar(TIER[i] ? TIER[i][0].toUpperCase() + TIER[i].slice(1) : l, v, mx, spd !== '' && +spd === i)).join('') + '</div>';
      // to do
      const todo = [];
      if (con !== 'in' || band === 'bad') todo.push(`<li><b>${con === 'out' ? 'You\'re out of contract, so you can move without a fee.' : 'Check when your contract ends.'}</b> Your provider must tell you before it ends and remind you every year after. Ask them for their best price for a new contract, or switch: for most moves the new provider sorts it out, you don't need to call the old one first.</li>`);
      if (cov && (spd === '0' || spd === '1') && cov[1] >= 50) todo.push(`<li><b>Faster could cost the same or less.</b> ${cov[1]}% of homes in your postcode can get 100 Mbit/s or more, and in 2025 100 to 299 Mbit/s deals averaged ${gbp2(T[2][1])} a month against ${gbp2(T[1][1])} for 30 to 99 Mbit/s.</li>`);
      if (cov && cov[3] > 0) todo.push('<li><b>Some homes here can\'t get decent broadband (10 Mbit/s).</b> If yours is one of them you may have a legal right to request a better connection under the broadband Universal Service Obligation, from BT (or KCOM in Hull). See <a href="https://www.ofcom.org.uk/phones-and-broadband/broadband-universal-service-obligation" target="_blank" rel="noopener">Ofcom\'s guide</a>.</li>');
      todo.push('<li><b>On Universal Credit or certain other benefits?</b> Social tariffs are cheaper broadband deals for people on benefits, from about £10 to £24 a month. Ofcom keeps the <a href="https://www.ofcom.org.uk/phones-and-broadband/saving-money/social-tariffs" target="_blank" rel="noopener">full list</a>.</li>');
      todo.push('<li><b>Watch for price rises.</b> Contracts taken out since January 2025 must show any yearly rise in pounds and pence, so you can see what you\'ll pay before you sign.</li>');
      if (bundle.includes('tv')) todo.push('<li><b>Check the TV part.</b> Ofcom found bundles with landline and TV had the highest out-of-contract share. If you mainly stream, a broadband-only deal plus the apps you use can work out cheaper.</li>');
      $('#bb-todo').innerHTML = todo.join('');
      show($('#bb-result'));
    });
  }
  const mobForm = $('#mob-form');
  if (mobForm) {
    mobForm.addEventListener('submit', async ev => {
      ev.preventDefault();
      const msg = $('#mob-msg'); const err = t => { msg.textContent = t; msg.classList.add('err'); $('#mob-result').hidden = true; };
      msg.textContent = ''; msg.classList.remove('err');
      const bill = parseFloat($('#mob-bill').value);
      if (!(bill > 0 && bill < 300)) return err('Enter what you pay a month.');
      const oc = $('#mob-pc').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (oc && !/^[A-Z]{1,2}[0-9][A-Z0-9]?$/.test(oc)) return err('Enter just the first half of your postcode, e.g. BS1, or leave it blank.');
      try { await bbBase(); } catch (e) { return err('Could not load the figures. Try again in a moment.'); }
      const type = $('#mob-type').value, con = $('#mob-con').value, use = $('#mob-use').value;
      const sim = Object.fromEntries(BBP.sim.map(([k, v], i) => [i, v]));
      const bi = use === '' || use === '2' || use === '10' ? 0 : use === '999' ? 2 : 1;
      const avg = sim[bi], low = avg * (1 - BBP.sim_cheapest.saving / 100);
      const bandTxt = ['up to 10 GB', '10 to 100 GB', 'over 100 GB (not unlimited)'][bi];
      $('#mob-you').textContent = gbp2(bill);
      $('#mob-avg').textContent = gbp2(avg);
      $('#mob-avg-s').textContent = `${bandTxt}, Sept 2025`;
      $('#mob-low').textContent = gbp2(low);
      const save = Math.max(0, bill - low) * 12;
      $('#mob-save').textContent = gbp(save);
      $('#mob-save-s').textContent = type === 'phone' && con === 'in' ? 'a year, once the phone is paid off' : 'a year, on one of the cheapest deals';
      const diff = bill - avg, pill = $('#mob-pill');
      let band, title, lede;
      if (type === 'phone' && con === 'out') {
        band = 'bad'; title = 'You could be paying for a phone you\'ve already paid off';
        lede = `${BBP.mob_out.handset.toFixed(0)}% of customers with a phone included were out of contract in mid 2025. Some providers drop the bill when the phone is paid off, others don't, so it's worth checking yours. A SIM-only deal with ${bandTxt} averaged ${gbp2(avg)} a month.`;
      } else if (type === 'phone') {
        band = 'mid'; title = 'Part of your bill is paying off the phone';
        const h = BBP.handset['25 GB 5G data, 0 mins, 10 SMS'];
        lede = `Ofcom found a phone plus 25 GB plan averaged ${gbp2(h[0])} a month in 2025, against ${gbp2(h[1])} for SIM only plus buying the same phone separately, spread over the contract. When your contract ends, a SIM-only deal with ${bandTxt} averaged ${gbp2(avg)}.`;
      } else {
        band = diff > 3 ? 'bad' : diff < -3 ? 'good' : 'mid';
        title = band === 'bad' ? `You pay ${gbp2(diff)} a month more than the average SIM-only deal` : band === 'good' ? 'You pay less than the average SIM-only deal' : 'You pay about the average for SIM only';
        lede = `The average promoted SIM-only deal with ${bandTxt} was ${gbp2(avg)} a month in September 2025, and the cheapest provider was about ${BBP.sim_cheapest.saving.toFixed(0)}% below that.` + (use === '' ? ` We've assumed up to 10 GB, because ${Math.round(BBP.cons['0'] + BBP.cons['0-2'] + BBP.cons['2-5'] + BBP.cons['5-10'])}% of pay-monthly customers use less than that.` : '');
      }
      pill.className = 'verdict-pill ' + band;
      pill.textContent = band === 'bad' ? 'Worth checking' : band === 'good' ? 'Good deal' : 'About typical';
      $('#mob-title').textContent = title; $('#mob-lede').textContent = lede;
      const la = oc && BBOC[oc] ? BBLA[BBOC[oc]] : null;
      $('#mob-cov-h').textContent = la ? `Coverage in ${laName(la.name)}` : 'Coverage where you live';
      if (la && la.m4_all_in != null) {
        $('#mob-cov').innerHTML = '<div class="ck2-bars">' + [['Good 4G indoors, all four networks', la.m4_all_in], ['Good 4G indoors, at least one', la.m4_any_in], ['5G outdoors, at least one', la.m5_any_out]].map(([l, v]) => bar(l, v / 100, 1, '', false)).join('') + '</div>';
        $('#mob-cov-s').innerHTML = `Share of homes in the council area (Ofcom, January 2026). <a href="/broadband/${laName(la.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}/">More for ${esc(laName(la.name))}</a>`;
      } else {
        $('#mob-cov').innerHTML = `<p class="muted">${oc ? 'We couldn\'t find that postcode district.' : 'Add the first half of your postcode to see how well the networks cover your area.'}</p>`;
        $('#mob-cov-s').textContent = '';
      }
      const todo = [];
      if (use === '') todo.push(`<li><b>Check how much data you use.</b> It's in your phone's settings (mobile data) or your provider's app. ${BBP.util['0-20'].toFixed(0)}% of pay-monthly customers use less than a fifth of their allowance.</li>`);
      if (con !== 'in') todo.push('<li><b>Out of contract?</b> Text PAC to 65075 for a code to switch and keep your number, or STAC to 75075 to leave without keeping it. Your new provider does the rest, usually within a working day.</li>');
      else todo.push('<li><b>Note when your contract ends.</b> Your provider must tell you shortly before, and switching is free from then on. Text INFO to 85075 for your end date and any early exit fee.</li>');
      todo.push(`<li><b>Smaller brands use the same masts.</b> Every UK mobile brand runs on one of the big networks (EE, O2, Vodafone or Three), so ${la && la.m4_all_in >= 90 ? `with ${Math.round(la.m4_all_in)}% of homes here covered indoors by all four, a cheaper brand should work as well` : 'check coverage for your own address on the network a cheaper brand uses, then it should work the same'}.</li>`);
      if (type === 'phone') todo.push('<li><b>Next phone:</b> compare the total cost of a phone contract with buying the phone outright (or on a 0% plan) plus SIM only. Ofcom\'s figures show the second is often cheaper.</li>');
      $('#mob-todo').innerHTML = todo.join('');
      show($('#mob-result'));
    });
  }
})();
