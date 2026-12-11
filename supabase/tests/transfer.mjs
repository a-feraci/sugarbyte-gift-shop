import assert from 'node:assert/strict';
import {
  localWishKey, localDesignKey, readLocalWishes, assignSourceKeys,
  wishPayload, designPayload, photoBlob, photoPath, isolatedTabAuth
} from '../../private-transfer.js';

const store = new Map();
const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
const buyerTab = isolatedTabAuth({ ...storage, removeItem: key => store.delete(key) }, 'buyer-doc');
const buyerReload = isolatedTabAuth({ ...storage, removeItem: key => store.delete(key) }, 'buyer-next-doc');
const editorStorage = new Map();
const editorTab = isolatedTabAuth({
  getItem: key => editorStorage.get(key) ?? null,
  setItem: (key, value) => editorStorage.set(key, value),
  removeItem: key => editorStorage.delete(key)
}, 'editor-doc');
buyerTab.storage.setItem(buyerTab.storageKey, 'buyer-session');
editorTab.storage.setItem(editorTab.storageKey, 'editor-session');
assert.notEqual(buyerTab.storageKey, editorTab.storageKey);
assert.notEqual(buyerTab.storageKey, buyerReload.storageKey);
assert.equal(buyerReload.storage.getItem(buyerReload.storageKey), 'buyer-session');
buyerReload.storage.removeItem(buyerReload.storageKey);
assert.equal(buyerTab.storage.getItem(buyerTab.storageKey), null);
assert.equal(editorTab.storage.getItem(editorTab.storageKey), 'editor-session');
const original = [{
  id: 1, name: 'Ribbon', category: 'Bows', rank: 4, color: 'pink', price: 12, url: 'https://example.com/ribbon',
  claim: 'Private planner alias', status: 'purchased', got: true, img: 'private data'
}, { id: 2, name: 'Star', category: 'Charms' }];
let wishes = readLocalWishes(storage, original);
assignSourceKeys(storage, wishes, new Set([1]));
const source = wishes[0].sharedSourceKey;
assert.ok(source);
assert.equal(wishes[1].sharedSourceKey, undefined);
wishes = readLocalWishes(storage, []);
wishes[0].name = 'Ribbon charm';
assignSourceKeys(storage, wishes, new Set([1]));
const wish = wishPayload(wishes[0], null);
assert.equal(wish.source_key, source);
assert.equal(wish.name, 'Ribbon charm');
assert.equal(wish.heart_rank, 4);
for (const privateField of ['claim', 'status', 'got', 'img']) assert.ok(!Object.hasOwn(wish, privateField));
assert.equal(wishPayload({ ...wishes[0], url: 'javascript:alert(1)' }, null).product_url, null);

storage.setItem(localDesignKey, JSON.stringify({ version: 1, buyer: 'Unshared', pieces: [
  { side: 'front', charm: 'bow', x: 50, y: 76, note: 'Unshared' },
  { side: 'side', charm: 'bad', x: 40, y: 40 }
], basket: { name: 'Snow day', items: [{ name: 'Ribbon', rank: 4, claim: 'Unshared' }] } }));
assert.deepEqual(designPayload(storage), {
  version: 1, pieces: [{ side: 'front', charm: 'bow', x: 50, y: 76 }],
  basket: { name: 'Snow day', items: [{ name: 'Ribbon', category: '', rank: 4 }] }
});
const blob = await photoBlob('data:image/png;base64,YWJj');
assert.equal(blob.type, 'image/png');
const list = '20000000-0000-0000-0000-000000000001';
assert.match(await photoPath(list, blob), new RegExp('^' + list + '/[a-f0-9-]{36}\\.png$'));
assert.equal(await photoPath(list, blob), await photoPath(list, blob.slice(0, blob.size, blob.type)));
await assert.rejects(photoBlob('https://example.com/private.png'));
storage.setItem(localWishKey, JSON.stringify([original[0], original[0]]));
assert.throws(() => readLocalWishes(storage, []));

console.log('PASS: selected wishes preserve identity and rank, planner fields stay local, design and photo payloads are restricted');
