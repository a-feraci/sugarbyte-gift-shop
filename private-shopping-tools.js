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

function field(title, control) {
  const label = node('label', title);
  label.append(control);
  return label;
}

function button(title, type = 'button') {
  const control = node('button', title);
  control.type = type;
  return control;
}

function moneyInput() {
  return Object.assign(node('input'), {
    type: 'number', min: '0', max: '99999999.99', step: '.01', inputMode: 'decimal'
  });
}

function amountOf(input) {
  return input.value === '' ? null : Number(input.value);
}

const paidHelp = 'Use the total for all copies. Include any tax and shipping you want counted.';

export function purchaseEntry({ title, wishName, paid, save }) {
  const details = node('details', '', 'private-purchase-entry');
  const summary = node('summary', title);
  summary.setAttribute('aria-label', `${title} for ${wishName}`);
  const form = node('form', '', 'private-gift-fields');
  const amount = moneyInput();
  amount.value = paid ?? '';
  const submit = button('Save purchase', 'submit');
  const feedback = node('p');
  feedback.setAttribute('role', 'status');
  form.append(field('Amount paid in USD (optional)', amount), node('p', paidHelp), submit, feedback);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      await save(amountOf(amount));
    } catch {
      feedback.textContent = 'Could not save. Refresh the wishlist if the claim changed.';
    } finally {
      submit.disabled = false;
    }
  });
  details.append(summary, form);
  return details;
}

