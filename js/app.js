import Fuse from './vendor/fuse.min.mjs';
import { createSearch, isCinQuery, normalise } from './search.js';
import { enhanceSelect } from './dropdown.js';

const $ = id => document.getElementById(id);
const PAGE_SIZE = 15; // 5 rows of 3 on desktop
let search, companies = [], page = 1, syncDropdowns = [], committedQuery = '';

// Cards ease in as they scroll into view.
const reveal = new IntersectionObserver(entries => entries.forEach(entry => {
  if (!entry.isIntersecting) return;
  entry.target.classList.add('shown');
  reveal.unobserve(entry.target);
}), { threshold: 0.1 });

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function fillSelect(select, values) {
  [...new Set(values)].sort().forEach(v => select.add(new Option(v, v)));
}
function applyFilters(results, state, status) {
  return results.filter(({ c }) => (!state || c.state === state) && (!status || c.status === status));
}

function companyUrl(company) {
  return `company.html?cin=${encodeURIComponent(company.company_number)}`;
}

function formatCapital(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}
function companyType(company) {
  if (/\bLLP\b/i.test(company.name)) return 'LLP';
  return /\bPrivate Limited\b/i.test(company.name) ? 'Private company' : 'Public company';
}
function highlightName(name, query) {
  const marked = document.createElement('span');
  const terms = normalise(query).split(' ').filter(Boolean);
  let at = 0;
  for (const { 0: word, index } of name.matchAll(/\b[a-z0-9]+/gi)) {
    const term = terms.find(t => word.toLowerCase().startsWith(t));
    if (!term) continue;
    marked.append(name.slice(at, index), el('mark', name.slice(index, index + term.length)));
    at = index + term.length;
  }
  marked.append(name.slice(at));
  return marked;
}

// Names that differ only in legal wording or "India" count as similar.
const nameKey = name => normalise(name).replace(/\b(private|limited|pvt|ltd|llp|india)\b/g, '').replace(/\s+/g, '');
let nameCounts;

function card({ c, viaOld }, index) {
  const li = el('li', '', 'company');
  li.tabIndex = 0;
  li.setAttribute('aria-label', `${c.name}, ${c.company_number}`);
  li.dataset.url = companyUrl(c);
  li.style.animationDelay = `${(index % 3) * 90}ms`;
  li.dataset.status = c.status;
  const icon = document.createElement('img');
  icon.className = 'company-icon'; icon.src = 'assets/images/building.png'; icon.alt = '';
  const status = el('span', c.status, `company-status status-${c.status.toLowerCase().replace(/[^a-z]+/g, '-')}`);
  li.append(status);
  const title = el('h2');
  const link = el('a', c.name, 'company-name-link');
  link.href = companyUrl(c);
  title.append(link);
  const heading = el('div', '', 'company-heading');
  heading.append(icon, title);
  li.append(heading, el('div', c.company_number, 'cin'),
    el('p', c.state, 'company-meta'),
    el('p', `Incorporated ${c.incorporated}`, 'company-incorporated'),
    el('p', `Paid-up capital ${formatCapital(c.paid_up_capital_inr)}`, 'company-capital'));
  if (viaOld) li.append(el('span', `Previous name: ${c.old_name}`, 'note'));
  const similar = nameCounts.get(nameKey(c.name));
  if (similar > 1) {
    const warning = el('section', '', 'similar-warning');
    warning.setAttribute('aria-label', 'Similar company records found');
    warning.append(el('strong', '❗ Similar company records found'));
    warning.append(el('p', `${similar} companies have the same or similar registered name. Compare CIN before selecting.`));
    li.append(warning);
  }
  const detailsLink = el('a', 'View company details →', 'company-open-link');
  detailsLink.href = companyUrl(c);
  li.append(detailsLink);
  return li;
}

function parseDate(value) {
  const [day, month, year] = String(value || '').split('-').map(Number);
  return new Date(year || 0, (month || 1) - 1, day || 1).getTime();
}

function sortResults(results) {
  const mode = $('sort').value;
  // No order chosen: keep search ranking, or A–Z when browsing.
  if (!mode && committedQuery) return results;
  return [...results].sort((left, right) => {
    const a = left.c, b = right.c;
    if (!mode || mode === 'name-asc') return a.name.localeCompare(b.name) || a.company_number.localeCompare(b.company_number);
    if (mode === 'name-desc') return b.name.localeCompare(a.name) || a.company_number.localeCompare(b.company_number);
    if (mode === 'date-newest') return parseDate(b.incorporated) - parseDate(a.incorporated) || a.name.localeCompare(b.name);
    if (mode === 'date-oldest') return parseDate(a.incorporated) - parseDate(b.incorporated) || a.name.localeCompare(b.name);
    if (mode === 'capital-high') return Number(b.paid_up_capital_inr) - Number(a.paid_up_capital_inr) || a.name.localeCompare(b.name);
    if (mode === 'capital-low') return Number(a.paid_up_capital_inr) - Number(b.paid_up_capital_inr) || a.name.localeCompare(b.name);
    return 0;
  });
}

