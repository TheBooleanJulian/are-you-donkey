// What the feed accepts from this game. The score is worked out here from the answers, never taken from the page.
// `key` is {topic id: [[tier, correct option], ...]} in the order of questions.js (scripts/key.mjs writes it at deploy).
export function readResult(key, posted) {
  const { topic, confidence, answers } = posted;
  const bank = typeof topic === 'string' && Object.hasOwn(key, topic) ? key[topic] : null;
  if (!bank || !Number.isInteger(confidence) || confidence < 0 || confidence > 10 || !Array.isArray(answers) || answers.length !== 25) return null;
  const seen = new Set(), tiers = [0, 0, 0, 0, 0];
  let correct = 0, answered = 0;
  for (const a of answers) {
    if (!Array.isArray(a) || a.length !== 2) return null;
    const [at, choice] = a;
    if (!Number.isInteger(at) || at < 0 || at >= bank.length || seen.has(at)) return null;
    if (choice !== null && !(Number.isInteger(choice) && choice >= 0 && choice <= 3)) return null;
    const [tier, right] = bank[at];
    seen.add(at);
    tiers[tier - 1]++;
    if (choice !== null) answered++;
    if (choice === right) correct++;
  }
  // A real attempt is five questions from each tier. One left to run out without a single answer is not a play.
  if (!answered || tiers.some(n => n !== 5)) return null;
  return { kind: topic, rating: confidence * 10, score: correct * 4 };
}
