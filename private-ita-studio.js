export const itaCharms = {
  bow: ['Gingham bow charm', 'bow'], cupcake: ['Frosted cupcake pin', 'cupcake'],
  heart: ['Pixel heart pin', 'heart'], star: ['Star dangle charm', 'star'],
  pearls: ['Pearl strand', 'pearls'], letter: ['Love letter pin', 'letter'],
  wand: ['Star wand charm', 'wand'], moon: ['Crescent moon charm', 'moon'],
  flower: ['Pastel flower charm', 'flower'], headphones: ['Pastel headphones pin', 'headphones']
};
const corners = [
  ['Sayori', '☀', 'sayori'], ['Monika', '✎', 'monika'],
  ['Natsuki', '♥', 'natsuki'], ['Yuri', '☾', 'yuri']
];
const hooks = [[29, 41], [40, 46], [50, 47], [60, 46], [71, 41]];
const blocked = (x, y) => (x < 26 || x > 74) && (y < 32 || y > 68);
const create = (tag, caption = '') => {
  const node = document.createElement(tag);
  node.textContent = caption;
  return node;
};

export function addItaTrim(board, editable = false) {
  const chain = create('img');
  chain.src = 'assets/ita-chain.svg';
  chain.alt = 'Gold charm chain';
  chain.className = 'private-ita-chain';
  board.append(chain);
  for (const [index, [name, mark, color]] of corners.entries()) {
    const sticker = create('span');
    sticker.className = `private-ita-sticker corner-${index}`;
    sticker.dataset.sticker = color;
    const face = create('span', mark);
    face.setAttribute('aria-hidden', 'true');
    sticker.append(face, create('small', name));
    sticker.title = `${name} corner · reserved`;
    board.append(sticker);
  }
  if (editable) {
    for (const [x, y] of hooks) {
      const slot = create('span');
      slot.className = 'private-ita-hook';
      slot.style.left = `${x}%`;
      slot.style.top = `${y - 6}%`;
      slot.setAttribute('aria-hidden', 'true');
      board.append(slot);
    }
  }
}

