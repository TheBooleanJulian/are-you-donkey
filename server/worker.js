// The quiz's small server: the anonymous live feed at /api/feed. Everything else is the static files.
import postgres from 'postgres';
import { makeFeed } from './feed.js';
import key from './key.js';
import { readResult } from './result.js';

const feed = makeFeed({
  schema: 'are_you_donkey',
  read: posted => readResult(key, posted),
  connect: url => postgres(url, { max: 1, fetch_types: false, connect_timeout: 5, onnotice: () => {} })
});

export default {
  fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/feed') return feed(request, env, ctx);
    if (pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(request);
  }
};