function closeTypeahead() {
  $('typeahead').hidden = true;
  $('q').setAttribute('aria-expanded', 'false');
}

function renderTypeahead(query, results) {
  const menu = $('typeahead');
  menu.replaceChildren();
  const filtered = applyFilters(results, $('state').value, $('status').value);
  if (!query.trim()) { closeTypeahead(); return; }
  menu.append(el('div', 'Press Enter to see more similar results.', 'typeahead-hint'));
  const recommendations = filtered.slice(0, 5);
  if (!recommendations.length) menu.append(el('p', 'No closely matching companies found. Press Enter to explore similar results.', 'typeahead-empty'));
  recommendations.forEach(({ c, viaOld }, index) => {
    const option = el('a', '', 'typeahead-option');
    option.href = companyUrl(c);
    option.id = `recommendation-${index}`;
    const icon = document.createElement('img'); icon.className = 'recommendation-building'; icon.src = 'assets/images/building.png'; icon.alt = '';
    const copy = el('span', '', 'recommendation-copy');
    const title = el('strong'); title.append(highlightName(c.name, query));
    copy.append(title);
    if (c.old_name) copy.append(el('small', `Formerly ${c.old_name}`, 'recommendation-old-name'));
    copy.append(el('small', `${c.company_number} · ${companyType(c)} · ${c.state} · Incorporated ${c.incorporated}`));
    const badge = el('span', c.status, `recommendation-status status-${c.status.toLowerCase().replace(/[^a-z]+/g, '-')}`);
    option.append(icon, copy, badge);
    menu.append(option);
  });
  if (filtered.length) {
    const all = el('button', `See all ${filtered.length} companies →`, 'typeahead-see-all');
    all.type = 'button';
    all.addEventListener('click', () => { committedQuery = query; page = 1; closeTypeahead(); refresh(); $('directory').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    menu.append(all);
  }
  menu.hidden = false;
  $('q').setAttribute('aria-expanded', 'true');
}

function renderPagination(totalPages, nav) {
  nav.replaceChildren();
  nav.hidden = totalPages <= 1;
  if (totalPages <= 1) return;

  const addButton = (label, target, { disabled = false, current = false, aria = label, kind = 'number' } = {}) => {
    const classes = ['page-button', `page-${kind}`];
    if (kind === 'number') {
      classes.push('page-number');
      if (target === 1) classes.push('page-first');
      if (target === totalPages) classes.push('page-last');
      if (Math.abs(target - page) === 1) classes.push('page-neighbor');
      if ((page === 1 && target === 2) || (page === totalPages && target === totalPages - 1)) classes.push('page-mobile-edge');
    }
    if (current) classes.push('current');
    const button = el('button', label, classes.join(' '));
    button.type = 'button';
    button.dataset.page = target;
    button.disabled = disabled;
    button.setAttribute('aria-label', aria);
    if (current) button.setAttribute('aria-current', 'page');
    nav.append(button);
  };
  addButton('‹ Previous', page - 1, { disabled: page === 1, aria: 'Previous page', kind: 'prev' });
  const start = Math.max(1, Math.min(page - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  if (start > 1) {
    addButton('1', 1, { current: page === 1, aria: 'Page 1' });
    if (start > 2) nav.append(el('span', '...', 'page-ellipsis'));
  }
  for (let number = start; number <= end; number++) {
    addButton(String(number), number, { current: number === page, aria: `Page ${number}` });
  }
  if (end < totalPages) {
    if (end < totalPages - 1) nav.append(el('span', '...', 'page-ellipsis'));
    addButton(String(totalPages), totalPages, { current: page === totalPages, aria: `Page ${totalPages}` });
  }
  addButton('Next ›', page + 1, { disabled: page === totalPages, aria: 'Next page', kind: 'next' });
}

function render() {
  const out = committedQuery ? search(committedQuery, true) : { results: companies.map(c => ({ c })) };
  const context = $('search-context');
  if (committedQuery.trim()) {
    const label = isCinQuery(committedQuery) ? 'Results for your CIN search: ' : 'Results for your search: ';
    context.replaceChildren(document.createTextNode(label));
    const quoted = document.createElement('strong'); quoted.textContent = `"${committedQuery}"`; context.append(quoted); context.hidden = false;
  } else {
    context.hidden = true;
  }
  const shown = sortResults(applyFilters(out.results, $('state').value, $('status').value));
  reveal.disconnect();
  $('results').replaceChildren();
  $('search-empty').hidden = shown.length > 0;
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  page = Math.min(page, totalPages);
  if (!shown.length) {
    const filtered = out.results.length > 0;
    $('empty-title').textContent = filtered ? 'No matches with these filters.' : 'No matching companies found.';
    $('empty-text').textContent = filtered
      ? `${out.results.length} companies match your search. Reset the filters to see them.`
      : 'Try checking the spelling or searching using a different company name, previous name, or CIN.';
    $('message').textContent = '0 companies';
    renderPagination(0, $('pagination-top'));
    renderPagination(0, $('pagination-bottom'));
    return;
  }

  const start = (page - 1) * PAGE_SIZE;
  const visible = shown.slice(start, start + PAGE_SIZE);
  reveal.disconnect();
  const cards = visible.map(card);
  $('results').append(...cards);
  cards.forEach(node => reveal.observe(node));
  $('message').textContent = `${shown.length} companies · showing ${start + 1}–${Math.min(start + visible.length, shown.length)} · page ${page} of ${totalPages}`;
  renderPagination(totalPages, $('pagination-top'));
  renderPagination(totalPages, $('pagination-bottom'));
}

const refresh = () => { page = 1; render(); };
function clearSearch() {
  clearTimeout(typingTimer);
  $('q').value = committedQuery = '';
  $('search-help').hidden = true;
  closeTypeahead();
  refresh();
}
let typingTimer;
$('q').addEventListener('input', () => {
  clearTimeout(typingTimer);
  const typed = $('q').value.trim();
  if (!typed) return clearSearch();
  $('search-help').hidden = !normalise(typed);
  typingTimer = setTimeout(() => renderTypeahead(typed, search(typed).results), 120);
});
$('q').addEventListener('keydown', event => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  clearTimeout(typingTimer);
  committedQuery = $('q').value;
  closeTypeahead();
  refresh();
  $('directory').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
// Arrow keys move through suggestions; Escape closes them.
document.querySelector('.search-area').addEventListener('keydown', event => {
  if (event.key === 'Escape') { $('q').focus(); closeTypeahead(); return; }
  if (!['ArrowDown', 'ArrowUp'].includes(event.key) || $('typeahead').hidden) return;
  event.preventDefault();
  const stops = [$('q'), ...$('typeahead').querySelectorAll('.typeahead-option, .typeahead-see-all')];
  const step = event.key === 'ArrowDown' ? 1 : -1;
  stops[(stops.indexOf(document.activeElement) + step + stops.length) % stops.length].focus();
});
// One pair of listeners serves every result card.
function openCard(event) {
  const card = event.target.closest('.company');
  if (!card || event.target.closest('a,button')) return;
  if (event.type === 'keydown') {
    if (event.target !== card || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
  }
  window.location.assign(card.dataset.url);
}
$('results').addEventListener('click', openCard);
$('results').addEventListener('keydown', openCard);
$('typeahead').addEventListener('click', event => {
  if (event.target.closest('.typeahead-option')) closeTypeahead();
});
document.addEventListener('click', event => {
  if (!event.target.closest('.search-panel')) closeTypeahead();
});
$('state').addEventListener('change', refresh);
$('status').addEventListener('change', refresh);
$('sort').addEventListener('change', refresh);
$('clear').addEventListener('click', () => { clearSearch(); $('q').focus(); });
$('empty-clear').addEventListener('click', () => { clearSearch(); $('q').focus(); });
$('reset').addEventListener('click', () => { $('state').value = $('status').value = ''; $('sort').value = ''; syncDropdowns.forEach(sync => sync()); refresh(); });
function handlePaginationClick(event) {
  const button = event.target.closest('[data-page]');
  if (!button || button.disabled) return;
  page = Number(button.dataset.page);
  render();
  $('directory').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('pagination-top').addEventListener('click', handlePaginationClick);
$('pagination-bottom').addEventListener('click', handlePaginationClick);
fetch('data/companies.json')
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(data => {
    companies = data;
    nameCounts = companies.reduce((map, c) => map.set(nameKey(c.name), (map.get(nameKey(c.name)) || 0) + 1), new Map());
    search = createSearch(companies, Fuse);
    fillSelect($('state'), companies.map(c => c.state));
    fillSelect($('status'), companies.map(c => c.status));
    syncDropdowns = ['sort', 'state', 'status'].map(id => enhanceSelect($(id)));
    $('q').disabled = false;
    refresh();
  })
  .catch(() => { $('message').textContent = 'Company records could not be loaded. Check your connection and reload the page.'; });
