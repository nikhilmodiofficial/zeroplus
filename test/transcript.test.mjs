import test from 'node:test'; import assert from 'node:assert/strict';
import * as T from '../src/transcript.js';
const want = [[0, 'Hello there'], [5, 'second line'], [65, 'after a minute'], [3725, 'one hour in']];
test('reads what YouTube puts on the clipboard, in every shape', () => {
  assert.deepEqual(T.parse('0:00\n0 seconds\nHello there\n0:05\n5 seconds\nsecond line\n1:05\n1 minute, 5 seconds\nafter a minute\n1:02:05\n1 hour, 2 minutes, 5 seconds\none hour in'), want);
  assert.deepEqual(T.parse('0:00 Hello there\n0:05 second line\n1:05 after a minute\n1:02:05 one hour in'), want);
  assert.deepEqual(T.parse('0:000 seconds Hello there\r\n0:055 seconds second line\r\n1:051 minute, 5 seconds after a minute\r\n1:02:051 hour, 2 minutes, 5 seconds one hour in'), want);
});
test('reads subtitle files', () => {
  assert.deepEqual(T.parse('1\n00:00:00,000 --> 00:00:04,000\nHello there\n\n2\n00:00:05,000 --> 00:00:07,000\n<i>second</i>\nline\n\n3\n00:01:05,500 --> 00:01:09,000\nafter &amp; more'), [[0, 'Hello there'], [5, 'second line'], [65, 'after & more']]);
  assert.equal(T.parse('WEBVTT\n\n00:00.000 --> 00:02.000\na one\n\n00:03.000 --> 00:05.000\n[Music]\n\n00:06.000 --> 00:08.000\nb two\n\n00:09.000 --> 00:10.000\nc three').length, 3);
});
test('says no to anything else', () => { for (const x of ['', 'hello', 'Meet at 5:30 today', 'a\nb\nc', '0:00 x\n0:01 y']) assert.equal(T.parse(x), null, x); });
test('numbers and Hindi inside a line survive', () => { const L = T.parse('0:00 2 minutes later we ate\n0:04 फिर हमने देखा\n0:09 at 10:30 sharp'); assert.equal(L[0][1], '2 minutes later we ate'); assert.equal(L[1][1], 'फिर हमने देखा'); assert.equal(L[2][1], 'at 10:30 sharp'); });
test('finds the line being spoken', () => { const L = [[0, 'a'], [5, 'b'], [9, 'c']]; assert.deepEqual([-1, 0, 4.7, 5, 8, 99].map((p) => T.at(L, p)), [-1, 0, 0, 1, 1, 2]); });
test('highlights cut lines exactly, overlap safely and never lose text', () => {
  const L = [[0, 'one two three'], [5, 'four five'], [9, 'six']]; const H = [{ id: 'a', r: [0, 4, 1, 4], txt: 'two three four' }, { id: 'b', r: [0, 8, 0, 13], txt: 'three' }];
  assert.equal(T.textOf(L, H[0].r), 'two three four'); assert.ok(H.every((n) => T.fits(L, n))); for (const i of [0, 1, 2]) assert.equal(T.marksFor(L, i, H).map(([a, b]) => L[i][1].slice(a, b)).join(''), L[i][1]); assert.equal(T.fits([[0, 'other']], H[0]), false); assert.equal(T.fits(L, { r: [7, 0, 9, 1], txt: 'x' }), false);
});
test('paragraphs cover every line once', () => { const L = Array.from({ length: 300 }, (_, i) => [i * 3, i % 7 ? 'word' : 'end.']); const g = T.groups(L); assert.equal(g[0][0], 0); assert.equal(g.at(-1)[1], 299); for (let i = 1; i < g.length; i++) assert.equal(g[i][0], g[i - 1][1] + 1); });
