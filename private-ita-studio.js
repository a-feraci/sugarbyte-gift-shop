export const itaCharms = {
  bow: ['Gingham bow charm', 'bow'], cupcake: ['Frosted cupcake pin', 'cupcake'],
  heart: ['Pixel heart pin', 'heart'], star: ['Star dangle charm', 'star'],
  pearls: ['Pearl strand', 'pearls'], letter: ['Love letter pin', 'letter'],
  wand: ['Star wand charm', 'wand'], moon: ['Crescent moon charm', 'moon'],
  flower: ['Pastel flower charm', 'flower'], headphones: ['Pastel headphones pin', 'headphones'],
  sayori: ['Sayori keychain', 'flower'], monika: ['Monika keychain', 'book'],
  natsuki: ['Natsuki keychain', 'bow'], yuri: ['Yuri keychain', 'moon'],
  luka: ['Megurine Luka keychain', 'headphones'], madoka: ['Madoka keychain', 'wand'],
  kangel: ['KAngel keychain', 'screen'], misa: ['Misa keychain', 'moon'],
  ochaco: ['Ochaco keychain', 'flower'], sylveon: ['Sylveon keychain', 'bow'],
  jirachi: ['Jirachi star charm', 'star'], club: ['Literature Club book pin', 'book'],
  ironmouse: ["Ironmouse Rounded Acrylic Keychain", "heart", "https://i.etsystatic.com/17501194/r/il/b4becb/8177974785/il_1080xN.8177974785_l7i4.jpg"],
  ironmouse_cutiebunni: ["Ironmouse Enamel Pin · Cutie Bunni", "star", "https://cdn.shopify.com/s/files/1/0249/3798/8193/files/rn-image_picker_lib_temp_5e74d9e9-5952-44cf-b1d7-7bf968ab4eae.jpg?v=1711421303"],
  ironmouse_ironmart: ["Ironmouse IronMart Enamel Pin Set", "bow", "https://cdn.shopify.com/s/files/1/0960/6378/3196/files/Pin_set_1.png?v=1793716368"],
  chocola: ["Chocola Rounded Acrylic Keychain", "heart", "https://i.etsystatic.com/17501194/r/il/bf42da/8178041181/il_1080xN.8178041181_hq4c.jpg"],
  taiga: ["Aisaka Taiga Rounded Acrylic Keychain", "star", "https://i.etsystatic.com/17501194/r/il/c1a4a9/7778198027/il_1080xN.7778198027_3x8l.jpg"]
};
const shortCharmLabels = {
  bow: 'Bow', cupcake: 'Cupcake', heart: 'Pixel heart', star: 'Dangle star', pearls: 'Pearls',
  letter: 'Love letter', wand: 'Star wand', moon: 'Moon', flower: 'Flower', headphones: 'Headphones',
  sayori: 'Sayori', monika: 'Monika', natsuki: 'Natsuki', yuri: 'Yuri', luka: 'Luka',
  madoka: 'Madoka', kangel: 'KAngel', misa: 'Misa', ochaco: 'Ochaco', sylveon: 'Sylveon',
  jirachi: 'Jirachi', club: 'Club book',
  ironmouse: 'Ironmouse', ironmouse_cutiebunni: 'Mouse pin', ironmouse_ironmart: 'IronMart pins', chocola: 'Chocola', taiga: 'Taiga'
};
const corners = [
  ['Sayori', '☀', 'sayori'], ['Monika', '✎', 'monika'],
  ['Natsuki', '♥', 'natsuki'], ['Yuri', '☾', 'yuri']
];
const hooks = [[29, 41], [40, 46], [50, 47], [60, 46], [71, 41]];
const blocked = (x, y) => (x < 26 || x > 74) && (y < 32 || y > 68);
const spots = {
  front: [...hooks.map(([x, y]) => ({ x, y, anchor: y - 6, label: 'Chain' })),
    ...[[30, 20], [42, 24], [55, 24], [70, 20], [18, 51], [83, 51],
      [30, 66], [44, 66], [57, 66], [71, 66], [37, 83], [50, 83], [63, 83]]
      .map(([x, y]) => ({ x, y, anchor: y, label: 'Front window' }))],
  back: [[36, 23], [50, 24], [64, 23], [23, 38], [38, 42], [50, 42], [62, 42], [77, 38],
    [31, 55], [44, 58], [56, 58], [69, 55], [40, 72], [60, 72], [50, 82]]
    .map(([x, y]) => ({ x, y, anchor: y, label: 'Back window' }))
};
const create = (tag, caption = '') => {
  const node = document.createElement(tag);
  node.textContent = caption;
  return node;
};

