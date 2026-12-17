import {
  localWishKey, localDesignKey, uuidPattern, readLocalWishes, assignSourceKeys,
  heartRank, shopURL, wishPayload, designPayload, photoBlob, photoPath, resizeWishPhoto, isolatedTabAuth
} from './private-transfer.js?v=editor-save';
import { basketThemes, basketColors, basketPicture, mountBasketStudio } from './private-basket-studio.js?v=4';
import { addItaTrim, itaCharms, mountItaStudio, setItaCharmArt } from './private-ita-studio.js?v=chocola-taiga';
import { setupPrivateTour, renderGiftHelp } from './private-tour.js?v=gift-cart';
import { renderDisplayShelf } from './private-display-shelf.js?v=1';
import { purchaseEntry, renderOwnerDashboard, renderProductWatch } from './private-shopping-tools.js?v=gift-cart';

const get = id => document.getElementById(id);
const status = get('private-status');
const signin = get('private-signin');
const share = get('private-share');
const wishForm = get('private-wish-form');
const rankControl = get('private-edit-rank');
const saveStatus = get('private-save-status');
const designButton = get('private-share-design');
const designStatus = get('private-design-status');
const filters = get('private-filters');
const budgetForm = get('private-budget-form');
const showAll = get('private-show-all');
const chimes = get('private-chimes');
const menu = get('private-menu');
const cart = get('private-cart');
const ideaForm = get('private-idea-form');
const shipping = get('private-shipping');
const shippingTax = get('private-shipping-tax');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const viewNames = new Map([['bag', 'Ita bag ideas'], ['basket', 'Brrr basket ideas'], ['shopping', 'Gift cart'],
  ['studio', 'Brrr Basket Studio'], ['ita', 'Ita Bag Studio'], ['shelf', 'Display Shelf'], ['purchases', 'My purchases'],
  ['watch', 'Product watchlist'], ['owner', 'Owner dashboard']]);
const pageParams = new URL(location.href).searchParams;
const requestedView = pageParams.get('view');
const watchWish = pageParams.get('wish');
const view = viewNames.has(requestedView) ? requestedView : 'wishes';
const gallery = view === 'studio' ? 'basket' : view === 'ita' ? 'bag' : view;
const designView = gallery === 'bag' || gallery === 'basket';
const editId = ['studio', 'ita'].includes(view) && uuidPattern.test(pageParams.get('edit') ?? '') ? pageParams.get('edit') : null;
const requestedList = uuidPattern.test(pageParams.get('list') ?? '') ? pageParams.get('list') : null;
get('private-page-title').textContent = editId ? (view === 'ita' ? 'Edit shared ita bag' : 'Edit shared basket')
  : viewNames.get(view) ?? 'Private wishlist';
for (const link of document.querySelectorAll('#private-menu a, #private-tabs a')) {
  if ((new URL(link.href).searchParams.get('view') ?? 'wishes') === view) link.setAttribute('aria-current', 'page');
}
const photoBucket = 'sugarbyte-wish-photos';
const objectURLs = new Set();
const art = {
  natsuki: ['Natsuki', 'bow'], club: ['Literature Club', 'book'], cupcake: ['Cupcake', 'cupcake'],
  letter: ['Love letter', 'letter'], heart: ['Pixel heart', 'heart'], luka: ['Luka', 'headphones'],
  madoka: ['Madoka', 'wand'], kangel: ['KAngel', 'screen'], misa: ['Misa', 'moon'],
  ochaco: ['Ochaco', 'flower'], sylveon: ['Sylveon', 'bow'], star: ['Jirachi star', 'star'],
  bow: ['Ribbon bow', 'bow'], pearls: ['Pearls', 'pearls']
};
let client;
let userId;
let accountEmail;
let membership;
let loadVersion = 0;
let pendingDesign;
let editingWish;
let newWishKey;
let selectedRank = 0;
let wishRows = [];
let buyerRows = [];
let budgetCents = null;
let remainingCents = null;
let selectedGifts = new Set();
const claimSelected = get('private-claim-selected');
const unselectAll = get('private-unselect-all');
let pendingIdea;
let cheerTimer;
let audioContext;
let editorLists = [];
let unmountStudio;
let buyerNotices = [];
let noticeVersion = 0;
let personalClaims = new Set();
let personalSyncVersion = 0;
let pendingPersonalSaves = 0;
const studioCollections = new Set(['Brrr Basket Studio', 'Ita Bag Studio']);

function readPreference(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function savePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The wishlist still works when browser storage is unavailable.
  }
}

const startTour = setupPrivateTour({ read: readPreference, save: savePreference });
function sessionList(identity, nextList) {
  const key = `sugarbyte-private-list:${identity}`;
  try {
    if (nextList === null) sessionStorage.removeItem(key);
    else if (nextList !== undefined) sessionStorage.setItem(key, nextList);
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
const budgetKey = () => `sugarbyte-private-budget:${userId}:${membership.list_id}`;
const selectionKey = () => `sugarbyte-private-selection:${userId}:${membership.list_id}`;
const shippingKey = () => `sugarbyte-private-shipping:${userId}:${membership.list_id}`;
const personalClaimsKey = list => `sugarbyte-private-personal-claims:${userId}:${list.list_id}`;
const hasDisplayShelf = list => list.role === 'editor' && list.sugarbyte_lists.title === 'Family Christmas List';
const tracksPersonalClaims = list => view === 'wishes' && hasDisplayShelf(list);

function renderPersonalClaims() {
  const total = wishRows.length;
  const marked = wishRows.filter(({ wish }) => personalClaims.has(wish.id)).length;
  get('private-personal-claim-count').textContent = `${marked} of ${total} wishes marked claimed`;
  const progress = get('private-personal-claim-progress');
  progress.max = total || 1;
  progress.value = marked;
  for (const { wish, card } of wishRows) {
    const button = card.querySelector('.private-personal-claim');
    paintPersonalClaim(button, personalClaims.has(wish.id));
  }
}

function paintPersonalClaim(button, marked) {
  button.setAttribute('aria-pressed', String(marked));
  button.textContent = marked ? '✓ Claimed' : '♡ Claimed';
}

function upsertPersonalClaims(rows, ignoreDuplicates = false) {
  return client.from('sugarbyte_personal_wish_marks')
    .upsert(rows, { onConflict: 'user_id,list_id,wish_id', ignoreDuplicates });
}

async function readPersonalClaims(current, wishes) {
  const identity = userId;
  if (wishes) {
    const key = personalClaimsKey(current);
    let saved;
    try { saved = JSON.parse(readPreference(key)); } catch { /* Ignore an unreadable local copy. */ }
    if (Array.isArray(saved)) {
      const wanted = new Set(saved);
      const rows = wishes.filter(wish => !wish.archived && wanted.has(wish.id)).map(wish => ({
        user_id: identity, list_id: current.list_id, wish_id: wish.id, marked: true
      }));
      // Keep a server-side undo even when a different device has an older local mark.
      if (rows.length) ok(await upsertPersonalClaims(rows, true));
      savePreference(key, 'null');
    }
  }
  const rows = ok(await client.from('sugarbyte_personal_wish_marks').select('wish_id')
    .eq('user_id', identity).eq('list_id', current.list_id).eq('marked', true));
  return new Set(rows.map(row => row.wish_id));
}

function receivedWishes(current) {
  return current.role === 'editor' ? { data: [] }
    : client.rpc('sugarbyte_received_wishes', { target_list: current.list_id });
}

function personalClaimButton(wish, current) {
  const button = element('button', '♡ Claimed', 'private-personal-claim');
  button.type = 'button';
  button.setAttribute('aria-label', `Claimed: ${wish.name}`);
  paintPersonalClaim(button, personalClaims.has(wish.id));
  button.addEventListener('click', async () => {
    if (membership !== current) return;
    const marked = !personalClaims.has(wish.id);
    const version = loadVersion;
    ++personalSyncVersion;
    ++pendingPersonalSaves;
    button.disabled = true;
    const syncStatus = get('private-personal-claim-status');
    syncStatus.textContent = '';
    try {
      ok(await upsertPersonalClaims([{ user_id: userId, list_id: current.list_id, wish_id: wish.id, marked }]));
      if (version !== loadVersion) return;
      if (marked) personalClaims.add(wish.id);
      else personalClaims.delete(wish.id);
      renderPersonalClaims();
    } catch {
      if (version === loadVersion) syncStatus.textContent = 'Could not save this mark. Tap again to retry.';
    } finally {
      --pendingPersonalSaves;
      button.disabled = false;
    }
  });
  return button;
}

document.addEventListener('visibilitychange', async () => {
  const current = membership;
  if (document.hidden || !current) return;
  if (current.role !== 'editor' && view === 'wishes') {
    await loadRoom();
    return;
  }
  const panel = get('private-personal-claims');
  if (panel.hidden || pendingPersonalSaves) return;
  const version = loadVersion;
  const syncVersion = ++personalSyncVersion;
  try {
    const marks = await readPersonalClaims(current);
    if (version !== loadVersion || syncVersion !== personalSyncVersion) return;
    personalClaims = marks;
    renderPersonalClaims();
  } catch {
    // Keep the last confirmed progress until the next refresh.
  }
});
const chimeKey = 'sugarbyte-private-chimes';
chimes.checked = readPreference(chimeKey) === 'on';
chimes.addEventListener('change', () => savePreference(chimeKey, chimes.checked ? 'on' : 'off'));

for (const details of [menu, cart]) {
  document.addEventListener('click', event => {
    if (details.open && !details.contains(event.target)) details.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && details.open) {
      details.open = false;
      details.querySelector('summary').focus();
    }
  });
}

function prepareChime() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!chimes.checked || !Audio) return;
  try {
    audioContext ??= new Audio();
    audioContext.resume().catch(() => {});
  } catch {
    // The visual cheer is available without audio.
  }
}

