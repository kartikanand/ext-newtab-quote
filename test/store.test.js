import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, webBackend } from '../js/store.js';
import { bundled } from '../js/quotes.js';

function memory() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i],
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

test('starts with the bundled quotes and stores nothing', async () => {
  const storage = memory();
  const store = await createStore(webBackend(storage));
  assert.equal(store.all().length, bundled.length);
  assert.equal(storage.length, 0);
});

test('added, edited and deleted quotes survive a reload; delete can be undone', async () => {
  const backend = webBackend(memory());
  const store = await createStore(backend);
  const id = await store.save({ text: 'Mine', author: '' });
  await store.save({ text: 'Changed', author: 'Me' }, bundled[0].id);
  await store.remove(bundled[1].id);
  const undo = await store.remove(id);
  await undo();

  const again = await createStore(backend);
  assert.equal(again.all().length, bundled.length);
  assert.equal(again.all()[0].text, 'Mine');
  assert.equal(again.all().find((q) => q.id === bundled[0].id).text, 'Changed');
  assert.ok(!again.all().some((q) => q.id === bundled[1].id));

  await again.restore();
  assert.equal(again.all().length, bundled.length + 1);
  assert.equal(again.all().find((q) => q.id === bundled[0].id).text, bundled[0].text);
});

test('import skips duplicates and junk, and reads the website format', async () => {
  const store = await createStore(webBackend(memory()));
  const count = await store.import([
    { text: bundled[0].text }, null, { author: 'nobody' }, { text: 'One' }, { text: ' one ' },
    { paragraphs: [['a', 'b'], ['c']], author: 'X' },
  ]);
  assert.equal(count, 2);
  assert.ok(store.export().some((q) => q.text === 'a\nb\n\nc'));
  await assert.rejects(store.import({}));
});

test('moves version 1 data, dropping its old samples', async () => {
  const backend = webBackend(memory());
  await backend.write({
    quotes: [{ id: 1, text: 'The obstacle is the way.' }, { id: 99, text: 'Kept', author: 'Me' }],
    currentBGColor: '#AAC8A7',
  });
  const store = await createStore(backend);
  assert.equal(store.all().length, bundled.length + 1);
  assert.equal(store.all()[0].text, 'Kept');
  assert.equal(store.paper(), 'sage');
  assert.ok(!('quotes' in await backend.read()));
});
