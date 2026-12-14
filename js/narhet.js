/* Närhetsmatris (Position lens). Party-by-party closeness in STATED positions,
   computed from data/positions.json. Pure compute part (node + browser) and a
   renderer that only touches the DOM when mount() is called.
   closeness = 100 - mean |posA - posB| over comparable topics (both present,
   finite, neither unclear). n < MIN_N gives no value. Never a percentage. */
(function (w) {
  'use strict';
  var MIN_N = 3;
  var BIN_EDGES = [40, 55, 70, 85];          // fixed bins: <40, 40-54, 55-69, 70-84, 85+
  var STORE_KEY = 'val26.narhet.open';

  // ---------- compute (pure) ----------
  function topicsFor(data, scope) {
    var out = [];
    data.areas.forEach(function (a) {
      if (scope === 'all' || a.id === scope) out = out.concat(a.topics);
    });
    return out;
  }

  function usable(e) {
    return !!e && typeof e.position === 'number' && isFinite(e.position) && e.unclear !== true;
  }

  function pair(topics, a, b) {
    var n = 0, sum = 0;
    topics.forEach(function (t) {
      var pa = t.positions && t.positions[a], pb = t.positions && t.positions[b];
      if (usable(pa) && usable(pb)) { n++; sum += Math.abs(pa.position - pb.position); }
    });
    return { n: n, N: topics.length, value: n >= MIN_N ? 100 - sum / n : null };
  }

  function matrix(data, scope, order) {
    var topics = topicsFor(data, scope), cells = {};
    order.forEach(function (a) {
      order.forEach(function (b) { if (a !== b) cells[a + '|' + b] = pair(topics, a, b); });
    });
    return { N: topics.length, cells: cells };
  }

  function bin(v) {
    var r = Math.round(v), i = 0;
    while (i < BIN_EDGES.length && r >= BIN_EDGES[i]) i++;
    return i + 1;
  }

  // ---------- copy ----------
  function countLine(N, scopeLabel) {
    return 'Baserat på ' + N + ' frågor i ' + scopeLabel + '. Otydliga positioner räknas inte.';
  }
  function detailLine(nameA, nameB, c) {
    if (c.value === null) {
      return nameA + ' och ' + nameB + ': för få jämförbara frågor (' + c.n + ' av ' + c.N + ') för att visa ett värde.';
    }
    return nameA + ' och ' + nameB + ': närhet ' + Math.round(c.value) + '. Baserat på ' + c.n + ' av ' + c.N + ' frågor.';
  }
  var DEFAULT_DETAIL = 'Tryck på en ruta för att se underlaget.';

  // ---------- renderer (DOM only inside mount) ----------
  function mount(host, data, opts) {
    var d = w.document, V = w.VAL26, CS = w.CompareState;
    var order = V.PARTY_ORDER;
    var areaId = opts.areaId, scope = 'all';
    var tableWrap, countEl, liveEl, segAll, segArea, headBtns = [], cellBtns = [];

    function el(tag, cls, text) {
      var e = d.createElement(tag);
      if (cls) e.className = cls;
      if (text != null) e.textContent = text;
      return e;
    }
    function areaName() {
      var a = data.areas.filter(function (x) { return x.id === areaId; })[0];
      return a ? a.name : areaId;
    }
    function readOpen() {
      try { return w.sessionStorage.getItem(STORE_KEY) !== '0'; } catch (e) { return true; }
    }
    function writeOpen(v) {
      try { w.sessionStorage.setItem(STORE_KEY, v ? '1' : '0'); } catch (e) {}
    }

    var card = el('details', 'pos-topic nh');
    card.open = readOpen();
    card.addEventListener('toggle', function () { writeOpen(card.open); });
    var summary = el('summary', 'nh__title', 'Hur nära står partierna varandra?');
    summary.id = 'nh-title';
    card.appendChild(summary);

    card.appendChild(el('p', 'nh__intro', 'Varje ruta visar hur nära två partier ligger varandra i sina ' +
      'uttalade positioner, på en skala från 0 till 100. Ju mörkare ruta, desto närmare. Måttet bygger ' +
      'på redaktionens skalvärden och säger inget om hur partierna röstar.'));

    var seg = el('div', 'nh-seg');
    segAll = el('button', 'nh-seg__btn', 'Alla områden');
    segArea = el('button', 'nh-seg__btn');
    [segAll, segArea].forEach(function (b, i) {
      b.type = 'button';
      b.addEventListener('click', function () { setScope(i === 0 ? 'all' : 'area'); });
      seg.appendChild(b);
    });
    card.appendChild(seg);

    countEl = el('p', 'nh__count');
    card.appendChild(countEl);
    tableWrap = el('div', 'nh__wrap');
    card.appendChild(tableWrap);
    liveEl = el('p', 'nh__detail', DEFAULT_DETAIL);
    liveEl.setAttribute('aria-live', 'polite');
    card.appendChild(liveEl);
    card.appendChild(buildLegend());
    host.appendChild(card);

    function buildLegend() {
      var lg = el('div', 'nh-legend');
      lg.appendChild(el('span', 'nh-legend__label', 'Längre ifrån'));
      var sw = el('span', 'nh-legend__sw');
      sw.setAttribute('aria-hidden', 'true');
      for (var i = 1; i <= 5; i++) sw.appendChild(el('span', 'nh-b' + i));
      lg.appendChild(sw);
      lg.appendChild(el('span', 'nh-legend__label', 'Närmare'));
      return lg;
    }

    function headButton(code) {
      var b = el('button', 'nh-head', code);
      b.type = 'button';
      b.title = V.partyName(code);
      b.style.background = V.partyColor(code);
      b.style.color = V.partyText(code);
      b.setAttribute('data-party', code);
      b.addEventListener('click', function () { CS.toggle(code); });
      headBtns.push(b);
      return b;
    }

    function cellButton(a, b, c) {
      var sentence = detailLine(V.partyName(a), V.partyName(b), c);
      var btn = el('button', 'nh-cell');
      btn.type = 'button';
      btn.setAttribute('aria-label', sentence);
      btn.setAttribute('data-row', a);
      btn.setAttribute('data-col', b);
      if (c.value === null) {
        btn.classList.add('nh-few');
        btn.appendChild(el('span', 'nh-few__dot')).setAttribute('aria-hidden', 'true');
      } else {
        btn.classList.add('nh-b' + bin(c.value));
        btn.textContent = String(Math.round(c.value));
      }
      btn.addEventListener('click', function () { liveEl.textContent = sentence; });
      cellBtns.push(btn);
      return btn;
    }

    function renderTable() {
      var m = matrix(data, scope === 'all' ? 'all' : areaId, order);
      headBtns = []; cellBtns = [];
      var table = el('table', 'nh-table');
      table.setAttribute('aria-labelledby', 'nh-title');
      var thead = el('thead'), hr = el('tr');
      hr.appendChild(el('td', 'nh-corner'));
      order.forEach(function (p) {
        var th = el('th'); th.scope = 'col'; th.appendChild(headButton(p)); hr.appendChild(th);
      });
      thead.appendChild(hr); table.appendChild(thead);
      var tbody = el('tbody');
      order.forEach(function (a) {
        var tr = el('tr'), th = el('th');
        th.scope = 'row'; th.appendChild(headButton(a)); tr.appendChild(th);
        order.forEach(function (b) {
          var td = el('td');
          if (a === b) td.className = 'nh-diag';
          else td.appendChild(cellButton(a, b, m.cells[a + '|' + b]));
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      tableWrap.innerHTML = '';
      tableWrap.appendChild(table);
      countEl.textContent = countLine(m.N, scope === 'all' ? 'alla områden' : areaName().toLowerCase());
      applySelection();
    }

    function applySelection() {
      var sel = CS.get(), has = sel.length > 0;
      headBtns.forEach(function (b) {
        var on = sel.indexOf(b.getAttribute('data-party')) !== -1;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.classList.toggle('is-dimmed', has && !on);
      });
      cellBtns.forEach(function (b) {
        var hit = sel.indexOf(b.getAttribute('data-row')) !== -1 || sel.indexOf(b.getAttribute('data-col')) !== -1;
        b.classList.toggle('is-dimmed', has && !hit);
      });
    }

    function syncSeg() {
      segArea.textContent = areaName();
      segAll.setAttribute('aria-pressed', scope === 'all' ? 'true' : 'false');
      segArea.setAttribute('aria-pressed', scope === 'area' ? 'true' : 'false');
      segAll.classList.toggle('is-active', scope === 'all');
      segArea.classList.toggle('is-active', scope === 'area');
    }

    function setScope(s) {
      if (s === scope) return;
      scope = s;
      liveEl.textContent = DEFAULT_DETAIL;
      syncSeg(); renderTable();
    }

    function setArea(id) {
      areaId = id;
      syncSeg();
      if (scope === 'area') { liveEl.textContent = DEFAULT_DETAIL; renderTable(); }
    }

    syncSeg(); renderTable();
    return { setArea: setArea, applySelection: applySelection };
  }

  var api = {
    MIN_N: MIN_N, topicsFor: topicsFor, pair: pair, matrix: matrix, bin: bin,
    detailLine: detailLine, countLine: countLine, mount: mount
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (w) w.VAL26Narhet = api;
})(typeof window !== 'undefined' ? window : null);
