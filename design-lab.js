(() => {
  const draftKey = 'sugarbyte-design-v1';
  const charms = {
    natsuki: ['Natsuki', 'bow'],
    club: ['Literature Club', 'book'],
    cupcake: ['Cupcake', 'cupcake'],
    letter: ['Love letter', 'letter'],
    heart: ['Pixel heart', 'heart'],
    luka: ['Luka', 'headphones'],
    madoka: ['Madoka', 'wand'],
    kangel: ['KAngel', 'screen'],
    misa: ['Misa', 'moon'],
    ochaco: ['Ochaco', 'flower'],
    sylveon: ['Sylveon', 'bow'],
    star: ['Jirachi star', 'star'],
    bow: ['Ribbon bow', 'bow'],
    pearls: ['Pearls', 'pearls']
  };
  const template = [
    ['front', 'club', 18, 24], ['front', 'cupcake', 78, 19],
    ['front', 'natsuki', 49, 48], ['front', 'cupcake', 16, 75],
    ['front', 'letter', 76, 75], ['front', 'heart', 89, 47],
    ['back', 'luka', 15, 21], ['back', 'madoka', 42, 20],
    ['back', 'kangel', 72, 21], ['back', 'misa', 24, 64],
    ['back', 'ochaco', 48, 75], ['back', 'sylveon', 72, 65],
    ['back', 'star', 87, 44], ['back', 'pearls', 48, 47]
  ];
  const freshBag = () => template.map(([side, charm, x, y], index) => ({
    id: `starter-${index}`, side, charm, x, y
  }));
  const clamp = value => Math.max(0, Math.min(100, Math.round(value)));
  const focalBoard = side => document.querySelector(`[data-side="${side}"]`);
  const boards = ['front', 'back'].map(focalBoard);
  const bagStatus = get('lab-status');
  const basketStatus = get('basket-status');

  function parseDraft(text) {
    const stored = JSON.parse(text);
    if (stored?.version !== 1 || !Array.isArray(stored.pieces)
      || typeof stored.basket?.name !== 'string' || !Array.isArray(stored.basket.items)) return null;
    const ids = new Set();
    const pieces = stored.pieces.filter(piece => {
      if (!piece || typeof piece.id !== 'string' || ids.has(piece.id)
        || !['front', 'back'].includes(piece.side) || !Object.hasOwn(charms, piece.charm)
        || !Number.isFinite(piece.x) || !Number.isFinite(piece.y)) return false;
      ids.add(piece.id);
      return true;
    }).map(({ id, side, charm, x, y }) => ({ id, side, charm, x: clamp(x), y: clamp(y) }));
    const items = stored.basket.items.filter(item =>
      item && Number.isInteger(item.wishId) && typeof item.name === 'string')
      .map(({ wishId, name, category, rank }) => ({
        wishId, name, category: typeof category === 'string' ? category : '', rank: rankValue(rank)
      }));
    if (pieces.length !== stored.pieces.length || items.length !== stored.basket.items.length) return null;
    return { pieces, basket: { name: stored.basket.name.slice(0, 70), items } };
  }

  function readDraft() {
    try {
      return parseDraft(localStorage.getItem(draftKey));
    } catch {
      return null;
    }
  }

  const draft = readDraft() || { pieces: freshBag(), basket: { name: '', items: [] } };
  let selected;
  let drag;
  let blockBoardClick = false;

  function saveDraft(status, message) {
    try {
      localStorage.setItem(draftKey, JSON.stringify({ version: 1, ...draft }));
      status.textContent = message;
    } catch {
      status.textContent = 'This browser could not save the draft. Download a copy before leaving.';
    }
  }

  function position(button, piece) {
    button.style.left = `${piece.x}%`;
    button.style.top = `${piece.y}%`;
  }

  function selectPiece(piece) {
    selected = piece;
    get('lab-remove').disabled = !piece;
    if (piece) get('lab-side').value = piece.side;
    for (const button of document.querySelectorAll('.lab-piece')) {
      button.setAttribute('aria-pressed', String(button.dataset.piece === piece?.id));
    }
  }

  function renderBoards() {
    for (const board of boards) {
      board.replaceChildren(...draft.pieces.filter(piece => piece.side === board.dataset.side).map(piece => {
        const [name, icon] = charms[piece.charm];
        const button = document.createElement('button');
        button.className = 'lab-piece';
        button.type = 'button';
        button.dataset.piece = piece.id;
        button.innerHTML = `<img src="assets/lab-${icon}.png" alt="" width="160" height="160"><span>${name}</span>`;
        position(button, piece);
        return button;
      }));
    }
    selectPiece(selected);
  }

  function pointerPosition(board, event) {
    const rect = board.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * 100 / rect.width,
      y: (event.clientY - rect.top) * 100 / rect.height
    };
  }

  function movePiece(piece, button, x, y) {
    piece.x = clamp(x);
    piece.y = clamp(y);
    position(button, piece);
  }

  function saveMove(piece) {
    saveDraft(bagStatus, `${charms[piece.charm][0]} placed on the ${piece.side}.`);
  }

  function pieceFor(button) {
    return draft.pieces.find(piece => piece.id === button?.dataset.piece);
  }

  for (const board of boards) {
    board.addEventListener('pointerdown', event => {
      const button = event.target.closest('.lab-piece');
      const piece = pieceFor(button);
      if (!piece || event.button !== 0 || drag) return;
      const point = pointerPosition(board, event);
      drag = { piece, button, pointer: event.pointerId, point, x: piece.x, y: piece.y, moved: false };
      button.setPointerCapture(event.pointerId);
    });
    board.addEventListener('pointermove', event => {
      if (drag?.pointer !== event.pointerId) return;
      const point = pointerPosition(board, event);
      const offsetX = point.x - drag.point.x;
      const offsetY = point.y - drag.point.y;
      if (!drag.moved && Math.hypot(offsetX, offsetY) < 2) return;
      drag.moved = true;
      if (selected !== drag.piece) selectPiece(drag.piece);
      movePiece(drag.piece, drag.button, drag.x + offsetX, drag.y + offsetY);
    });
    function endDrag(event) {
      if (drag?.pointer !== event.pointerId) return;
      if (drag.moved) {
        if (event.type === 'pointerup') {
          saveMove(drag.piece);
          blockBoardClick = true;
          setTimeout(() => { blockBoardClick = false; }, 0);
        } else {
          movePiece(drag.piece, drag.button, drag.x, drag.y);
        }
      }
      drag = undefined;
    }
    board.addEventListener('pointerup', endDrag);
    board.addEventListener('pointercancel', endDrag);
    board.addEventListener('click', event => {
      if (blockBoardClick) return;
      const button = event.target.closest('.lab-piece');
      if (button) {
        selectPiece(pieceFor(button));
        return;
      }
      if (selected?.side !== board.dataset.side) return;
      const point = pointerPosition(board, event);
      const current = [...board.querySelectorAll('.lab-piece')].find(piece => piece.dataset.piece === selected.id);
      movePiece(selected, current, point.x, point.y);
      current.focus();
      saveMove(selected);
    });
    board.addEventListener('keydown', event => {
      const button = event.target.closest('.lab-piece');
      const moves = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] };
      if (!button || !Object.hasOwn(moves, event.key)) return;
      event.preventDefault();
      const piece = pieceFor(button);
      const [x, y] = moves[event.key];
      selectPiece(piece);
      movePiece(piece, button, piece.x + x, piece.y + y);
      saveMove(piece);
    });
  }

  get('lab-charm').innerHTML = Object.entries(charms).map(([key, [name]]) =>
    `<option value="${key}">${name}</option>`).join('');
  get('lab-charm').value = 'bow';
  get('lab-add').addEventListener('click', () => {
    const charm = get('lab-charm').value;
    const side = get('lab-side').value;
    const piece = { id: crypto.randomUUID(), side, charm, x: 50, y: 50 };
    draft.pieces.push(piece);
    selected = piece;
    renderBoards();
    focalBoard(side).querySelector(`[data-piece="${piece.id}"]`).focus();
    saveDraft(bagStatus, `${charms[charm][0]} added to the ${side}.`);
  });
  get('lab-remove').addEventListener('click', () => {
    if (!selected) return;
    const [name] = charms[selected.charm];
    draft.pieces = draft.pieces.filter(piece => piece !== selected);
    selected = undefined;
    renderBoards();
    get('lab-add').focus();
    saveDraft(bagStatus, `${name} removed.`);
  });
  get('lab-reset').addEventListener('click', () => {
    if (!confirm('Restore both starter bag layouts?')) return;
    draft.pieces = freshBag();
    selected = undefined;
    renderBoards();
    saveDraft(bagStatus, 'Starter layouts restored.');
  });

  function basketContains(wish) {
    return draft.basket.items.some(item => item.wishId === wish.id && item.name === wish.name);
  }

  function renderBasket() {
    const choices = get('basket-wish');
    const available = data.filter(wish => !basketContains(wish));
    choices.replaceChildren(...available.map(wish => new Option(`${wish.name} · ${wish.category}`, wish.id)));
    if (!available.length) choices.add(new Option('No more wishlist items', ''));
    choices.disabled = get('basket-add').disabled = !available.length;
    get('basket-items').innerHTML = draft.basket.items.map((item, index) =>
      `<li><span>${escapeHTML(item.name)}${rankValue(item.rank) ? ` · ${rankLabels[item.rank]}` : ''}</span>
        <button type="button" data-basket-remove="${index}" aria-label="Remove ${escapeHTML(item.name)} from basket">Remove</button></li>`).join('');
  }

  get('basket-name').value = draft.basket.name;
  get('basket-name').addEventListener('input', event => {
    draft.basket.name = event.target.value;
    saveDraft(basketStatus, '');
  });
  get('basket-add').addEventListener('click', () => {
    const wish = data.find(item => item.id === Number(get('basket-wish').value));
    if (!wish || basketContains(wish)) return;
    draft.basket.items.push({ wishId: wish.id, name: wish.name, category: wish.category, rank: rankValue(wish.rank) });
    renderBasket();
    saveDraft(basketStatus, `${wish.name} added to the basket.`);
  });
  get('basket-items').addEventListener('click', event => {
    const button = event.target.closest('[data-basket-remove]');
    if (!button) return;
    const [item] = draft.basket.items.splice(Number(button.dataset.basketRemove), 1);
    renderBasket();
    get('basket-wish').focus();
    saveDraft(basketStatus, `${item.name} removed from the basket.`);
  });
  get('lab-export').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, ...draft }, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'sugarbyte-design-draft.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    basketStatus.textContent = 'Design draft downloaded.';
  });
  get('lab-import').addEventListener('change', async event => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new Error('Draft too large');
      const imported = parseDraft(await file.text());
      if (!imported) throw new Error('Invalid draft');
      if (!confirm('Replace this browser’s current bag and basket draft?')) return;
      draft.pieces = imported.pieces;
      draft.basket = imported.basket;
      selected = undefined;
      get('basket-name').value = draft.basket.name;
      renderBoards();
      renderBasket();
      saveDraft(basketStatus, 'Design draft opened.');
    } catch {
      basketStatus.textContent = 'Could not open this design draft. Choose a Sugarbyte design JSON file.';
    } finally {
      input.value = '';
    }
  });

  window.addEventListener('hashchange', () => {
    if (location.hash === '#ideas') renderBasket();
  });
  window.addEventListener('storage', event => {
    if (event.key === wishlistKey || event.key === null) renderBasket();
  });
  renderBoards();
  renderBasket();
})();
