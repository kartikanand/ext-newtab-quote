// Classic script, run before first paint so the page never flashes the wrong paper.
document.documentElement.dataset.paper = localStorage.getItem('newtab-quote-paper') ?? 'lavender';
if (new URLSearchParams(location.search).has('popup')) document.documentElement.dataset.popup = '';
