# New Tab Quote

A quiet new tab page: one quote at a time, on coloured paper.

**Use it on the web: <https://kartikanand.github.io/ext-newtab-quote/>**

The same files are both a web app and a Manifest V3 extension. It is plain HTML,
CSS and JavaScript, with no dependencies and no build step.

## Use it as a web page

Open the link above, then pick one:

- **Homepage / startup page.** Set the address as the page your browser opens on
  start-up and from the Home button.
- **Install it.** Use "Install" or "Add to Home Screen" for a window of its own.

It works offline after the first visit. Browsers only let an extension replace
the new tab page itself, so for that, install the extension.

## Install the extension

1. Clone or download this repository.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the repository folder.

Needs Chrome, Edge or another Chromium browser, version 135 or newer. The toolbar
button opens the same page as a popup.

## What it does

| Action | Key |
| --- | --- |
| Another quote | <kbd>N</kbd> or <kbd>Space</kbd> |
| Add a quote | <kbd>A</kbd> |
| Library: search, edit, delete, import, export | <kbd>L</kbd> |

It starts with the quotes from [my website](https://kartikanand.github.io/quotes/).
"Restore samples" brings them back without touching your own quotes. "Paper"
changes the colour, and light or dark follows your system.

Your changes are kept in `chrome.storage.sync` in the extension and in
`localStorage` on the web. The two do not share data: use Export and Import to
move quotes between them. Synced storage holds about 100 KB.

Import accepts a JSON list:

```json
[{ "text": "First line\nSecond line", "author": "Optional" }]
```

## Develop

```bash
python3 -m http.server 8000   # then open http://localhost:8000
node --test                   # storage tests
```

| Path | Contents |
| --- | --- |
| `index.html`, `css/`, `js/` | The page |
| `js/quotes.js` | Sample quotes |
| `js/store.js` | Storage for both targets |
| `manifest.json` | Extension manifest |
| `manifest.webmanifest`, `sw.js` | Web install and offline support |

The web version is served by GitHub Pages from the root of `main`.