function cheer(message, claimed = false) {
  clearTimeout(cheerTimer);
  const bubble = get('private-cheer-template').content.firstElementChild.cloneNode(true);
  bubble.querySelector('strong').textContent = message;
  get('private-cheer').replaceChildren(bubble);
  get('private-cheer-status').textContent = message;
  cheerTimer = setTimeout(() => {
    get('private-cheer').replaceChildren();
    get('private-cheer-status').textContent = '';
  }, 3200);
  if (!chimes.checked || audioContext?.state !== 'running') return;
  const notes = claimed ? [659.25, 880, 1046.5] : [523.25, 659.25, 783.99];
  for (const [index, frequency] of notes.entries()) {
    const start = audioContext.currentTime + index * .095;
    const tone = audioContext.createOscillator();
    const volume = audioContext.createGain();
    tone.type = 'sine';
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(.0001, start);
    volume.gain.exponentialRampToValueAtTime(.075, start + .025);
    volume.gain.exponentialRampToValueAtTime(.0001, start + .23);
    tone.connect(volume).connect(audioContext.destination);
    tone.start(start);
    tone.stop(start + .24);
  }
}

function priceInCents(value) {
  if (value == null || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? Math.round(amount * 100) : null;
}

function copyQuantity(value) {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= 36 ? count : 1;
}

function linePrice(wish) {
  const unit = priceInCents(wish.price);
  return unit === null ? null : unit * copyQuantity(wish.quantity);
}

function priceLabel(wish) {
  const total = linePrice(wish);
  if (total === null) return 'Price unknown';
  const copies = copyQuantity(wish.quantity);
  return copies === 1 ? money.format(total / 100)
    : `${copies} × ${money.format(priceInCents(wish.price) / 100)} = ${money.format(total / 100)}`;
}

function isMyClaim(claim) {
  return claim?.buyer_id === userId && !claim?.is_offline;
}

function selectedRows() {
  return buyerRows.filter(row => selectedGifts.has(row.wish.id) && !row.claim && !row.wish.archived && !row.received);
}

function saveSelections() {
  savePreference(selectionKey(), JSON.stringify([...selectedGifts]));
}

function toggleSelection(wishId) {
  if (!membership || membership.role === 'editor' || claimSelected.dataset.busy) {
    if (membership?.role !== 'editor') renderSelections(selectedRows());
    return;
  }
  if (selectedGifts.has(wishId)) selectedGifts.delete(wishId);
  else selectedGifts.add(wishId);
  saveSelections();
  updateBudget();
  renderWishFilters();
}

function renderSelections(rows) {
  const sum = rows.reduce((total, row) => total + (row.price ?? 0), 0);
  const unknown = rows.filter(row => row.price === null).length;
  get('private-selected-total').textContent = rows.length
    ? `${rows.length} selected · ${money.format(sum / 100)} estimated${unknown ? ` · ${unknown} without a price` : ''}`
    : 'Check gifts to try them in your cart.';
  claimSelected.disabled = unselectAll.disabled = !rows.length || Boolean(claimSelected.dataset.busy);
  claimSelected.textContent = rows.length ? `Reserve ${rows.length} ${rows.length === 1 ? 'gift' : 'gifts'}` : 'Reserve selected';
  get('private-cart-reserve').textContent = claimSelected.textContent;
  get('private-cart-reserve').disabled = get('private-cart-clear').disabled = claimSelected.disabled;
  for (const control of document.querySelectorAll('[data-budget-select]')) {
    control.checked = selectedGifts.has(control.dataset.budgetSelect);
  }
  return sum;
}

function updateBudget() {
  const myGifts = ownGifts('claimed');
  const committed = myGifts.reduce((sum, row) => sum + (row.price ?? 0), 0);
  const selections = selectedRows();
  const selectedCents = renderSelections(selections);
  remainingCents = budgetCents === null ? null : budgetCents - committed - selectedCents;
  get('private-budget-balance').textContent = remainingCents === null
    ? 'Set a budget to see your balance.' : money.format(remainingCents / 100);
  renderCartItems(selections, selectedCents);
  get('private-cart-balance').textContent = remainingCents === null
    ? 'Set a budget on Wishes to see what’s left.' : `${money.format(remainingCents / 100)} left in your budget`;
  const unknown = myGifts.filter(row => row.price === null).length;
  showAll.disabled = budgetCents === null;
  get('private-clear-budget').hidden = budgetCents === null;
  get('private-budget-hint').textContent = budgetCents === null
    ? 'No budget set. Enter an amount, then tap Set budget.'
    : `${money.format(committed / 100)} in gifts still to buy.${unknown ? ` ${unknown} without a price.` : ''} Selections also count toward this preview.`;
}

function renderWishFilters() {
  const { search, collection, rank, sort } = filters.elements;
  const query = search.value.trim().toLowerCase();
  const withinBudget = remainingCents !== null && !showAll.checked;
  const ordered = [...wishRows].sort((a, b) => sort.value === 'name'
    ? a.wish.name.localeCompare(b.wish.name) : b.rank - a.rank);
  let visible = 0;
  for (const row of ordered) {
    const { card, wish, claim, price } = row;
    card.hidden = (query && !`${wish.name} ${wish.collection}`.toLowerCase().includes(query))
      || (collection.value !== '' && wish.collection !== collection.value)
      || (rank.value !== '' && row.rank !== Number(rank.value))
      || (withinBudget && !selectedGifts.has(wish.id) && (Boolean(claim) || (price !== null && price > remainingCents)));
    if (!card.hidden) visible++;
  }
  const count = get('private-wish-count');
  count.textContent = visible ? `${visible} of ${wishRows.length} wishes`
    : wishRows.length ? 'No wishes match these filters.' : 'No wishes shared yet.';
  const cards = get('private-wishes');
  if (ordered.some((row, index) => cards.children[index] !== row.card)) {
    cards.append(...ordered.map(row => row.card));
  }
}

function configureList() {
  const canClaim = membership.role !== 'editor';
  filters.reset();
  filters.elements.collection.replaceChildren(new Option('All collections', ''));
  get('private-budget').hidden = !canClaim;
  get('private-selection').hidden = !canClaim;
  selectedGifts = new Set();
  if (canClaim) {
    try {
      const stored = JSON.parse(readPreference(selectionKey()));
      if (Array.isArray(stored)) selectedGifts = new Set(stored.filter(id => uuidPattern.test(id)));
    } catch { /* A new selection tray is empty. */ }
  }
  get('private-checklist-link').hidden = !canClaim;
  get('private-purchases-link').hidden = !canClaim;
  get('private-idea-panel').hidden = !(canClaim && designView);
  get('private-idea-panel').open = false;
  cart.open = false;
  cart.hidden = true;
  clearBuyerNotices();
  ideaForm.reset();
  get('private-idea-status').textContent = '';
  pendingIdea = undefined;
  budgetForm.reset();
  budgetCents = canClaim ? priceInCents(readPreference(budgetKey())) : null;
  budgetForm.elements.budget.value = budgetCents === null ? '' : (budgetCents / 100).toFixed(2);
  showAll.checked = false;
  const savedShipping = (canClaim ? readPreference(shippingKey()) : '')?.split('|') ?? [];
  shipping.value = savedShipping[0] ?? '';
  shippingTax.checked = savedShipping[1] === 'yes';
  remainingCents = null;
}

function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function ok(result) {
  if (result.error) throw result.error;
  return result.data;
}

function clearPrivateContent() {
  ++loadVersion;
  unmountStudio?.();
  unmountStudio = undefined;
  wishRows = [];
  buyerRows = [];
  personalClaims = new Set();
  get('private-personal-claims').hidden = true;
  get('private-personal-claim-status').textContent = '';
  get('private-shelf-view').hidden = true;
  get('private-display-shelves').replaceChildren();
  get('private-wish-count').textContent = '';
  get('private-budget-balance').textContent = '';
  for (const id of ['private-wishes', 'private-designs', 'private-picks', 'private-checklist', 'private-purchases',
    'private-shopping-totals', 'private-owner-view', 'private-watch-view']) get(id).replaceChildren();
  for (const url of objectURLs) URL.revokeObjectURL(url);
  objectURLs.clear();
}

function shelf() {
  const starter = seed.map(([name, category, price, url, img, emoji], id) => ({
    id, name, category, price, url, img, emoji, got: false, claim: '', status: 'available'
  }));
  return readLocalWishes(localStorage, starter);
}

function preparePicker() {
  const choices = get('private-picks');
  const selected = new Set(new FormData(share).getAll('wish'));
  choices.replaceChildren();
  for (const wish of shelf()) {
    const label = element('label', '', 'private-check');
    const box = element('input');
    box.type = 'checkbox';
    box.name = 'wish';
    box.value = wish.id;
    box.checked = selected.has(box.value);
    const rank = heartRank(wish.rank);
    label.append(box, document.createTextNode(`${wish.name}${rank ? ` · ${'♥'.repeat(rank)}` : ''}`));
    choices.append(label);
  }
  if (!choices.childElementCount) choices.append(element('p', 'No local wishes in this browser yet.'));
}

function availableDesign() {
  try {
    return designPayload(localStorage);
  } catch {
    return null;
  }
}

function updateDesignButton() {
  if (designButton.dataset.sending) return;
  const hasDraft = Boolean(availableDesign());
  designButton.disabled = !hasDraft;
  if (!hasDraft) designStatus.textContent = 'Save a draft in the Design Lab first.';
  else if (designStatus.textContent === 'Save a draft in the Design Lab first.') designStatus.textContent = '';
}

function paintRank(control = rankControl, rank = selectedRank) {
  control.dataset.rank = rank;
  for (const button of control.children) {
    const value = Number(button.dataset.rank);
    button.setAttribute('aria-pressed', String(value === rank));
    button.firstElementChild.classList.toggle('rank-filled', value <= rank);
  }
}

function addRankButtons(control, onPick) {
  for (let rank = 1; rank <= 4; rank++) {
    const button = element('button', '', 'rank-button');
    button.type = 'button';
    button.dataset.rank = rank;
    button.setAttribute('aria-label', rank === 1 ? '1 heart' : `${rank} hearts`);
    const heart = element('span', '', 'pixel-heart');
    heart.setAttribute('aria-hidden', 'true');
    button.append(heart);
    button.addEventListener('click', () => onPick(rank, button));
    control.append(button);
  }
}
addRankButtons(rankControl, rank => {
  selectedRank = selectedRank === rank ? 0 : rank;
  paintRank();
});
paintRank();

function editWish(wish) {
  editingWish = wish;
  newWishKey = undefined;
  wishForm.reset();
  saveStatus.textContent = '';
  const controls = wishForm.elements;
  if (wish) {
    controls.name.value = wish.name;
    controls.collection.value = wish.collection;
    controls.price.value = wish.price ?? '';
    controls.url.value = wish.product_url ?? '';
    controls.emoji.value = wish.emoji ?? '';
    controls.color.value = wish.color ?? '';
  }
  selectedRank = heartRank(wish?.heart_rank);
  paintRank();
  get('private-editor-title').textContent = wish ? 'Edit wish' : 'Add a wish';
  get('private-remove-photo').hidden = !wish?.photo_path;
  get('private-cancel-edit').hidden = !wish;
  get('private-remove-wish').hidden = !wish;
}

async function attachPhoto(frame, path, version) {
  try {
    const blob = ok(await client.storage.from(photoBucket).download(path));
    if (version !== loadVersion || !frame.isConnected) return;
    const url = URL.createObjectURL(blob);
    objectURLs.add(url);
    const image = element('img');
    image.alt = '';
    image.src = url;
    frame.replaceChildren(image);
  } catch {
    if (version === loadVersion && frame.isConnected) frame.replaceChildren(element('span', 'Photo unavailable'));
  }
}

function claimButton(label, action, wish, claim, current) {
  const button = element('button', label, action === 'reserve' ? 'primary' : '');
  button.type = 'button';
  button.addEventListener('click', async () => {
    if (action === 'reserve' && !await confirmReservation(current, 1)) return;
    if (membership !== current) return;
    if (action === 'reserve') prepareChime();
    button.disabled = true;
    try {
      const claims = client.from('sugarbyte_claims');
      if (action === 'reserve') {
        ok(await claims.insert({ list_id: current.list_id, wish_id: wish.id }));
      } else if (action === 'unpurchase') {
        const updated = ok(await claims.update({ status: 'claimed' }).eq('list_id', current.list_id)
          .eq('wish_id', wish.id).eq('buyer_id', claim.buyer_id).eq('status', claim.status).select('wish_id'));
        if (!updated.length) throw new Error('Claim changed');
      } else {
        const release = claims.delete().eq('list_id', current.list_id)
          .eq('wish_id', wish.id).eq('buyer_id', claim.buyer_id).eq('status', 'claimed');
        if (claim.reservation_id) release.eq('reservation_id', claim.reservation_id);
        const released = ok(await release.select('wish_id'));
        if (!released.length) throw new Error('Claim changed');
      }
      if (membership === current) {
        if (action === 'reserve') {
          selectedGifts.delete(wish.id);
          saveSelections();
          cheer('Gift reserved! ✦', true);
        }
        await loadRoom(action === 'reserve' ? 'Gift reserved. Find it in My purchases.' : 'Gift status updated.');
      }
    } catch (error) {
      if (membership === current) await loadRoom(error.code === '23505'
        ? 'Someone else already claimed this gift.' : 'That claim could not be changed. The list was refreshed.');
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

function purchaseControl(wish, claim, current) {
  return purchaseEntry({
    title: claim.status === 'purchased' ? 'Edit amount paid' : 'Mark purchased',
    wishName: wish.name,
    paid: claim.sugarbyte_claim_details?.paid_total,
    async save(amount) {
      ok(await client.rpc('sugarbyte_record_purchase', {
        target_list: current.list_id, target_wish: wish.id, expected_status: claim.status, amount_paid: amount
      }));
      if (membership === current) await loadRoom('Purchase saved.');
    }
  });
}

function wishPicture(wish, version, tag = 'div') {
  const picture = element(tag, '', 'pic');
  if (!wish.photo_path && wish.emoji) picture.append(element('span', wish.emoji, 'pic-placeholder'));
  if (wish.photo_path) {
    picture.textContent = 'Loading photo…';
    queueMicrotask(() => attachPhoto(picture, wish.photo_path, version));
  } else if (wish.product_image_url) {
    const image = element('img');
    image.src = wish.product_image_url;
    image.alt = wish.product_choice || wish.name;
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => {
      picture.replaceChildren(element('span', wish.emoji || '♡', 'pic-placeholder'));
    }, { once: true });
    picture.replaceChildren(image);
  }
  return picture;
}

function wishCard(wish, claim, current, version, showPersonalClaims) {
  const card = element('article', '', 'item private-card');
  const content = element('div', '', 'card-copy');
  if (['pink', 'lilac', 'blue', 'lemon', 'cream'].includes(wish.color)) card.dataset.color = wish.color;
  card.append(wishPicture(wish, version), content);
  content.append(element('h3', `${wish.photo_path && wish.emoji ? wish.emoji + ' ' : ''}${wish.name}`));
  const rank = heartRank(wish.heart_rank);
  const rankRow = element('div', '', 'rank-row private-hearts');
  if (current.role === 'editor') {
    rankRow.classList.add('private-quick-rank');
    rankRow.setAttribute('role', 'group');
    rankRow.setAttribute('aria-label', `Heart rank for ${wish.name}`);
    addRankButtons(rankRow, (picked, button) => saveQuickRank(wish, current, rankRow, picked, button));
    paintRank(rankRow, rank);
  } else {
    rankRow.dataset.rank = rank;
    rankRow.setAttribute('role', 'img');
    rankRow.setAttribute('aria-label', rank ? `Rank: ${rank} out of 4 hearts` : 'Unranked');
    for (let index = 0; index < rank; index++) rankRow.append(element('span', '', 'pixel-heart'));
  }
  content.append(rankRow, element('p', wish.collection));
  const availability = { sold_out: 'Sold out', preorder: 'Pre-order' }[wish.product_availability];
  if (availability) {
    const note = element('p', '', 'private-product-availability');
    note.append(element('strong', availability));
    if (wish.product_arrival) note.append(element('span', `Est. ${wish.product_arrival}`));
    content.append(note);
  }
  if (wish.product_choice) content.append(element('p', `Suggested pick: ${wish.product_choice}`, 'private-product-choice'));
  const fromStudio = studioCollections.has(wish.collection);
  if (wish.price != null && (current.role !== 'editor' || !fromStudio)) {
    const prefix = fromStudio ? 'Estimate ' : wish.product_choice ? 'Price when checked ' : '';
    content.append(element('p', prefix + priceLabel(wish), 'price'));
  }
  else if (current.role !== 'editor') content.append(element('p', 'Price unknown'));
  const url = fromStudio && current.role === 'editor' ? null : shopURL(wish.product_url);
  if (url) {
    const link = element('a', 'Shop link ↗');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    content.append(link);
  }
  if (current.role === 'editor' && !fromStudio) {
    const edit = element('button', 'Edit wish');
    edit.type = 'button';
    edit.setAttribute('aria-label', `Edit ${wish.name}`);
    edit.addEventListener('click', () => {
      if (wishForm.querySelector('[type="submit"]').disabled) return;
      editWish(wish);
      wishForm.elements.name.focus();
    });
    content.append(edit);
  } else if (current.role !== 'editor') {
    appendClaimActions(content, wish, claim, current, true);
  }
  if (showPersonalClaims) content.append(personalClaimButton(wish, current));
  return card;
}

async function saveQuickRank(wish, current, control, picked, button) {
  if (control.getAttribute('aria-busy') === 'true'
    || (editingWish?.id === wish.id && wishForm.querySelector('[type="submit"]').disabled)) return;
  const previous = heartRank(wish.heart_rank);
  const rank = picked === previous ? 0 : picked;
  const version = loadVersion;
  control.setAttribute('aria-busy', 'true');
  try {
    const changed = ok(await client.from('sugarbyte_wishes').update({ heart_rank: rank })
      .eq('list_id', current.list_id).eq('id', wish.id).select('id'));
    if (!changed.length) throw new Error('Wish not accessible');
    if (membership !== current) return;
    wish.heart_rank = rank;
    if (editingWish?.id === wish.id && selectedRank === previous) {
      selectedRank = rank;
      paintRank();
    }
    if (version !== loadVersion) {
      await loadRoom('Heart rank saved.');
      return;
    }
    const row = wishRows.find(entry => entry.wish.id === wish.id);
    if (row) row.rank = rank;
    paintRank(control, rank);
    renderWishFilters();
    if (!control.closest('article').hidden) button.focus({ preventScroll: true });
    status.textContent = rank ? `${wish.name} saved with ${rank} ${rank === 1 ? 'heart' : 'hearts'}.`
      : `Heart rank cleared for ${wish.name}.`;
  } catch {
    if (membership === current) status.textContent = 'Could not save the heart rank. Tap it again to retry.';
  } finally {
    control.removeAttribute('aria-busy');
  }
}

function appendClaimActions(content, wish, claim, current, canSelect = false) {
  const ownClaim = isMyClaim(claim);
  const actions = element('div', '', 'actions');
  if (wish.archived) content.append(element('p', 'Archived wish'));
  if (claim) {
    const label = claim.status === 'purchased' ? 'Purchased' : 'Reserved';
    content.append(element('p', ownClaim ? `${label} by you` : label));
    if (ownClaim && claim.status === 'claimed') actions.append(purchaseControl(wish, claim, current));
    if (claim.status === 'claimed' && (ownClaim || current.role === 'owner')) actions.append(claimButton('Undo reservation', 'release', wish, claim, current));
  } else if (!wish.archived) {
    if (canSelect) {
      const label = element('label', '', 'private-budget-toggle');
      const select = element('input');
      select.type = 'checkbox';
      select.dataset.budgetSelect = wish.id;
      select.checked = selectedGifts.has(wish.id);
      select.setAttribute('aria-label', `Count ${wish.name} in my budget`);
      select.addEventListener('change', () => toggleSelection(wish.id));
      label.append(select);
      actions.append(label);
    }
    actions.append(claimButton('I’ll buy this', 'reserve', wish, claim, current));
  }
  content.append(actions);
}

function studioDesign(draft) {
  return gallery === 'bag' ? typeof draft.bag?.name === 'string' : typeof draft.basket?.theme === 'string';
}

function designCard({ id, draft, submitted_by: author, submitted_at: submittedAt, updated_at: updatedAt }, current, linkedWishes) {
  const card = element('article', '', 'panel private-design');
  const name = gallery === 'bag' ? draft.bag?.name || 'Ita bag' : draft.basket?.name || 'Brrr Basket';
  card.append(element('h3', name), element('p', new Date(submittedAt).toLocaleDateString()));
  if (updatedAt) card.append(element('p', `Updated ${new Date(updatedAt).toLocaleDateString()}`));
  if (id && current.role === 'editor' && author === userId && studioDesign(draft)) {
    const link = element('a', gallery === 'bag' ? 'Edit shared bag' : 'Edit shared basket');
    link.href = `private.html?${new URLSearchParams({view: gallery === 'bag' ? 'ita' : 'studio', edit: id, list: current.list_id})}`;
    card.append(link);
  }
  for (const side of gallery === 'bag' ? ['front', 'back'] : []) {
    const figure = element('figure', '', 'private-bag');
    figure.append(element('figcaption', side === 'front' ? 'Bag front' : 'Bag back'));
    const bag = element('div', '', 'lab-bag');
    const base = element('img');
    base.src = `assets/lab-bag-${side}.svg`;
    base.alt = '';
    base.width = 640;
    base.height = 440;
    const board = element('div', '', `lab-board bag-${side}`);
    if (side === 'front' && draft.bag) addItaTrim(board);
    for (const piece of draft.pieces ?? []) {
      const charm = draft.bag ? itaCharms[piece?.charm] : art[piece?.charm];
      if (piece?.side !== side || !Array.isArray(charm) || !Number.isFinite(piece.x) || !Number.isFinite(piece.y)) continue;
      const [label, icon] = charm;
      const pin = element('img', '', 'private-draft-pin');
      if (draft.bag) {
        pin.classList.add('private-ita-draft-pin');
        setItaCharmArt(pin, piece.charm);
      } else {
        pin.src = `assets/lab-${icon}.png`;
      }
      pin.alt = label;
      pin.title = label;
      pin.style.left = `${Math.max(0, Math.min(100, piece.x))}%`;
      pin.style.top = `${Math.max(0, Math.min(100, piece.y))}%`;
      board.append(pin);
    }
    bag.append(base, board);
    figure.append(bag);
    card.append(figure);
  }
  const basket = draft.basket;
  if (gallery === 'basket') {
    card.append(basketPicture(basket.items ?? [], basket.colors));
    if (Object.hasOwn(basketThemes, basket.theme)) card.append(element('p', basketThemes[basket.theme]));
    if (Array.isArray(basket.colors)) {
      const swatches = element('div', '', 'private-basket-swatches');
      for (const key of basket.colors) {
        if (!Object.hasOwn(basketColors, key)) continue;
        const swatch = element('span', basketColors[key]);
        swatch.dataset.color = key;
        swatches.append(swatch);
      }
      card.append(swatches);
    }
  }
  const pieces = gallery === 'basket' ? basket.items ?? [] : draft.pieces ?? [];
  const repeats = new Map();
  for (const item of pieces) {
    if (item?.source_key) repeats.set(item.source_key, (repeats.get(item.source_key) ?? 0) + 1);
  }
  const displayed = new Set();
  const items = element('ul', '', 'private-basket-claim-list');
  for (const item of pieces) {
    const name = item?.name ?? (gallery === 'bag' ? art[item?.charm]?.[0] : null);
    if (typeof name !== 'string') continue;
    if (item.source_key && displayed.has(item.source_key)) continue;
    displayed.add(item.source_key);
    const rank = heartRank(item.rank);
    const row = element('li');
    row.append(element('strong', `${item.emoji ? item.emoji + ' ' : ''}${name}${rank ? ` · ${'♥'.repeat(rank)}` : ''}`));
    const placed = repeats.get(item.source_key);
    if (placed > 1) row.append(element('p', `Placed ${placed} times in this design`));
    const copies = draft.bag?.quantities?.[item.charm];
    if (copies != null) row.append(element('p', `Requested copies in this design: ${copyQuantity(copies)}`));
    const linked = linkedWishes.get(item.source_key);
    if (linked) {
      const { wish, claim } = linked;
      if (copies != null && copyQuantity(copies) !== copyQuantity(wish.quantity)) {
        row.append(element('p', `Current wishlist request: ${copyQuantity(wish.quantity)} copies`));
      }
      row.append(element('p', wish.price == null ? 'Price unknown' : `Estimate ${priceLabel(wish)}`));
      const url = shopURL(wish.product_url);
      if (url) {
        const link = element('a', 'View product ↗');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        row.append(link);
      }
      appendClaimActions(row, wish, claim, current, true);
    }
    items.append(row);
  }
  if (items.childElementCount) card.append(items);
  return card;
}

function ideaCard(idea) {
  const card = element('article', '', 'panel private-design');
  card.append(element('h3', idea.title), element('p', 'Idea from a buyer'));
  if (idea.theme) card.append(element('p', idea.theme));
  card.append(element('p', idea.items, 'private-idea-items'));
  return card;
}

function ownGifts(status) {
  return buyerRows.filter(row => row.claim?.status === status && isMyClaim(row.claim)
    && (status === 'purchased' || !row.received));
}

function updateCart(wishes, claims, received) {
  const claimMap = new Map(claims.map(claim => [claim.wish_id, claim]));
  buyerRows = wishes.map(wish => ({
    wish, claim: claimMap.get(wish.id), price: linePrice(wish), received: received.has(wish.id)
  }));
  cart.hidden = false;
  updateBudget();
  loadBuyerNotices(membership);
}

function renderCartItems(rows, subtotal) {
  const formatted = money.format(subtotal / 100);
  get('private-cart-total').textContent = formatted;
  const unknown = rows.filter(row => row.price === null).length;
  get('private-cart-subtotal').textContent = rows.length
    ? `· ${formatted} estimated${unknown ? ` · ${unknown} unpriced` : ''}` : '';
  describeCart();
  function cartItem({ wish }) {
    const item = element('li');
    item.append(element('strong', wish.name), element('p', priceLabel(wish)));
    const actions = element('div', '', 'actions');
    const url = shopURL(wish.product_url);
    if (url) {
      const link = element('a', 'Open product');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      actions.append(link);
    }
    actions.append(claimButton('I’ll buy this', 'reserve', wish, null, membership));
    const remove = element('button', 'Remove from cart');
    remove.type = 'button';
    remove.addEventListener('click', () => toggleSelection(wish.id));
    actions.append(remove);
    item.append(actions);
    return item;
  }
  const empty = 'Check a gift on Wishes to add it here while you decide.';
  get('private-cart-items').replaceChildren(...(rows.length ? rows.map(cartItem) : [element('li', empty)]));
  if (view === 'shopping') {
    const list = element('ul', '', 'private-checklist-items');
    list.append(...rows.map(cartItem));
    get('private-checklist').replaceChildren(rows.length ? list : element('p', empty));
    renderShoppingTotals();
  }
}

function describeCart() {
  const total = get('private-cart-total').textContent;
  const status = buyerNotices.length ? `, ${buyerNotices.length} unread wishlist changes` : '';
  cart.querySelector('summary').setAttribute('aria-label', `Gift cart, ${total} estimated${status}`);
}

function clearBuyerNotices() {
  noticeVersion++;
  buyerNotices = [];
  get('private-notices').hidden = true;
  get('private-notice-badge').hidden = true;
  get('private-notice-items').replaceChildren();
  get('private-notice-status').textContent = '';
}

async function loadBuyerNotices(current) {
  if (!current || current.role === 'editor' || cart.hidden) return;
  const version = ++noticeVersion;
  try {
    const rows = ok(await client.from('sugarbyte_buyer_notices')
      .select('id,wish_name,kind,previous_quantity,new_quantity')
      .eq('list_id', current.list_id).is('read_at', null).order('created_at', { ascending: false }).limit(20));
    if (membership !== current || version !== noticeVersion) return;
    buyerNotices = rows;
    const badge = get('private-notice-badge');
    badge.hidden = !rows.length;
    badge.textContent = rows.length === 20 ? '20+' : rows.length;
    get('private-notices').hidden = !rows.length;
    get('private-notice-status').textContent = '';
    get('private-notice-items').replaceChildren(...rows.map(row => {
      if (row.kind === 'received') {
        return element('li', `${row.wish_name} was marked as received. Skip buying this gift.`);
      }
      if (row.kind === 'removed') {
        return element('li', `${row.wish_name} was removed from the wishlist. Your claim is still in Check out.`);
      }
      return element('li', `${row.wish_name}: requested copies changed from ${row.previous_quantity} to ${row.new_quantity}.`);
    }));
    describeCart();
  } catch {
    if (membership === current && version === noticeVersion && cart.open) {
      get('private-notices').hidden = false;
      get('private-notice-status').textContent = 'Wishlist changes could not be checked. Open the bag again to retry.';
    }
  }
}

cart.addEventListener('toggle', () => { if (cart.open) loadBuyerNotices(membership); });
setInterval(() => { if (!document.hidden) loadBuyerNotices(membership); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadBuyerNotices(membership); });
get('private-notice-read').addEventListener('click', async event => {
  const button = event.currentTarget;
  const current = membership;
  if (!current || current.role === 'editor' || !buyerNotices.length || button.disabled) return;
  button.disabled = true;
  try {
    const ids = buyerNotices.map(row => row.id);
    ok(await client.from('sugarbyte_buyer_notices').update({ read_at: new Date().toISOString() })
      .eq('list_id', current.list_id).in('id', ids).is('read_at', null));
    if (membership === current) await loadBuyerNotices(current);
  } catch {
    if (membership === current) get('private-notice-status').textContent = 'Could not mark these changes read. Try again.';
  } finally {
    button.disabled = false;
  }
});

function renderShoppingTotals() {
  const gifts = selectedRows();
  const subtotal = gifts.reduce((sum, row) => sum + (row.price ?? 0), 0);
  const delivery = gifts.length ? priceInCents(shipping.value) ?? 0 : 0;
  const tax = Math.round((subtotal + (shippingTax.checked ? delivery : 0)) * .06);
  const totals = [
    ['Checked gifts estimate', subtotal],
    ['Estimated shipping', delivery], ['Estimated Maryland tax', tax],
    ['Estimated total', subtotal + delivery + tax]
  ];
  get('private-shopping-totals').replaceChildren(...totals.flatMap(([label, cents]) => [
    element('dt', label), element('dd', money.format(cents / 100))
  ]));
}

function renderPurchases(current) {
  const checklist = get('private-purchases');
  const gifts = buyerRows.filter(row => isMyClaim(row.claim));
  const finished = gifts.filter(row => row.claim.status === 'purchased');
  const amounts = finished.map(({ claim }) => priceInCents(claim.sugarbyte_claim_details?.paid_total));
  const missing = amounts.filter(amount => amount === null).length;
  const total = amounts.reduce((sum, amount) => sum + (amount ?? 0), 0);
  checklist.append(element('h2', 'Your gift statuses'));
  if (finished.length) {
    checklist.append(element('p', `Recorded spending · ${money.format(total / 100)}${missing ? ` · ${missing} missing an amount` : ''}`));
  }
  if (!gifts.length) {
    checklist.append(element('p', 'Your reserved and purchased gifts will appear here.'));
    return;
  }
  const list = element('ul', '', 'private-checklist-items');
  for (const { wish, claim, received } of gifts) {
    const purchased = claim.status === 'purchased';
    const item = element('li');
    const label = received ? 'Confirmed in collection' : purchased ? 'Purchased' : 'Reserved';
    item.append(element('strong', wish.name), element('p', label));
    if (!purchased && !received && claim.reserved_until) {
      const date = new Date(claim.reserved_until);
      item.append(element('p', `Reserved until ${date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`));
    }
    const paid = priceInCents(claim.sugarbyte_claim_details?.paid_total);
    item.append(element('p', paid === null ? priceLabel(wish) : `Paid ${money.format(paid / 100)}`));
    if (wish.product_choice) item.append(element('p', wish.product_choice, 'private-product-choice'));
    const actions = element('div', '', 'actions');
    const url = shopURL(wish.product_url);
    if (url) {
      const link = element('a', 'Open product');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      actions.append(link);
    }
    if (!received && !purchased) {
      const watch = element('a', 'Check listing');
      watch.href = `private.html?view=watch&wish=${wish.id}`;
      actions.append(watch);
    }
    if (!received || purchased) actions.append(purchaseControl(wish, claim, current));
    if (purchased && !received) actions.append(claimButton('Undo purchase', 'unpurchase', wish, claim, current));
    if (!purchased) actions.append(claimButton('Undo reservation', 'release', wish, claim, current));
    item.append(actions);
    list.append(item);
  }
  checklist.append(list);
}

async function loadRoom(message = '') {
  clearPrivateContent();
  const version = loadVersion;
  const current = membership;
  if (!current) return;
  const canClaim = current.role !== 'editor';
  get('private-shelf-link').hidden = !hasDisplayShelf(current);
  const welcome = get('private-welcome');
  const name = current.display_name?.trim();
  welcome.hidden = !name;
  welcome.textContent = name ? `Welcome, ${name}! ♡` : '';
  get('private-editor').hidden = canClaim;
  get('private-wishlist-view').hidden = view !== 'wishes';
  get('private-design-view').hidden = !designView;
  get('private-shopping-view').hidden = view !== 'shopping' || !canClaim;
  get('private-purchases-view').hidden = view !== 'purchases' || !canClaim;
  get('private-owner-link').hidden = current.role !== 'owner';
  get('private-watch-link').hidden = !canClaim;
  get('private-owner-view').hidden = view !== 'owner' || current.role !== 'owner';
  get('private-watch-view').hidden = view !== 'watch' || !canClaim;
  get('private-studio').hidden = true;
  get('private-ita-studio').hidden = true;
  const studioLink = get('private-open-studio');
  studioLink.hidden = !['bag', 'basket'].includes(view) || !editorLists.length;
  studioLink.href = gallery === 'bag' ? 'private.html?view=ita' : 'private.html?view=studio';
  get('private-list-title').textContent = current.sugarbyte_lists.title;
  get('private-list-title').classList.toggle('visually-hidden', !get('private-list-picker').hidden);
  get('private-tabs').hidden = false;
  get('private-tab-cart').hidden = get('private-tab-purchases').hidden = !canClaim;
  get('private-tab-shelf').hidden = !hasDisplayShelf(current);
  get('private-fun-ita').hidden = get('private-fun-basket').hidden = !editorLists.length;
  renderGiftHelp(get('private-faq-content'), canClaim);
  if ((view === 'shopping' || view === 'purchases') && !canClaim) {
    status.textContent = 'The shopping checklist and purchase history are available to buyers on this wishlist.';
    return;
  }
  if (view === 'owner' && current.role !== 'owner') {
    status.textContent = 'The owner dashboard is available to the wishlist owner.';
    return;
  }
  if (view === 'watch' && !canClaim) {
    status.textContent = 'The product watchlist is available to buyers on this wishlist.';
    return;
  }
  status.textContent = 'Loading…';
  try {
    if (view === 'shelf') {
      if (!hasDisplayShelf(current)) {
        status.textContent = 'The Display Shelf is available in the Family Christmas List editor view.';
        return;
      }
      const wishes = ok(await client.from('sugarbyte_wishes')
        .select('id,name,emoji,photo_path,product_image_url').eq('list_id', current.list_id)
        .eq('archived', false).order('name'));
      if (version !== loadVersion) return;
      const marks = await readPersonalClaims(current, wishes);
      if (version !== loadVersion) return;
      const key = `sugarbyte-display-shelf:${userId}:${current.list_id}`;
      let saved;
      try { saved = JSON.parse(readPreference(key)); } catch { /* Start with the default arrangement. */ }
      const section = get('private-shelf-view');
      renderDisplayShelf(section, wishes.filter(wish => marks.has(wish.id)), Array.isArray(saved) ? saved : [],
        slots => savePreference(key, JSON.stringify(slots)),
        wish => wishPicture({ ...wish, emoji: wish.emoji || '🎀' }, version, 'span'));
      section.hidden = false;
      status.textContent = message;
      return;
    }
    if ((view === 'studio' || view === 'ita') && editorLists.length) {
      const isIta = view === 'ita';
      const catalog = isIta ? [] : ok(await client.from('sugarbyte_basket_catalog').select('id,name,emoji,themes,colors').order('name'));
      if (version !== loadVersion) return;
      const draftKey = isIta ? `sugarbyte-ita-draft:${userId}` : `sugarbyte-studio-draft:${userId}`;
      let saved;
      let revision = null;
      if (editId) {
        const [design] = ok(await client.from('sugarbyte_designs').select('draft,submitted_by,updated_at')
          .eq('list_id', current.list_id).eq('id', editId));
        if (version !== loadVersion) return;
        if (current.list_id !== requestedList || current.role !== 'editor'
            || design?.submitted_by !== userId || !studioDesign(design.draft)) {
          status.textContent = 'This shared design can only be edited by its author on the original wishlist.';
          return;
        }
        revision = design.updated_at ?? null;
        const draft = design.draft;
        saved = isIta ? { name: draft.bag.name, pieces: draft.pieces, quantities: draft.bag.quantities }
          : { name: draft.basket.name, theme: draft.basket.theme, colors: draft.basket.colors,
            items: draft.basket.items.map(item => item.source_key) };
      } else {
        try { saved = JSON.parse(readPreference(draftKey)); } catch { /* Start a fresh draft. */ }
      }
      const section = get(isIta ? 'private-ita-studio' : 'private-studio');
      const mount = isIta ? mountItaStudio : mountBasketStudio;
      unmountStudio = mount({
        section, catalog, lists: editId ? [current] : editorLists, currentList: current.list_id, saved, editing: Boolean(editId),
        save: draft => { if (!editId) savePreference(draftKey, JSON.stringify(draft)); },
        async share(target, draft) {
          prepareChime();
          const changes = isIta ? { bag_name: draft.name, placements: draft.pieces, copy_counts: draft.copyCounts }
            : { basket_name: draft.name, theme_key: draft.theme, palette: draft.colors, item_keys: draft.items };
          if (editId) {
            revision = ok(await client.rpc('sugarbyte_update_studio_design', {
              target_list: target, design_id: editId, expected_revision: revision, studio: view, changes
            }));
          } else {
            ok(await client.rpc(isIta ? 'sugarbyte_share_ita_bag' : 'sugarbyte_share_basket', {
              target_list: target, design_key: draft.key, ...changes
            }));
          }
          return version === loadVersion;
        },
        onShared(target) {
          sessionList(userId, target);
          cheer(editId ? 'Design updated! ♡' : isIta ? 'Ita bag shared! ♡' : 'Basket shared! ♡');
          if (editId) loadDesignGallery(current, version).catch(() => {});
        }
      });
      section.hidden = false;
    }
    if (designView) {
      await loadDesignGallery(current, version);
      if (version !== loadVersion) return;
      status.textContent = message;
      return;
    }
    const requests = [
      client.from('sugarbyte_wishes').select('*').eq('list_id', current.list_id).order('heart_rank', { ascending: false }),
      canClaim ? client.from('sugarbyte_claims').select(view === 'purchases' ? 'wish_id,buyer_id,status,is_offline,reservation_id,reserved_until,sugarbyte_claim_details(paid_total)' : 'wish_id,buyer_id,status,is_offline').eq('list_id', current.list_id) : { data: [] },
      receivedWishes(current)
    ];
    const [wishes, claims, received] = (await Promise.all(requests)).map(ok);
    if (version !== loadVersion) return;
    const alreadyReceived = new Set(received.map(row => row.wish_id));
    if (canClaim) updateCart(wishes, claims, alreadyReceived);
    if (view === 'owner') {
      const data = ok(await client.rpc('sugarbyte_owner_dashboard', { target_list: current.list_id }));
      if (version !== loadVersion) return;
      renderOwnerDashboard(get('private-owner-view'), data, linePrice, {
        ownerId: userId,
        wishes: wishes.filter(wish => !wish.archived),
        async assign(values) {
          ok(await client.rpc('sugarbyte_assign_gift', { target_list: current.list_id, ...values }));
          if (membership === current) await loadRoom('Gift assignment saved.');
        },
        async confirmCollection(wishId) {
          ok(await upsertPersonalClaims([{ user_id: userId, list_id: current.list_id, wish_id: wishId, marked: true }]));
          if (membership === current) await loadRoom('Gift confirmed in the collection.');
        }
      });
      status.textContent = message;
      return;
    }
    if (view === 'watch') {
      const checks = ok(await client.from('sugarbyte_product_watch').select('*').eq('list_id', current.list_id));
      if (version !== loadVersion) return;
      renderProductWatch(get('private-watch-view'), {
        wishes: wishes.filter(wish => !wish.archived).sort((a, b) => a.name.localeCompare(b.name)),
        checks,
        selected: watchWish,
        isCurrent: () => version === loadVersion,
        async save(wishId, values) {
          return ok(await client.rpc('sugarbyte_save_product_check', {
            target_list: current.list_id, target_wish: wishId,
            availability_state: values.availability, observed_price: values.checked_price, alternate_url: values.backup_url
          }));
        }
      });
      status.textContent = message;
      return;
    }
    let showPersonalClaims = tracksPersonalClaims(current);
    if (showPersonalClaims) {
      try {
        const marks = await readPersonalClaims(current, wishes);
        if (version !== loadVersion) return;
        personalClaims = marks;
      } catch {
        if (version !== loadVersion) return;
        showPersonalClaims = false;
      }
    }
    const claimMap = new Map(claims.map(claim => [claim.wish_id, claim]));
    wishRows = wishes.filter(wish => (view !== 'wishes' || !alreadyReceived.has(wish.id))
      && (view !== 'wishes' || !claimMap.has(wish.id))
      && (!wish.archived || claimMap.has(wish.id))).map(wish => {
      const claim = claimMap.get(wish.id);
      return { wish, claim, received: alreadyReceived.has(wish.id), price: linePrice(wish), rank: heartRank(wish.heart_rank),
        card: view === 'wishes' ? wishCard(wish, claim, current, version, showPersonalClaims) : null };
    });
    if (view === 'shopping' || view === 'purchases') {
      if (view === 'purchases') renderPurchases(current);
      status.textContent = message;
      return;
    }
    const collection = filters.elements.collection;
    const chosenCollection = collection.value;
    const collections = [...new Set(wishRows.map(({ wish }) => wish.collection))]
      .sort((a, b) => a.localeCompare(b));
    collection.replaceChildren(new Option('All collections', ''), ...collections.map(title => new Option(title, title)));
    if (collections.includes(chosenCollection)) collection.value = chosenCollection;
    if (current.role !== 'editor') {
      const available = new Set(wishRows.filter(row => !row.claim && !row.wish.archived).map(row => row.wish.id));
      selectedGifts = new Set([...selectedGifts].filter(id => available.has(id)));
      saveSelections();
      updateBudget();
    }
    renderWishFilters();
    if (showPersonalClaims) {
      renderPersonalClaims();
      get('private-personal-claims').hidden = false;
    }
    if (current.role === 'editor') {
      updateDesignButton();
      try {
        preparePicker();
      } catch {
        get('private-picks').replaceChildren(element('p', 'The wishlist on this device could not be opened.'));
      }
    }
    status.textContent = message || (tracksPersonalClaims(current) && !showPersonalClaims
      ? 'Your wishes loaded. Refresh to try syncing Claimed marks again.' : '');
  } catch {
    if (version === loadVersion) status.textContent = 'Could not load this wishlist. Try refreshing or sign in again.';
  }
}

async function loadDesignGallery(current, version) {
  const canClaim = current.role !== 'editor';
  const [designs, ideas, wishes, claims, received] = (await Promise.all([
    client.from('sugarbyte_designs').select('id,submitted_by,submitted_at,updated_at,draft')
      .eq('list_id', current.list_id).order('submitted_at', { ascending: false }),
    client.from('sugarbyte_design_ideas').select('title,theme,items')
      .eq('list_id', current.list_id).eq('kind', gallery).order('submitted_at', { ascending: false }),
    canClaim ? client.from('sugarbyte_wishes').select('id,source_key,name,price,quantity,product_url,archived')
      .eq('list_id', current.list_id) : { data: [] },
    canClaim ? client.from('sugarbyte_claims').select('wish_id,buyer_id,status,is_offline').eq('list_id', current.list_id) : { data: [] },
    receivedWishes(current)
  ])).map(ok);
  if (version !== loadVersion) return;
  const claimed = new Map(claims.map(claim => [claim.wish_id, claim]));
  const alreadyReceived = new Set(received.map(row => row.wish_id));
  if (canClaim) updateCart(wishes, claims, alreadyReceived);
  const linked = new Map(wishes.filter(wish => !alreadyReceived.has(wish.id) && claimed.get(wish.id)?.status !== 'purchased'
    && (!claimed.has(wish.id) || current.role === 'owner' || isMyClaim(claimed.get(wish.id))))
    .map(wish => [wish.source_key, { wish, claim: claimed.get(wish.id) }]));
  const cards = designs.filter(({ draft }) => gallery === 'bag' ? draft.pieces?.length
    : draft.basket?.name || draft.basket?.items?.length).map(design => designCard(design, current, linked));
  cards.push(...ideas.map(ideaCard));
  get('private-designs').replaceChildren(...(cards.length ? cards : [element('p', 'No ideas shared yet.')]));
}

async function setSession(session, preferredList) {
  const previousIdentity = userId;
  const keepEditorDraft = Boolean(preferredList && userId === session?.user.id && membership?.role === 'editor');
  const previousRole = userId === session?.user.id ? membership?.role : undefined;
  userId = session?.user.id;
  const identity = userId;
  accountEmail = session?.user.email ?? (previousIdentity === identity ? accountEmail : undefined);
  membership = undefined;
  editorLists = [];
  clearPrivateContent();
  if (!keepEditorDraft) editWish();
  get('private-room').hidden = true;
  get('private-signout').hidden = !identity;
  const accountLabel = get('private-account-label');
  accountLabel.hidden = !accountEmail;
  accountLabel.textContent = accountEmail ? `Signed in as ${accountEmail}` : '';
  get('private-welcome').hidden = true;
  get('private-welcome').textContent = '';
  get('private-owner-link').hidden = true;
  get('private-watch-link').hidden = true;
  get('private-refresh').hidden = !identity;
  get('private-list-picker').hidden = true;
  get('private-list-title').classList.remove('visually-hidden');
  get('private-tabs').hidden = true;
  get('private-shelf-link').hidden = true;
  get('private-checklist-link').hidden = true;
  get('private-purchases-link').hidden = true;
  get('private-studio-link').hidden = true;
  get('private-ita-link').hidden = true;
  if (!identity || previousIdentity !== identity) startTour(null);
  cart.hidden = true;
  cart.open = false;
  clearBuyerNotices();
  get('private-list-title').textContent = 'Private wishlist';
  signin.hidden = Boolean(identity);
  status.textContent = identity ? 'Checking your invitation…' : 'Sign in with the email on your invitation.';
  if (!identity) return;
  try {
    const memberships = ok(await client.from('sugarbyte_memberships')
      .select('list_id,role,display_name,sugarbyte_lists(title)').eq('user_id', identity));
    if (userId !== identity) return;
    const lists = memberships.filter(entry => entry.sugarbyte_lists)
      .sort((a, b) => a.sugarbyte_lists.title.localeCompare(b.sugarbyte_lists.title));
    if (!lists.length) {
      status.textContent = 'This account has no invitation to a wishlist.';
      return;
    }
    const picker = get('private-list');
    editorLists = lists.filter(entry => entry.role === 'editor');
    get('private-studio-link').hidden = !editorLists.length;
    get('private-ita-link').hidden = !editorLists.length;
    picker.replaceChildren(...lists.map(entry => new Option(entry.sugarbyte_lists.title, entry.list_id)));
    get('private-list-picker').hidden = lists.length < 2;
    picker.onchange = () => {
      membership = lists.find(entry => entry.list_id === picker.value);
      sessionList(identity, membership.list_id);
      if (editId || requestedList) {
        location.assign(`private.html?view=${view}`);
        return;
      }
      configureList();
      menu.open = false;
      editWish();
      share.reset();
      designStatus.textContent = '';
      loadRoom();
      startTour(identity, membership.role);
    };
    const selectedList = preferredList || requestedList || sessionList(identity);
    membership = lists.find(entry => entry.list_id === selectedList)
      ?? lists.find(entry => entry.sugarbyte_lists.title === 'Family Christmas List')
      ?? lists[0];
    picker.value = membership.list_id;
    sessionList(identity, membership.list_id);
    if (membership.list_id !== preferredList || membership.role !== previousRole) configureList();
    get('private-checklist-link').hidden = membership.role === 'editor';
    get('private-purchases-link').hidden = membership.role === 'editor';
    if (keepEditorDraft && (membership.list_id !== preferredList || membership.role !== 'editor')) editWish();
    get('private-room').hidden = false;
    await loadRoom();
    if (identity === userId && membership) startTour(identity, membership.role);
  } catch {
    if (userId === identity) status.textContent = 'Could not verify your invitation. Check the connection and sign in again.';
  }
}

async function uploadPhoto(listId, value) {
  const blob = await photoBlob(value);
  if (!blob) return null;
  return uploadBlob(listId, blob);
}

async function uploadBlob(listId, blob) {
  const path = await photoPath(listId, blob);
  const bucket = client.storage.from(photoBucket);
  const result = await bucket.upload(path, blob, { contentType: blob.type, upsert: false });
  if (result.error) {
    const existing = await bucket.download(path);
    if (existing.error) throw result.error;
    if (await photoPath(listId, existing.data) !== path) throw result.error;
  }
  return path;
}

get('private-cancel-edit').addEventListener('click', () => {
  if (wishForm.querySelector('[type="submit"]').disabled) return;
  editWish();
  wishForm.elements.name.focus();
});

get('private-remove-wish').addEventListener('click', async event => {
  const button = event.currentTarget;
  const current = membership;
  const wish = editingWish;
  if (current?.role !== 'editor' || !wish || button.disabled || wishForm.querySelector('[type="submit"]').disabled) return;
  if (!window.confirm(`Remove “${wish.name}” from this wishlist?`)) return;
  const submit = wishForm.querySelector('[type="submit"]');
  button.disabled = submit.disabled = true;
  try {
    const changed = ok(await client.from('sugarbyte_wishes').update({ archived: true })
      .eq('list_id', current.list_id).eq('id', wish.id).select('id'));
    if (!changed.length) throw new Error('Wish not accessible');
    if (membership !== current) return;
    editWish();
    await loadRoom('Wish removed.');
  } catch {
    if (membership === current) saveStatus.textContent = 'Could not remove this wish. Try again.';
  } finally {
    button.disabled = submit.disabled = false;
  }
});

wishForm.addEventListener('submit', async event => {
  event.preventDefault();
  const current = membership;
  const button = wishForm.querySelector('[type="submit"]');
  if (current?.role !== 'editor' || button.disabled) return;
  const fields = new FormData(wishForm);
  const name = fields.get('name').trim();
  const category = fields.get('collection').trim();
  if (!name || !category) {
    saveStatus.textContent = 'Enter a wish name and collection.';
    return;
  }
  const url = fields.get('url').trim();
  if (url && !shopURL(url)) {
    saveStatus.textContent = 'Use an http or https product link.';
    return;
  }
  const price = fields.get('price');
  const file = fields.get('photo');
  const original = editingWish;
  const wish = {
    name, category, url, price: price === '' ? null : Number(price),
    emoji: fields.get('emoji').trim(), color: fields.get('color'), rank: selectedRank,
    sharedSourceKey: original?.source_key ?? (newWishKey ??= crypto.randomUUID())
  };
  let uploaded = fields.has('removePhoto') ? null : original?.photo_path ?? null;
  prepareChime();
  button.disabled = true;
  saveStatus.textContent = 'Saving your wish…';
  try {
    if (file?.size) {
      try {
        const blob = await resizeWishPhoto(file);
        if (membership !== current) return;
        uploaded = await uploadBlob(current.list_id, blob);
      } catch (error) {
        if (membership === current) saveStatus.textContent = error instanceof Error
          ? error.message : 'Could not upload that photo. Try again or save without the photo.';
        return;
      }
    }
    if (membership !== current) return;
    ok(await client.rpc('sugarbyte_submit', { target_list: current.list_id, wishes: [wishPayload(wish, uploaded)] }));
    if (membership !== current) return;
    editWish();
    saveStatus.textContent = 'Saved to the shared wishlist.';
    cheer('Wish saved! ♡');
    await loadRoom('Wish saved.');
  } catch {
    if (membership === current) saveStatus.textContent = 'Could not save this wish. Check your connection and try again.';
  } finally {
    button.disabled = false;
  }
});

designButton.addEventListener('click', async () => {
  const current = membership;
  const draft = availableDesign();
  if (current?.role !== 'editor' || !draft || designButton.disabled) return;
  const serialized = JSON.stringify(draft);
  if (pendingDesign?.serialized !== serialized || pendingDesign?.list !== current.list_id) {
    pendingDesign = { list: current.list_id, serialized, key: crypto.randomUUID() };
  }
  prepareChime();
  designButton.dataset.sending = 'true';
  designButton.disabled = true;
  designStatus.textContent = 'Sharing your design…';
  try {
    ok(await client.rpc('sugarbyte_submit', {
      target_list: current.list_id, wishes: [], design_key: pendingDesign.key, design_draft: draft
    }));
    pendingDesign = undefined;
    if (membership !== current) return;
    designStatus.textContent = 'Design shared with the family.';
    cheer('Design shared! ♡');
    await loadRoom('Design shared.');
  } catch {
    if (membership === current) designStatus.textContent = 'Could not share this design. Try again.';
  } finally {
    delete designButton.dataset.sending;
    updateDesignButton();
  }
});

ideaForm.addEventListener('submit', async event => {
  event.preventDefault();
  const current = membership;
  const button = ideaForm.querySelector('button');
  const message = get('private-idea-status');
  if (!current || current.role === 'editor' || !designView || button.disabled) return;
  const fields = new FormData(ideaForm);
  const title = fields.get('title').trim();
  const theme = fields.get('theme').trim();
  const items = fields.get('items').trim();
  if (!title || !items) {
    message.textContent = 'Enter a name and some ideas to share.';
    return;
  }
  const draft = { list_id: current.list_id, kind: gallery, title, theme, items };
  const serialized = JSON.stringify(draft);
  if (pendingIdea?.serialized !== serialized) pendingIdea = { serialized, id: crypto.randomUUID() };
  const attempt = pendingIdea;
  prepareChime();
  button.disabled = true;
  message.textContent = 'Sharing your idea…';
  try {
    ok(await client.from('sugarbyte_design_ideas')
      .upsert({ id: attempt.id, ...draft }, { onConflict: 'id', ignoreDuplicates: true }));
    if (attempt === pendingIdea) pendingIdea = undefined;
    if (membership !== current) return;
    ideaForm.reset();
    message.textContent = 'Idea shared on this wishlist.';
    cheer('Idea shared! ♡');
    await loadRoom();
  } catch {
    if (membership === current) message.textContent = 'Could not share your idea. Please try again.';
  } finally {
    button.disabled = false;
  }
});

share.addEventListener('submit', async event => {
  event.preventDefault();
  const current = membership;
  if (current?.role !== 'editor') return;
  const button = share.querySelector('[type="submit"]');
  if (button.disabled) return;
  const fields = new FormData(share);
  const selected = new Set(fields.getAll('wish').map(Number));
  if (!selected.size) {
    status.textContent = 'Select wishes to send.';
    return;
  }
  button.disabled = true;
  status.textContent = 'Sending your selections…';
  try {
    const wishes = shelf();
    const chosen = wishes.filter(wish => selected.has(wish.id));
    if (chosen.length !== selected.size) throw new Error('Local wishlist changed');
    assignSourceKeys(localStorage, wishes, selected);
    const payload = [];
    for (const wish of chosen) {
      if (membership !== current) return;
      payload.push(wishPayload(wish, await uploadPhoto(current.list_id, wish.img)));
    }
    if (membership !== current) return;
    ok(await client.rpc('sugarbyte_submit', { target_list: current.list_id, wishes: payload }));
    if (membership !== current) return;
    share.reset();
    await loadRoom('Your selections were shared.');
  } catch {
    if (membership === current) status.textContent = 'Could not send these selections. Check the connection, wish details, and photos, then try again.';
  } finally {
    button.disabled = false;
  }
});

signin.addEventListener('submit', async event => {
  event.preventDefault();
  if (!client) return;
  const button = signin.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    const email = signin.elements.email.value.trim();
    const emailRedirectTo = new URL('private.html', location.href).href;
    const result = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo } });
    if (result.error?.code === 'signup_disabled') {
      // Invited accounts may still need to confirm their email before they can request a sign-in link.
      ok(await client.auth.resend({ type: 'signup', email, options: { emailRedirectTo } }));
    } else {
      ok(result);
    }
    status.textContent = 'If that address was invited, check the inbox and spam folder for the latest Sugarbyte sign-in link.';
  } catch {
    status.textContent = 'Could not send a sign-in link. Check the invited address or try again shortly.';
  } finally {
    button.disabled = false;
  }
});

