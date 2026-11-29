/**
 * Tile widths for a grid whose last row would otherwise be short: the tiles in
 * that row share it evenly, so the grid always ends on a full row. Widths are
 * in tiles (1 is a normal tile). Pages turn them into column spans and keep the
 * row height the same by giving wider tiles a wider aspect ratio.
 */
export function tileWidths(count: number, perRow: number): number[] {
  const rest = count % perRow;
  return Array.from({ length: count }, (_, i) =>
    rest && i >= count - rest ? perRow / rest : 1
  );
}
