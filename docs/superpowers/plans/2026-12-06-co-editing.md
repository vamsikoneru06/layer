# Co-editing (editors on a design, live updates)

Owner approved on 2026-12-06 ("I approve to do them"). Spec §2.2 listed real-time multi-user editing as out of scope
for v1; this plan adds it without a new service: changes reach other editors by polling, and concurrent saves of
the same page are merged per layer instead of thrown away.

## What a user sees

- **Invite to edit** in the Share dialog: the owner makes an invite link (revocable, like share links). A signed-in
  user who opens `/invite/<token>` joins the design as an editor and lands in the editor.
- The owner sees the editors in the Share dialog and can remove any of them. An editor can leave.
- **Designs** shows a "Shared with you" section for designs the user edits but does not own.
- In the editor, a small "Also here" list in the header shows who else has the design open and on which page.
- When someone else saves the page you are on and you have no unsaved changes, their version loads (undo history for
  that page starts over, with a toast naming who changed it). If you both changed it, your save merges: layers only
  one of you changed keep that change; a layer you both changed keeps yours; the layer order follows whoever moved it.

## What an editor can and can't do

Can: open, edit and save every page, add/delete pages, rename, export, see and restore versions, use their own photos
and the photos already in the design.
Can't: delete the design, move it to a folder (folders are the owner's), make or revoke share or invite links, manage
editors, see the owner's other photos. Quotas count against the owner (rows keep `owner_id` = the owner).

## Data (migration 0013)

- `design_members (design_id → designs cascade, user_id → user cascade, role 'editor', added_at, PK (design_id, user_id))`
- `design_invites (id, design_id → designs cascade, created_by, token_hash unique, created_at, revoked_at)`
- `design_presence (design_id → designs cascade, user_id → user cascade, page_id text, seen_at, PK (design_id, user_id))`
- RLS: a `SECURITY DEFINER` function `vash_can_edit(design_id)` (owner or member, bypasses RLS so policies don't
  recurse). designs: SELECT/UPDATE for owner or member, INSERT/DELETE owner only. design_pages and design_versions:
  all for `vash_can_edit`, WITH CHECK keeps `owner_id` = the design's owner. design_members: owner manages, member
  reads own row and may delete it. design_presence: members and owner read; a user writes only their own row.

## Server

- `designs/access.ts`: `editableDesign(db, userId, designId)` → `{ design, role: "owner" | "editor" }` or 404 (never 403,
  so ids don't leak). Page, version, save and rename services take it instead of `ownerId` and filter by the design's
  real owner. Owner-only actions (delete, folder, shares, invites, members) keep the plain owner check.
- Photos: `checkDoc` for an editor allows their own ready photos plus photos already in any page of the design.
  `GET /api/designs/:id/assets` resolves every photo the design references, for owner and members (signed URLs, as a
  share link does). The in-use guard also checks designs the user is a member of.
- `GET /api/designs/:id/live?page=<id>`: writes the caller's presence (page, now), returns
  `{ main: version, pages: [{ id, version }], here: [{ name, pageId }] }` (others seen in the last 30 s).
  Rate rule `designLive` (2 s polling = 1800/h; allow 3600/h per user).
- Invites: `POST /api/designs/:id/invites` (owner) → `{ url }`; `DELETE …/invites/:inviteId`; `POST /api/invites/:token/accept`
  (signed in; 404 unknown, 410 revoked; idempotent; owner accepting is a no-op). Members: `GET /api/designs/:id/members`,
  `DELETE /api/designs/:id/members/:userId` (owner removes anyone, editor removes self).
- Export (`me/service.ts`) includes memberships; account deletion cascades. Privacy and terms: editors see and change
  the design and see each other's names while it is open; presence is kept for 30 s of use (row overwritten).

## Client

- `lib/merge.ts`: `mergeDocs(base, mine, theirs)` per node id plus root order (unit tested, pure).
- `workspace.tsx`: poll `/live` every 2 s while visible (15 s when no one else is here); on a newer version of the
  open page: if clean, load it; on a 409 save, merge with the server copy and save again (one retry).
- Share dialog: invite link + members list. `/invite/[token]` page. Designs: "Shared with you".

## Tests

Cross-user tests for every new route (stranger 404, editor allowed, editor refused owner-only actions), RLS tests
as `vash_app`, merge unit tests, invite lifecycle, presence expiry, quotas still owner-counted.
