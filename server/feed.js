// TBJ live feed, server half, for a game's Cloudflare Worker. Source: thebooleanjulian-games/feed (copied in by feed/copy.mjs).
//   GET  /api/feed  → {"total": n, "rows": [{id, kind, rating, score, minutes}]}   the last 20 results, newest first
//   POST /api/feed  → {"ok": true}                                                 one finished game
// Kept per result: a random id, what was played, the player's own rating (if the game asks for one), the score
// and the time. Nothing about the player. The visitor's address is only the rate limiter's key and is not stored.
// The tables are in the game's own schema, see schema.sql. No dependencies: the game passes `connect`.

export const KEEP = 20;
const MOST = 4000; // bytes of a posted result

const reply = (body, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': cache } });
const whole = (n, most) => Number.isInteger(n) && n >= 0 && n <= most;

/**
 * schema:  the game's Postgres schema.
 * read:    (posted body) → {kind, rating, score} or null. This is the game's own check of a result; work the score
 *          out here from what was played wherever the game allows it, and never take it on trust.
 * connect: (connection string) → a postgres.js client (only `unsafe(text, params)` and `end()` are used).
 * The Worker needs the bindings HYPERDRIVE, FEED_READS and FEED_WRITES (two rate limiters).
 */
export function makeFeed({ schema, read, connect }) {
  if (!/^[a-z][a-z0-9_]*$/.test(schema)) throw new Error('Bad schema name');
  const list = `select id, kind, rating, score, greatest(0, floor(extract(epoch from now() - at) / 60))::int as minutes
    from ${schema}.feed_recent order by seq desc limit ${KEEP}`;
  const count = `select plays::float8 as plays from ${schema}.feed_total`;
  // One statement: the new result goes in, anything past the last 20 goes out, and the count goes up.
  const add = `with added as (insert into ${schema}.feed_recent (kind, rating, score) values ($1, $2, $3) returning 1),
    trimmed as (delete from ${schema}.feed_recent where seq in (select seq from ${schema}.feed_recent order by seq desc offset ${KEEP - 1}))
    update ${schema}.feed_total set plays = plays + (select count(*) from added)`;

  async function withDb(env, ctx, work) {
    const sql = connect(env.HYPERDRIVE.connectionString);
    try { return await work(sql); } finally { ctx.waitUntil(sql.end({ timeout: 1 }).catch(() => {})); }
  }

  return async function feed(request, env, ctx) {
    const url = new URL(request.url), reading = request.method === 'GET';
    if (!reading && request.method !== 'POST') return reply({ error: 'Not allowed' }, 405);
    // Browsers name the page a post comes from; only the game's own page may add a result.
    if (!reading && URL.parse(request.headers.get('Origin') ?? '')?.host !== url.host) return reply({ error: 'Not from this page' }, 403);
    // Without a limiter nothing is served: a public endpoint is never left unlimited.
    const limiter = reading ? env.FEED_READS : env.FEED_WRITES;
    if (!limiter || !env.HYPERDRIVE) return reply({ error: 'The feed is not open yet' }, 503);
    const { success } = await limiter.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'local' });
    if (!success) return reply({ error: 'Too many requests, wait a minute' }, 429);

    try {
      if (reading) {
        return await withDb(env, ctx, async sql => {
          const [rows, [total]] = [await sql.unsafe(list), await sql.unsafe(count)];
          return reply({ total: total?.plays ?? 0, rows: [...rows] }, 200, 'public, max-age=15');
        });
      }
      const text = await request.text();
      if (text.length > MOST) return reply({ error: 'Too large' }, 413);
      let posted = null;
      try { posted = JSON.parse(text); } catch { /* not JSON */ }
      const r = posted && typeof posted === 'object' ? read(posted) : null;
      if (!r || typeof r.kind !== 'string' || !/^[a-z0-9-]{1,40}$/.test(r.kind) || !whole(r.score, 100) || !(r.rating === null || whole(r.rating, 100)))
        return reply({ error: 'Not understood' }, 400);
      await withDb(env, ctx, sql => sql.unsafe(add, [r.kind, r.rating, r.score]));
      return reply({ ok: true });
    } catch (e) {
      console.error('feed database', e instanceof Error ? e.message : e);
      return reply({ error: 'The feed cannot be reached' }, 503);
    }
  };
}
