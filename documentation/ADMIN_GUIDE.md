# Administrator guide

## Sign in

- Open `/login` and sign in with username `Mirsamad` (or the admin ID `90053555858`) and the password from
  `ADMIN_PASSWORD` in `backend/.env`. The ID is a login identifier, not a password.
- After login, **Admin panel** appears in the side menu (and in the profile menu) only for admin accounts.
- All `/api/admin/*` endpoints require the admin role on the server; ordinary users get `403 FORBIDDEN`.

## Sections

| Section | What you can do |
|---|---|
| Overview | Users, active and online users, new registrations today, cases opened, items, credit supply, inventory value, listings, trades, open reports, 14-day chart (signups / openings / market volume), transactions by type, recent users, recent admin actions. |
| Users | Search by username, email, ID or admin ID; filter (all / active / suspended / admins). Open a user to see credits, items, collection value, openings, trades, listings, friends, daily claims, transactions and inventory. Actions: add or remove credits with a note, suspend with a reason, reactivate, make admin or user. |
| Cases | Change price, animation, glow colour, sort order, active state. Edit the pool: add or remove items, set weights, see probability %, expected value and RTP. Create a case, delete or deactivate a case. |
| Items | Search / filter items; edit name, value, quality, description, active state; create and delete items. Edit image: upload PNG/JPEG/WebP (max 2 MB) or set an https URL. |
| Catalog | Catalog health, JSON import (with dry-run, update-existing, full report), catalog export, category and rarity distribution. See `CATALOG_MANAGER.md`. |
| Market | Active / sold / cancelled listings; cancel an active listing. |
| Reports | Open / resolved / dismissed user reports; resolve or dismiss with a note. |
| Announcements | Publish announcements with title and body in Uzbek, Russian and English; activate, deactivate, delete. |
| Settings | Initial balance, daily bonus and streak values, bot multipliers per rarity, resale markup, market fee, listing price range multipliers, languages, registration open, announcements banner. |
| Logs | Full admin action history (who, what, target, details, time), filterable. |
| Security | Failed and successful logins in the last 24 h, admin actions in 24 h, open reports, recent login attempts with IP. |

## Notes

- Every admin action is written to `admin_logs` with details (amounts, notes, before/after where relevant).
- An admin cannot suspend themselves, suspend another admin, or change their own role.
- A case or item that already has history is deactivated instead of being deleted.
- Changing the bot multipliers changes future bot offers immediately.
- The language list controls which languages are offered to users; Uzbek is required and cannot be disabled.
