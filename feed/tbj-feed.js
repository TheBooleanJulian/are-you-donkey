/* TBJ live feed, page half. Source: thebooleanjulian-games/feed (copied in by feed/copy.mjs); never edit a copy.
 * The last finished games, with no names. It shows only what the server sends, and stays hidden when there is no server.
 *   const feed = TBJFeed.mount(element, { say: row => 'someone played ' + row.kind });
 *   feed.send(result);   // once, when a game ends; the game's Worker checks it */
window.TBJFeed = (() => {
  const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text ?? '' });
  const ago = m => m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`;

  function mount(box, { url = '/api/feed', title = 'Just finished', unit = ['game finished', 'games finished'], say = r => r.kind, note = '', hot = 80, every = 30000, onLive = () => {} } = {}) {
    const total = make('span', 'tbj-feed-total'), list = make('ol', 'tbj-feed-list'), empty = make('p', 'tbj-feed-empty', 'Nobody has finished one since this feed opened.');
    const head = make('div', 'tbj-feed-head');
    head.append(make('h2', 'tbj-feed-title', title), total);
    box.classList.add('tbj-feed');
    box.replaceChildren(head, list, empty, ...(note ? [make('p', 'tbj-feed-note', note)] : []));
    box.hidden = true;

    function draw({ total: n, rows }) {
      total.textContent = `${n.toLocaleString('en-SG')} ${unit[n === 1 ? 0 : 1]}`;
      list.replaceChildren(...rows.map(r => {
        const li = make('li', 'tbj-feed-row');
        li.append(make('span', 'tbj-feed-id', r.id), make('span', 'tbj-feed-say', say(r)),
          make('span', r.score >= hot ? 'tbj-feed-score tbj-feed-hot' : 'tbj-feed-score', `${r.score}%`), make('span', 'tbj-feed-ago', ago(r.minutes)));
        return li;
      }));
      empty.hidden = rows.length > 0;
      if (box.hidden) { box.hidden = false; onLive(); }
    }

    async function refresh(fresh = false) {
      try {
        const res = await fetch(url, fresh ? { cache: 'reload' } : undefined);
        if (res.ok) draw(await res.json()); // anything else: keep what is on screen, or stay hidden
      } catch { /* offline, or opened as a file */ }
    }
    // Only ask while the page is in front and the part of it that holds the feed is on screen.
    const seen = () => !document.hidden && box.parentElement.getClientRects().length > 0;
    setInterval(() => { if (seen()) refresh(); }, every);

    return {
      refresh,
      async send(result) {
        try {
          const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(result), keepalive: true });
          if (res.ok) await refresh(true);
        } catch { /* the game carries on without the feed */ }
      }
    };
  }
  return { mount };
})();
