# Assets

MIRSA CASE does not ship or download any third-party or copyrighted game assets.

- Item artwork: original procedural SVG drawings, generated in code (`frontend/src/components/ItemIcon.tsx`).
  There are 10 category drawings (rifle, pistol, sniper, smg, shotgun, knife, glove, sticker, collectible, other),
  coloured per item.
- Case artwork: original SVG (`frontend/src/components/CaseArt.tsx`) and original 3D case models made from
  primitives (`frontend/src/components/three/CaseModel.tsx`, `WeaponModels.tsx`).
- Sounds: synthesised in the browser with WebAudio (`frontend/src/lib/sound.ts`).
- Fonts: Inter, Orbitron and Rajdhani from `@fontsource` (SIL Open Font License), installed with npm.
- Icons: Lucide icons (ISC License), installed with npm.
- Catalog images: uploaded by an administrator, or linked as `https://` URLs that the administrator is
  responsible for licensing. See `documentation/ASSET_ATTRIBUTION.md`.
- `assets/catalog/example-catalog.json`: example import file for the catalog manager (template only).

When you import item data from a public CS2 item database, check that database's license and terms first.
The importer only accepts metadata and image URLs; it never downloads files from external sites.
