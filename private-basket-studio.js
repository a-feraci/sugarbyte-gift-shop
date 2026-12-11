export const basketThemes = {
  peppermint: 'Pink Peppermint', snowballet: 'Ice Blue Snow Ballet', gingerbread: 'Gingerbread & Cream',
  cozy: 'Snow day cozy', cafe: 'Candy café', spa: 'Soft spa night', craft: 'Pastel craft party'
};
export const basketColors = { pink: 'Pink', lilac: 'Lilac', blue: 'Blue', lemon: 'Lemon', cream: 'Cream' };
const seasonalColors = { peppermint: ['pink', 'cream'], snowballet: ['blue', 'cream'], gingerbread: ['cream', 'pink'] };

export function basketPicture(items, colors) {
  const art = document.createElement('div');
  art.className = 'private-basket-picture';
  art.dataset.color = colors?.[0] ?? 'cream';
  art.dataset.trim = colors?.[1] ?? colors?.[0] ?? 'cream';
  art.setAttribute('aria-hidden', 'true');
  const contents = document.createElement('div');
  contents.className = 'private-basket-keepsakes';
  for (const [index, item] of items.slice(0, 24).entries()) {
    const charm = document.createElement('span');
    charm.textContent = item.emoji || '🎁';
    charm.style.left = `${17 + (index % 6) * 12 + (Math.floor(index / 6) % 2) * 5}%`;
    charm.style.top = `${51 - Math.floor(index / 6) * 9 - Math.sin((index % 6) * .62) * 14}%`;
    charm.style.rotate = `${((index % 4) - 1.5) * 10}deg`;
    contents.append(charm);
  }
  art.append(contents);
  return art;
}

