#!/usr/bin/env node
/* Tests for js/narhet.js. Zero dependencies. Exit 0 on pass, 1 on fail.
   Usage: node scripts/test-narhet.js [--print]   (--print: ALL-scope matrix + n) */
'use strict';
var fs = require('fs');
var path = require('path');
var N = require(path.join(__dirname, '..', 'js', 'narhet.js'));

var ORDER = ['V', 'S', 'MP', 'C', 'L', 'KD', 'M', 'SD'];
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || info === undefined ? '' : '  -> ' + info));
  if (!ok) failures++;
}

function topic(id, pos) {
  var positions = {};
  Object.keys(pos).forEach(function (p) {
    var v = pos[p];
    positions[p] = typeof v === 'object' ? v : { position: v, unclear: false };
  });
  return { id: id, positions: positions };
}
function data(topics) { return { areas: [{ id: 'x', topics: topics }] }; }

// 1. 10 vs 30 on three topics -> 80, n = 3
var d1 = data([topic('a', { A: 10, B: 30 }), topic('b', { A: 10, B: 30 }), topic('c', { A: 10, B: 30 })]);
var r1 = N.pair(N.topicsFor(d1, 'all'), 'A', 'B');
check('1 three topics 10 vs 30 gives 80 with n=3', r1.value === 80 && r1.n === 3 && r1.N === 3, JSON.stringify(r1));

// 2. unclear entry excludes the topic and lowers n
var d2 = data([
  topic('a', { A: 10, B: 30 }), topic('b', { A: 10, B: 30 }), topic('c', { A: 10, B: 30 }),
  topic('d', { A: { position: 90, unclear: true }, B: 10 })
]);
var r2 = N.pair(N.topicsFor(d2, 'all'), 'A', 'B');
check('2 unclear entry excluded, n lowered', r2.n === 3 && r2.N === 4 && r2.value === 80, JSON.stringify(r2));

// 3. n below MIN_N gives no value
var d3 = data([topic('a', { A: 10, B: 30 }), topic('b', { A: 10, B: 30 })]);
var r3 = N.pair(N.topicsFor(d3, 'all'), 'A', 'B');
check('3 n below MIN_N gives no value', N.MIN_N === 3 && r3.n === 2 && r3.value === null, JSON.stringify(r3));

// 4. symmetry
var d4 = data([topic('a', { A: 5, B: 77 }), topic('b', { A: 40, B: 12 }), topic('c', { A: 95, B: 50 })]);
var t4 = N.topicsFor(d4, 'all');
var ab = N.pair(t4, 'A', 'B'), ba = N.pair(t4, 'B', 'A');
check('4 compute(A,B) equals compute(B,A)', ab.value === ba.value && ab.n === ba.n, JSON.stringify([ab, ba]));

// 5. topic missing one party's entry is excluded
var d5 = data([
  topic('a', { A: 10, B: 30 }), topic('b', { A: 10, B: 30 }), topic('c', { A: 10, B: 30 }),
  topic('d', { A: 50 })
]);
var r5 = N.pair(N.topicsFor(d5, 'all'), 'A', 'B');
check('5 missing entry excluded', r5.n === 3 && r5.N === 4 && r5.value === 80, JSON.stringify(r5));

// Bins: fixed edges on the rounded value
check('bins fixed edges', [39.4, 39.6, 54, 55, 69, 70, 84, 84.5, 100].map(N.bin).join() === '1,2,2,3,3,4,4,5,5');

// Live data: invariants only
var live = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'positions.json'), 'utf8'));
var scopes = ['all'].concat(live.areas.map(function (a) { return a.id; }));
var rangeOk = true, nOk = true, symOk = true, where = '';
scopes.forEach(function (s) {
  var m = N.matrix(live, s, ORDER);
  ORDER.forEach(function (a) {
    ORDER.forEach(function (b) {
      if (a === b) return;
      var c = m.cells[a + '|' + b], r = m.cells[b + '|' + a];
      if (c.value !== null && !(c.value >= 0 && c.value <= 100)) { rangeOk = false; where = s + ' ' + a + '-' + b; }
      if (c.n > m.N) { nOk = false; where = s + ' ' + a + '-' + b; }
      if (c.value !== r.value || c.n !== r.n) { symOk = false; where = s + ' ' + a + '-' + b; }
    });
  });
});
check('live values within 0..100', rangeOk, where);
check('live n never above topic count', nOk, where);
check('live matrix symmetric', symOk, where);

if (process.argv.indexOf('--print') !== -1) {
  var m = N.matrix(live, 'all', ORDER);
  console.log('\nALL scope, ' + m.N + ' topics. value/n ("-" = n below ' + N.MIN_N + ')');
  console.log(['    '].concat(ORDER.map(function (p) { return ('      ' + p).slice(-7); })).join(''));
  ORDER.forEach(function (a) {
    var row = [('    ' + a).slice(-3) + ' '];
    ORDER.forEach(function (b) {
      if (a === b) { row.push('      .'); return; }
      var c = m.cells[a + '|' + b];
      row.push(('       ' + (c.value === null ? '-' : Math.round(c.value)) + '/' + c.n).slice(-7));
    });
    console.log(row.join(''));
  });
  console.log('\nPairs:');
  var pairs = [];
  ORDER.forEach(function (a, i) {
    ORDER.slice(i + 1).forEach(function (b) {
      var c = m.cells[a + '|' + b];
      pairs.push(a + '-' + b + ' ' + (c.value === null ? '-' : Math.round(c.value)) + '/' + c.n);
    });
  });
  console.log(pairs.join(', '));
}

console.log(failures ? '\n' + failures + ' failure(s)' : '\nall tests passed');
process.exit(failures ? 1 : 0);
