# Administrator guide

## Sign in

- Open `/login` and sign in with the admin email `sunnatmirzaliyev98@gmail.com` and the password from
  `ADMIN_PASSWORD` in `backend/.env` (default `sunnat2026`). Username `Mirsamad` and admin ID `90053555858` also work as login identifiers.
- After login, an admin goes straight to `/admin`. The **Admin panel** link also appears in the side menu and profile menu.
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
| Advertisements | Advertisement Manager: create, preview, publish, pause and delete promotional campaigns with a banner, dates, currency, configurable prize positions, amounts and a custom message. |
| Announcements | Publish announcements with title and body in Uzbek, Russian and English; activate, deactivate, delete. |
| Settings | Initial balance, daily bonus and streak values, bot multipliers per rarity, resale markup, market fee, listing price range multipliers, languages, registration open, announcements banner. |
| Logs | Full admin action history (who, what, target, details, time), filterable. |
| Security | Failed and successful logins in the last 24 h, admin actions in 24 h, open reports, recent login attempts with IP. |

## Advertisements

The **Advertisements** item is available in the admin tab bar and in the main side menu for administrators.

- **Create:** click **CREATE NEW ADVERTISEMENT**. Fill in title, headline, description, campaign banner
  (PNG/JPEG/WebP up to 15 MB, cropped automatically to 1600×900), start and end date, currency (UZS or USD),
  prize amounts, and an optional promotional message.
- **Generate banner:** click **GENERATE BANNER** inside the banner section. Enter the banner headline and prize amounts,
  choose prize positions, a background style (Arena Trophy, Golden Champion or Neon Grid), a colour theme and a format
  (Desktop 1920×1080 or Mobile 1080×1350), preview the real composed image and regenerate if needed. **Save generated banner**
  writes the image to the advertisement (for an existing advertisement the upload happens immediately; for a new one it is
  stored when the advertisement is saved or published). Manual upload stays available. No external AI image service is
  connected: the generator composes images from bundled artwork and your text, and the interface states this clearly.
- **Mobile banner:** a generated 1080×1350 mobile banner is stored separately and shown in the mobile popup; the wide banner
  is shown on desktop. Each banner can be removed from the banner section.
- **Countdown:** the visitor popup shows a live countdown (days, hours, minutes, seconds) calculated from the advertisement end
  date and the server clock. It updates every second and automatically hides the popup at zero.
- **Prize positions:** use a preset (only 1st, 1st + 2nd, 1st + 2nd + 3rd) or tick each place separately.
  First place is always enabled; every enabled place needs an amount of at least 1.
- **Buttons:** **SAVE AS DRAFT** stores the campaign without showing it; **PREVIEW** opens the exact popup users will see;
  **PUBLISH NOW** makes it visible immediately; **PAUSE ADVERTISEMENT** stops showing it; **DELETE ADVERTISEMENT** removes it and its banner.
- **Automatic status:** the server calculates Draft, Scheduled (published before the start date), Published, Paused and
  Expired (end date reached). An expired advertisement stops showing without any manual action.
- **Visitor popup:** only the latest published and currently active campaign is shown. Each visitor sees a campaign once per
  browser session after closing it or clicking **VIEW LEADERBOARD**. Editing and republishing a campaign shows the new version again.
- Banners are stored on the server in `backend/data/uploads/advertisements/`; unreferenced banner files are removed when replaced or deleted.

## Notes

- Every admin action is written to `admin_logs` with details (amounts, notes, before/after where relevant).
- An admin cannot suspend themselves, suspend another admin, or change their own role.
- A case or item that already has history is deactivated instead of being deleted.
- Changing the bot multipliers changes future bot offers immediately.
- The language list controls which languages are offered to users; Uzbek is required and cannot be disabled.