get('private-signout').addEventListener('click', async () => {
  pendingDesign = undefined;
  if (userId) sessionList(userId, null);
  await setSession(null);
  try {
    ok(await client.auth.signOut({ scope: 'local' }));
    location.replace(new URL('private.html', location.href));
  } catch {
    status.textContent = 'Sign-out could not be confirmed. Close this tab before handing over the device.';
  }
});
function clearSelections() {
  if (!membership || membership.role === 'editor') return;
  selectedGifts.clear();
  saveSelections();
  updateBudget();
  renderWishFilters();
  (view === 'shopping' ? get('private-cart-balance') : get('private-selected-total')).focus();
}
unselectAll.addEventListener('click', clearSelections);
get('private-cart-clear').addEventListener('click', clearSelections);

const reserveDialog = get('private-reserve');
async function confirmReservation(current, count) {
  const key = `sugarbyte-skip-reserve:${userId}`;
  if (readPreference(key) === 'yes') return true;
  if (reserveDialog.open) return false;
  reserveDialog.returnValue = '';
  reserveDialog.querySelector('form').reset();
  get('private-reserve-title').textContent = count === 1 ? 'Reserve this gift?' : `Reserve ${count} gifts?`;
  reserveDialog.showModal();
  await new Promise(resolve => reserveDialog.addEventListener('close', resolve, { once: true }));
  if (membership !== current || reserveDialog.returnValue !== 'reserve') return false;
  if (reserveDialog.querySelector('[name="skip"]').checked) savePreference(key, 'yes');
  return true;
}
get('private-tab-fun').addEventListener('click', () => get('private-fun').showModal());
get('private-faq-open').addEventListener('click', () => get('private-faq').showModal());
get('private-faq-tour').addEventListener('click', () => {
  get('private-faq').close();
  get('private-tour-open').click();
});

