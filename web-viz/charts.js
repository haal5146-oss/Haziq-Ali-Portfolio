// Product pricing and margin: three charts built from one CSV (web-viz/products.csv).
// Chart 1 is plain SVG, chart 2 is plain Canvas, chart 3 uses Chart.js.
(function () {
  'use strict';

  var css = getComputedStyle(document.documentElement);
  var C = {
    ink: css.getPropertyValue('--ink').trim() || '#121211',
    inkSoft: css.getPropertyValue('--ink-soft').trim() || '#2E2E2C',
    muted: css.getPropertyValue('--muted').trim() || '#5E5E59',
    line: css.getPropertyValue('--line').trim() || '#DEDDD6',
    paper: css.getPropertyValue('--paper').trim() || '#FAFAF7',
    accent: css.getPropertyValue('--accent').trim() || '#004225',
    dot: '#8C8C86'
  };
  var SANS = "'Geist', -apple-system, 'Helvetica Neue', Arial, sans-serif";
  var SVGNS = 'http://www.w3.org/2000/svg';

  var money = function (n) { return '$' + Math.round(n).toLocaleString('en-US'); };
  var pct = function (n) { return n.toFixed(1) + '%'; };

  // ---- CSV ----
  function parseCSV(text) {
    var lines = text.trim().split(/\r?\n/);
    var head = lines.shift().split(',');
    return lines.map(function (line) {
      var cells = line.split(',');
      var row = {};
      head.forEach(function (h, i) { row[h] = cells[i]; });
      row.price = +row.price_usd;
      row.cost = +row.cost_usd;
      row.profit = +row.gross_profit_usd;
      row.margin = +row.gross_margin_pct;
      row.chairs = row.chairs === '' ? null : +row.chairs;
      row.label = row.configuration === 'Single item' ? row.product : row.product + ', ' + row.configuration.toLowerCase();
      return row;
    });
  }

  // ---- Shared tooltip ----
  function makeTip(host) {
    var tip = document.createElement('div');
    tip.className = 'viz-tip';
    tip.hidden = true;
    host.appendChild(tip);
    return {
      show: function (row, x, y) {
        tip.innerHTML = '<strong>' + row.label + '</strong>' +
          '<span>' + row.category + '</span>' +
          '<dl><div><dt>Price</dt><dd>' + money(row.price) + '</dd></div>' +
          '<div><dt>Cost</dt><dd>' + money(row.cost) + '</dd></div>' +
          '<div><dt>Gross profit</dt><dd>' + money(row.profit) + '</dd></div>' +
          '<div><dt>Margin</dt><dd>' + pct(row.margin) + '</dd></div></dl>';
        tip.hidden = false;
        var w = host.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
        var left = x + 16 + tw > w ? x - tw - 16 : x + 16;
        tip.style.left = Math.max(0, left) + 'px';
        tip.style.top = Math.max(0, y - th / 2) + 'px';
      },
      hide: function () { tip.hidden = true; }
    };
  }

  // ---- Data table under each chart ----
  function fillTable(id, rows, cols) {
    var table = document.getElementById(id);
    if (!table) return;
    var html = '<thead><tr>' + cols.map(function (c) { return '<th scope="col">' + c[0] + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) {
      html += '<tr>' + cols.map(function (c) { return '<td>' + c[1](r) + '</td>'; }).join('') + '</tr>';
    });
    table.innerHTML = html + '</tbody>';
  }

  function onResize(fn) {
    var last = 0;
    window.addEventListener('resize', function () {
      cancelAnimationFrame(last);
      last = requestAnimationFrame(fn);
    });
  }

  // =========================================================
  // 1. SVG: gross margin by category (strip plot)
  // =========================================================
  function marginByCategory(rows) {
    var host = document.getElementById('viz-svg');
    var tip = makeTip(host);
    var groups = {};
    rows.forEach(function (r) { (groups[r.category] = groups[r.category] || []).push(r); });
    var cats = Object.keys(groups).map(function (name) {
      var list = groups[name];
      var avg = list.reduce(function (s, r) { return s + r.margin; }, 0) / list.length;
      return { name: name, rows: list, avg: avg };
    }).sort(function (a, b) { return b.avg - a.avg; });

    function el(name, attrs, parent) {
      var n = document.createElementNS(SVGNS, name);
      for (var k in attrs) n.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(n);
      return n;
    }

    function draw() {
      host.querySelectorAll('svg').forEach(function (s) { s.remove(); });
      var W = host.clientWidth;
      var narrow = W < 560;
      var labelW = narrow ? 96 : 150, avgW = narrow ? 52 : 72;
      var rowH = 52, top = 8, axisH = 56;
      var H = top + cats.length * rowH + axisH;
      var x0 = labelW, x1 = W - avgW - 8;
      var lo = 30, hi = 80;
      var x = function (m) { return x0 + (m - lo) / (hi - lo) * (x1 - x0); };

      var svg = el('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img',
        'aria-labelledby': 'viz-svg-title' });
      el('title', { id: 'viz-svg-title' }, svg).textContent =
        'Gross margin of every product, grouped by category. ' + cats.map(function (c) { return c.name + ' averages ' + pct(c.avg); }).join('. ') + '.';

      // grid
      var grid = el('g', {}, svg);
      for (var m = lo; m <= hi; m += 10) {
        el('line', { x1: x(m), x2: x(m), y1: top, y2: H - axisH + 4, stroke: C.line, 'stroke-width': 1 }, grid);
        var t = el('text', { x: x(m), y: H - axisH + 24, 'text-anchor': 'middle', fill: C.muted,
          'font-size': 12, 'font-family': SANS }, grid);
        t.textContent = m + '%';
      }
      var head = el('text', { x: (x0 + x1) / 2, y: H - 4, 'text-anchor': 'middle', fill: C.muted, 'font-size': 12, 'font-family': SANS }, svg);
      head.textContent = 'Gross margin';

      cats.forEach(function (cat, i) {
        var cy = top + i * rowH + rowH / 2;
        var g = el('g', {}, svg);
        if (i > 0) el('line', { x1: 0, x2: W, y1: top + i * rowH, y2: top + i * rowH, stroke: C.line }, g);
        var name = el('text', { x: 0, y: cy + 4, fill: C.ink, 'font-size': narrow ? 13 : 14, 'font-family': SANS }, g);
        name.textContent = cat.name;

        // one dot per product, jittered vertically by a fixed pattern so ties stay visible
        cat.rows.forEach(function (r, j) {
          var dy = [0, -7, 7, -3.5, 3.5][j % 5];
          var dot = el('circle', { cx: x(r.margin), cy: cy + dy, r: 5, fill: C.dot, stroke: C.paper,
            'stroke-width': 2, tabindex: 0, 'aria-label': r.label + ', ' + pct(r.margin) + ' margin' }, g);
          var hit = el('circle', { cx: x(r.margin), cy: cy + dy, r: 11, fill: 'transparent' }, g);
          function on() {
            dot.setAttribute('fill', C.ink);
            dot.setAttribute('r', 6);
            tip.show(r, x(r.margin), cy + dy);
          }
          function off() {
            dot.setAttribute('fill', C.dot);
            dot.setAttribute('r', 5);
            tip.hide();
          }
          hit.addEventListener('mouseenter', on);
          hit.addEventListener('mouseleave', off);
          dot.addEventListener('focus', on);
          dot.addEventListener('blur', off);
        });
        // average marker: an accent rule across the row, value on the right
        el('line', { x1: x(cat.avg), x2: x(cat.avg), y1: cy - 15, y2: cy + 15, stroke: C.accent, 'stroke-width': 2 }, g);
        var av = el('text', { x: W, y: cy + 4, 'text-anchor': 'end', fill: C.ink, 'font-size': 14,
          'font-weight': 500, 'font-family': SANS }, g);
        av.textContent = pct(cat.avg);
      });
      host.insertBefore(svg, host.firstChild);
    }

    draw();
    onResize(draw);

    fillTable('table-svg', cats, [
      ['Category', function (c) { return c.name; }],
      ['Items', function (c) { return c.rows.length; }],
      ['Average margin', function (c) { return pct(c.avg); }],
      ['Lowest', function (c) { return pct(Math.min.apply(null, c.rows.map(function (r) { return r.margin; }))); }],
      ['Highest', function (c) { return pct(Math.max.apply(null, c.rows.map(function (r) { return r.margin; }))); }]
    ]);
  }

  // =========================================================
  // 2. Canvas: price against gross profit per sale (scatter)
  // =========================================================
  function profitPerSale(rows) {
    var host = document.getElementById('viz-canvas');
    var canvas = host.querySelector('canvas');
    var ctx = canvas.getContext('2d');
    var tip = makeTip(host);
    var filter = 'All';
    var hover = null;
    var points = [];
    var box = {};

    var xMax = 3200, yMax = 1600;
    var guides = [40, 60, 75];

    function draw() {
      var dpr = window.devicePixelRatio || 1;
      var W = host.clientWidth;
      var H = Math.round(Math.min(Math.max(W * 0.55, 320), 460));
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      var L = 56, R = 16, T = 12, B = 44;
      box = { L: L, R: W - R, T: T, B: H - B };
      var x = function (v) { return L + v / xMax * (box.R - L); };
      var y = function (v) { return box.B - v / yMax * (box.B - T); };

      ctx.font = '12px ' + SANS;
      ctx.lineWidth = 1;

      // grid and axes
      ctx.strokeStyle = C.line;
      ctx.fillStyle = C.muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (var gy = 0; gy <= yMax; gy += 400) {
        ctx.beginPath(); ctx.moveTo(L, y(gy) + 0.5); ctx.lineTo(box.R, y(gy) + 0.5); ctx.stroke();
        ctx.fillText(money(gy), L - 8, y(gy));
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      var step = W < 520 ? 1000 : 500;
      for (var gx = 0; gx <= xMax; gx += step) ctx.fillText(money(gx), x(gx), box.B + 10);
      ctx.textAlign = 'right';
      ctx.fillText('Price', box.R, box.B + 26);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('Gross profit per sale', L + 6, T);
      ctx.restore();

      // margin guides: gross profit = margin x price, so each is a line from the origin
      ctx.setLineDash([4, 4]);
      guides.forEach(function (g) {
        var endP = Math.min(xMax, yMax / (g / 100));
        ctx.strokeStyle = C.line;
        ctx.beginPath(); ctx.moveTo(x(0), y(0)); ctx.lineTo(x(endP), y(endP * g / 100)); ctx.stroke();
        ctx.fillStyle = C.muted;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        var lp = endP * 0.9;
        ctx.fillText(g + '% margin', x(lp) - 6, y(lp * g / 100) - 2);
      });
      ctx.setLineDash([]);

      // points: the selected category draws last, in ink, so it sits on top
      points = rows.map(function (r) { return { r: r, px: x(r.price), py: y(r.profit) }; });
      var on = function (p) { return filter === 'All' || p.r.category === filter; };
      points.filter(function (p) { return !on(p); }).forEach(function (p) { dot(p, '#CFCEC7', 4); });
      points.filter(on).forEach(function (p) { dot(p, filter === 'All' ? C.dot : C.accent, 5); });
      if (hover) dot(hover, C.ink, 7);
    }

    function dot(p, color, r) {
      ctx.beginPath();
      ctx.arc(p.px, p.py, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = C.paper;
      ctx.stroke();
    }

    function nearest(mx, my) {
      var best = null, bestD = 14 * 14;
      points.forEach(function (p) {
        if (filter !== 'All' && p.r.category !== filter) return;
        var d = (p.px - mx) * (p.px - mx) + (p.py - my) * (p.py - my);
        if (d < bestD) { bestD = d; best = p; }
      });
      return best;
    }

    canvas.addEventListener('mousemove', function (e) {
      var rect = canvas.getBoundingClientRect();
      var p = nearest(e.clientX - rect.left, e.clientY - rect.top);
      if (p === hover) return;
      hover = p;
      draw();
      if (p) tip.show(p.r, p.px, p.py); else tip.hide();
    });
    canvas.addEventListener('mouseleave', function () { hover = null; tip.hide(); draw(); });

    // category filter
    var bar = document.getElementById('filter-canvas');
    var cats = ['All'].concat(Array.from(new Set(rows.map(function (r) { return r.category; }))));
    cats.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = c;
      b.setAttribute('aria-pressed', c === filter);
      b.addEventListener('click', function () {
        filter = c;
        hover = null;
        tip.hide();
        bar.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        draw();
      });
      bar.appendChild(b);
    });

    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Scatter plot of price against gross profit for all ' + rows.length +
      ' products and set sizes, with dashed guides at 40, 60 and 75 percent margin.');

    draw();
    onResize(draw);

    fillTable('table-canvas', rows.slice().sort(function (a, b) { return b.profit - a.profit; }), [
      ['Product', function (r) { return r.label; }],
      ['Category', function (r) { return r.category; }],
      ['Price', function (r) { return money(r.price); }],
      ['Gross profit', function (r) { return money(r.profit); }],
      ['Margin', function (r) { return pct(r.margin); }]
    ]);
  }

  // =========================================================
  // 3. Chart.js: how each added chair moves a dining set's margin
  // =========================================================
  function chairsAndMargin(rows) {
    if (!window.Chart) return;
    var canvas = document.querySelector('#viz-lib canvas');
    var dining = rows.filter(function (r) { return r.table; });
    var tables = Array.from(new Set(dining.map(function (r) { return r.table; })));
    // most configurations first, so the default view has the most to show
    tables.sort(function (a, b) {
      var n = function (t) { return dining.filter(function (r) { return r.table === t; }).length; };
      return n(b) - n(a);
    });
    var current = tables[0];
    var active = -1;

    function datasets(table) {
      var base = dining.filter(function (r) { return r.table === table && r.chairs === 0; })[0];
      var styles = Array.from(new Set(dining.filter(function (r) { return r.table === table && r.chair_style; })
        .map(function (r) { return r.chair_style; })));
      return styles.map(function (s) {
        var pts = dining.filter(function (r) { return r.table === table && r.chair_style === s; })
          .sort(function (a, b) { return a.chairs - b.chairs; });
        pts.unshift(base);
        return { label: s, data: pts.map(function (r) { return { x: r.chairs, y: r.margin, row: r }; }) };
      }).sort(function (a, b) { return b.data[b.data.length - 1].y - a.data[a.data.length - 1].y; });
    }

    function style(sets) {
      sets.forEach(function (d, i) {
        var on = i === active;
        d.borderColor = on ? C.accent : (active === -1 ? C.inkSoft : '#BDBCB5');
        d.pointBackgroundColor = d.borderColor;
        d.pointBorderColor = C.paper;
        d.pointBorderWidth = 2;
        d.pointRadius = 5;
        d.pointHoverRadius = 7;
        d.borderWidth = 2;
        d.tension = 0;
        d.order = on ? 0 : 1;
      });
      return sets;
    }

    // Direct labels at the end of each line, nudged apart so they never overlap.
    var endLabels = {
      id: 'endLabels',
      afterDatasetsDraw: function (chart) {
        var ctx = chart.ctx;
        var items = chart.data.datasets.map(function (d, i) {
          var meta = chart.getDatasetMeta(i);
          var last = meta.data[meta.data.length - 1];
          return { text: d.label, x: last.x, y: last.y, color: i === active ? C.accent : C.ink };
        }).sort(function (a, b) { return a.y - b.y; });
        for (var i = 1; i < items.length; i++) {
          if (items[i].y - items[i - 1].y < 16) items[i].y = items[i - 1].y + 16;
        }
        ctx.save();
        ctx.font = '13px ' + SANS;
        ctx.textBaseline = 'middle';
        items.forEach(function (it) {
          ctx.fillStyle = it.color;
          ctx.fillText(it.text, it.x + 12, it.y);
        });
        ctx.restore();
      }
    };

    Chart.defaults.font.family = SANS;
    Chart.defaults.color = C.muted;

    var chart = new Chart(canvas, {
      type: 'line',
      data: { datasets: style(datasets(current)) },
      plugins: [endLabels],
      options: {
        maintainAspectRatio: false,
        animation: { duration: 300 },
        layout: { padding: { right: 96, top: 8 } },
        interaction: { mode: 'nearest', intersect: false },
        onHover: function (e, els) {
          var next = els.length ? els[0].datasetIndex : -1;
          if (next === active) return;
          active = next;
          style(chart.data.datasets);
          chart.update('none');
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: C.ink,
            titleColor: C.paper,
            bodyColor: C.paper,
            padding: 12,
            cornerRadius: 2,
            displayColors: false,
            titleFont: { weight: '500' },
            callbacks: {
              title: function (items) {
                var r = items[0].raw.row;
                return r.chairs === 0 ? current + ' table only' : current + ' with ' + r.chairs + ' ' + r.chair_style + ' chairs';
              },
              label: function (item) {
                var r = item.raw.row;
                return ['Margin ' + pct(r.margin), 'Price ' + money(r.price), 'Gross profit ' + money(r.profit)];
              }
            }
          }
        },
        scales: {
          x: {
            type: 'linear', min: 0, max: 8,
            afterBuildTicks: function (axis) { axis.ticks = [0, 4, 6, 8].map(function (v) { return { value: v }; }); },
            ticks: { callback: function (v) { return v === 0 ? 'Table only' : v + ' chairs'; } },
            grid: { color: C.line },
            border: { color: C.line }
          },
          y: {
            min: 40, max: 80,
            ticks: { stepSize: 10, callback: function (v) { return v + '%'; } },
            title: { display: true, text: 'Gross margin', color: C.muted },
            grid: { color: C.line },
            border: { display: false }
          }
        }
      }
    });
    canvas.addEventListener('mouseleave', function () {
      active = -1;
      style(chart.data.datasets);
      chart.update('none');
    });

    var bar = document.getElementById('filter-lib');
    tables.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = t;
      b.setAttribute('aria-pressed', t === current);
      b.addEventListener('click', function () {
        current = t;
        active = -1;
        bar.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        chart.data.datasets = style(datasets(t));
        chart.update();
        canvas.setAttribute('aria-label', label());
      });
      bar.appendChild(b);
    });

    function label() {
      return 'Line chart of gross margin for the ' + current + ' table as chairs are added. ' +
        chart.data.datasets.map(function (d) { return d.label + ' chairs end at ' + pct(d.data[d.data.length - 1].y); }).join('. ') + '.';
    }
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label());

    fillTable('table-lib', dining.slice().sort(function (a, b) {
      return a.table.localeCompare(b.table) || (a.chair_style || '').localeCompare(b.chair_style || '') || a.chairs - b.chairs;
    }), [
      ['Table', function (r) { return r.table; }],
      ['Chairs', function (r) { return r.chairs === 0 ? 'Table only' : r.chairs + ' ' + r.chair_style; }],
      ['Price', function (r) { return money(r.price); }],
      ['Gross profit', function (r) { return money(r.profit); }],
      ['Margin', function (r) { return pct(r.margin); }]
    ]);
  }

  // Charts start hidden inside the pop-up sections, so redraw at the real width whenever the dialog opens.
  var dialog = document.querySelector('.case-modal');
  if (dialog && window.MutationObserver) {
    new MutationObserver(function () {
      if (dialog.open) window.dispatchEvent(new Event('resize'));
    }).observe(dialog, { attributes: true, attributeFilter: ['open'], subtree: false });
    dialog.addEventListener('click', function (e) {
      if (e.target.closest('[data-modal-prev],[data-modal-next]')) setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0);
    });
  }

  // ---- Load the CSV once, then draw all three ----
  var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.all([fetch('web-viz/products.csv').then(function (r) { return r.text(); }), ready])
    .then(function (res) {
      var rows = parseCSV(res[0]);
      marginByCategory(rows);
      profitPerSale(rows);
      chairsAndMargin(rows);
    })
    .catch(function () {
      document.querySelectorAll('.viz').forEach(function (v) {
        v.insertAdjacentHTML('beforeend', '<p class="viz-error">The data could not load. Open this page through a web server, not straight from the file.</p>');
      });
    });
})();
