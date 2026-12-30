// Paying Fair charts: reads JSON from <canvas data-chart>, draws with Chart.js.
(() => {
  if (!window.Chart) return;
  const css = getComputedStyle(document.documentElement);
  const v = n => css.getPropertyValue(n).trim();
  const INK = v('--ink') || '#0a231a', INK3 = v('--ink-3') || '#5f7268', LINE = v('--line') || '#e4dfd2';
  const BAR = '#1d7354', BAND = '#9fdcb6', DOT = '#0f3d2e', HI = '#ff6a4d';
  const gbp = n => (n < 0 ? '\u2212' : '') + '£' + Math.abs(Math.round(n)).toLocaleString('en-GB');
  Chart.defaults.font.family = '"Atkinson Hyperlegible", system-ui, sans-serif';
  Chart.defaults.font.size = 13;
  Chart.defaults.color = INK3;
  const tip = { backgroundColor: '#0a231a', titleFont: { family: '"IBM Plex Mono", monospace', weight: '600' }, bodyFont: { family: '"IBM Plex Mono", monospace' }, padding: 12, cornerRadius: 10, displayColors: false };
  const grid = { color: LINE, drawTicks: false }, noGrid = { display: false };
  const mono = { family: '"IBM Plex Mono", monospace', size: 12 };

  function build(cv) {
    const d = JSON.parse(cv.dataset.chart);
    let cfg;
    if (d.kind === 'div') {
      const sg = n => (n > 0 ? '+' : n < 0 ? '\u2212' : '') + gbp(Math.abs(n));
      cfg = { type: 'bar', data: { labels: d.labels, datasets: [{ data: d.values, backgroundColor: d.values.map(x => x > 0 ? HI : BAR), borderRadius: 4, borderSkipped: 'start', barPercentage: .72, categoryPercentage: .9 }] },
        options: { indexAxis: 'y', maintainAspectRatio: false, animation: { duration: 900, easing: 'easeOutQuart' },
          scales: { x: { grid: { color: c => c.tick.value === 0 ? INK3 : LINE, drawTicks: false }, border: { display: false }, ticks: { callback: sg, font: mono, padding: 8 } }, y: { grid: noGrid, border: { display: false }, ticks: { color: INK, padding: 6 } } },
          plugins: { legend: { display: false }, tooltip: { ...tip, callbacks: { label: c => `${gbp(d.abs[c.dataIndex])} a year (${sg(c.raw)} vs average)` } } } } };
    } else if (d.kind === 'hbar') {
      cfg = { type: 'bar', data: { labels: d.labels, datasets: [{ data: d.values, backgroundColor: d.labels.map((l, i) => i === d.hi ? HI : BAR), borderRadius: 4, borderSkipped: 'start', barPercentage: .72, categoryPercentage: .9 }] },
        options: { indexAxis: 'y', maintainAspectRatio: false, animation: { duration: 900, easing: 'easeOutQuart' },
          scales: { x: { grid, border: { display: false }, ticks: { callback: gbp, font: mono, padding: 8 }, min: d.min }, y: { grid: noGrid, border: { display: false }, ticks: { color: INK, padding: 6 } } },
          plugins: { legend: { display: false }, tooltip: { ...tip, callbacks: { label: c => `${gbp(c.raw)} a year${d.note ? ', ' + d.note : ''}` } } } } };
    } else if (d.kind === 'range') {
      cfg = { type: 'bar', data: { labels: d.labels, datasets: [
          { type: 'scatter', label: 'Typical', data: d.mid.map((m, i) => ({ x: d.labels[i], y: m })), backgroundColor: DOT, borderColor: '#fffdf8', borderWidth: 2, pointRadius: 7, pointHoverRadius: 9, order: 0 },
          { label: 'Middle half', data: d.lo.map((l, i) => [l, d.hi[i]]), backgroundColor: BAND, borderRadius: 6, borderSkipped: false, barPercentage: .5, order: 1 } ] },
        options: { maintainAspectRatio: false, animation: { duration: 900, easing: 'easeOutQuart' }, interaction: { mode: 'index', intersect: false },
          scales: { x: { type: 'category', grid: noGrid, border: { display: false }, ticks: { color: INK, maxRotation: 0, autoSkip: false, font: { size: 12 } } }, y: { grid, border: { display: false }, ticks: { callback: gbp, font: mono, padding: 8, maxTicksLimit: 6 } } },
          plugins: { legend: { display: false }, tooltip: { ...tip, callbacks: { title: c => c[0].label, label: c => c.dataset.type === 'scatter' ? `Typical  ${gbp(c.raw.y)}` : `Middle half  ${gbp(c.raw[0])} to ${gbp(c.raw[1])}` } } } } };
    }
    if (cfg) new Chart(cv, cfg);
  }
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { build(e.target); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
  document.querySelectorAll('canvas[data-chart]').forEach(c => io.observe(c));
})();
