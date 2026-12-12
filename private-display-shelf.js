const spotsPerShelf = 3;

export function renderDisplayShelf(section, wishes, saved, save, pictureFor) {
  const shelves = section.querySelector('#private-display-shelves');
  const feedback = section.querySelector('[role="status"]');
  feedback.textContent = '';
  shelves.replaceChildren();
  section.querySelector('#private-shelf-empty').hidden = Boolean(wishes.length);
  section.querySelector('#private-shelf-help').hidden = !wishes.length;
  if (!wishes.length) return;

  const remaining = new Map(wishes.map(wish => [wish.id, wish]));
  const lastOccupiedSpot = saved.reduce((last, id, index) => remaining.has(id) ? index : last, 0);
  const neededSpot = Math.max(wishes.length, lastOccupiedSpot);
  const size = Math.max(9, (Math.floor(neededSpot / spotsPerShelf) + 1) * spotsPerShelf);
  const slots = Array.from({ length: size }, (_, index) => {
    const id = saved[index];
    return remaining.delete(id) ? id : null;
  });
  for (const id of remaining.keys()) slots[slots.indexOf(null)] = id;

  const byId = new Map(wishes.map(wish => [wish.id, wish]));
  const buttons = [];
  let selected = null;
  let dragged = null;

  function move(from, to) {
    if (from === to || !slots[from]) return;
    const moved = byId.get(slots[from]);
    [slots[from], slots[to]] = [slots[to], slots[from]];
    selected = null;
    save(slots);
    feedback.textContent = `${moved.name} moved to shelf ${Math.floor(to / spotsPerShelf) + 1}, spot ${to % spotsPerShelf + 1}.`;
    paint();
    buttons[to].focus({ preventScroll: true });
  }

  function paint() {
    buttons.forEach((button, index) => {
      const wish = byId.get(slots[index]);
      const position = `Shelf ${Math.floor(index / spotsPerShelf) + 1}, spot ${index % spotsPerShelf + 1}`;
      button.setAttribute('aria-label', `${position}: ${wish?.name ?? 'Empty'}`);
      button.setAttribute('aria-pressed', String(index === selected));
      button.disabled = !wish && selected === null;
      button.draggable = Boolean(wish);
      button.classList.toggle('shelf-occupied', Boolean(wish));
      if (button.dataset.wish === (wish?.id ?? '')) return;
      button.dataset.wish = wish?.id ?? '';
      button.replaceChildren();
      if (wish) {
        const name = document.createElement('span');
        name.className = 'private-shelf-name';
        name.textContent = wish.name;
        button.append(pictureFor(wish), name);
      } else {
        const star = document.createElement('span');
        star.setAttribute('aria-hidden', 'true');
        star.textContent = '+';
        button.append(star);
      }
    });
  }

  for (let start = 0; start < slots.length; start += spotsPerShelf) {
    const row = document.createElement('div');
    row.className = 'private-shelf-row';
    for (let index = start; index < start + spotsPerShelf; index++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'private-shelf-spot';
      button.onclick = () => {
        if (selected !== null && selected !== index) return move(selected, index);
        selected = selected === index ? null : index;
        feedback.textContent = selected === null ? '' : 'Now tap another spot to move it.';
        paint();
      };
      button.ondragstart = event => {
        dragged = index;
        selected = index;
        event.dataTransfer.setData('text/plain', String(index));
        event.dataTransfer.effectAllowed = 'move';
        paint();
      };
      button.ondragover = event => { if (dragged !== null) event.preventDefault(); };
      button.ondrop = event => {
        if (dragged === null) return;
        event.preventDefault();
        move(dragged, index);
        dragged = null;
      };
      button.ondragend = () => {
        dragged = null;
        selected = null;
        paint();
      };
      row.append(button);
      buttons.push(button);
    }
    shelves.append(row);
  }
  paint();
}
