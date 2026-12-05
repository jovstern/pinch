import { expect, test } from "vitest";
import { pictureMoments } from "./frames.ts";

test("the moments kept: none past the end, none too close to a better one, five at most", () => {
  // As the check saw them (2026-12-05): moments past a 91 s video, and three within a tenth of a second.
  expect(pictureMoments([116.5, 107.5, 53], 91)).toEqual([53]);
  expect(pictureMoments([4.34, 4.38, 4.3, 12])).toEqual([4.34, 12]);
  expect(pictureMoments([1, 4, 8, 12, 16, 20, 24])).toEqual([1, 4, 8, 12, 16]);
  expect(pictureMoments([-1, Number.NaN, 3])).toEqual([3]);
});
