const wishlistKey = 'sugarbyte-v1';
const budgetKey = 'sugarbyte-budget';
const statuses = ['available', 'claimed', 'purchased', 'wrapped'];
const get = id => document.getElementById(id);
const money = value => '$' + Number(value).toFixed(2);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function validBackup(items) {
  return Array.isArray(items) && items.every(item => item
    && Number.isInteger(item.id)
    && typeof item.name === 'string'
    && typeof item.category === 'string'
    && (item.price === null || Number.isFinite(item.price)));
}

function loadWishlist() {
  try {
    const stored = JSON.parse(localStorage.getItem(wishlistKey));
    if (validBackup(stored)) return stored;
  } catch {
    return initialWishlist();
  }
  return initialWishlist();
}

function initialWishlist() {
  return seed.map(([name, category, price, url, img, emoji], id) => ({
    id, name, category, price, url, img, emoji, got: false, status: 'available', claim: ''
  }));
}

let data = loadWishlist();
const planner = Boolean(get('plan'));
const render = planner ? renderPlanner : renderWishlist;

function save() {
  localStorage.setItem(wishlistKey, JSON.stringify(data));
  render();
}

function productURL(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? escapeHTML(url.href) : '';
  } catch {
    return '';
  }
}

function card(item) {
  const link = productURL(item.url);
  const image = typeof item.img === 'string' && /^[\w.-]+\.(?:jpe?g|png|webp|gif|avif)$/i.test(item.img)
    ? `<img src="assets/${encodeURIComponent(item.img)}" alt="${escapeHTML(item.name)}" loading="lazy" decoding="async">`
    : '';
  return `<article class="item" data-id="${item.id}">
    <div class="pic">
      <span class="pic-placeholder" aria-hidden="true">${escapeHTML(item.emoji || '♡')}</span>${image}
    </div>
    <div class="card-copy">
      <div class="badges">
        <span class="tag">${escapeHTML(item.category)}</span>
        ${item.got ? '<span class="tag collected">✓ Collected</span>' : ''}
      </div>
      <h3>${escapeHTML(item.name)}</h3>
      <p class="price">${item.price === null ? 'Price TBD' : money(item.price)}</p>
      ${link ? `<a class="product-link" href="${link}" target="_blank" rel="noopener noreferrer">Shop link ↗</a>` : ''}
      <div class="actions">
        ${planner ? plannerActions(item) : `
          <button type="button" class="primary" data-action="toggle">${item.got ? 'Undo collection' : '♡ Mark collected'}</button>
          <button type="button" data-action="edit">Edit</button>
          <button type="button" data-action="remove">Remove</button>`}
      </div>
    </div>
  </article>`;
}

function plannerActions(item) {
  return `<label>Gift status<select data-field="status">
    ${statuses.map(status => `<option ${status === item.status ? 'selected' : ''}>${status}</option>`).join('')}
  </select></label>
  <label>Gift giver alias<input data-field="claim" value="${escapeHTML(item.claim)}"></label>`;
}

function renderWishlist() {
  const category = get('category');
  const collections = [...new Set(data.map(item => item.category))].sort((left, right) => left.localeCompare(right));
  const selected = collections.includes(category.value) ? category.value : '';
  const options = collections.map(name => `<option value="${escapeHTML(name)}">${escapeHTML(name)}</option>`).join('');
  category.innerHTML = '<option value="">All collections</option>' + options;
  category.value = selected;
  get('collections').innerHTML = options;
  const query = get('search').value.trim().toLowerCase();
  const status = get('filter').value;
  const matches = data.filter(item => (!selected || item.category === selected)
    && (!status || (status === 'got' ? item.got : !item.got))
    && `${item.name} ${item.category}`.toLowerCase().includes(query));
  get('cards').innerHTML = matches.map(card).join('');
  get('results').textContent = matches.length
    ? `${matches.length} of ${data.length} wishes`
    : data.length ? 'No wishes match these filters.' : 'Your shelf is empty. Add a wish to get started.';
  const collected = data.filter(item => item.got).length;
  get('progress').textContent = `${collected} / ${data.length} treasures collected`;
  get('meter').max = data.length || 1;
  get('meter').value = collected;
}

function renderPlannerStats() {
  const commitments = data.filter(item => statuses.slice(1).includes(item.status));
  const sum = items => items.reduce((total, item) => total + (item.price || 0), 0);
  const committed = sum(commitments);
  const purchased = sum(commitments.filter(item => ['purchased', 'wrapped'].includes(item.status)));
  get('stats').innerHTML = `<div>Committed<strong>${money(committed)}</strong></div>
    <div>Purchased<strong>${money(purchased)}</strong></div>
    <div>Remaining after commitments<strong>${money(Number(get('budget').value) - committed)}</strong></div>
    <div>Unpriced commitments<strong>${commitments.filter(item => item.price === null).length}</strong></div>`;
}