async function reserveSelected() {
  const current = membership;
  const selected = selectedRows();
  if (!current || current.role === 'editor' || !selected.length || claimSelected.dataset.busy) return;
  if (!await confirmReservation(current, selected.length)) return;
  prepareChime();
  claimSelected.dataset.busy = 'true';
  updateBudget();
  try {
    ok(await client.from('sugarbyte_claims').insert(selected.map(({ wish }) => ({
      list_id: current.list_id, wish_id: wish.id
    }))));
    if (membership === current) {
      for (const { wish } of selected) selectedGifts.delete(wish.id);
      saveSelections();
      cheer('Gifts reserved! ✦', true);
      await loadRoom('Gifts reserved. Find them in My purchases.');
    }
  } catch {
    if (membership === current) await loadRoom('Could not confirm the batch. Review the refreshed selections before trying again.');
  } finally {
    delete claimSelected.dataset.busy;
    if (membership === current) {
      updateBudget();
      (view === 'shopping' ? get('private-cart-balance') : get('private-selected-total')).focus();
    }
  }
}
claimSelected.addEventListener('click', reserveSelected);
get('private-cart-reserve').addEventListener('click', reserveSelected);
filters.addEventListener('submit', event => event.preventDefault());
filters.addEventListener('input', renderWishFilters);
showAll.addEventListener('change', renderWishFilters);
budgetForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!membership || membership.role === 'editor' || view !== 'wishes') return;
  const value = budgetForm.elements.budget.value;
  budgetCents = priceInCents(value);
  savePreference(budgetKey(), value);
  showAll.checked = false;
  updateBudget();
  renderWishFilters();
});
get('private-clear-budget').addEventListener('click', () => {
  if (!membership || membership.role === 'editor' || view !== 'wishes') return;
  budgetForm.reset();
  budgetCents = null;
  savePreference(budgetKey(), '');
  showAll.checked = false;
  updateBudget();
  renderWishFilters();
  budgetForm.elements.budget.focus();
});
for (const control of [shipping, shippingTax]) {
  control.addEventListener('input', () => {
    if (!membership || membership.role === 'editor' || view !== 'shopping' || !shipping.validity.valid) return;
    savePreference(shippingKey(), `${shipping.value}|${shippingTax.checked ? 'yes' : 'no'}`);
    renderShoppingTotals();
  });
}
get('private-refresh').addEventListener('click', () => {
  menu.open = false;
  if (userId) setSession({ user: { id: userId } }, membership?.list_id);
});
window.addEventListener('storage', event => {
  if (membership?.role !== 'editor') return;
  if (event.key === localDesignKey || event.key === null) updateDesignButton();
  if (event.key === localWishKey || event.key === null) {
    try {
      preparePicker();
    } catch {
      get('private-picks').replaceChildren(element('p', 'The wishlist on this device could not be opened.'));
    }
  }
});

async function loadSDK() {
  const script = element('script');
  script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
  script.integrity = 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';
  script.crossOrigin = 'anonymous';
  await new Promise((resolve, reject) => {
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  return window.supabase;
}

try {
  const response = await fetch('private-config.json', { cache: 'no-store' });
  const config = await response.json();
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(config.url)
    || !/^sb_publishable_[\w-]+$/.test(config.publishableKey)) {
    status.textContent = 'The private wishlist is awaiting its Supabase connection.';
  } else {
    const sdk = await loadSDK();
    client = sdk.createClient(config.url, config.publishableKey, {
      auth: { ...isolatedTabAuth(sessionStorage), detectSessionInUrl: true }
    });
    client.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' || session?.user.id !== userId) {
        setTimeout(() => setSession(session), 0);
      }
    });
  }
} catch {
  status.textContent = 'The private wishlist could not connect. Try again shortly.';
}
