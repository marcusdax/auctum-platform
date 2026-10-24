/**
 * Track G lesson bodies — Fermentation Processing. Process facts are taken only from the
 * Flavor Foundry Menu, Edition II Field Manual (lib/menuCards.generated.ts); lessons point the
 * learner at the recipe card's own target table instead of restating numbers (spec §4.4: no
 * numbers-with-units in content). Platform behaviour described here is what the Fermentation Lab
 * and the custom-lot pipeline actually do. Imported only by curriculum.track-g.ts.
 */
export const EXPANDED_G: Record<string, string> = {
  'How a Field Manual recipe card is built': `
Every process in the Fermentation Lab is one of the Field Manual recipe cards from the Flavor Foundry Menu, Edition II. Each card has the same parts, and learning to read them in order is the first skill of controlled fermentation.

- **Ingredients and equipment** — what must be on hand before the first cherry is picked. If something on the list is missing, the process is not the one on the card.
- **Steps** — numbered, in the order you work them. The Lab walks you through them one at a time and tags each step as harvest, fermentation or drying and milling, read from the step's own words.
- **Targets** — a table of parameters and target ranges. This table is the reference every QC check is measured against. The Lab copies the target straight from the card into the check form, so you never retype it.
- **Critical note** — the one failure the card most wants you to avoid. Read it before you start, not after something goes wrong.

The card is the plan. Your readings are the evidence that you followed it. Keep the two separate: never adjust a target to match what you measured; record what you measured and let the check pass or fail.

_Example (for illustration only): the Classic Washed card's critical note tells you what to suspect when pH has not dropped as expected — and to check temperature before simply waiting longer._
`,
  'Taking a reading the ledger can trust': `
A reading is only useful if someone else could have taken the same one. The Fermentation Lab records four readings at each step — pH, Brix, temperature and elapsed time — plus a photo and a short note.

Good practice for every reading:

- **Read the instrument, then type.** Enter the number exactly as the instrument shows it. Do not round toward the target.
- **Record the time with the reading.** Elapsed time from the start of the step tells a buyer more than the clock time alone.
- **Photograph what you measured.** The step photo shows the tank, the cherry or the parchment as it was. You can use the camera button or the live camera.
- **Write what you saw, smelled and felt.** The Field Manual uses touch and smell as endpoints too — for example, parchment that feels gritty rather than slimy in the Classic Washed card.
- **One entry per reading.** If you check again later, log a new entry. Entries are never edited; a correction is a new reading.

Each entry is written to the transparency log as its own leaf and, unless you untick the box, posted to the Feed as an update so your buyers can follow the lot as it ferments.
`,
  'Endpoints and what ends a lot early': `
Fermentation is the stage where the most value is made and the most is lost. The Field Manual describes an endpoint for each process — a combination of readings, time and sensory signs — and tells you what happens when you miss it.

How to work toward an endpoint:

- **Know the endpoint before you start.** It is in the steps and the target table of the card you chose.
- **Check on the card's schedule.** The cards say how often to take a reading; follow that, and log every check.
- **Act when the endpoint is hit.** Several cards are explicit that waiting past the endpoint is what spoils the lot. The Classic Washed card names over-fermenting past the window as the most common cause of vinegar or onion off-notes.
- **When readings stall, investigate.** Do not simply wait longer. The cards point to temperature first.

The Fermentation Lab does not decide your endpoint for you. It shows the step text, the critical note and the targets side by side with your readings, so the decision is yours and the evidence for it is on the record.
`,
  'Filling in a QC SOP check': `
Every stage of a custom lot carries QC SOP checks. A check is a short signed form, and each field has a job:

- **Check** — which parameter you are checking, chosen from the recipe card's target table, or another check you name.
- **Target** — copied from the card. You cannot edit it.
- **Measured** — what you actually read, as read.
- **Pass or fail** — your judgement against the target. A fail is not a mistake on your part; it is an honest record.
- **Signer** — the full name of the person who took the measurement and stands behind it.
- **Photo** — required. A check without a photo cannot be submitted.

A failed check is never deleted or overwritten. If you correct the cause and measure again, you sign a new check. The record keeps both, so anyone reading it can see what went wrong and how it was put right.
`,
  'How QC checks verify on the ledger': `
QC checks are not paperwork that sits in a folder. Each signed check is appended to the transparency log as its own leaf — the check, the target, the measured value, pass or fail, the signer and the photo — and the log is append-only: nobody, including the platform, can edit or remove a leaf once it is written.

What the ledger does with your checks:

- **It gates the pipeline.** A custom lot moves one stage at a time: ordered or committed, harvest, fermentation, drying and milling, shipped, received by the roaster, and finally linked to a roast version. The lot cannot leave fermentation for drying until at least one fermentation check is on file and every check for the lot passes.
- **It shows the result to every party.** Roasters and shops who committed to the lot see the QC state on the pipeline strip — pass or fail — with the number of checks on file.
- **It can be recomputed.** The Trust tab recomputes the log's proof in the browser, so a buyer does not have to take the record on trust.

Read a lot's QC record the way a buyer will: count the checks, read any fail and the check that followed it, and confirm the signer and the photo are there for each one.
`,
};
