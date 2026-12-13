import { shopURL } from './private-transfer.js?v=editor-save';

const availabilityLabels = {
  watching: 'Watching', available: 'Available', sold_out: 'Sold out', broken: 'Broken link'
};
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function node(tag, text = '', className = '') {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function link(label, value) {
  const url = shopURL(value);
  if (!url) return '';
  const anchor = node('a', label);
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

function listOf(rows, render) {
  const list = node('ul', '', 'private-checklist-items');
  for (const row of rows) list.append(render(row));
  return list;
}

function buyerGiftGroups(data, ownerId) {
  const groups = new Map();
  for (const gift of data.gifts) {
    if (!groups.has(gift.buyer_id)) {
      const name = gift.buyer_id === ownerId ? 'You' : gift.buyer;
      groups.set(gift.buyer_id, { name, gifts: [] });
    }
    groups.get(gift.buyer_id).gifts.push(gift);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function buyerGiftCard({ name, gifts }, linePrice) {
  const card = node('article', '', 'panel private-buyer-card');
  card.append(node('h3', name));
  const statuses = node('div', '', 'private-buyer-statuses');
  for (const [status, title] of [['claimed', 'Claimed'], ['purchased', 'Marked purchased']]) {
    const matching = gifts.filter(gift => gift.status === status);
    const priced = matching.filter(gift => status === 'purchased' || !gift.received).map(linePrice);
    const total = priced.reduce((sum, cents) => sum + (cents ?? 0), 0);
    const unpriced = priced.filter(cents => cents === null).length;
    const subtotal = !priced.length || unpriced < priced.length ? currency.format(total / 100) : 'Price unknown';
    const summary = node('section');
    summary.append(node('h4', `${title} (${matching.length})`), node('p', subtotal, 'private-buyer-total'));
    if (unpriced && unpriced < priced.length) {
      summary.append(node('p', `${unpriced} unpriced ${unpriced === 1 ? 'gift' : 'gifts'}`));
    }
    if (matching.length) summary.append(listOf(matching, gift => {
      const row = node('li');
      const title = gift.quantity > 1 ? `${gift.wish} × ${gift.quantity}` : gift.wish;
      const price = linePrice(gift);
      row.append(node('strong', title), node('p', price === null ? 'Price unknown' : currency.format(price / 100)));
      if (gift.received) row.append(node('p', status === 'claimed' ? 'Received · excluded from claimed total' : 'Marked received'));
      else if (gift.archived) row.append(node('p', 'Removed from the wishlist'));
      return row;
    }));
    statuses.append(summary);
  }
  card.append(statuses);
  return card;
}

export function renderOwnerDashboard(section, data, linePrice, ownerId) {
  const family = node('section', '', 'panel');
  const heading = node('h2', 'Family access');
  const signIn = node('input');
  signIn.type = 'url';
  signIn.readOnly = true;
  signIn.value = new URL('private.html', location.href).href;
  const label = node('label', 'Sign-in page for invited family');
  label.append(signIn);
  const copy = node('button', 'Copy sign-in page');
  copy.type = 'button';
  const feedback = node('p');
  feedback.setAttribute('role', 'status');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(signIn.value);
      feedback.textContent = 'Sign-in page copied.';
    } catch {
      signIn.select();
      feedback.textContent = 'The link is selected so you can copy it.';
    }
  });
  const signedIn = data.family.filter(person => person.signed_in).length;
  const invites = listOf(data.family, person => {
    const row = node('li');
    row.append(node('strong', person.name || person.email || 'Buyer'));
    if (person.name && person.email) row.append(node('p', person.email));
    row.append(node('p', person.signed_in ? 'Signed in' : 'Awaiting first sign-in'));
    return row;
  });
  family.append(heading, node('p', `${signedIn} of ${data.family.length} buyers have signed in.`),
    label, copy, feedback, invites);

  const gifts = node('section', '', 'private-buyer-gifts');
  gifts.append(node('h2', 'Who’s getting what'), node('p', 'Totals use current wishlist prices for all requested copies.'));
  const groups = buyerGiftGroups(data, ownerId);
  gifts.append(...groups.map(group => buyerGiftCard(group, linePrice)));
  const active = new Set(data.gifts.map(gift => gift.buyer_id));
  const inactive = data.family.filter(person => !active.has(person.buyer_id)).map(person => person.name || person.email);
  if (inactive.length) gifts.append(node('p', `No gifts yet: ${inactive.join(', ')}`));
  else if (!groups.length) gifts.append(node('p', 'No gifts claimed or marked purchased yet.'));
  section.replaceChildren(gifts, family);
}

export function renderProductWatch(section, { wishes, checks, selected, isCurrent, save }) {
  const byId = new Map(checks.map(check => [check.wish_id, check]));
  const byWish = new Map(wishes.map(wish => [wish.id, wish]));
  const form = node('form', '', 'panel private-watch-form');
  const wishSelect = node('select');
  wishSelect.required = true;
  wishSelect.append(new Option('Choose a wish', ''), ...wishes.map(wish => new Option(wish.name, wish.id)));
  const availability = node('select');
  availability.append(...Object.entries(availabilityLabels).map(([value, label]) => new Option(label, value)));
  const price = node('input');
  Object.assign(price, { type: 'number', min: '0', max: '99999999.99', step: '.01', inputMode: 'decimal' });
  const backup = node('input');
  Object.assign(backup, { type: 'url', maxLength: 2048, placeholder: 'https://' });
  const original = node('div', '', 'actions');
  const button = node('button', 'Save product check', 'primary');
  button.type = 'submit';
  const feedback = node('p');
  feedback.setAttribute('role', 'status');
  const labels = [['Wish', wishSelect], ['Status', availability], ['Verified price in USD (optional)', price],
    ['Backup product link (optional)', backup]].map(([text, control]) => {
    const label = node('label', text);
    label.append(control);
    return label;
  });
  form.append(node('h2', 'Record a product check'), node('p', 'Buyers share these updates. Open the store to verify the listing before saving a new price.'), ...labels,
    original, button, feedback);

  const results = node('section', '', 'panel');
  function renderChecks() {
    const watched = wishes.filter(wish => byId.has(wish.id));
    results.replaceChildren(node('h2', 'Product checks'));
    if (!watched.length) {
      results.append(node('p', 'No product checks yet.'));
      return;
    }
    results.append(listOf(watched, wish => {
      const check = byId.get(wish.id);
      const row = node('li');
      row.append(node('strong', wish.name), node('p', availabilityLabels[check.availability]));
      const date = new Date(check.checked_at).toLocaleDateString();
      row.append(node('p', check.checked_price == null
        ? `Updated ${date} · price unverified`
        : `${currency.format(check.checked_price)} checked ${date}`));
      const edit = node('button', 'Update check');
      edit.type = 'button';
      edit.setAttribute('aria-label', `Update product check for ${wish.name}`);
      edit.addEventListener('click', () => {
        if (button.disabled) return;
        wishSelect.value = wish.id;
        populate();
        wishSelect.focus();
      });
      const actions = node('div', '', 'actions');
      actions.append(link('Original listing ↗', wish.product_url), link('Backup listing ↗', check.backup_url), edit);
      row.append(actions);
      return row;
    }));
  }

  function populate() {
    const check = byId.get(wishSelect.value);
    backup.setCustomValidity('');
    availability.value = check?.availability ?? 'watching';
    price.value = check?.checked_price ?? '';
    backup.value = check?.backup_url ?? '';
    original.replaceChildren(link('Open original listing ↗', byWish.get(wishSelect.value)?.product_url));
    feedback.textContent = '';
  }

  wishSelect.value = byWish.has(selected) ? selected : '';
  wishSelect.addEventListener('change', populate);
  backup.addEventListener('input', () => backup.setCustomValidity(''));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const alternate = backup.value.trim();
    const backupUrl = shopURL(alternate);
    if (alternate && !backupUrl) {
      backup.setCustomValidity('Enter a web link starting with https:// or http://.');
      backup.reportValidity();
      return;
    }
    const wishId = wishSelect.value;
    const values = { availability: availability.value, checked_price: price.value === '' ? null : Number(price.value), backup_url: backupUrl };
    for (const control of form.elements) control.disabled = true;
    try {
      const saved = await save(wishId, values);
      if (!isCurrent()) return;
      byId.set(wishId, saved);
      populate();
      renderChecks();
      feedback.textContent = 'Product check saved.';
    } catch {
      if (isCurrent()) feedback.textContent = 'Could not save this check. Please try again.';
    } finally {
      for (const control of form.elements) control.disabled = false;
    }
  });
  populate();
  renderChecks();
  section.replaceChildren(form, results);
}
