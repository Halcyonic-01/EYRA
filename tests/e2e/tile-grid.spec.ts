import { test, expect, type Locator, type Page } from "@playwright/test";
import { tileWidths } from "../../lib/tile-grid";

// Collection tile grids end on a full row: tiles in a short last row share it
// at the same height as the other rows.

test.describe("tileWidths", () => {
  test("a full last row is left alone", () => {
    expect(tileWidths(6, 3)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(tileWidths(4, 2)).toEqual([1, 1, 1, 1]);
  });

  test("a lone last tile takes the whole row", () => {
    expect(tileWidths(5, 2)).toEqual([1, 1, 1, 1, 2]);
    expect(tileWidths(7, 3)).toEqual([1, 1, 1, 1, 1, 1, 3]);
  });

  test("two tiles in a row of three share it", () => {
    expect(tileWidths(5, 3)).toEqual([1, 1, 1, 1.5, 1.5]);
  });

  test("one per row never widens", () => {
    expect(tileWidths(7, 1)).toEqual([1, 1, 1, 1, 1, 1, 1]);
  });
});

type Box = { x: number; y: number; width: number; height: number };

async function boxes(tiles: Locator): Promise<Box[]> {
  const count = await tiles.count();
  const out: Box[] = [];
  for (let i = 0; i < count; i++) out.push((await tiles.nth(i).boundingBox())!);
  return out;
}

/** Every row reaches the grid's right edge, and every tile has the first tile's height. */
function expectFullRows(all: Box[], gridRight: number) {
  const rows = new Map<number, Box[]>();
  for (const b of all) {
    const key = Math.round(b.y);
    rows.set(key, [...(rows.get(key) ?? []), b]);
  }
  for (const row of rows.values()) {
    const right = Math.max(...row.map((b) => b.x + b.width));
    expect(Math.abs(right - gridRight)).toBeLessThan(2);
  }
  for (const b of all) expect(Math.abs(b.height - all[0].height)).toBeLessThan(4);
}

async function check(page: Page, path: string, tiles: string, width: number): Promise<Box[]> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  const locator = page.locator(tiles);
  await expect(locator.first()).toBeVisible();
  const all = await boxes(locator);
  const gridRight = Math.max(...all.map((b) => b.x + b.width));
  expectFullRows(all, gridRight);
  await expectWholePhotoOnStretchedTiles(locator, all);
  return all;
}

/**
 * A stretched tile shows its whole photo, in a frame of the photo's own
 * proportions (so nothing is cropped), over a blurred copy. A normal tile fills
 * with its photo (object-cover) and shows no copy.
 */
async function expectWholePhotoOnStretchedTiles(tiles: Locator, all: Box[]) {
  const normalWidth = Math.min(...all.map((b) => b.width));
  for (let i = 0; i < all.length; i++) {
    const tile = tiles.nth(i);
    const stretched = all[i].width > normalWidth * 1.2;
    const shown = async (part: string) => {
      const el = tile.locator(`[data-tile-image="${part}"]`);
      return (await el.count()) > 0 && (await el.evaluate((e) => getComputedStyle(e).display !== "none"));
    };
    expect(await shown("stretched"), `tile ${i} stretched view`).toBe(stretched);
    expect(await shown("normal"), `tile ${i} normal view`).toBe(!stretched);
    if (stretched) {
      const frame = tile.locator('[data-tile-image="frame"]');
      const img = frame.locator("img");
      await expect.poll(() => img.evaluate((e) => (e as HTMLImageElement).complete && (e as HTMLImageElement).naturalWidth > 0)).toBe(true);
      const natural = await img.evaluate((e) => (e as HTMLImageElement).naturalWidth / (e as HTMLImageElement).naturalHeight);
      await expect.poll(async () => {
        const box = (await frame.boundingBox())!;
        return Math.abs(box.width / box.height - natural);
      }).toBeLessThan(0.02);
      const box = (await frame.boundingBox())!;
      expect(Math.abs(box.height - all[i].height), `tile ${i} photo height`).toBeLessThan(2);
    } else {
      const fit = await tile.locator('[data-tile-image="normal"] img').evaluate((e) => getComputedStyle(e).objectFit);
      expect(fit, `tile ${i} object-fit`).toBe("cover");
    }
  }
}

test.describe("collection tile layout", () => {
  for (const width of [390, 700, 1280]) {
    test(`the collections page ends on a full row at ${width}px`, async ({ page }) => {
      const all = await check(page, "/collections", 'main a[href^="/collections/"]:has(h2)', width);
      const stretched = all.filter((b) => b.width > Math.min(...all.map((x) => x.width)) * 1.2).length;
      expect(stretched).toBe(width >= 640 ? 1 : 0);
    });
  }

  for (const width of [390, 768, 1280]) {
    test(`the homepage collection grid ends on a full row at ${width}px`, async ({ page }) => {
      const all = await check(page, "/", 'section:has-text("Explore our signature collections") a[href^="/collections/"]:not([href="/collections"])', width);
      const stretched = all.filter((b) => b.width > Math.min(...all.map((x) => x.width)) * 1.2).length;
      expect(stretched).toBe(width >= 1024 ? 0 : 1);
    });
  }
});
