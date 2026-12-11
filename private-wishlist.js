import {
  localWishKey, localDesignKey, uuidPattern, readLocalWishes, assignSourceKeys,
  heartRank, shopURL, wishPayload, designPayload, photoBlob, photoPath, isolatedTabAuth
} from './private-transfer.js?v=tab-sessions';

const get = id => document.getElementById(id);
const status = get('private-status');
const signin = get('private-signin');
const share = get('private-share');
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
let membership;
let loadVersion = 0;
let pendingDesign;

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
  for (const id of ['private-wishes', 'private-designs', 'private-picks']) get(id).replaceChildren();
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
  const canSendDraft = Boolean(designPayload(localStorage));
  share.elements.design.disabled = !canSendDraft;
  if (!canSendDraft) share.elements.design.checked = false;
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
    button.disabled = true;
    try {
      const claims = client.from('sugarbyte_claims');
      if (action === 'reserve') {
        ok(await claims.insert({ list_id: current.list_id, wish_id: wish.id }));
      } else if (action === 'purchase') {
        const updated = ok(await claims.update({ status: 'purchased' }).eq('list_id', current.list_id)
          .eq('wish_id', wish.id).eq('buyer_id', claim.buyer_id).select('wish_id'));
        if (!updated.length) throw new Error('Claim changed');
      } else {
        const released = ok(await claims.delete().eq('list_id', current.list_id)
          .eq('wish_id', wish.id).eq('buyer_id', claim.buyer_id).select('wish_id'));
        if (!released.length) throw new Error('Claim changed');
      }
      if (membership === current) await loadRoom('Gift claim updated.');
    } catch (error) {
      if (membership === current) await loadRoom(error.code === '23505'
        ? 'Someone else already claimed this gift.' : 'That claim could not be changed. The list was refreshed.');
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

function wishCard(wish, claim, current, version) {
  const card = element('article', '', 'item private-card');
  const picture = element('div', '', 'pic');
  const content = element('div', '', 'card-copy');
  if (['pink', 'lilac', 'blue', 'lemon', 'cream'].includes(wish.color)) card.dataset.color = wish.color;
  if (!wish.photo_path && wish.emoji) picture.append(element('span', wish.emoji, 'pic-placeholder'));
  if (wish.photo_path) {
    picture.textContent = 'Loading photo…';
    queueMicrotask(() => attachPhoto(picture, wish.photo_path, version));
  }
  card.append(picture, content);
  content.append(element('h3', `${wish.photo_path && wish.emoji ? wish.emoji + ' ' : ''}${wish.name}`));
  const rank = heartRank(wish.heart_rank);
  const rankRow = element('div', '', 'rank-row private-hearts');
  rankRow.dataset.rank = rank;
  rankRow.setAttribute('role', 'img');
  rankRow.setAttribute('aria-label', rank ? `Rank: ${rank} out of 4 hearts` : 'Unranked');
  for (let index = 0; index < rank; index++) rankRow.append(element('span', '', 'pixel-heart'));
  content.append(rankRow, element('p', wish.collection));
  if (wish.price !== null) content.append(element('p', new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(wish.price), 'price'));
  const url = shopURL(wish.product_url);
  if (url) {
    const link = element('a', 'Shop link ↗');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    content.append(link);
  }
  if (current.role !== 'editor') {
    const ownClaim = claim?.buyer_id === userId;
    const actions = element('div', '', 'actions');
    if (wish.archived) content.append(element('p', 'Archived wish'));
    if (claim) {
      const label = claim.status === 'purchased' ? 'Purchased' : 'Claimed';
      content.append(element('p', ownClaim ? `${label} by you` : label));
      if (ownClaim && claim.status === 'claimed') actions.append(claimButton('Mark purchased', 'purchase', wish, claim, current));
      if (ownClaim || current.role === 'owner') actions.append(claimButton('Release claim', 'release', wish, claim, current));
    } else if (!wish.archived) {
      actions.append(claimButton('Claim gift', 'reserve', wish, claim, current));
    }
    content.append(actions);
  }
  return card;
}

function designCard({ draft, submitted_at: submittedAt }) {
  const card = element('article', '', 'panel private-design');
  card.append(element('h4', new Date(submittedAt).toLocaleDateString()));
  for (const side of ['front', 'back']) {
    const figure = element('figure', '', 'private-bag');
    figure.append(element('figcaption', side === 'front' ? 'Bag front' : 'Bag back'));
    const bag = element('div', '', 'lab-bag');
    const base = element('img');
    base.src = `assets/lab-bag-${side}.svg`;
    base.alt = '';
    base.width = 640;
    base.height = 440;
    const board = element('div', '', `lab-board bag-${side}`);
    for (const piece of draft.pieces ?? []) {
      if (piece?.side !== side || !Object.hasOwn(art, piece.charm)
        || !Number.isFinite(piece.x) || !Number.isFinite(piece.y)) continue;
      const [label, icon] = art[piece.charm];
      const pin = element('img', '', 'private-draft-pin');
      pin.src = `assets/lab-${icon}.png`;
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
  if (basket?.name || basket?.items?.length) {
    card.append(element('h4', basket.name || 'Brrr Basket'));
    const items = element('ul');
    for (const item of basket.items ?? []) {
      if (typeof item?.name !== 'string') continue;
      const rank = heartRank(item.rank);
      items.append(element('li', `${item.name}${rank ? ` · ${'♥'.repeat(rank)}` : ''}`));
    }
    card.append(items);
  }
  return card;
}

async function loadRoom(message = '') {
  clearPrivateContent();
  const version = loadVersion;
  const current = membership;
  if (!current) return;
  get('private-editor').hidden = current.role !== 'editor';
  get('private-list-title').textContent = current.sugarbyte_lists.title;
  status.textContent = 'Loading private wishlist…';
  try {
    const requests = [
      client.from('sugarbyte_wishes').select('*').eq('list_id', current.list_id).order('heart_rank', { ascending: false }),
      client.from('sugarbyte_designs').select('submitted_at,draft').eq('list_id', current.list_id).order('submitted_at', { ascending: false }),
      current.role === 'editor' ? { data: [] } : client.from('sugarbyte_claims').select('wish_id,buyer_id,status').eq('list_id', current.list_id)
    ];
    const [wishes, designs, claims] = (await Promise.all(requests)).map(ok);
    if (version !== loadVersion) return;
    const claimMap = new Map(claims.map(claim => [claim.wish_id, claim]));
    const cards = wishes.filter(wish => !wish.archived || claimMap.has(wish.id))
      .map(wish => wishCard(wish, claimMap.get(wish.id), current, version));
    get('private-wishes').replaceChildren(...(cards.length ? cards : [element('p', 'No wishes shared yet.')]));
    get('private-designs').replaceChildren(...(designs.length ? designs.map(designCard) : [element('p', 'No designs shared yet.')]));
    if (current.role === 'editor') preparePicker();
    status.textContent = message;
  } catch {
    if (version === loadVersion) status.textContent = 'Could not load this wishlist. Try refreshing or sign in again.';
  }
}

async function setSession(session) {
  userId = session?.user.id;
  const identity = userId;
  membership = undefined;
  clearPrivateContent();
  get('private-room').hidden = true;
  get('private-signout').hidden = !identity;
  signin.hidden = Boolean(identity);
  status.textContent = identity ? 'Checking your invitation…' : 'Sign in with the email on your invitation.';
  if (!identity) return;
  try {
    const memberships = ok(await client.from('sugarbyte_memberships')
      .select('list_id,role,sugarbyte_lists(title)').eq('user_id', identity));
    if (userId !== identity) return;
    const lists = memberships.filter(entry => entry.sugarbyte_lists);
    if (!lists.length) {
      status.textContent = 'This account has no invitation to a wishlist.';
      return;
    }
    const picker = get('private-list');
    picker.replaceChildren(...lists.map(entry => new Option(entry.sugarbyte_lists.title, entry.list_id)));
    get('private-list-picker').hidden = lists.length < 2;
    picker.onchange = () => {
      membership = lists.find(entry => entry.list_id === picker.value);
      loadRoom();
    };
    membership = lists[0];
    get('private-room').hidden = false;
    await loadRoom();
  } catch {
    if (userId === identity) status.textContent = 'Could not verify your invitation. Check the connection and sign in again.';
  }
}

async function uploadPhoto(listId, value) {
  const blob = await photoBlob(value);
  if (!blob) return null;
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

share.addEventListener('submit', async event => {
  event.preventDefault();
  const current = membership;
  if (current?.role !== 'editor') return;
  const button = share.querySelector('[type="submit"]');
  if (button.disabled) return;
  const fields = new FormData(share);
  const selected = new Set(fields.getAll('wish').map(Number));
  const withDesign = fields.has('design');
  if (!selected.size && !withDesign) {
    status.textContent = 'Select wishes or a design draft to send.';
    return;
  }
  button.disabled = true;
  status.textContent = 'Sending your selections…';
  try {
    const wishes = shelf();
    const chosen = wishes.filter(wish => selected.has(wish.id));
    if (chosen.length !== selected.size) throw new Error('Local wishlist changed');
    const draft = withDesign ? designPayload(localStorage) : null;
    if (withDesign && !draft) throw new Error('Missing local draft');
    assignSourceKeys(localStorage, wishes, selected);
    const serialized = JSON.stringify(draft);
    if (draft && (pendingDesign?.serialized !== serialized || pendingDesign?.list !== current.list_id)) {
      pendingDesign = { list: current.list_id, serialized, key: crypto.randomUUID() };
    }
    const payload = [];
    for (const wish of chosen) {
      if (membership !== current) return;
      payload.push(wishPayload(wish, await uploadPhoto(current.list_id, wish.img)));
    }
    if (membership !== current) return;
    ok(await client.rpc('sugarbyte_submit', {
      target_list: current.list_id, wishes: payload,
      design_key: draft ? pendingDesign.key : null, design_draft: draft
    }));
    pendingDesign = undefined;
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
    ok(await client.auth.signInWithOtp({
      email: signin.elements.email.value.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: new URL('private.html', location.href).href }
    }));
    status.textContent = 'If that address has an account, check its inbox for a sign-in link.';
  } catch {
    status.textContent = 'Could not send a sign-in link. Check the invited address or try again shortly.';
  } finally {
    button.disabled = false;
  }
});

get('private-signout').addEventListener('click', async () => {
  pendingDesign = undefined;
  await setSession(null);
  try {
    ok(await client.auth.signOut({ scope: 'local' }));
    location.replace(new URL('private.html', location.href));
  } catch {
    status.textContent = 'Sign-out could not be confirmed. Close this tab before handing over the device.';
  }
});
get('private-refresh').addEventListener('click', () => {
  if (userId) setSession({ user: { id: userId } });
});
window.addEventListener('storage', event => {
  if (membership?.role === 'editor' && (event.key === localWishKey || event.key === localDesignKey)) {
    preparePicker();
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