export function mountBasketStudio({ section, catalog, lists, currentList, saved, save, share, onShared, editing }) {
  const form = section.querySelector('form');
  const { basketName, theme, destination } = form.elements;
  const palette = form.querySelector('fieldset');
  const choices = section.querySelector('#private-basket-catalog');
  const items = section.querySelector('#private-basket-items');
  const drop = section.querySelector('#private-basket-drop');
  const empty = section.querySelector('#private-basket-empty');
  const picture = section.querySelector('#private-basket-picture');
  const status = section.querySelector('#private-basket-status');
  const viewLink = section.querySelector('#private-basket-view');
  const shareButton = form.querySelector('[type="submit"]');
  const help = section.querySelector('.private-share-help');
  shareButton.textContent = editing ? 'Save basket changes' : 'Share basket';
  help.textContent = editing ? 'Your changes update this basket on its original wishlist.'
    : 'Choose which private wishlist gets the finished basket. Buyers on that list can claim its items.';
  const stock = new Map(catalog.map(item => [item.id, item]));
  const draft = {
    name: typeof saved?.name === 'string' ? saved.name : '',
    theme: Object.hasOwn(basketThemes, saved?.theme) ? saved.theme : 'peppermint',
    colors: Array.isArray(saved?.colors) ? saved.colors.filter(color => Object.hasOwn(basketColors, color)) : ['pink', 'cream'],
    items: Array.isArray(saved?.items) ? [...new Set(saved.items.filter(id => stock.has(id)))] : [],
    key: typeof saved?.key === 'string' ? saved.key : crypto.randomUUID()
  };
  const element = (tag, value) => {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    return node;
  };
  const button = (caption, title) => {
    const node = element('button', caption);
    node.type = 'button';
    node.setAttribute('aria-label', title);
    return node;
  };
  basketName.value = draft.name;
  theme.replaceChildren(...Object.entries(basketThemes).map(([key, name]) => new Option(name, key)));
  theme.value = draft.theme;
  destination.replaceChildren(...lists.map(list => new Option(list.sugarbyte_lists.title, list.list_id)));
  destination.value = lists.some(list => list.list_id === currentList) ? currentList : lists[0].list_id;
  destination.disabled = Boolean(editing);
  for (const [key, name] of Object.entries(basketColors)) {
    const label = element('label');
    label.dataset.color = key;
    const input = element('input');
    input.type = 'checkbox';
    input.value = key;
    input.checked = draft.colors.includes(key);
    label.append(input, document.createTextNode(name));
    palette.append(label);
  }

  function changeDraft(message = '') {
    draft.key = crypto.randomUUID();
    save(draft);
    viewLink.hidden = true;
    status.textContent = message;
  }

  function add(id) {
    if (draft.items.includes(id)) return;
    draft.items.push(id);
    changeDraft(`${stock.get(id).name} added.`);
    render();
    items.querySelector('li:last-child button')?.focus({ preventScroll: true });
  }

  function dragItem(handle, id) {
    let moved = false;
    handle.onclick = event => { if (event.detail === 0 || !moved) add(id); };
    handle.onpointerdown = event => {
      if (event.button !== 0 || !event.isPrimary) return;
      moved = false;
      handle.setPointerCapture(event.pointerId);
      const drag = element('span', stock.get(id).emoji);
      drag.className = 'private-basket-drag';
      section.append(drag);
      function move(pointer) {
        if (Math.hypot(pointer.clientX - event.clientX, pointer.clientY - event.clientY) > 6) moved = true;
        drag.style.left = `${pointer.clientX}px`;
        drag.style.top = `${pointer.clientY}px`;
      }
      move(event);
      handle.onpointermove = move;
      function finish(pointer) {
        handle.onpointermove = handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = null;
        drag.remove();
        const target = drop.getBoundingClientRect();
        if (pointer.type === 'pointerup' && pointer.clientX >= target.left && pointer.clientX <= target.right
          && pointer.clientY >= target.top && pointer.clientY <= target.bottom) add(id);
      }
      handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = finish;
    };
  }

  function render() {
    drop.dataset.color = draft.colors[0] ?? 'cream';
    picture.replaceChildren(basketPicture(draft.items.map(id => stock.get(id)), draft.colors));
    const matching = catalog.filter(item => item.themes.includes(draft.theme)
      && (!draft.colors.length || item.colors.some(color => draft.colors.includes(color)))
      && !draft.items.includes(item.id));
    choices.replaceChildren(...matching.map(item => {
      const row = element('div');
      const handle = button(item.emoji, `Drag or add ${item.name}`);
      handle.className = 'private-basket-handle';
      dragItem(handle, item.id);
      row.append(handle, element('span', item.name));
      const append = button('Add', `Add ${item.name}`);
      append.onclick = () => add(item.id);
      row.append(append);
      return row;
    }));
    if (!matching.length) choices.append(element('p', 'No more matches. Try a different theme or color.'));
    items.replaceChildren(...draft.items.map(id => {
      const item = stock.get(id);
      const row = element('li');
      const remove = button('Remove', `Remove ${item.name}`);
      remove.onclick = () => {
        draft.items = draft.items.filter(key => key !== id);
        changeDraft(`${item.name} removed.`);
        render();
        const next = items.querySelector('button') ?? choices.querySelector('button') ?? theme;
        next.focus({ preventScroll: true });
      };
      row.append(element('span', `${item.emoji} ${item.name}`), remove);
      return row;
    }));
    empty.hidden = Boolean(draft.items.length);
  }
  form.oninput = event => {
    if (event.target === basketName) {
      draft.name = basketName.value;
      changeDraft();
    }
  };
  form.onchange = event => {
    if (event.target === theme || palette.contains(event.target)) {
      draft.theme = theme.value;
      if (event.target === theme && seasonalColors[theme.value]) {
        draft.colors = [...seasonalColors[theme.value]];
        for (const input of palette.querySelectorAll('input')) input.checked = draft.colors.includes(input.value);
      } else {
        const checked = [...palette.querySelectorAll('input:checked')].map(input => input.value);
        draft.colors = [...new Set([...draft.colors.filter(color => checked.includes(color)), ...checked])];
      }
      changeDraft();
      render();
    }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (shareButton.disabled) return;
    if (!draft.name.trim() || !draft.items.length || !draft.colors.length) {
      status.textContent = 'Add a name, at least one color, and an item before sharing.';
      return;
    }
    const target = lists.find(list => list.list_id === destination.value);
    if (!target) return;
    save(draft);
    shareButton.disabled = true;
    status.textContent = editing ? 'Saving basket changes…' : 'Sharing your basket…';
    try {
      const published = await share(target.list_id, draft);
      if (published === false || !section.isConnected) return;
      status.textContent = editing ? `Basket updated on ${target.sugarbyte_lists.title}.`
        : `Basket shared to ${target.sugarbyte_lists.title}.`;
      viewLink.hidden = false;
      onShared(target.list_id);
    } catch (error) {
      status.textContent = error.code === '40001' ? 'This basket changed elsewhere. Refresh to load the latest version.'
        : 'Could not save this basket. Try again.';
    } finally {
      shareButton.disabled = false;
    }
  };
  render();
  return () => {
    form.oninput = form.onchange = form.onsubmit = null;
    palette.querySelectorAll('label').forEach(label => label.remove());
    choices.replaceChildren();
    items.replaceChildren();
    picture.replaceChildren();
    section.querySelector('.private-basket-drag')?.remove();
    status.textContent = '';
    viewLink.hidden = true;
    shareButton.disabled = false;
  };
}
