import { createStore, extensionBackend, webBackend } from './store.js';

const $ = (selector) => document.querySelector(selector);
const root = document.documentElement;
const inExtension = Boolean(globalThis.chrome?.storage?.sync);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const store = await createStore(
  inExtension ? extensionBackend(chrome.storage.sync) : webBackend(localStorage),
);

const stage = $('#stage');
const library = $('#library');
const editor = $('#editor');
const editorForm = editor.querySelector('form');
let currentId = null;
let editingId;
let undo = null;

// ---- The page ----

function pick() {
  const quotes = store.all();
  const last = localStorage.getItem('newtab-quote-last');
  const pool = quotes.length > 1 ? quotes.filter(({ id }) => id !== last && id !== currentId) : quotes;
  return pool[Math.floor(Math.random() * pool.length)];
}

function paragraphs(text) {
  return text.split(/\n{2,}/).map((part) => {
    const p = document.createElement('p');
    p.textContent = part;
    return p;
  });
}

function show(quote) {
  const quotes = store.all();
  currentId = quote?.id ?? null;
  stage.hidden = !quote;
  $('#empty').hidden = Boolean(quote);
  $('#count').textContent = quote ? `${quotes.findIndex(({ id }) => id === currentId) + 1} of ${quotes.length}` : '';
  if (!quote) return;

  localStorage.setItem('newtab-quote-last', quote.id);
  const { length } = quote.text;
  const lines = quote.text.split('\n').length;
  stage.dataset.size = lines > 4 || length > 240 ? 'long' : length > 110 || lines > 1 ? 'medium' : 'short';
  $('#text').replaceChildren(...paragraphs(quote.text));
  $('#author').textContent = quote.author ?? '';
  $('#byline').hidden = !quote.author;
}

function turn(quote = pick()) {
  if (!document.startViewTransition || reducedMotion.matches) return show(quote);
  document.startViewTransition(() => show(quote));
}

// ---- Paper ----

function applyPaper() {
  const paper = store.paper();
  root.dataset.paper = paper;
  localStorage.setItem('newtab-quote-paper', paper);
  $(`#papers [value="${paper}"]`).checked = true;
}

$('#papers').addEventListener('change', (event) => attempt(async () => {
  await store.setPaper(event.target.value);
  applyPaper();
}));

// ---- Library ----

function announce(message, restore = null) {
  undo = restore;
  $('#status-text').textContent = message;
  $('#undo').hidden = !restore;
}

/** Runs a change and reports failures, such as a full sync quota. */
async function attempt(change, report = announce) {
  try {
    await change();
  } catch (error) {
    console.error(error);
    report(/quota|MAX_/i.test(`${error.name} ${error.message}`)
      ? 'Storage is full. Delete some of your own quotes and try again.'
      : error.message);
  }
}

function renderList() {
  const needle = $('#search').value.trim().toLowerCase();
  const matches = store.all().filter(({ text, author = '' }) => `${text}\n${author}`.toLowerCase().includes(needle));
  const template = $('#entry');
  $('#list').replaceChildren(...matches.map((quote) => {
    const item = template.content.cloneNode(true).firstElementChild;
    item.dataset.id = quote.id;
    item.querySelector('.entry-text').textContent = quote.text;
    item.querySelector('.entry-author').textContent = quote.author ?? 'Unattributed';
    return item;
  }));
  $('#no-match').hidden = matches.length > 0;
}

/** Redraws everything after the quotes change. */
function refresh() {
  show(store.all().find(({ id }) => id === currentId) ?? pick());
  renderList();
}

function openLibrary() {
  announce('');
  renderList();
  library.showModal();
}

function openEditor(quote) {
  editingId = quote?.id;
  editorForm.reset();
  $('#editor-title').textContent = quote ? 'Edit quote' : 'New quote';
  $('#editor-error').textContent = '';
  editorForm.elements.text.value = quote?.text ?? '';
  editorForm.elements.author.value = quote?.author ?? '';
  editor.showModal();
}

editorForm.addEventListener('submit', (event) => {
  if (event.submitter?.value === 'cancel') return;
  event.preventDefault();
  attempt(async () => {
    const id = await store.save(Object.fromEntries(new FormData(editorForm)), editingId);
    editor.close();
    // A new quote goes straight onto the page.
    if (!editingId && !library.open) currentId = id;
    refresh();
  }, (message) => { $('#editor-error').textContent = message; });
});

$('#list').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const { id } = button.closest('li').dataset;
  const quote = store.all().find((entry) => entry.id === id);
  if (button.value === 'edit') return openEditor(quote);
  if (button.value === 'show') {
    library.close();
    return turn(quote);
  }
  attempt(async () => {
    const restore = await store.remove(id);
    refresh();
    announce('Quote deleted.', restore);
  });
});

$('#undo').addEventListener('click', () => attempt(async () => {
  await undo?.();
  refresh();
  announce('Quote restored.');
}));

$('#search').addEventListener('input', renderList);

$('#restore').addEventListener('click', () => attempt(async () => {
  await store.restore();
  refresh();
  announce('Sample quotes restored.');
}));

$('#import').addEventListener('click', () => $('#file').click());

$('#file').addEventListener('change', ({ target }) => attempt(async () => {
  const [file] = target.files;
  target.value = '';
  if (!file) return;
  let list;
  try {
    list = JSON.parse(await file.text());
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  const count = await store.import(list);
  refresh();
  announce(count ? `Imported ${count} ${count === 1 ? 'quote' : 'quotes'}.` : 'Nothing new in that file.');
}));

$('#export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(store.export(), null, 2)], { type: 'application/json' });
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'quotes.json' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

// ---- Commands and keys ----

$('#next').addEventListener('click', () => turn());
$('#add').addEventListener('click', () => openEditor());
$('#open-library').addEventListener('click', openLibrary);

document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (document.querySelector('dialog[open], [popover]:popover-open')) return;
  const key = event.key.toLowerCase();
  // Space on a focused control belongs to that control.
  const action = { n: turn, a: openEditor, l: openLibrary, ' ': event.target === document.body && turn }[key];
  if (!action) return;
  event.preventDefault();
  action();
});

// ---- Changes made in other tabs or synced from other devices ----

async function reload() {
  await store.reload();
  applyPaper();
  refresh();
}

if (inExtension) {
  chrome.storage.onChanged.addListener((changes, area) => area === 'sync' && reload());
} else {
  addEventListener('storage', (event) => event.key?.startsWith('newtab-quote:') && reload());
  navigator.serviceWorker?.register('sw.js').catch((error) => console.warn('No offline support:', error));
}

applyPaper();
show(pick());
