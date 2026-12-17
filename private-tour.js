const tours = {
  editor: [
    ['Hi, I’m Bytebow! ♡', 'Your wishes are right here. Use the wishlist picker at the top to choose which list you’re working on.'],
    ['Give a wish some hearts', 'Tap a heart under a wish to save its rank right away. Tap the same heart again to clear it. Search or filter to find a wish.'],
    ['Add something you love', 'Scroll below your wish cards to Add a wish. Give it a name, add a photo or link if you like, then tap Save wish.'],
    ['Make it yours', 'Open either studio from the Fun tab. Pick basket colors or place charms on the ita bag. Choose how many copies you want, then pick a wishlist and tap Share.']
  ],
  buyer: [
    ['Welcome, gift shoppers! ♡', 'See what Luna is wishing for and choose what you’d like to give her. Use the picker at the top to switch wishlists.'],
    ['Your invitation is your account', 'Use the exact email in your invitation, including dots. Each new sign-in link brings you back to the same gift list and purchase history.'],
    ['Try gifts in your cart', 'Check any gift to add it to your private cart. You’ll have the links and estimated prices in one place. Set a budget on Wishes to see what you have left. Show all brings back gifts outside your budget.'],
    ['Ready to buy?', 'Tap “I’ll buy this” or reserve several gifts at once from your cart. A reservation takes a gift off the wishlist for other shoppers. Your reservation is reversible and you still need to order from the shop.'],
    ['Finish in My purchases', 'Use My purchases to mark gifts purchased or undo a reservation. After seven days, a gift still marked Reserved goes back on the list. Alexa or Luna can confirm that a gift is in Luna’s collection.']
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
    const key = `sugarbyte-tour:${identity}:${role}${role === 'buyer' ? ':gift-cart' : ''}`;
    if (!read(key)) {
      save(key, 'seen');
      open();
    }
  };
}

export function renderGiftHelp(list, buyer) {
  const questions = buyer ? [
    ['What is this wishlist for?', 'It shows what Luna wants and helps family shoppers coordinate so two people don’t buy the same gift.'],
    ['What does the checkbox do?', 'It puts the gift, product link and estimated price in your cart while you decide. The gift stays available to everyone. Your budget shows what’s left after your checked and reserved gifts.'],
    ['What does “I’ll buy this” do?', 'It reserves the gift for you and removes it from the shopping wishlist. Order through the product link when you’re ready.'],
    ['How do I change my mind or record a purchase?', 'Open Purchases, then choose Undo reservation or Mark purchased. Unpurchased reservations return to the wishlist after seven days. Alexa or Luna can confirm a gift is in Luna’s collection.'],
    ['Which email should I use?', 'Enter the exact address shown on your invitation, including dots. Check the signed-in address under Menu when sharing a device.']
  ] : [
    ['Who sees my wishlist?', 'The family members invited to that list can see what you wish for. Their shopping plans stay a surprise.'],
    ['How do I share a design?', 'Open Fun, choose a studio, and make your design. Pick the wishlist you want to share it with, then tap Share.'],
    ['How do I show what I already have?', 'Tap Claimed on a wish you received to add it to your collection.']
  ];
  list.replaceChildren(...questions.flatMap(([question, answer]) => {
    const title = document.createElement('dt');
    const detail = document.createElement('dd');
    title.textContent = question;
    detail.textContent = answer;
    return [title, detail];
  }));
}
