const tours = {
  editor: [
    ['Hi, I’m Bytebow! ♡', 'Your wishes are right here. Use Menu → Switch wishlist to choose which list you’re working on.'],
    ['Give a wish some hearts', 'Tap a heart under a wish to save its rank right away. Tap the same heart again to clear it. Search or filter to find a wish.'],
    ['Add something you love', 'Scroll below your wish cards to Add a wish. Give it a name, add a photo or link if you like, then tap Save wish.'],
    ['Make it yours', 'Open either studio from Menu. Pick basket colors or place charms on the ita bag. Choose how many copies you want, then pick a wishlist and tap Share.']
  ],
  buyer: [
    ['Welcome, gift shoppers! ♡', 'Use Menu → Switch wishlist to choose a list. Search, filter by collection, or use the hearts to see the most wanted gifts.'],
    ['Your invitation is your account', 'Use the exact email Alexa invited. There’s no password or form to create an account. Every fresh sign-in link brings back your gift claims and purchases. On a shared device, check the signed-in email under Menu and choose Sign out / Switch account before using your own email.'],
    ['Set a gift budget', 'Type an amount and tap Set budget. The wishlist shows gifts that fit what’s left. Show all lets you browse every price again.'],
    ['Claim a gift', 'Claim a wish or an item from a shared bag or basket. The shopping bag updates when you claim it. A charm’s total includes all the requested copies. Gift claims stay hidden from the editor.'],
    ['Open your shopping bag', 'Tap the bag by Menu, then Check out for product links and estimates. Mark a gift purchased to move it to My purchases and free up that amount in your shopping budget.']
  ]
};

export function setupPrivateTour({ read, save }) {
  const dialog = document.getElementById('private-tour');
  const display = document.getElementById('private-tour-open');
  const stepLabel = document.getElementById('private-tour-step');
  const title = document.getElementById('private-tour-title');
  const copy = document.getElementById('private-tour-copy');
  const dismiss = document.getElementById('private-tour-close');
  const back = document.getElementById('private-tour-back');
  const next = document.getElementById('private-tour-next');
  let role;
  let step = 0;

  function render() {
    const pages = tours[role];
    const [heading, description] = pages[step];
    stepLabel.textContent = `Bytebow’s tour · ${step + 1} of ${pages.length}`;
    title.textContent = heading;
    copy.textContent = description;
    if (role === 'buyer' && step === 1) {
      const link = document.createElement('a');
      link.href = 'private.html';
      link.textContent = 'Open the Sugarbyte sign-in page';
      copy.append(document.createElement('br'), link);
    }
    back.hidden = step === 0;
    next.textContent = step === pages.length - 1 ? 'Done ♡' : 'Next';
    title.focus();
  }

  function open() {
    if (!role || dialog.open) return;
    document.getElementById('private-menu').open = false;
    step = 0;
    dialog.showModal();
    render();
  }
  display.addEventListener('click', open);
  dismiss.addEventListener('click', () => dialog.close());
  back.addEventListener('click', () => { step--; render(); });
  next.addEventListener('click', () => {
    if (step === tours[role].length - 1) dialog.close();
    else { step++; render(); }
  });
  return (identity, membershipRole) => {
    display.hidden = !identity;
    if (!identity) {
      role = undefined;
      if (dialog.open) dialog.close();
      return;
    }
    role = membershipRole === 'editor' ? 'editor' : 'buyer';
    const key = `sugarbyte-tour:${identity}:${role}${role === 'buyer' ? ':family-sign-in' : ''}`;
    if (!read(key)) {
      save(key, 'seen');
      open();
    }
  };
}
