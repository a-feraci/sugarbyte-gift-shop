const wishlistKey = 'sugarbyte-v1';
const budgetKey = 'sugarbyte-budget';
const statuses = ['available', 'claimed', 'purchased', 'wrapped'];
const cardColors = ['pink', 'lilac', 'blue', 'lemon', 'cream'];
const rankLabels = ['Unranked', '1 heart', '2 hearts', '3 hearts', '4 hearts · top wish'];
const rankValue = value => Number.isInteger(value) && value >= 1 && value <= 4 ? value : 0;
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

function save(next) {
  localStorage.setItem(wishlistKey, JSON.stringify(next));
  data = next;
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

function wishImage(value) {
  if (typeof value !== 'string') return '';
  if (/^[\w.-]+\.(?:jpe?g|png|webp|gif|avif)$/i.test(value)) return `assets/${encodeURIComponent(value)}`;
  return /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(value) ? value : '';
}

async function readWishImage(file) {
  if (!file.size) return '';
  if (!/^image\/(?:jpeg|png|webp|gif|avif)$/.test(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('Choose a JPG, PNG, WebP, GIF, or AVIF up to 12 MB.');
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This image could not be opened. Try a different file.');
  }
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', .8);
  } finally {
    bitmap.close();
  }
}

function rankControl(rank, label) {
  const hearts = rankLabels.slice(1).map((text, index) => {
    const value = index + 1;
    const selected = value === rank;
    return `<button type="button" class="rank-button" data-rank-choice="${value}"
      aria-label="${text}" aria-pressed="${selected}" title="${selected ? 'Click again to clear' : text}">
      <span aria-hidden="true" class="pixel-heart${value <= rank ? ' rank-filled' : ''}"></span>
    </button>`;
  }).join('');
  return `<div class="rank-row" data-rank="${rank}" role="group" aria-label="${escapeHTML(label)}">
    ${hearts}
  </div>`;
}

function card(item) {
  const link = productURL(item.url);
  const image = wishImage(item.img);
  const color = cardColors.includes(item.color) ? ` data-color="${item.color}"` : '';
  return `<article class="item" data-id="${item.id}"${color}>
    <div class="pic">
      <span class="pic-placeholder" aria-hidden="true" ${image ? 'hidden' : ''}>${escapeHTML(item.emoji || '♡')}</span>
      ${image ? `<img src="${image}" alt="${escapeHTML(item.name)}" loading="lazy" decoding="async">` : ''}
    </div>
    <div class="card-copy">
      <div class="badges">
        <span class="tag">${escapeHTML(item.category)}</span>
        ${item.got ? '<span class="tag collected">✓ Collected</span>' : ''}
      </div>
      <h3>${image && item.emoji ? `<span class="title-emoji" aria-hidden="true">${escapeHTML(item.emoji)}</span> ` : ''}${escapeHTML(item.name)}</h3>
      ${planner ? '' : rankControl(rankValue(item.rank), `Heart rank for ${item.name}`)}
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
  const rankFilter = get('rank-filter').value;
  const order = get('rank-order').value;
  const matches = data.filter(item => (!selected || item.category === selected)
    && (!status || (status === 'got' ? item.got : !item.got))
    && (rankFilter === '' || rankValue(item.rank) === Number(rankFilter))
    && `${item.name} ${item.category}`.toLowerCase().includes(query));
  if (order) {
    matches.sort((left, right) => {
      const leftRank = rankValue(left.rank);
      const rightRank = rankValue(right.rank);
      if (!leftRank || !rightRank) return Number(!leftRank) - Number(!rightRank);
      return order === 'high' ? rightRank - leftRank : leftRank - rightRank;
    });
  }
  get('cards').innerHTML = matches.map(card).join('');
  get('results').textContent = matches.length
    ? `${matches.length} of ${data.length} wishes`
    : data.length ? 'No wishes match these filters.' : 'Your shelf is empty. Add a wish to get started.';
  const collected = data.filter(item => item.got).length;
  get('progress').textContent = `${collected} / ${data.length} treasures collected`;
  get('meter').max = data.length || 1;
  get('meter').value = collected;
  get('meter').classList.toggle('meter-complete', data.length > 0 && collected === data.length);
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
  const filterIds = ['search', 'category', 'filter', 'rank-filter', 'rank-order'];
  const addRank = get('add-rank');
  const rankField = get('add').elements.rank;
  let cheerTimer;

  function renderAddRank() {
    addRank.innerHTML = rankControl(rankValue(Number(rankField.value)), 'Rank this wish');
  }

  function clickedRank(button, current) {
    const chosen = Number(button.dataset.rankChoice);
    return chosen === current ? 0 : rankValue(chosen);
  }

  renderAddRank();
  addRank.addEventListener('click', event => {
    const button = event.target.closest('[data-rank-choice]');
    if (!button) return;
    rankField.value = clickedRank(button, Number(rankField.value));
    renderAddRank();
    addRank.querySelector(`[data-rank-choice="${button.dataset.rankChoice}"]`)?.focus();
  });

  function clearCheer() {
    clearTimeout(cheerTimer);
    cheer.replaceChildren();
    cheerStatus.textContent = '';
  }

  function celebrate(item) {
    clearCheer();
    const complete = data.every(wish => wish.got);
    const bubble = get('cheer-template').content.firstElementChild.cloneNode(true);
    if (complete) {
      bubble.classList.add('cheer-finale');
      bubble.querySelector('strong').textContent = 'All wishes collected!';
      for (const heart of bubble.querySelectorAll('.finale-heart')) heart.hidden = false;
    }
    cheer.append(bubble);
    cheerStatus.textContent = complete ? 'All wishes collected! Treasure shelf complete.' : `${item.name} collected!`;
    cheerTimer = setTimeout(clearCheer, complete ? 5200 : 3400);
  }

  function showView() {
    const view = location.hash === '#ideas' ? 'ideas' : 'wish';
    for (const link of document.querySelectorAll('[data-view]')) {
      const active = link.dataset.view === view;
      get(link.dataset.view).hidden = !active;
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (location.hash === '#ideas' || location.hash === '#wish') get(view).scrollIntoView();
  }

  showView();
  window.addEventListener('hashchange', showView);
  for (const id of filterIds) get(id).addEventListener('input', renderWishlist);
  get('clear').addEventListener('click', () => {
    for (const id of filterIds) get(id).value = '';
    renderWishlist();
    get('search').focus();
  });
  get('cards').addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    const original = data.find(entry => entry.id === Number(button.closest('[data-id]').dataset.id));
    const item = { ...original };
    if (action === 'toggle') item.got = !item.got;
    if (action === 'edit' && !editWish(item)) return;
    if (action === 'remove' && !confirm('Remove this wish?')) return;
    try {
      save(action === 'remove' ? data.filter(entry => entry !== original)
        : data.map(entry => entry === original ? item : entry));
    } catch {
      alert('Could not save this change in your browser.');
      return;
    }
    if (action === 'toggle') {
      if (item.got) celebrate(item);
      else clearCheer();
    }
    const replacement = get('cards').querySelector(`[data-id="${item.id}"] [data-action="${action}"]`);
    (replacement || get('cards').querySelector('button') || get('search')).focus();
  });
  get('cards').addEventListener('click', event => {
    const button = event.target.closest('button[data-rank-choice]');
    if (!button) return;
    const id = Number(button.closest('[data-id]').dataset.id);
    const item = data.find(entry => entry.id === id);
    const rank = clickedRank(button, rankValue(item.rank));
    try {
      save(data.map(entry => entry === item ? { ...entry, rank } : entry));
      const replacement = get('cards').querySelector(`[data-id="${id}"] [data-rank-choice="${button.dataset.rankChoice}"]`);
      (replacement || get('rank-filter')).focus();
    } catch {
      alert('Could not save this rank in your browser.');
    }
  });
  get('add').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('[type="submit"]');
    if (button.disabled) return;
    const error = get('add-error');
    error.textContent = '';
    const fields = new FormData(form);
    const name = fields.get('name').trim();
    const category = fields.get('category').trim();
    if (!name || !category) {
      error.textContent = 'Enter a name and a collection.';
      return;
    }
    button.disabled = true;
    try {
      const img = await readWishImage(fields.get('image'));
      const price = fields.get('price');
      const id = data.reduce((largest, item) => Math.max(largest, item.id), -1) + 1;
      const wish = { id, name, category, price: price === '' ? null : Number(price),
        url: fields.get('url'), img, emoji: fields.get('emoji').trim(),
        color: fields.get('color'), rank: rankValue(Number(fields.get('rank'))),
        got: false, status: 'available', claim: '' };
      save([...data, wish]);
      form.reset();
      rankField.value = '0';
      renderAddRank();
      const filters = filterIds.map(get);
      if (filters.some(field => field.value)) {
        for (const field of filters) field.value = '';
        renderWishlist();
      }
      get('cards').querySelector(`[data-id="${id}"] [data-action="toggle"]`)?.focus();
    } catch (reason) {
      error.textContent = reason.name === 'QuotaExceededError'
        ? 'Your browser’s wishlist storage is full. Try adding the wish without an image.'
        : reason.message || 'Could not save this wish in your browser.';
    } finally {
      button.disabled = false;
    }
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
        save(backup);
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
  if (!event.target.matches?.('.pic img')) return;
  event.target.hidden = true;
  event.target.previousElementSibling.hidden = false;
  const titleEmoji = event.target.closest('.item').querySelector('.title-emoji');
  if (titleEmoji) titleEmoji.hidden = true;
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
