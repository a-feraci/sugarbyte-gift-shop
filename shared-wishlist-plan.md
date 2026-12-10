# Invite-only wishlist

## What the family sees

- The wishlist editor adds wishes, photos, emojis, colors, and heart ranks. They can submit the two bag layouts or a basket made from individual wishlist items.
- Invited gift buyers see the editor’s current choices and submitted designs. Each buyer can reserve, release, or mark their own reservation purchased. The editor does not see reservations or buyer identities.
- The list owner invites or removes members and can review submitted designs. Existing browser data is shared only after the editor reviews and explicitly submits a selection.

## Publishing

Keep the Candy Glitch interface on GitHub Pages and serve private data from a Supabase project. The private page can have a shareable address, with an invite and email sign-in required for data access. Start with owner-managed invitations. The backend should reject uninvited signed-in users as well as signed-out visitors.

Use a dedicated guardian-controlled editor account, separate from the guardian's owner account. The schema, local access tests, and staging instructions are in [Supabase setup](supabase/README.md).

- Use Supabase Auth for invitations and sign-in. Keep admin credentials out of browser code and GitHub. Store roles in list membership records managed by the owner through a trusted service.
- Enable row-level security on wishes, submissions, memberships, and reservations. Scope each read and write to the list and role. Keep claim records separate from wishes so the editor can read wishes without seeing buyer activity.
- Store uploaded photos in a private bucket and authorize reads by list membership. Do not write family photos, wishlist exports, real names, buyer emails, or claim data into the repository or Pages build.
- Give each shared wish a server ID. Import a local wish only after review, carrying over the editor’s rank and image. Link basket selections to shared wish IDs and retain the submitted snapshot for reference.
- Reserve through an atomic insert with a unique constraint on the wish ID. If two people claim the same gift, only one reservation succeeds. Show whether a gift is available, claimed, or purchased to buyers. A buyer can update only their own reservation.

## Before sharing a link

Create a project and test it using fictional data and separate owner, editor, buyer, and non-member accounts. Verify invitations and revocation, private photo access, two buyers trying to claim the same wish, buyer-only claim visibility, and a complete bag and basket submission. Keep the existing browser-only planner separate from this rollout.

- [Supabase invitations](https://supabase.com/docs/guides/auth/users#inviting-users)
- [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase private buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals)
