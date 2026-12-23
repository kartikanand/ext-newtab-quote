// Only the user's changes are stored: bundled quotes live in quotes.js.
// Each added or edited quote gets its own key, because chrome.storage.sync
// caps a single item at 8 KB.
import { bundled } from './quotes.js';

const PREFIX = 'q:';
const WEB_NS = 'newtab-quote:';
export const PAPERS = ['lavender', 'aqua', 'periwinkle', 'sage', 'plain'];

// Version 1 kept every quote in one item and chose the background by hex code.
const V1_PAPERS = { '#DBC4F0': 'lavender', '#A1CCD1': 'aqua', '#ACB1D6': 'periwinkle', '#AAC8A7': 'sage' };
const V1_SAMPLES = [
  'You have power over your mind', 'The happiness of your life depends', 'It is not what happens to you',
  'We suffer more often in imagination', 'No man is free who is not master', 'The best revenge is not to be like',
  'Every new beginning comes from', 'Wealth consists in not having', 'If you want to improve, be content',
  'The obstacle is the way.',
];

export const extensionBackend = (area) => ({
  read: () => area.get(null),
  write: (items) => area.set(items),
  remove: (keys) => area.remove(keys),
});

export const webBackend = (storage) => ({
  async read() {
    const items = {};
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key.startsWith(WEB_NS)) continue;
      try {
        items[key.slice(WEB_NS.length)] = JSON.parse(storage.getItem(key));
      } catch {
        // Ignore a corrupted entry rather than lose the whole page.
      }
    }
    return items;
  },
  async write(items) {
    for (const [key, value] of Object.entries(items)) storage.setItem(WEB_NS + key, JSON.stringify(value));
  },
  async remove(keys) {
    for (const key of [keys].flat()) storage.removeItem(WEB_NS + key);
  },
});

const sameText = (text) => text.replace(/\s+/g, ' ').trim().toLowerCase();

function clean({ text, author, paragraphs }) {
  // Also accepts the website's format: { paragraphs: [[line, …], …] }.
  const body = Array.isArray(paragraphs) ? paragraphs.map((lines) => [lines].flat().join('\n')).join('\n\n') : text;
  if (typeof body !== 'string' || !body.trim()) return null;
  const by = typeof author === 'string' ? author.trim() : '';
  return { text: body.replace(/\r\n?/g, '\n').trim(), ...(by && { author: by }) };
}

export async function createStore(backend) {
  let items = await backend.read();

  if (Array.isArray(items.quotes)) {
    const moved = {};
    items.quotes.forEach((old, i) => {
      const quote = clean(old ?? {});
      if (!quote || V1_SAMPLES.some((start) => quote.text.startsWith(start))) return;
      moved[`${PREFIX}v1-${i}`] = { ...quote, at: i };
    });
    if (V1_PAPERS[items.currentBGColor]) moved.paper = V1_PAPERS[items.currentBGColor];
    await backend.write(moved);
    await backend.remove(['quotes', 'currentBGColor']);
    items = await backend.read();
  }

  const isBundled = (id) => bundled.some((quote) => quote.id === id);
  const hidden = () => new Set(items.hidden ?? []);

  async function write(changes) {
    await backend.write(changes);
    Object.assign(items, changes);
  }

  function all() {
    const gone = hidden();
    const own = Object.entries(items)
      .filter(([key]) => key.startsWith(PREFIX) && !isBundled(key.slice(PREFIX.length)))
      .sort(([, a], [, b]) => b.at - a.at)
      .map(([key, { text, author }]) => ({ id: key.slice(PREFIX.length), text, author }));
    const shipped = bundled
      .filter(({ id }) => !gone.has(id))
      .map((quote) => (items[PREFIX + quote.id] ? { id: quote.id, ...items[PREFIX + quote.id] } : quote));
    return [...own, ...shipped];
  }

  return {
    all,
    paper: () => (PAPERS.includes(items.paper) ? items.paper : PAPERS[0]),
    setPaper: (paper) => write({ paper }),
    async reload() {
      items = await backend.read();
    },

    async save(input, id = `u-${crypto.randomUUID()}`) {
      const quote = clean(input);
      if (!quote) throw new Error('A quote needs some words.');
      await write({ [PREFIX + id]: { ...quote, at: items[PREFIX + id]?.at ?? Date.now() } });
      return id;
    },

    /** Deletes a quote and returns a function that puts it back. */
    async remove(id) {
      const key = PREFIX + id;
      const record = items[key];
      if (isBundled(id)) await write({ hidden: [...hidden().add(id)] });
      if (record) {
        await backend.remove(key);
        delete items[key];
      }
      return async () => {
        if (record) await write({ [key]: record });
        if (isBundled(id)) await write({ hidden: [...hidden()].filter((other) => other !== id) });
      };
    },

    /** Brings back every bundled quote as shipped; the user's own quotes stay. */
    async restore() {
      const keys = ['hidden', ...bundled.map(({ id }) => PREFIX + id)].filter((key) => key in items);
      await backend.remove(keys);
      for (const key of keys) delete items[key];
    },

    /** Adds the quotes not already present, in one write. Returns how many. */
    async import(list) {
      if (!Array.isArray(list)) throw new Error('Expected a list of quotes.');
      const seen = new Set(all().map(({ text }) => sameText(text)));
      const added = {};
      const now = Date.now();
      list.forEach((entry, i) => {
        const quote = clean(entry ?? {});
        if (!quote || seen.has(sameText(quote.text))) return;
        seen.add(sameText(quote.text));
        added[`${PREFIX}u-${crypto.randomUUID()}`] = { ...quote, at: now - i };
      });
      const count = Object.keys(added).length;
      if (count) await write(added);
      return count;
    },

    export: () => all().map(({ text, author }) => ({ text, ...(author && { author }) })),
  };
}
