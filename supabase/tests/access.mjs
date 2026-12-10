import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const { PGlite } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : '@electric-sql/pglite');
const database = new PGlite();

const ids = {
  owner: '10000000-0000-0000-0000-000000000001',
  editor: '10000000-0000-0000-0000-000000000002',
  buyer: '10000000-0000-0000-0000-000000000003',
  secondBuyer: '10000000-0000-0000-0000-000000000004',
  outsider: '10000000-0000-0000-0000-000000000005',
  otherEditor: '10000000-0000-0000-0000-000000000006',
  list: '20000000-0000-0000-0000-000000000001',
  otherList: '20000000-0000-0000-0000-000000000002',
  source: '30000000-0000-0000-0000-000000000001',
  otherSource: '30000000-0000-0000-0000-000000000002',
  design: '40000000-0000-0000-0000-000000000001',
  photo: '50000000-0000-0000-0000-000000000001'
};

const sql = (statement, parameters = []) => database.query(statement, parameters);
const first = async (statement, parameters) => (await sql(statement, parameters)).rows[0];
const count = async table => (await first(`select count(*)::int as total from ${table}`)).total;
const denied = (statement, parameters, code = '42501') =>
  assert.rejects(sql(statement, parameters), error => error.code === code);
const switchTo = async (role, user = '') => {
  await database.exec('reset role');
  await sql("select set_config('request.jwt.claim.sub', $1, false)", [user]);
  await database.exec(role === 'anon' ? 'set role anon' : 'set role authenticated');
};