export function mountItaStudio({ section, lists, currentList, saved, save, share, onShared }) {
  const form = section.querySelector('form');
  const { bagName, destination, placement } = form.elements;
  const status = section.querySelector('[role="status"]');
  const shareButton = form.querySelector('[type="submit"]');
  const viewLink = section.querySelector('#private-ita-view');
  const palette = section.querySelector('#private-ita-catalog');
  const boards = [...section.querySelectorAll('[data-ita-side]')];
  const draft = {
    name: typeof saved?.name === 'string' ? saved.name : '',
    key: typeof saved?.key === 'string' ? saved.key : crypto.randomUUID(),
    pieces: Array.isArray(saved?.pieces) ? saved.pieces.filter(p => Object.hasOwn(itaCharms, p?.charm)
      && ['front', 'back'].includes(p.side) && Number.isFinite(p.x) && Number.isFinite(p.y)) : []
  };
  bagName.value = draft.name;
  destination.replaceChildren(...lists.map(list => new Option(list.sugarbyte_lists.title, list.list_id)));
  destination.value = lists.some(list => list.list_id === currentList) ? currentList : lists[0].list_id;
  let alive = true;
  let dragged = null;

  function change(message = '') {
    draft.key = crypto.randomUUID();
    save(draft);
    viewLink.hidden = true;
    status.textContent = message;
  }

  function place(charm, side, x, y) {
    const name = itaCharms[charm][0];
    x = Math.min(92, Math.max(8, Math.round(x)));
    y = Math.min(90, Math.max(10, Math.round(y)));
    if (side === 'front' && blocked(x, y)) {
      status.textContent = 'That corner already has a Literature Club sticker.';
      return;
    }
    if (side === 'front') {
      const hook = hooks.find(([hx, hy]) => Math.abs(hx - x) <= 5 && Math.abs(hy - y - 6) <= 10);
      if (hook) [x, y] = hook;
    }
    if (draft.pieces.some(piece => piece.charm !== charm && piece.side === side
      && Math.abs(piece.x - x) < 9 && Math.abs(piece.y - y) < 10)) {
      status.textContent = 'That spot already has a charm.';
      return;
    }
    const existing = draft.pieces.find(piece => piece.charm === charm);
    if (existing) Object.assign(existing, { side, x, y });
    else draft.pieces.push({ charm, side, x, y });
    change(`${name} placed on the ${side}.`);
    render();
    section.querySelector(`button[data-pin="${charm}"]`)?.focus({ preventScroll: true });
  }

  function addByButton(charm) {
    const side = placement.value === 'back' ? 'back' : 'front';
    const spots = placement.value === 'chain' ? hooks : [[34, 34], [49, 30], [64, 33], [34, 63], [50, 68], [64, 64]];
    const spot = spots.find(([x, y]) => !draft.pieces.some(piece => piece.side === side
      && Math.abs(piece.x - x) < 9 && Math.abs(piece.y - y) < 10));
    if (spot) place(charm, side, ...spot);
    else status.textContent = 'That area is full. Try another part of the bag.';
  }

  function wireDrag(button, charm, click) {
    let moved = false;
    button.onclick = event => { if (!moved || event.detail === 0) click(); };
    button.onpointerdown = start => {
      if (start.button !== 0 || !start.isPrimary) return;
      moved = false;
      button.setPointerCapture(start.pointerId);
      dragged = button.querySelector('img').cloneNode();
      dragged.className = 'private-ita-drag';
      dragged.hidden = true;
      section.append(dragged);
      button.onpointermove = event => {
        moved ||= Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 6;
        dragged.hidden = !moved;
        dragged.style.left = `${event.clientX}px`;
        dragged.style.top = `${event.clientY}px`;
      };
      const finish = event => {
        button.onpointermove = button.onpointerup = button.onpointercancel = button.onlostpointercapture = null;
        dragged?.remove();
        dragged = null;
        if (!moved || event.type !== 'pointerup') return;
        for (const board of boards) {
          const rect = board.getBoundingClientRect();
          const x = (event.clientX - rect.left) * 100 / rect.width;
          const y = (event.clientY - rect.top) * 100 / rect.height;
          if (x >= 0 && x <= 100 && y >= 0 && y <= 100) {
            place(charm, board.dataset.itaSide, x, y);
            break;
          }
        }
      };
      button.onpointerup = button.onpointercancel = button.onlostpointercapture = finish;
    };
  }
  function charmButton(charm, label, className) {
    const [name, icon] = itaCharms[charm];
    const button = create('button');
    button.type = 'button';
    button.className = className;
    button.setAttribute('aria-label', `${label} ${name}`);
    const img = create('img');
    img.src = `assets/lab-${icon}.png`;
    img.alt = '';
    button.append(img);
    return button;
  }
  function render() {
    palette.replaceChildren(...Object.keys(itaCharms).filter(charm => !draft.pieces.some(p => p.charm === charm)).map(charm => {
      const button = charmButton(charm, 'Add', 'private-ita-choice');
      button.append(create('span', itaCharms[charm][0]));
      wireDrag(button, charm, () => addByButton(charm));
      return button;
    }));
    for (const board of boards) {
      board.replaceChildren();
      if (board.dataset.itaSide === 'front') addItaTrim(board, true);
      for (const piece of draft.pieces.filter(p => p.side === board.dataset.itaSide)) {
        const button = charmButton(piece.charm, 'Remove or drag', 'private-ita-piece');
        button.dataset.pin = piece.charm;
        button.style.left = `${piece.x}%`;
        button.style.top = `${piece.y}%`;
        button.title = `${itaCharms[piece.charm][0]} · drag to move or tap to remove`;
        wireDrag(button, piece.charm, () => {
          draft.pieces = draft.pieces.filter(p => p.charm !== piece.charm);
          change(`${itaCharms[piece.charm][0]} removed.`);
          render();
          palette.querySelector('button')?.focus({ preventScroll: true });
        });
        board.append(button);
      }
    }
  }
  form.oninput = event => {
    if (event.target === bagName) {
      draft.name = bagName.value;
      change();
    }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (shareButton.disabled) return;
    if (!draft.name.trim() || !draft.pieces.length) {
      status.textContent = 'Name your bag and place a charm before sharing.';
      return;
    }
    const target = lists.find(list => list.list_id === destination.value);
    if (!target) return;
    save(draft);
    shareButton.disabled = true;
    status.textContent = 'Sharing your bag…';
    try {
      if (await share(target.list_id, draft) === false || !alive) return;
      status.textContent = `Ita bag shared to ${target.sugarbyte_lists.title}.`;
      viewLink.hidden = false;
      onShared(target.list_id);
    } catch {
      if (alive) status.textContent = 'Could not share this bag. Try again.';
    } finally {
      if (alive) shareButton.disabled = false;
    }
  };
  render();
  return () => {
    alive = false;
    form.oninput = form.onsubmit = null;
    dragged?.remove();
    palette.replaceChildren();
    boards.forEach(board => board.replaceChildren());
    status.textContent = '';
    viewLink.hidden = true;
    shareButton.disabled = false;
  };
}
