/**
 * Card art URLs.
 *
 * The artwork lives in `game-core/src/data/CARD-ART/<UPPERCASE-ID>.webp` —
 * one file per card id, art only (no printed text). Vite globs the directory
 * at build time, so dropping a new image there is enough: no manifest to keep
 * in sync, and the browser only fetches the images a card actually renders.
 * (Convert new PNG/JPG scans with `tools/convert-card-art-to-webp.py`.)
 *
 * Cards without a file (most of the catalogue) get `undefined` and the UI
 * keeps the placeholder frame.
 */

const modules = import.meta.glob('../../../game-core/src/data/CARD-ART/*.{webp,png,jpg,jpeg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const BY_ID: Record<string, string> = {};
for (const [path, url] of Object.entries(modules)) {
  const file = path.slice(path.lastIndexOf('/') + 1).replace(/\.(webp|png|jpg|jpeg)$/i, '');
  BY_ID[file.toUpperCase()] = url;
}

/** Art URL for a card id (case-insensitive), or undefined when there is no art. */
export function cardArtUrl(cardId: string): string | undefined {
  return BY_ID[cardId.toUpperCase()];
}

/** True when the card has art — used to switch the frame to art mode. */
export function hasCardArt(cardId: string): boolean {
  return BY_ID[cardId.toUpperCase()] !== undefined;
}

/** The shared card-back art (the mansion door). */
export const CARD_BACK_ART: string | undefined = BY_ID['CARD-BACK'];

/** The CHARACTER card back art (Spencer Mansion cover). */
export const CHARACTER_BACK_ART: string | undefined = BY_ID['CARD-BACK-CHARACTER'];

/** The RESOURCE card back art (biohazard cover) — deck / discard piles. */
export const RESOURCE_BACK_ART: string | undefined = BY_ID['CARD-BACK-RESOURCE'];