try {
  await database.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    create schema storage;
    create table storage.buckets (
      id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (bucket_id text references storage.buckets(id), name text not null);
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert on storage.objects to anon, authenticated;
  `);
  const migration = new URL('../migrations/20261210000100_shared_wishlist.sql', import.meta.url);
  await database.exec(await readFile(migration, 'utf8'));
  const sample = await readFile(new URL('../sample-wishlist.sql', import.meta.url), 'utf8');
  await database.exec(sample);
  await database.exec(sample);
  assert.equal(await count('public.sugarbyte_wishes'), 3);
  assert.equal(await count('public.sugarbyte_designs'), 1);
  assert.equal(await count('public.sugarbyte_memberships'), 0);
  await database.exec(await readFile(new URL('./hosted-smoke.sql', import.meta.url), 'utf8'));
  assert.equal(await count('public.sugarbyte_memberships'), 0);
  assert.equal(await count('public.sugarbyte_claims'), 0);
  for (const key of ['owner', 'editor', 'buyer', 'secondBuyer', 'outsider', 'otherEditor']) {
    await sql('insert into auth.users values ($1)', [ids[key]]);
  }
  await sql("insert into public.sugarbyte_lists values ($1, 'Sample List'), ($2, 'Other List')", [ids.list, ids.otherList]);
  for (const [list, person, role] of [
    ['list', 'owner', 'owner'], ['list', 'editor', 'editor'],
    ['list', 'buyer', 'buyer'], ['list', 'secondBuyer', 'buyer'], ['otherList', 'otherEditor', 'editor']
  ]) {
    await sql('insert into public.sugarbyte_memberships values ($1, $2, $3)', [ids[list], ids[person], role]);
  }

  const wish = {
    source_key: ids.source, name: 'Ribbon charm', collection: 'Arcade', heart_rank: 4,
    color: 'pink', product_url: 'https://example.com/ribbon', price: 12
  };
  const design = { version: 1, pieces: [{ side: 'front', charm: 'bow', x: 25, y: 40 }],
    basket: { name: 'Sample Basket', items: [{ name: 'Ribbon charm', rank: 4 }] } };
  const submit = 'select public.sugarbyte_submit($1, $2::jsonb, $3, $4::jsonb) as result';
  const reserve = 'insert into public.sugarbyte_claims (list_id, wish_id) values ($1, $2)';
  const upload = "insert into storage.objects values ('sugarbyte-wish-photos', $1)";

  await switchTo('anon');
  await denied('select * from public.sugarbyte_wishes');
  await denied(submit, [ids.list, '[]', null, null]);
  assert.equal(await count('storage.objects'), 0);

  await switchTo('authenticated', ids.outsider);
  for (const table of ['lists', 'wishes', 'designs', 'claims', 'memberships']) {
    assert.equal(await count(`public.sugarbyte_${table}`), 0);
  }
  await denied(submit, [ids.list, JSON.stringify([wish]), null, null]);
  await denied('insert into public.sugarbyte_memberships values ($1, $2, $3)', [ids.list, ids.outsider, 'buyer']);

  await switchTo('authenticated', ids.otherEditor);
  await first(submit, [ids.otherList, JSON.stringify([{ ...wish, source_key: ids.otherSource }]), null, null]);
  const otherWish = (await first('select id from public.sugarbyte_wishes')).id;

  await switchTo('authenticated', ids.editor);
  const photo = `${ids.list}/${ids.photo}.png`;
  await sql(upload, [photo]);
  await denied(upload, [`${ids.otherList}/${ids.photo}.png`]);
  const args = [ids.list, JSON.stringify([{ ...wish, photo_path: photo }]), ids.design, JSON.stringify(design)];
  const submitted = (await first(submit, args)).result;
  assert.equal(submitted.wish_count, 1);
  assert.ok(submitted.design_id);
  assert.equal((await first(submit, args)).result.design_id, submitted.design_id);
  assert.equal(await count('public.sugarbyte_wishes'), 1);
  assert.equal(await count('public.sugarbyte_designs'), 1);
  await denied(submit, [ids.list, JSON.stringify([{ ...wish, heart_rank: 5 }]), null, null], '23514');
  await denied(submit, [ids.list, JSON.stringify([{ ...wish, heart_rank: 2 }]), ids.otherSource, '{}'], '23514');
  assert.equal((await first('select heart_rank from public.sugarbyte_wishes')).heart_rank, 4);
  await denied('delete from public.sugarbyte_wishes');
  const sharedWish = await first('select id, heart_rank, photo_path from public.sugarbyte_wishes');
  await denied(reserve, [ids.list, sharedWish.id]);
  await denied('update public.sugarbyte_wishes set list_id = $1', [ids.otherList]);

  await switchTo('authenticated', ids.buyer);
  assert.equal(await count('public.sugarbyte_wishes'), 1);
  assert.equal(await count('public.sugarbyte_designs'), 1);
  assert.equal(await count('storage.objects'), 1);
  await denied(upload, [`${ids.list}/30000000-0000-0000-0000-000000000001.png`]);
  await denied(reserve, [ids.list, otherWish]);
  await denied('insert into public.sugarbyte_claims (list_id, wish_id, buyer_id) values ($1, $2, $3)',
    [ids.list, sharedWish.id, ids.secondBuyer]);
  await sql(reserve, [ids.list, sharedWish.id]);
  assert.equal((await first('select status from public.sugarbyte_claims')).status, 'claimed');
  assert.equal((await sql('update public.sugarbyte_wishes set heart_rank = 1')).affectedRows, 0);

  await switchTo('authenticated', ids.secondBuyer);
  await denied(reserve, [ids.list, sharedWish.id], '23505');
  assert.equal(await count('public.sugarbyte_claims'), 1);
  assert.equal((await sql("update public.sugarbyte_claims set status = 'purchased'")).affectedRows, 0);
  assert.equal((await sql('delete from public.sugarbyte_claims')).affectedRows, 0);

  await switchTo('authenticated', ids.buyer);
  assert.equal((await sql("update public.sugarbyte_claims set status = 'purchased'")).affectedRows, 1);
  await switchTo('authenticated', ids.editor);
  assert.equal(await count('public.sugarbyte_claims'), 0);
  assert.equal((await sql('update public.sugarbyte_wishes set heart_rank = 3')).affectedRows, 1);
  assert.equal((await sql('update public.sugarbyte_wishes set archived = true')).affectedRows, 1);
  assert.equal((await sql("update public.sugarbyte_claims set status = 'claimed'")).affectedRows, 0);
  assert.equal((await sql('delete from public.sugarbyte_claims')).affectedRows, 0);

  await switchTo('authenticated', ids.owner);
  assert.equal((await first('select status from public.sugarbyte_claims')).status, 'purchased');
  assert.equal((await sql('delete from public.sugarbyte_claims')).affectedRows, 1);
  await switchTo('authenticated', ids.secondBuyer);
  await denied(reserve, [ids.list, sharedWish.id]);
  await switchTo('authenticated', ids.editor);
  await sql('update public.sugarbyte_wishes set archived = false');
  await switchTo('authenticated', ids.secondBuyer);
  await sql(reserve, [ids.list, sharedWish.id]);
  assert.equal((await sql('delete from public.sugarbyte_claims')).affectedRows, 1);

  await database.exec('reset role');
  await sql('delete from public.sugarbyte_memberships where user_id = $1', [ids.buyer]);
  await switchTo('authenticated', ids.buyer);
  assert.equal(await count('public.sugarbyte_wishes'), 0);
  assert.equal(await count('public.sugarbyte_designs'), 0);
  assert.equal(await count('storage.objects'), 0);

  console.log('PASS: editor submissions and retries, atomic rollback, claim privacy and uniqueness, own-claim actions, photo permissions, cross-list isolation, and revocation');
} finally {
  await database.close();
}