export function setItaCharmArt(image, charm) {
  const [, icon, photo] = itaCharms[charm];
  const fallback = `assets/lab-${icon}.png`;
  if (photo) {
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => { image.src = fallback; }, { once: true });
  }
  image.src = photo ?? fallback;
}

export function addItaTrim(board) {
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
}

export function mountItaStudio({ section, lists, currentList, saved, save, share, onShared, editing }) {
  const form = section.querySelector('form');
  const { bagName, destination } = form.elements;
  const status = section.querySelector('[role="status"]');
  const shareButton = form.querySelector('[type="submit"]');
  const help = section.querySelector('.private-share-help');
  shareButton.textContent = editing ? 'Save bag changes' : 'Share bag';
  help.textContent = editing ? 'Your changes update this bag on its original wishlist.'
    : 'Choose which private wishlist gets the finished bag. Buyers on that list can claim its charms.';
  const viewLink = section.querySelector('#private-ita-view');
  const palette = section.querySelector('#private-ita-catalog');
  const removeButton = section.querySelector('#private-ita-remove');
  const selectedLabel = section.querySelector('#private-ita-selected');
  const quantities = section.querySelector('#private-ita-quantities');
  const quantityFields = section.querySelector('#private-ita-quantity-fields');
  const boards = [...section.querySelectorAll('[data-ita-side]')];
  const draft = {
    name: typeof saved?.name === 'string' ? saved.name : '',
    key: typeof saved?.key === 'string' ? saved.key : crypto.randomUUID(),
    quantities: saved?.quantities && typeof saved.quantities === 'object' ? saved.quantities : {},
    pieces: Array.isArray(saved?.pieces) ? saved.pieces.filter(p => Object.hasOwn(itaCharms, p?.charm)
      && ['front', 'back'].includes(p.side) && Number.isFinite(p.x) && Number.isFinite(p.y))
      .map(piece => ({ ...piece, id: piece.id ?? crypto.randomUUID() })) : []
  };
  bagName.value = draft.name;
  destination.replaceChildren(...lists.map(list => new Option(list.sugarbyte_lists.title, list.list_id)));
  destination.value = lists.some(list => list.list_id === currentList) ? currentList : lists[0].list_id;
  destination.disabled = Boolean(editing);
  let alive = true;
  let dragged = null;
  let selected = null;

  function change(message = '') {
    draft.key = crypto.randomUUID();
    save(draft);
    viewLink.hidden = true;
    status.textContent = message;
  }

  function selectChoice(choice) {
    selected = choice;
    const name = choice ? itaCharms[choice.charm][0] : '';
    selectedLabel.textContent = name ? `Selected: ${name}${choice.id ? ' · choose a dot to move it' : ''}` : 'Choose a charm to get started.';
    removeButton.hidden = !choice?.id;
    for (const button of palette.querySelectorAll('[data-charm]')) {
      button.setAttribute('aria-pressed', String(!choice?.id && choice?.charm === button.dataset.charm));
    }
    section.classList.toggle('has-ita-selection', Boolean(choice));
  }

  function occupied(side, spot, movingId) {
    return draft.pieces.some(piece => piece.id !== movingId && piece.side === side
      && Math.abs(piece.x - spot.x) < 6 && Math.abs(piece.y - spot.y) < 7);
  }

  function place(choice, side, spot) {
    if (!choice) {
      status.textContent = 'Choose a charm, then tap a dot.';
      return;
    }
    if (occupied(side, spot, choice.id)) {
      status.textContent = 'That dot already has a charm. Choose an open one.';
      return;
    }
    const existing = draft.pieces.find(piece => piece.id === choice.id);
    const coordinates = { side, x: spot.x, y: spot.y };
    if (existing) Object.assign(existing, coordinates);
    else draft.pieces.push({ id: crypto.randomUUID(), charm: choice.charm, ...coordinates });
    change(`${itaCharms[choice.charm][0]} placed on the ${spot.label.toLowerCase()}.`);
    if (choice.id) selected = null;
    render();
  }

  function drop(choice, side, x, y) {
    if (side === 'front' && blocked(x, y)) {
      status.textContent = 'That corner already has a Literature Club sticker.';
      return;
    }
    const distances = spots[side].map(spot => ({ spot, distance: Math.min(
      Math.hypot(spot.x - x, (spot.anchor - y) * .75), Math.hypot(spot.x - x, (spot.y - y) * .75)
    ) })).sort((a, b) => a.distance - b.distance);
    if (distances[0].distance <= 12) place(choice, side, distances[0].spot);
    else status.textContent = 'Drag closer to a snap dot.';
  }

  function wireDrag(button, choice, click) {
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
            drop(choice, board.dataset.itaSide, x, y);
            break;
          }
        }
      };
      button.onpointerup = button.onpointercancel = button.onlostpointercapture = finish;
    };
  }
  function charmButton(charm, label, className) {
    const [name] = itaCharms[charm];
    const button = create('button');
    button.type = 'button';
    button.className = className;
    button.setAttribute('aria-label', `${label} ${name}`);
    const img = create('img');
    setItaCharmArt(img, charm);
    img.alt = '';
    button.append(img);
    return button;
  }
  function render() {
    palette.replaceChildren(...Object.keys(itaCharms).map(charm => {
      const choice = { charm };
      const button = charmButton(charm, 'Select', 'private-ita-choice');
      button.dataset.charm = charm;
      const label = create('span', itaCharms[charm][0]);
      const shortLabel = create('span', shortCharmLabels[charm]);
      shortLabel.className = 'private-ita-choice-short';
      button.append(label, shortLabel);
      wireDrag(button, choice, () => selectChoice(choice));
      return button;
    }));
    for (const board of boards) {
      board.replaceChildren();
      if (board.dataset.itaSide === 'front') addItaTrim(board);
      const side = board.dataset.itaSide;
      for (const [index, spot] of spots[side].entries()) {
        const target = create('button');
        target.type = 'button';
        target.className = 'private-ita-hook';
        target.dataset.area = spot.label;
        target.title = `${spot.label} snap point`;
        target.setAttribute('aria-label', `${spot.label} snap point ${index + 1}`);
        target.style.left = `${spot.x}%`;
        target.style.top = `${spot.anchor}%`;
        target.disabled = occupied(side, spot, selected?.id);
        target.onclick = () => {
          place(selected, side, spot);
          const next = board.querySelectorAll('.private-ita-hook')[index];
          (next?.disabled ? board.querySelector('.private-ita-hook:not(:disabled)') : next)?.focus({ preventScroll: true });
        };
        board.append(target);
      }
      for (const piece of draft.pieces.filter(p => p.side === board.dataset.itaSide)) {
        const button = charmButton(piece.charm, 'Select or drag', 'private-ita-piece');
        button.dataset.pin = piece.charm;
        button.style.left = `${piece.x}%`;
        button.style.top = `${piece.y}%`;
        button.title = `${itaCharms[piece.charm][0]} · tap to select or drag to move`;
        wireDrag(button, piece, () => selectChoice(piece));
        board.append(button);
      }
    }
    const counts = new Map();
    for (const { charm } of draft.pieces) counts.set(charm, (counts.get(charm) ?? 0) + 1);
    quantities.hidden = counts.size === 0;
    quantityFields.replaceChildren(...[...counts].map(([charm, count]) => {
      const label = create('label', itaCharms[charm][0]);
      const input = create('input');
      input.type = 'number';
      input.inputMode = 'numeric';
      input.min = '1';
      input.max = '36';
      input.step = '1';
      input.required = true;
      input.value = draft.quantities[charm] ?? count;
      input.oninput = () => {
        if (!input.validity.valid) return;
        draft.quantities[charm] = input.valueAsNumber;
        change();
      };
      label.append(input);
      return label;
    }));
    selectChoice(selected);
  }
  removeButton.onclick = () => {
    if (!selected?.id) return;
    draft.pieces = draft.pieces.filter(piece => piece.id !== selected.id);
    change(`${itaCharms[selected.charm][0]} removed.`);
    selected = null;
    render();
  };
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
    status.textContent = editing ? 'Saving bag changes…' : 'Sharing your bag…';
    try {
      const copyCounts = Object.fromEntries([...new Set(draft.pieces.map(piece => piece.charm))]
        .filter(charm => Object.hasOwn(draft.quantities, charm)).map(charm => [charm, draft.quantities[charm]]));
      if (await share(target.list_id, { ...draft, copyCounts }) === false || !alive) return;
      status.textContent = editing ? `Ita bag updated on ${target.sugarbyte_lists.title}.`
        : `Ita bag shared to ${target.sugarbyte_lists.title}.`;
      viewLink.hidden = false;
      onShared(target.list_id);
    } catch (error) {
      if (alive) status.textContent = error.code === '40001' ? 'This bag changed elsewhere. Refresh to load the latest version.'
        : 'Could not save this bag. Try again.';
    } finally {
      if (alive) shareButton.disabled = false;
    }
  };
  render();
  return () => {
    alive = false;
    form.oninput = form.onsubmit = null;
    removeButton.onclick = null;
    dragged?.remove();
    palette.replaceChildren();
    quantityFields.replaceChildren();
    boards.forEach(board => board.replaceChildren());
    status.textContent = '';
    viewLink.hidden = true;
    shareButton.disabled = false;
  };
}
