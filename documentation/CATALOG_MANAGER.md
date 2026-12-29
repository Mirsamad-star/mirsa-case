# Catalog manager

Open **Admin panel -> Catalog** (or **Admin panel -> Items** for editing a single item).

## Catalog JSON format

```json
{
  "items": [
    {
      "name": "AK-47 | Graphite Ember",
      "category": "rifle",
      "rarity": "covert",
      "quality": "Factory New",
      "collection": "MIRSA Originals",
      "description": "Optional text, max 300 characters.",
      "baseValue": 1850,
      "color": "#eb4b4b",
      "imageUrl": "https://example.com/licensed-image.png",
      "modelUrl": null
    }
  ]
}
```

- `category`: rifle, pistol, sniper, smg, shotgun, knife, glove, sticker, collectible, other
- `rarity`: consumer, industrial, milspec, restricted, classified, covert, special
- `quality`: e.g. Factory New, Minimal Wear, Field-Tested, Well-Worn, Battle-Scarred (default `Factory New`)
- `baseValue`: integer 1 .. 1 000 000 (virtual reference value in credits)
- `color`: `#rrggbb` (optional, defaults to the rarity colour)
- `imageUrl` (alias `image`): `null`, a local `/uploads/...` path, or an `https://` URL. Other schemes
  (`javascript:`, `data:`, `http://`) are rejected and reported; the item is still imported without an image.
- `modelUrl`: `null` or a local `/uploads/...` GLB/GLTF path. External model URLs are rejected.

## Import

1. **Catalog -> Import catalog (JSON)**: choose a `.json` file or paste the JSON.
2. Options:
   - **Check only (do not save)**: validates and returns the report without writing.
   - **Update existing items**: when an item with the same name and quality exists, update it instead of skipping.
3. Press **Import**. The report shows: created, updated, skipped duplicates (in file / already exists),
   invalid entries (with the failed field names) and rejected image URLs.
4. The health panel refreshes automatically.

Rules: 1..2000 entries per import, duplicates are detected by `name + quality` (case-insensitive),
text fields are trimmed and length-limited, all writes happen in one transaction, the action is written to the admin log.

## Export

**Catalog -> Export catalog** downloads the whole catalog in the same JSON format (with `imageUrl`, `modelUrl`),
so it can be edited and imported again.

## Catalog health

- total items, with image, missing image, with 3D model, external images, inactive items
- duplicate items (same name and quality)
- broken local image files (path in `/uploads/...` but the file is missing)
- per-category totals and image coverage, per-rarity distribution

## Uploading images

**Admin panel -> Items -> edit (pencil) -> Image**:

- **Upload image**: PNG, JPEG or WebP, max 2 MB. The server checks the content type and the file's magic bytes,
  stores the file as `backend/data/uploads/items/item-<id>-<hash>.<ext>` and sets `image_url` to `/uploads/items/...`.
- **Image URL**: enter an https URL or a local path, then Save.
- **Remove image**: clears `image_url` and deletes local upload files of that item.
- Old uploads of the item are removed when a new image replaces them.

If an item has no image (or the image fails to load), the frontend shows the original procedural SVG artwork.
Uploaded images are served from `/uploads/...` with a 30-day cache header; missing files return 404.
