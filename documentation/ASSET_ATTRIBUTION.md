# Asset attribution and licensing

## Bundled item and case pictures

- `frontend/public/items/<n>.webp` - 500 small item pictures. They were downloaded once from the public
  Steam Community economy image host and are stored inside this package. The site does not call that host at
  run time. The pictures belong to Valve Corporation. Use them only if you have the right to do so; replace
  them with your own art before a commercial launch (`node scripts/fetch-item-images.mjs` re-downloads them).
- `frontend/public/cases/case-<n>.webp` - 10 photorealistic case crate pictures made for this project. They are the
  primary case art. `frontend/public/cases/case-<n>.svg` are older flat fallback pictures; `node scripts/make-case-art.mjs`
  regenerates only those SVG fallbacks from the case colours in `backend/server/constants.js`.
- `frontend/src/components/ItemIcon.tsx` - original SVG drawings that are used when a picture is missing.

## Other assets made for this project

| Asset | Location | Notes |
|---|---|---|
| 3D case and item models | `frontend/src/components/three/CaseModel.tsx`, `WeaponModels.tsx` | Original geometry from Three.js primitives. Only shown for admin-uploaded GLB models. |
| Sound effects | `frontend/src/lib/sound.ts` | Synthesised with WebAudio, no audio files. |
| Seed item names | `backend/server/seed.js`, `backend/server/cs-items.json` | Item names come from the public CS2 item list. |

## Third-party packages and their licenses

| Package | License |
|---|---|
| React, React DOM, React Router | MIT |
| Vite, Tailwind CSS, TypeScript | MIT |
| three.js | MIT |
| @react-three/fiber, @react-three/drei | MIT |
| framer-motion | MIT |
| zustand | MIT |
| lucide-react (icons) | ISC |
| clsx | MIT |
| @fontsource/inter, @fontsource/orbitron, @fontsource/rajdhani | SIL Open Font License 1.1 |
| express, ws, zod, dotenv, compression, cookie-parser | MIT |
| jsonwebtoken | MIT |
| bcryptjs | MIT |

## Uploaded and imported data

- Administrators can upload their own images (PNG / JPEG / WebP) or link to `https://` images they are licensed to use.
- Administrators can import JSON catalogs with metadata. The importer validates and stores the data; it does not fetch
  or re-host external images or models.
- You are responsible for the rights to any external data or image you import.
- 3D models: only local GLB/GLTF files under `/uploads/...` are accepted, so the instance does not hotlink models.
