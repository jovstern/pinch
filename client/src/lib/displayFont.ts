// The display face (docs/ux/plan.md §6): Fraunces, SIL OFL (public/fonts/fraunces-OFL.txt), cut down to
// what the titles use (Latin, weights 500–700, one optical size: 29.5 kB). Served from public/
// by its path.
//
// Not fetched with the page: then it shared a phone's link with the recipe's JS, data and
// picture, and a recipe showed 300–450 ms later (docs/metrics/m06.md, Miss 1). Nor at `load`:
// in this app that's before the data is even asked for. A second and a half after it, when the
// page has drawn (measured: the data pages then load as if there were no font). Until it's here
// the titles are in a Georgia sized to match ("Fraunces Fallback" in globals.css), so nothing
// moves when it swaps in; after the first visit it's cached.
const AFTER_LOAD_MS = 1500;

// Fraunces has no Hebrew, so a Hebrew title gets Rubik (design §16.6, D45), SIL OFL
// (public/fonts/rubik-OFL.txt), as a second "Fraunces" face for the Hebrew block only: 6.4 kB.
// Its weights are set in globals.css: 600 for a Hebrew h1, 500 for the smaller titles. Made from
// google/fonts' ofl/rubik/Rubik[wght].ttf at commit e09ebe46ba39be6077deb3fe9a866fce278bb9f8
// (sha256 1b3a7437ba2af80e465e773ed60c5036d1ba6ace492d89046dbcf18fb31e4e88), with fonttools
// (woff2 needs its brotli extra):
//   pip install "fonttools[woff]==4.68"
//   fonttools varLib.instancer "Rubik[wght].ttf" wght=500:600 -o rubik-500-600.ttf
//   pyftsubset rubik-500-600.ttf --unicodes="U+0590-05FF,U+FB1D-FB4F" --flavor=woff2 \
//     --output-file=rubik.woff2
const HEBREW = "U+0590-05FF, U+FB1D-FB4F";

export function loadDisplayFont() {
  const font = new FontFace("Fraunces", 'url("/fonts/fraunces.woff2") format("woff2")', {
    weight: "500 700",
    // It's added once loaded, so it never blocks text; said anyway, for audits that look.
    display: "swap",
  });
  const hebrew = new FontFace("Fraunces", 'url("/fonts/rubik.woff2") format("woff2")', {
    weight: "500 600",
    unicodeRange: HEBREW,
    // Added before it's loaded, so this one applies: the sized fallback ("Rubik Fallback"
    // in globals.css) is drawn until it arrives.
    display: "swap",
  });
  window.addEventListener(
    "load",
    () => {
      setTimeout(() => {
        // Not loaded here: the browser fetches it only when Hebrew is drawn in this family, so
        // a page with no Hebrew title never does.
        document.fonts.add(hebrew);
        // Not having it is fine: the titles stay in Georgia.
        font
          .load()
          .then((loaded) => document.fonts.add(loaded))
          .catch(() => undefined);
      }, AFTER_LOAD_MS);
    },
    { once: true },
  );
}
