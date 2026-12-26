// node --test tests/result.test.mjs: the server's check of a finished quiz. Needs no packages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readResult } from '../server/result.js';

const topics = new Function(`${readFileSync(new URL('../questions.js', import.meta.url), 'utf8')};return TOPICS`)();
const key = Object.fromEntries(topics.map(t => [t.id, t.questions.map(q => [q.tier, q.a])]));
const law = topics.find(t => t.id === 'law');
/** Five questions of each tier, the first `right` of them answered correctly and the rest wrongly. */
const attempt = (right = 14) => {
  const picked = [1, 2, 3, 4, 5].flatMap(tier => law.questions.map((q, at) => [q, at]).filter(([q]) => q.tier === tier).slice(0, 5));
  return { topic: 'law', confidence: 8, answers: picked.map(([q, at], i) => [at, i < right ? q.a : (q.a + 1) % 4]) };
};

test('every topic id fits the feed', () => { for (const t of topics) assert.match(t.id, /^[a-z0-9-]{1,40}$/); });
test('scores the answers itself', () => {
  assert.deepEqual(readResult(key, attempt(14)), { kind: 'law', rating: 80, score: 56 });
  assert.equal(readResult(key, { ...attempt(0), score: 100 }).score, 0);
});
test('refuses anything that is not a whole attempt', () => {
  const good = attempt(), [first, ...rest] = good.answers;
  for (const bad of [
    { ...good, topic: 'nothing' }, { ...good, topic: '__proto__' }, { ...good, confidence: 11 }, { ...good, confidence: '8' },
    { ...good, answers: rest }, { ...good, answers: [...rest, rest[0]] }, { ...good, answers: [[100, 0], ...rest] },
    { ...good, answers: [[first[0], 4], ...rest] }, { ...good, answers: [[99, 0], ...rest] },
    { ...good, answers: good.answers.map(([at]) => [at, null]) }, {}
  ]) assert.equal(readResult(key, bad), null);
});
