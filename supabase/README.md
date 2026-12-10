# Supabase setup for Sugarbyte

The checked-in migration creates the invite-only lists, memberships, wishes, design snapshots, gift claims, and private photo bucket. It does not provision a hosted project, issue invitations, or upload browser data.

The Sugarbyte project uses the Data API with explicit table grants. Project-wide automatic table exposure and public sign-up are disabled. Each wishlist table enables row-level security in the same transaction that creates it. The first migration was applied in the dashboard and recorded in the Supabase migration history. Automatic GitHub database deployment was left off.

## Connect a staging project

1. Choose a Supabase project owned by the guardian. Start with fictional data. Run `migrations/20261210000100_shared_wishlist.sql` once in its SQL Editor, or apply it with the Supabase CLI after linking a project.
2. In Authentication, turn off public sign-up. Use the dashboard to invite the guardian's owner account, a **separate guardian-controlled email** for the editor account, and individual adults for buyer accounts. The editor signs in with the account the guardian controls. None of the invitations should go to a child's personal email. Attach the membership by the Auth user UUID, never by a user-editable role in Auth metadata. Configure a custom SMTP sender before inviting family. Supabase's built-in email service only sends to project team addresses. Family members should be app accounts, never added to the project team just to receive email.
3. In the SQL Editor, create the list and grant the first memberships. The placeholders below stand for the UUIDs copied from the project dashboard. Run this in the dashboard only.

```sql
begin;
insert into public.sugarbyte_lists (id, title)
values ('<list-uuid>'::uuid, 'Family wishlist');

insert into public.sugarbyte_memberships (list_id, user_id, role)
values
  ('<list-uuid>'::uuid, '<guardian-owner-auth-uuid>'::uuid, 'owner'),
  ('<list-uuid>'::uuid, '<guardian-editor-auth-uuid>'::uuid, 'editor'),
  ('<list-uuid>'::uuid, '<invited-adult-auth-uuid>'::uuid, 'buyer');
commit;
```

Add an additional buyer with another membership row. To revoke access, remove the membership. Existing claims remain visible to the owner, who can release them. The editor's account should have the editor role only. Keep the owner's and editor's sessions in separate browser profiles when the same adult is using both.

For a hosted smoke test, run `sample-wishlist.sql` after the migration. It creates a separate list with three fictional wishes and one bag and basket design. Use its list ID `2a255a90-63bb-49ee-97fb-87e0dab90101` when assigning test memberships. The sample file creates no sign-in accounts, grants no memberships, and sends no messages.

## Wire the app after the project is linked

- Set `url` and `publishableKey` in the root `private-config.json` to the project's HTTPS `*.supabase.co` endpoint and its public `sb_publishable_…` key. The sign-in screen is at `private.html`. Keep service-role keys and the database password out of chat, browser code, and GitHub. Configure the Auth Site URL for the private page and add only exact approved redirect URLs, including the staging URL while testing.
- Let the editor review which browser wishes and bag or basket draft to send. Upload chosen photos to the private `sugarbyte-wish-photos` bucket with new object paths in the form `<list-uuid>/<photo-uuid>.webp`. Use authenticated downloads so revocation takes effect on subsequent fetches. Leave drafts and photos local until the editor chooses to share them.
- Call `sugarbyte_submit` as the editor with `target_list`, a `wishes` array, and optionally `design_key` and `design_draft`. Each wish carries a stable random `source_key`, its name, collection, price, `product_url`, emoji, color, `heart_rank`, and optional `photo_path`. Keep the same source key and current photo path when updating a wish. Generate a new design key for each explicit submission and reuse it if retrying the same submission. Basket items retain their snapshot under `design_draft.basket.items`. The server records wishes and the design in one transaction. A raw browser wishlist backup can contain planner fields and should never be uploaded as-is.
- Give adult accounts a claims view. Insert only the list and wish IDs to claim a gift. One reservation per wish is enforced by the database. A buyer can mark their own claim purchased or release it. The owner can release a stranded claim. The editor can query shared wishes and designs, with no ability to read or write claims.

## Verify before inviting family

The local test uses PostgreSQL through PGlite with mock Supabase Auth and Storage schemas. With `@electric-sql/pglite` installed, run `node supabase/tests/access.mjs`. An optional argument is the absolute path to the PGlite module. This runs the real migration and exercises access policies. It does not send emails, test a live Supabase Auth session, or download through the hosted Storage API.

On staging, retest invitations, email sign-in, authenticated image downloads, editor submissions, and membership revocation through the actual APIs. Sign in as two separate buyers and try to claim the same gift, then sign in as the editor and confirm that none of the claim data appears. Only then use real wishes and send family invitations.

The SQL Editor test in `tests/hosted-smoke.sql` runs with the fictional sample already loaded. It exercises the actual hosted database policies. It rolls back all temporary users, memberships, changes to sample wishes, and claims. A sign-in and private-photo download still need a real test account.

- [Dashboard invitations](https://supabase.com/docs/guides/auth/users#inviting-users)
- [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Storage access rules](https://supabase.com/docs/guides/storage/security/access-control)
