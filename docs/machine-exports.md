# Machine exports (Flavor Foundry Phase 7)

**Export to machine** (Foundry Roast tab, and every version in Recipe Versioning) writes a roast version as a file for a roaster's own software. Everything is built in the browser; nothing is uploaded. Code: `src/lib/alogExport.ts` (target list, Artisan), `src/lib/kproExport.ts` (Kaffelogic), `src/components/foundry/ExportMenu.tsx`.

| Target | File | Status | Verified against |
| --- | --- | --- | --- |
| Artisan (and any roaster Artisan drives, including the Aillio Bullet) | `.alog` | **Live** | The app's own `.alog` reader (round trip). Not yet opened in Artisan itself |
| Kaffelogic Studio (Nano 7) | `.kpro` | **Live (Phase 7, 2026-10-27)** | Seven real Kaffelogic Ltd core profiles, kept as test fixtures. Not opened in Studio or roasted on a Nano |
| Aillio RoasTime | n/a | **Coming soon** | Nothing public to verify against (see below) |

## Kaffelogic `.kpro`

A `.kpro` is plain text, one `key:value` per line. Kaffelogic does not publish a specification, so the writer was built from files Kaffelogic Ltd itself distributes (the 12 core profiles at https://community.kaffelogic.com/viewtopic.php?t=201, mirrored in public GitHub repositories) and cross-checked against a public third-party profile generator that writes the same format. What the files show, and what `scripts/kpro.test.ts` pins:

- **Keys.** 54 keys in a fixed order (profile schema 1.4); schema 1.6 adds five `zone3_*` keys after `zone2_boost`. The writer emits schema 1.4. `roast_profile` and `fan_profile` are the last two lines.
- **Curves.** A curve is a list of knots, six numbers each: position `t,T`, left handle `t,T`, right handle `t,T` of a chain of cubic Bézier segments. The first knot's left handle and the last knot's right handle are written `0,0`. Handle times sit between neighbouring knots. `roast_profile` is bean temperature in °C against seconds, starting near room temperature (18 to 26 °C in the real files); `fan_profile` is fan speed in rpm (13,200 to 15,400 in the real files).
- **Text.** Line breaks inside `profile_description` are the two characters backslash and `v`. `profile_modified` is `DD/MM/YYYY HH:MM:SS UTC`. `roast_levels` is a rising ladder of seven end temperatures. Files may carry Windows line endings; the reader accepts both.

What the exporter writes: a start knot at 25 °C, then the version's own milestones (turning point, dry end, first crack, drop) or, when the version has a stored curve, the stored points after the turning point (at most 10 knots, never falling), smoothed with a monotone fit so the curve cannot overshoot a knot. The fan plan slides from 14,700 to 13,200 rpm (the official Cupping profile's values). Preheat, PID, zone and cool-down values are copied from the official Cupping profile. The description says it is a **target**, not a measured roast.

**Limits, stated in the app and in the guides:** the exporter has not been opened in Kaffelogic Studio or roasted on a Nano 7. A Nano's bean probe is not a drum roaster's, so charge temperature is not used and the curve is rebased to start at room temperature. Fan values are defaults, not tuned to your batch size. Open the file in Studio, check the curve and the fan profile, and roast a test batch before relying on it. **Kaffelogic Studio also imports Artisan files**, so the Artisan export is a second route (Studio's Artisan import is Kaffelogic's own feature).

To revalidate after a Studio release: add a new real `.kpro` to `scripts/fixtures/kpro/` and run `npm test`. If Kaffelogic changes the schema, the key-list test fails first.

## Aillio RoasTime: why it stays "coming soon"

What was found (Oct 2026):

- RoasTime's Roasts tab can export a graph as a PNG, not a profile. Its docs list no profile export (https://docs.aillio.com/roastime/five-tabs/roasts/).
- RoasTime can import and export `.json` roast logs from Roast.World, but users report that newer versions changed the database and that the JSON export and restore are no longer useful; the database is not documented and appears to be encrypted (Roast.World community threads).
- Those JSON files are roast **logs** (what happened), not a recipe the Bullet will run. Artisan's Bullet importer reads them as logs.
- No public sample of a RoasTime recipe or profile file turned up, so there is nothing to round-trip against, and a file written from guesses could be rejected or, worse, mis-set a roaster.

What is needed to ship it: (1) a real RoasTime recipe export or an Aillio statement of the recipe schema, or a partnership with Aillio, and (2) a sample set to test against, the way the Kaffelogic fixtures are used. Until then the drop-down shows it as coming soon and `exportFor("aillio", …)` throws. **Bullet owners:** use the Artisan export; Artisan drives the Bullet and reads Bullet logs.
