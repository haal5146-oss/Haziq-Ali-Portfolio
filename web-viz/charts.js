// Product pricing and margin: three bar charts built from one CSV (web-viz/products.csv).
// Chart 1 is plain SVG, chart 2 is plain Canvas, chart 3 uses Chart.js.
// In every chart the answer is orange and everything else is grey, like the Power BI page.
(function () {
  'use strict';

  var css = getComputedStyle(document.documentElement);
  var C = {
    ink: css.getPropertyValue('--ink').trim() || '#121211',
    inkSoft: css.getPropertyValue('--ink-soft').trim() || '#2E2E2C',
    muted: css.getPropertyValue('--muted').trim() || '#5E5E59',
    line: css.getPropertyValue('--line').trim() || '#DEDDD6',
    paper: css.getPropertyValue('--paper').trim() || '#FAFAF7',
    bar: '#C9C8C1',
    hi: '#E0662F'
  };
  var SANS = "'Geist', -apple-system, 'Helvetica Neue', Arial, sans-serif";
  var SVGNS = 'http://www.w3.org/2000/svg';

  var money = function (n) { return '$' + Math.round(n).toLocaleString('en-US'); };
  var pct = function (n) { return n.toFixed(1) + '%'; };
  var median = function (list) {
    var s = list.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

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
      return row;
    });
  }

  // ---- Shared tooltip: a title, a subtitle and label/value rows ----
  function makeTip(host) {
    var tip = document.createElement('div');
    tip.className = 'viz-tip';
    tip.hidden = true;
    host.appendChild(tip);
    return {
      show: function (title, sub, rows, x, y) {
        tip.innerHTML = '<strong>' + title + '</strong>' + (sub ? '<span>' + sub + '</span>' : '') +
          '<dl>' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl>';
        tip.hidden = false;
        var w = host.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
        var left = x + 16 + tw > w ? x - tw - 16 : x + 16;
        tip.style.left = Math.max(0, left) + 'px';
        tip.style.top = Math.max(0, y - th / 2) + 'px';
      },
      hide: function () { tip.hidden = true; }
    };
  }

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
  // 1. SVG: average gross margin by category against the catalog median
  // =========================================================
  function marginByCategory(rows) {
    var host = document.getElementById('viz-svg');
    var tip = makeTip(host);
    var singles = rows.filter(function (r) { return r.configuration === 'Single item'; });
    var med = median(singles.map(function (r) { return r.margin; }));

    var groups = {};
    rows.filter(function (r) { return r.configuration !== 'Paired with a desk'; })
      .forEach(function (r) { (groups[r.category] = groups[r.category] || []).push(r); });
    var cats = Object.keys(groups).map(function (name) {
      var g = groups[name];
      var avg = g.reduce(function (s, r) { return s + r.margin; }, 0) / g.length;
      return { name: name, rows: g, avg: avg,
        lo: Math.min.apply(null, g.map(function (r) { return r.margin; })),
        hi: Math.max.apply(null, g.map(function (r) { return r.margin; })) };
    }).sort(function (a, b) { return b.avg - a.avg; });
    var worst = cats[cats.length - 1];

    function el(name, attrs, parent) {
      var n = document.createElementNS(SVGNS, name);
      for (var k in attrs) n.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(n);
      return n;
    }
    function text(parent, str, attrs) {
      var t = el('text', Object.assign({ 'font-family': SANS, 'font-size': 13, fill: C.ink }, attrs), parent);
      t.textContent = str;
      return t;
    }

    function draw() {
      host.querySelectorAll('svg').forEach(function (s) { s.remove(); });
      var W = host.clientWidth;
      var narrow = W < 560;
      var labelW = narrow ? 100 : 140;
      var rowH = 46, top = 40, axisH = 56;
      var H = top + cats.length * rowH + axisH;
      var x0 = labelW, x1 = W - (narrow ? 64 : 120);
      var x = function (m) { return x0 + m / 80 * (x1 - x0); };

      var svg = el('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-labelledby': 'viz-svg-title' });
      el('title', { id: 'viz-svg-title' }, svg).textContent = 'Bar chart of average gross margin by category. ' +
        cats.map(function (c) { return c.name + ' ' + pct(c.avg); }).join(', ') + '. Catalog median ' + pct(med) + '.';

      // grid and axis
      for (var m = 0; m <= 80; m += 20) {
        el('line', { x1: x(m), x2: x(m), y1: top - 6, y2: H - axisH + 4, stroke: C.line }, svg);
        text(svg, m + '%', { x: x(m), y: H - axisH + 24, 'text-anchor': 'middle', fill: C.muted });
      }
      text(svg, 'Average gross margin (profit as a share of the selling price)', { x: (x0 + x1) / 2, y: H - 6, 'text-anchor': 'middle', fill: C.inkSoft });

      // catalog median reference line, labelled at the top
      el('line', { x1: x(med), x2: x(med), y1: top - 6, y2: H - axisH + 4, stroke: C.ink, 'stroke-width': 1.5, 'stroke-dasharray': '5 4', 'pointer-events': 'none' }, svg);
      text(svg, 'Typical margin (median) ' + pct(med), { x: x(med), y: top - 14, 'text-anchor': 'middle', 'font-weight': 500 });

      cats.forEach(function (cat, i) {
        var y = top + i * rowH;
        var isWorst = cat === worst;
        var g = el('g', { tabindex: 0, 'aria-label': cat.name + ', ' + pct(cat.avg) + ' average margin' }, svg);
        text(g, cat.name, { x: 0, y: y + rowH / 2 + 5, 'font-weight': isWorst ? 600 : 400 });
        var bar = el('rect', { x: x0, y: y + 10, width: x(cat.avg) - x0, height: rowH - 20, rx: 2,
          fill: isWorst ? C.hi : C.bar }, g);
        // value label on a paper chip so the median line never runs through it
        el('rect', { x: x(cat.avg) + 4, y: y + rowH / 2 - 9, width: 52, height: 18, fill: C.paper }, g);
        text(g, pct(cat.avg), { x: x(cat.avg) + 8, y: y + rowH / 2 + 5, 'font-weight': isWorst ? 600 : 500 });
        var hit = el('rect', { x: 0, y: y, width: W, height: rowH, fill: 'transparent' }, g);
        function on() {
          bar.setAttribute('fill', isWorst ? '#C4501F' : '#A9A8A1');
          tip.show(cat.name, cat.rows.length + ' products and set sizes', [
            ['Average margin', pct(cat.avg)],
            ['Lowest', pct(cat.lo)],
            ['Highest', pct(cat.hi)],
            ['Gap to median', (cat.avg - med >= 0 ? '+' : '') + (cat.avg - med).toFixed(1) + ' pts']
          ], x(cat.avg), y + rowH / 2);
        }
        function off() { bar.setAttribute('fill', isWorst ? C.hi : C.bar); tip.hide(); }
        hit.addEventListener('mouseenter', on);
        hit.addEventListener('mouseleave', off);
        g.addEventListener('focus', on);
        g.addEventListener('blur', off);
      });

      host.insertBefore(svg, host.firstChild);
    }

    draw();
    onResize(draw);

    fillTable('table-svg', cats, [
      ['Category', function (c) { return c.name; }],
      ['Items', function (c) { return c.rows.length; }],
      ['Average margin', function (c) { return pct(c.avg); }],
      ['Gap to median', function (c) { return (c.avg - med >= 0 ? '+' : '') + (c.avg - med).toFixed(1) + ' pts'; }]
    ]);
  }

  // =========================================================
  // 2. Canvas: office chair gross profit today vs at the store's typical margin from chart 1
  // =========================================================
  function officeRepricing(rows) {
    var host = document.getElementById('viz-canvas');
    var canvas = host.querySelector('canvas');
    var ctx = canvas.getContext('2d');
    var tip = makeTip(host);
    // the same typical margin chart 1 draws: the median of every single item
    var TARGET = median(rows.filter(function (r) { return r.configuration === 'Single item'; }).map(function (r) { return r.margin; }));
    var chairs = rows.filter(function (r) { return r.category === 'Office chair' && r.configuration === 'Single item'; })
      .map(function (r) {
        var newPrice = r.cost / (1 - TARGET / 100);
        return { r: r, newPrice: newPrice, newProfit: newPrice - r.cost, extra: newPrice - r.price, rise: (newPrice / r.price - 1) * 100 };
      })
      .sort(function (a, b) { return b.extra - a.extra; });
    var bars = [];

    function draw() {
      var dpr = window.devicePixelRatio || 1;
      var W = host.clientWidth;
      var narrow = W < 560;
      var L = narrow ? 84 : 110, R = narrow ? 56 : 80, T = 44, B = 56, rowH = 50;
      var H = T + chairs.length * rowH + B;
      canvas.width = W * dpr; canvas.height = H * dpr;
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var max = Math.ceil((Math.max.apply(null, chairs.map(function (c) { return c.newProfit; })) + 40) / 50) * 50;
      var x = function (v) { return L + v / max * (W - L - R); };

      // legend
      ctx.font = '13px ' + SANS;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = C.bar; ctx.fillRect(L, 10, 14, 14);
      ctx.fillStyle = C.inkSoft; ctx.fillText('Gross profit per sale today', L + 22, 17);
      var lx = L + 22 + ctx.measureText('Gross profit per sale today').width + 24;
      ctx.fillStyle = C.hi; ctx.fillRect(lx, 10, 14, 14);
      ctx.fillStyle = C.inkSoft; ctx.fillText('Extra at the typical ' + pct(TARGET) + ' margin', lx + 22, 17);

      // grid
      ctx.strokeStyle = C.line; ctx.lineWidth = 1;
      ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (var v = 0; v <= max; v += 50) {
        ctx.beginPath(); ctx.moveTo(Math.round(x(v)) + 0.5, T - 6); ctx.lineTo(Math.round(x(v)) + 0.5, H - B + 4); ctx.stroke();
        ctx.fillText(money(v), x(v), H - B + 12);
      }
      ctx.fillStyle = C.inkSoft;
      ctx.textBaseline = 'bottom';
      ctx.fillText('Gross profit per chair sold', (L + W - R) / 2, H - 2);

      bars = [];
      chairs.forEach(function (c, i) {
        var y = T + i * rowH + 10, h = rowH - 20;
        // today
        ctx.fillStyle = C.bar;
        ctx.fillRect(x(0), y, x(c.r.profit) - x(0), h);
        // the extra, with a 2px paper gap between the segments
        ctx.fillStyle = C.hi;
        ctx.fillRect(x(c.r.profit) + 2, y, x(c.newProfit) - x(c.r.profit) - 2, h);
        // labels
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'right';
        ctx.fillStyle = C.ink;
        ctx.font = '13px ' + SANS;
        ctx.fillText(c.r.product, L - 10, y + h / 2);
        ctx.textAlign = 'left';
        ctx.font = '600 13px ' + SANS;
        ctx.fillText('+' + money(c.extra), x(c.newProfit) + 8, y + h / 2);
        ctx.font = '13px ' + SANS;
        bars.push({ c: c, y0: y - 10, y1: y + h + 10, xEnd: x(c.newProfit) });
      });
    }

    canvas.addEventListener('mousemove', function (e) {
      var rect = canvas.getBoundingClientRect();
      var my = e.clientY - rect.top;
      var b = bars.filter(function (b) { return my >= b.y0 && my < b.y1; })[0];
      if (!b) { tip.hide(); return; }
      var c = b.c;
      tip.show(c.r.product, 'Office chair', [
        ['Price today', money(c.r.price)],
        ['Cost', money(c.r.cost)],
        ['Profit today', money(c.r.profit) + ' (' + pct(c.r.margin) + ')'],
        ['Price at ' + pct(TARGET), money(c.newPrice) + ' (+' + Math.round(c.rise) + '%)'],
        ['Profit at ' + pct(TARGET), money(c.newProfit)]
      ], Math.min(b.xEnd, e.clientX - rect.left), (b.y0 + b.y1) / 2);
    });
    canvas.addEventListener('mouseleave', function () { tip.hide(); });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Stacked bar chart of gross profit per office chair today and the extra profit at the typical ' + pct(TARGET) + ' margin. ' +
      chairs.map(function (c) { return c.r.product + ' ' + money(c.r.profit) + ' plus ' + money(c.extra); }).join(', ') + '.');

    draw();
    onResize(draw);

    fillTable('table-canvas', chairs, [
      ['Chair', function (c) { return c.r.product; }],
      ['Price today', function (c) { return money(c.r.price); }],
      ['Margin today', function (c) { return pct(c.r.margin); }],
      ['Price at ' + pct(TARGET), function (c) { return money(c.newPrice); }],
      ['Price rise', function (c) { return '+' + Math.round(c.rise) + '%'; }],
      ['Extra profit', function (c) { return money(c.extra); }]
    ]);
  }

  // =========================================================
  // 3. Chart.js: average margin by category once office chairs are repriced, and the next weakest category
  // =========================================================
  function nextFocus(rows) {
    if (!window.Chart) return;
    var canvas = document.querySelector('#viz-lib canvas');
    var singles = rows.filter(function (r) { return r.configuration === 'Single item'; });
    var typical = median(singles.map(function (r) { return r.margin; }));
    // office chairs move to the typical margin from chart 01; everything else keeps its margin
    var fixed = function (r) { return r.category === 'Office chair' ? typical : r.margin; };
    var newTypical = median(singles.map(fixed));
    var groups = {};
    rows.forEach(function (r) { (groups[r.category] = groups[r.category] || []).push(r); });
    var cats = Object.keys(groups).map(function (name) {
      var g = groups[name];
      var avg = function (f) { return g.reduce(function (s, r) { return s + f(r); }, 0) / g.length; };
      return { name: name, n: g.length, today: avg(function (r) { return r.margin; }), after: avg(fixed) };
    }).sort(function (a, b) { return b.after - a.after; });
    var weakest = cats[cats.length - 1];

    var marks = {
      id: 'marks',
      afterDatasetsDraw: function (chart) {
        var ctx = chart.ctx, xs = chart.scales.x, area = chart.chartArea;
        ctx.save();
        var tx = xs.getPixelForValue(newTypical);
        ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(tx, area.top); ctx.lineTo(tx, area.bottom); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '500 13px ' + SANS; ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText('Typical margin after the fix ' + pct(newTypical), tx, area.top - 4);
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        chart.getDatasetMeta(1).data.forEach(function (bar, i) {
          var c = cats[i];
          var txt = pct(c.after) + (c.after !== c.today ? '  (was ' + pct(c.today) + ')' : '');
          ctx.font = (c === weakest ? '600 ' : '') + '13px ' + SANS;
          var w = ctx.measureText(txt).width;
          ctx.fillStyle = C.paper; ctx.fillRect(bar.x + 3, bar.y - 9, w + 6, 18);
          ctx.fillStyle = C.ink; ctx.fillText(txt, bar.x + 6, bar.y);
        });
        ctx.restore();
      }
    };

    Chart.defaults.font.family = SANS;
    Chart.defaults.font.size = 13;
    Chart.defaults.color = C.muted;

    new Chart(canvas, {
      type: 'bar',
      data: {
        labels: cats.map(function (c) { return c.name; }),
        datasets: [
          { label: 'Average margin', data: cats.map(function (c) { return c.today; }),
            backgroundColor: cats.map(function (c) { return c === weakest ? C.hi : C.bar; }), barPercentage: 0.7 },
          { label: 'Added by the new office chair price', data: cats.map(function (c) { return c.after - c.today; }),
            backgroundColor: '#8F8E88', barPercentage: 0.7 }
        ]
      },
      plugins: [marks, { id: 'legendGap', beforeInit: function (chart) {
        var fit = chart.legend.fit;
        chart.legend.fit = function () { fit.bind(chart.legend)(); this.height += 26; };
      } }],
      options: {
        indexAxis: 'y',
        maintainAspectRatio: false,
        layout: { padding: { right: 130 } },
        plugins: {
          legend: { position: 'top', align: 'start', labels: { boxWidth: 14, boxHeight: 14, color: C.inkSoft, padding: 16,
            generateLabels: function () {
              return [
                { text: 'Lowest margin after the fix', fillStyle: C.hi, strokeStyle: C.hi, lineWidth: 0 },
                { text: 'Average margin', fillStyle: C.bar, strokeStyle: C.bar, lineWidth: 0 },
                { text: 'Added by the new office chair price', fillStyle: '#8F8E88', strokeStyle: '#8F8E88', lineWidth: 0 }
              ];
            } } },
          tooltip: {
            backgroundColor: C.ink, titleColor: C.paper, bodyColor: C.paper, padding: 12, cornerRadius: 2,
            displayColors: false, titleFont: { weight: '500' },
            filter: function (item) { return item.datasetIndex === 0; },
            callbacks: {
              title: function (items) { return cats[items[0].dataIndex].name; },
              label: function (item) {
                var c = cats[item.dataIndex];
                var out = [c.n + ' products and set sizes', 'Average margin ' + pct(c.after),
                  'Gap to typical ' + (c.after - newTypical >= 0 ? '+' : '') + (c.after - newTypical).toFixed(1) + ' pts'];
                if (c.after !== c.today) out.splice(2, 0, 'Today ' + pct(c.today));
                return out;
              }
            }
          }
        },
        scales: {
          x: { stacked: true, min: 0, max: 80, ticks: { stepSize: 20, callback: function (v) { return v + '%'; } },
            title: { display: true, text: 'Average gross margin (profit as a share of the selling price)', color: C.inkSoft },
            grid: { color: C.line }, border: { display: false } },
          y: { stacked: true, grid: { display: false }, border: { color: C.line },
            ticks: { color: C.ink, font: function (c) { return { weight: c.index === cats.length - 1 ? '600' : '400' }; } } }
        }
      }
    });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Bar chart of average gross margin by category with office chairs repriced to the typical margin. ' +
      cats.map(function (c) { return c.name + ' ' + pct(c.after); }).join(', ') + '. Typical margin after the fix ' + pct(newTypical) + '.');

    fillTable('table-lib', cats, [
      ['Category', function (c) { return c.name; }],
      ['Margin today', function (c) { return pct(c.today); }],
      ['After the office chair fix', function (c) { return pct(c.after); }],
      ['Gap to typical', function (c) { return (c.after - newTypical >= 0 ? '+' : '') + (c.after - newTypical).toFixed(1) + ' pts'; }]
    ]);
  }

  // Charts start hidden inside the pop-up sections, so redraw at the real width whenever the dialog opens.
  var dialog = document.querySelector('.case-modal');
  if (dialog && window.MutationObserver) {
    new MutationObserver(function () {
      if (dialog.open) window.dispatchEvent(new Event('resize'));
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('click', function (e) {
      if (e.target.closest('[data-modal-prev],[data-modal-next]')) setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0);
    });
  }

  // ---- Load the CSV once, then draw all three ----
  var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.all([fetch('web-viz/products.csv?v=4').then(function (r) { return r.text(); }), ready])
    .then(function (res) {
      var rows = parseCSV(res[0]);
      marginByCategory(rows);
      officeRepricing(rows);
      nextFocus(rows);
    })
    .catch(function () {
      document.querySelectorAll('.viz').forEach(function (v) {
        v.insertAdjacentHTML('beforeend', '<p class="viz-error">The data could not load. Open this page through a web server, not straight from the file.</p>');
      });
    });
})();
