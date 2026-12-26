// Writes the server's answer key from questions.js: node scripts/key.mjs server/key.js
// Run by wrangler.jsonc's build command, so the key always matches the questions being deployed.
import { readFileSync, writeFileSync } from 'node:fs';

const topics = new Function(`${readFileSync(new URL('../questions.js', import.meta.url), 'utf8')};return TOPICS`)();
const key = Object.fromEntries(topics.map(t => [t.id, t.questions.map(q => [q.tier, q.a])]));
writeFileSync(process.argv[2], `export default ${JSON.stringify(key)};\n`);