function buyerGiftGroups(data, ownerId) {
  const groups = new Map();
  for (const gift of data.gifts) {
    const key = gift.offline_name ? `offline:${gift.offline_name.toLowerCase()}` : gift.buyer_id;
    if (!groups.has(key)) {
      const name = gift.offline_name ? `${gift.offline_name} · offline` : gift.buyer_id === ownerId ? 'You' : gift.buyer;
      groups.set(key, { name, gifts: [] });
    }
    groups.get(key).gifts.push(gift);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function buyerGiftCard({ name, gifts }, linePrice, edit, confirmCollection) {
  const card = node('article', '', 'panel private-buyer-card');
  card.append(node('h3', name));
  const statuses = node('div', '', 'private-buyer-statuses');
  for (const status of ['claimed', 'purchased']) {
    const purchased = status === 'purchased';
    const matching = gifts.filter(gift => gift.status === status);
    const cents = gift => purchased ? (gift.paid_total == null ? null : Math.round(Number(gift.paid_total) * 100))
      : linePrice(gift);
    const priced = matching.filter(gift => purchased || !gift.received).map(cents);
    const total = priced.reduce((sum, value) => sum + (value ?? 0), 0);
    const unpriced = priced.filter(value => value === null).length;
    const subtotal = priced.length && unpriced === priced.length
      ? (purchased ? 'No amounts recorded' : 'Price unknown') : currency.format(total / 100);
    const summary = node('section');
    const label = purchased ? `Spent · ${matching.length} purchased` : `Claimed estimate (${matching.length})`;
    summary.append(node('h4', label), node('p', subtotal, 'private-buyer-total'));
    if (unpriced && unpriced < priced.length) {
      summary.append(node('p', `${unpriced} ${purchased ? 'missing an amount' : 'without a price'}`));
    }
    if (matching.length) summary.append(listOf(matching, gift => {
      const row = node('li');
      const title = gift.quantity > 1 ? `${gift.wish} × ${gift.quantity}` : gift.wish;
      const price = cents(gift);
      const priceText = price === null ? (purchased ? 'Amount paid unrecorded' : 'Price unknown')
        : currency.format(price / 100);
      row.append(node('strong', title), node('p', priceText));
      if (gift.received) row.append(node('p', purchased ? 'Marked received' : 'Received · excluded from claimed total'));
      else if (gift.archived) row.append(node('p', 'Removed from the wishlist'));
      if (!gift.archived) {
        const control = button('Edit assignment');
        control.setAttribute('aria-label', `Edit assignment for ${gift.wish}`);
        control.addEventListener('click', () => edit(gift.wish_id));
        row.append(control);
        if (!gift.received) {
          const confirm = button('Confirm in collection');
          const feedback = node('p');
          feedback.setAttribute('role', 'status');
          confirm.addEventListener('click', async () => {
            confirm.disabled = true;
            try {
              await confirmCollection(gift.wish_id);
            } catch {
              feedback.textContent = 'Could not confirm this gift. Try again.';
              confirm.disabled = false;
            }
          });
          row.append(confirm, feedback);
        }
      }
      return row;
    }));
    statuses.append(summary);
  }
  card.append(statuses);
  return card;
}

function assignmentForm(data, { ownerId, wishes, assign }) {
  const details = node('details', '', 'panel private-assignment');
  details.append(node('summary', 'Assign or update a gift'));
  const form = node('form', '', 'private-gift-fields');
  const availableWishes = [...wishes].sort((a, b) => a.name.localeCompare(b.name));
  const wish = Object.assign(node('select'), { required: true });
  wish.append(new Option('Choose a wish', ''), ...availableWishes.map(row => new Option(row.name, row.id)));
  const buyer = Object.assign(node('select'), { required: true });
  buyer.append(new Option('Choose a person', ''), new Option('You', ownerId),
    ...data.family.map(person => new Option(person.name || person.email, person.buyer_id)),
    new Option('Someone without an account', 'offline'));
  const offline = Object.assign(node('input'), { maxLength: 80 });
  const offlineLabel = field('Name for this gift', offline);
  const state = node('select');
  state.append(new Option('Claimed', 'claimed'), new Option('Purchased', 'purchased'));
  const amount = moneyInput();
  const cost = field('Amount paid in USD (optional)', amount);
  const help = node('p', paidHelp);
  const submit = button('Save assignment', 'submit');
  const hint = node('p');
  hint.setAttribute('role', 'status');
  const giftsByWish = new Map(data.gifts.map(gift => [gift.wish_id, gift]));
  const formFields = [wish, buyer, offline, state, amount, submit];

  function refreshFields() {
    offlineLabel.hidden = buyer.value !== 'offline';
    offline.required = !offlineLabel.hidden;
    help.hidden = cost.hidden = state.value !== 'purchased';
    amount.disabled = cost.hidden;
  }

  function loadWish() {
    const gift = giftsByWish.get(wish.value);
    buyer.value = gift?.offline_name ? 'offline' : gift?.buyer_id ?? '';
    offline.value = gift?.offline_name ?? '';
    state.value = gift?.status ?? 'claimed';
    amount.value = gift?.paid_total ?? '';
    hint.textContent = '';
    refreshFields();
  }

  wish.addEventListener('change', loadWish);
  buyer.addEventListener('change', () => {
    amount.value = '';
    refreshFields();
  });
  offline.addEventListener('input', () => {
    offline.setCustomValidity('');
    if (offline.value.trim() !== (giftsByWish.get(wish.value)?.offline_name ?? '')) amount.value = '';
  });
  state.addEventListener('change', refreshFields);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const gift = giftsByWish.get(wish.value);
    const name = buyer.value === 'offline' ? offline.value.trim() : null;
    if (buyer.value === 'offline' && !name) {
      offline.setCustomValidity('Enter a name to track this gift.');
      offline.reportValidity();
      return;
    }
    const values = {
      target_wish: wish.value, assigned_buyer: name ? null : buyer.value, offline_buyer: name,
      gift_status: state.value, amount_paid: state.value === 'purchased' ? amountOf(amount) : null,
      expected_claim: gift ? { buyer_id: gift.buyer_id, status: gift.status,
        offline_name: gift.offline_name, paid_total: gift.paid_total } : null
    };
    for (const control of formFields) control.disabled = true;
    try {
      await assign(values);
    } catch (error) {
      hint.textContent = ['23505', '40001'].includes(error.code)
        ? 'Someone updated this gift. Refresh the dashboard before saving.'
        : error.code === '22023' ? error.message : 'Could not save this assignment. Please try again.';
    } finally {
      for (const control of formFields) control.disabled = false;
      refreshFields();
    }
  });
  form.append(field('Wish', wish), field('Person', buyer), offlineLabel, field('Gift status', state),
    cost, help, submit, hint);
  details.append(form);
  refreshFields();
  return {
    details,
    edit(wishId) {
      if (submit.disabled) return;
      details.open = true;
      wish.value = wishId;
      loadWish();
      buyer.focus();
    }
  };
}

export function renderOwnerDashboard(section, data, linePrice, options) {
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
  gifts.append(node('h2', 'Who’s getting what'),
    node('p', 'Claimed estimates use wishlist prices. Spending uses the amounts entered for purchased gifts.'));
  const assignment = assignmentForm(data, options);
  gifts.append(assignment.details);
  const groups = buyerGiftGroups(data, options.ownerId);
  gifts.append(...groups.map(group => buyerGiftCard(group, linePrice, assignment.edit, options.confirmCollection)));
  const active = new Set(data.gifts.filter(gift => !gift.offline_name).map(gift => gift.buyer_id));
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
