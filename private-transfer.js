export const localWishKey = 'sugarbyte-v1';
export const localDesignKey = 'sugarbyte-design-v1';
export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const colors = new Set(['pink', 'lilac', 'blue', 'lemon', 'cream']);

export function isolatedTabAuth(tabStorage, channel = crypto.randomUUID()) {
  const stableKey = 'sugarbyte-private-session';
  const storageKey = `${stableKey}-${channel}`;
  const tabKey = key => key.startsWith(storageKey) ? stableKey + key.slice(storageKey.length) : key;
  return {
    storageKey,
    storage: {
      getItem: key => tabStorage.getItem(tabKey(key)),
      setItem: (key, value) => tabStorage.setItem(tabKey(key), value),
      removeItem: key => tabStorage.removeItem(tabKey(key))
    }
  };
}

export function readLocalWishes(storage, starter) {
  const value = storage.getItem(localWishKey);
  const wishes = value === null ? starter : JSON.parse(value);
  if (!Array.isArray(wishes) || wishes.some(wish => !wish || !Number.isInteger(wish.id)
    || typeof wish.name !== 'string' || typeof wish.category !== 'string')
    || new Set(wishes.map(wish => wish.id)).size !== wishes.length) {
    throw new Error('This browser’s wishlist could not be opened.');
  }
  return wishes;
}

export function assignSourceKeys(storage, wishes, selected) {
  const used = new Set();
  let changed = false;
  for (const wish of wishes) {
    if (selected.has(wish.id) && (!uuidPattern.test(wish.sharedSourceKey ?? '') || used.has(wish.sharedSourceKey))) {
      wish.sharedSourceKey = crypto.randomUUID();
      changed = true;
    }
    if (uuidPattern.test(wish.sharedSourceKey ?? '')) used.add(wish.sharedSourceKey);
  }
  if (changed) storage.setItem(localWishKey, JSON.stringify(wishes));
}

export function heartRank(rank) {
  return Number.isInteger(rank) && rank >= 1 && rank <= 4 ? rank : 0;
}

export function shopURL(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    return null;
  }
  return null;
}

export function wishPayload(wish, photoPath) {
  return {
    source_key: wish.sharedSourceKey,
    name: wish.name.trim().slice(0, 200),
    collection: wish.category.trim().slice(0, 100),
    price: Number.isFinite(wish.price) && wish.price >= 0 ? wish.price : null,
    product_url: shopURL(wish.url),
    emoji: typeof wish.emoji === 'string' ? Array.from(wish.emoji).slice(0, 20).join('') : null,
    color: colors.has(wish.color) ? wish.color : null,
    heart_rank: heartRank(wish.rank),
    photo_path: photoPath
  };
}

export function designPayload(storage) {
  const draft = JSON.parse(storage.getItem(localDesignKey));
  if (draft?.version !== 1 || !Array.isArray(draft.pieces)
    || typeof draft.basket?.name !== 'string' || !Array.isArray(draft.basket.items)) return null;
  const pieces = draft.pieces.filter(piece => piece
    && typeof piece.charm === 'string' && /^[a-z]{1,30}$/.test(piece.charm)
    && (piece.side === 'front' || piece.side === 'back')
    && Number.isFinite(piece.x) && Number.isFinite(piece.y))
    .map(({ charm, side, x, y }) => ({ charm, side, x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) }));
  return {
    version: 1,
    pieces,
    basket: {
      name: draft.basket.name.slice(0, 70),
      items: draft.basket.items.filter(item => item && typeof item.name === 'string')
        .map(({ name, category, rank }) => ({
          name: name.slice(0, 200), category: typeof category === 'string' ? category.slice(0, 100) : '', rank: heartRank(rank)
        }))
    }
  };
}

export async function photoBlob(value) {
  if (typeof value !== 'string' || !value) return null;
  const encoded = value.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/);
  if (encoded) return new Blob([Uint8Array.from(atob(encoded[2]), char => char.charCodeAt(0))], { type: encoded[1] });
  if (!/^[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(value)) throw new Error('This wish has an unsupported photo.');
  const response = await fetch(`assets/${encodeURIComponent(value)}`);
  if (!response.ok) throw new Error('A selected wish photo could not be opened.');
  return response.blob();
}

export async function resizeWishPhoto(file) {
  if (!file.type.startsWith('image/') || !file.size || file.size > 20 * 1024 * 1024) {
    throw new Error('Choose an image up to 20 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error('This browser could not open that image. Try a JPG, PNG, or WebP.');
    }
    const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .82));
    if (!blob || blob.size > 2097152) throw new Error('That photo is still too large. Try a smaller image.');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function photoPath(listId, blob) {
  const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const extension = extensions[blob.type];
  if (!extension || !blob.size || blob.size > 2097152) throw new Error('Choose a JPG, PNG, or WebP photo up to 2 MB.');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  const hex = [...digest.subarray(0, 16)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const id = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  return `${listId}/${id}.${extension}`;
}