function renderPlanner() {
  get('plan').innerHTML = data.map(card).join('');
  renderPlannerStats();
}

function editWish(item) {
  const name = prompt('Item name', item.name);
  if (!name?.trim()) return false;
  const category = prompt('Collection', item.category);
  const price = prompt('Price (blank if unknown)', item.price ?? '');
  const url = prompt('Product link', item.url ?? '');
  item.name = name.trim();
  if (category?.trim()) item.category = category.trim();
  if (price !== null && Number.isFinite(Number(price)) && Number(price) >= 0) {
    item.price = price.trim() === '' ? null : Number(price);
  }
  if (url !== null) item.url = url;
  return true;
}

function setupPlanner() {
  const budget = get('budget');
  budget.value = localStorage.getItem(budgetKey) || '200';
  budget.addEventListener('input', () => {
    localStorage.setItem(budgetKey, budget.value);
    renderPlannerStats();
  });
  get('plan').addEventListener('change', event => {
    const control = event.target;
    if (!control.dataset.field) return;
    const item = data.find(entry => entry.id === Number(control.closest('[data-id]').dataset.id));
    item[control.dataset.field] = control.value;
    localStorage.setItem(wishlistKey, JSON.stringify(data));
    renderPlannerStats();
  });
}

function setupWishlist() {
  const cheer = get('cheer');
  const cheerStatus = get('cheer-status');
  let cheerTimer;

  function clearCheer() {
    clearTimeout(cheerTimer);
    cheer.replaceChildren();
    cheerStatus.textContent = '';
  }

  function celebrate(item) {
    clearCheer();
    cheer.append(get('cheer-template').content.cloneNode(true));
    cheerStatus.textContent = `${item.name} collected!`;
    cheerTimer = setTimeout(clearCheer, 3400);
  }

  function showView() {
    const view = location.hash === '#ideas' ? 'ideas' : 'wish';
    for (const link of document.querySelectorAll('[data-view]')) {
      const active = link.dataset.view === view;
      get(link.dataset.view).hidden = !active;
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }

  showView();
  window.addEventListener('hashchange', showView);
  for (const id of ['search', 'category', 'filter']) get(id).addEventListener('input', renderWishlist);
  get('clear').addEventListener('click', () => {
    for (const id of ['search', 'category', 'filter']) get(id).value = '';
    renderWishlist();
    get('search').focus();
  });
  get('cards').addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    const item = data.find(entry => entry.id === Number(button.closest('[data-id]').dataset.id));
    if (action === 'toggle') item.got = !item.got;
    if (action === 'edit' && !editWish(item)) return;
    if (action === 'remove') {
      if (!confirm('Remove this wish?')) return;
      data = data.filter(entry => entry !== item);
    }
    save();
    if (action === 'toggle') {
      if (item.got) celebrate(item);
      else clearCheer();
    }
    const replacement = get('cards').querySelector(`[data-id="${item.id}"] [data-action="${action}"]`);
    (replacement || get('cards').querySelector('button') || get('search')).focus();
  });
  get('add').addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(event.target);
    const name = fields.get('name').trim();
    const category = fields.get('category').trim();
    if (!name || !category) return;
    const price = fields.get('price');
    const id = data.reduce((largest, item) => Math.max(largest, item.id), -1) + 1;
    data.push({ id, name, category, price: price === '' ? null : Number(price),
      url: fields.get('url'), img: '', emoji: '♡', got: false, status: 'available', claim: '' });
    event.target.reset();
    for (const field of ['search', 'category', 'filter']) get(field).value = '';
    save();
    get('cards').querySelector(`[data-id="${id}"] button`)?.focus();
  });
  get('export').addEventListener('click', () => {
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    anchor.download = 'sugarbyte-backup.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
  });
  get('import').addEventListener('change', async event => {
    const input = event.target;
    if (!input.files.length) return;
    try {
      const backup = JSON.parse(await input.files[0].text());
      if (!validBackup(backup)) throw new Error('Invalid backup');
      if (confirm('Replace current wishlist with this backup?')) {
        data = backup;
        save();
      }
    } catch {
      alert('Could not restore this wishlist backup.');
    } finally {
      input.value = '';
    }
  });
  get('themes').innerHTML = themes.map(([name, price, colors, description]) => `
    <article class="item theme"><h3>${name}</h3>
      <div class="swatches" aria-hidden="true">${colors.map(color => `<span style="background:${color}"></span>`).join('')}</div>
      <p>${description}</p><p class="price">Estimated $${price}</p>
    </article>`).join('');
}

document.addEventListener('error', event => {
  if (event.target.matches?.('.pic img')) event.target.hidden = true;
}, true);
window.addEventListener('storage', event => {
  if (event.key === budgetKey && planner) {
    get('budget').value = event.newValue || '200';
    renderPlannerStats();
  }
  if (event.key === wishlistKey || event.key === null) {
    data = loadWishlist();
    render();
  }
});

if (planner) setupPlanner();
else setupWishlist();
render();
