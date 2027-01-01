# Protocol, Not Policy — Transparency in Every Click

**Status:** design + rules specification for the trust layer that both engines share. Implementation reference: `packages/evidence/src/` (receipt, trustStack, blocks) and the partner sidecar (`_inputs/sidecar/index.html`).

> One sentence: **AUCTUM supplies the verifiable protocol — append-only evidence, open formats, a public checker — and does not impose policy on its partners; the transparency is "every dollar has a named payee, every claim has evidence, every click shows who gets paid."**

---

## 1. What "protocol, not policy" means

- **Protocol** = the technical rules anyone can check: canonical JSON, SHA-256 leaves, an RFC 6962 Merkle log, signed tree heads, a public verifier, and open-format export (EPCIS 2.0, W3C VC 2.0). These are neutral, portable, and survive AUCTUM.
- **Policy** = the market rules AUCTUM deliberately does **not** impose on partners: ranking, pricing floors, certification verdicts, or taking a partner's customers. Rank is never for sale; the $3.00/lb floor is a *buyer-facing* commitment on AUCTUM's own flows, not a rule imposed on a partner's marketplace.

The phrase is the *brand's* way of saying: **AUCTUM is the receipt, not the storefront.** A partner keeps its customer, its screen, and its price; AUCTUM adds the proof and the fee disclosure.

---

## 2. The six trust layers

A claim is only trusted when **someone other than AUCTUM and the subject** accepts it. AUCTUM vouching for its own record shows as striped and adds nothing.

| Layer | Question it answers | Accepted by (example) |
|---|---|---|
| **identity** | Who signed for the site? | Partner admin |
| **evidence** | What was captured, with hashes? | The receiving party |
| **custody** | Who held it, count + seal intact? | The next holder / warehouse |
| **quality** | Was it independently scored? | Independent lab / cupper |
| **settlement** | Does the receipt match payment? | Payment processor |
| **governance** | Same rule version signed by both sides? | Both parties |

Rule engine: `evaluateTrustStack()` in `packages/evidence/src/trustStack.ts`. States are `accepted`, `recorded`, `self_vouched`, `expired`, `empty`. The UI shows **"N of 6 layers independently accepted"** and, when one is missing, a single next step with a remedy — never a wall of jargon.

> Note: "trust stacking" also means an estate-tax QSBS technique (gifting founder stock to multiple trusts). That meaning must **never** appear in investor or product material. The two are unrelated.

---

## 3. The Value Receipt

The atomic unit of "transparency in every click" is the Value Receipt (`buildValueReceipt()`). It is issued for **economic events** (a lot released, a fee charged, a trade settled), never for raw clicks — which is how "transparency in every click" avoids becoming surveillance.

Rules the receipt enforces (each is a `Block` with `code` / `reason` / `remedy`):

1. **Lines add up to the charge.** A hidden cut blocks the receipt (`TOTAL_MISMATCH`).
2. **Anyone paid for an introduction is shown to the payer first** (`UNDISCLOSED_COMPENSATION`).
3. **A saving shows a number only with a before, an after, and a method.** Otherwise it reads *"Not measured yet"* — AUCTUM never fabricates a benefit number.
4. **Overclaims are refused** — `guaranteed`, `certified`, `EUDR-compliant`, `deforestation-free`, `immutable proof` (`CLAIM_NOT_PERMITTED`). The permitted form is *"checked against rule pack 2027.1."*
5. **No personal data in a receipt** — emails, phone numbers, and raw coordinates are caught (`PII_IN_RECEIPT`); use the pseudonymous code.
6. **Every fee names a rule version** (`FEE_RULE_MISSING`) and every dollar names a payee.
7. **One object per receipt** — exactly one lot or one container, never both, never neither.

The receipt's four line kinds — `AUCTUM_FEE`, `PARTNER_SHARE`, `PASS_THROUGH`, `WAIVED_FEE` — make the money legible: who is paid, out of whose pocket, and what is waived. The SQL layer re-checks the same reconciliation (`value_receipts_reconcile`).

---

## 4. Transparency in every click: the UX

**Progressive disclosure, not warning fatigue.**

1. **Show one total + one trust mark first.** (The sidecar does exactly this: a receipt slip with the total, the AUCTUM share as a stacked bar, and the "every dollar has a named payee" stamp.)
2. **One tap opens the drawer** with the fee breakdown and the proof. Do **not** dump the full evidence on every screen.
3. **The proof is checkable in the browser** — a Merkle inclusion proof against a signed tree head, verified client-side, no account and no AUCTUM server required.
4. **The trust stack is one ladder, not a report** — six rows, each colored by state, each tappable to see who accepted it and what is missing.

**What supports this (evidence, not assertion):** in a field experiment, diners were **21.1% more likely to buy** when a sign showed what the soup cost to make, and showing fair-trade as its own price line was linked to **20% more purchases**. It can backfire on premium goods, so: show total + one badge first, breakdown one tap away, and **test before putting the breakdown on expensive lots.** None of these studies tested business buyers of green coffee — treat them as design direction, not proof.

**Labeling (FTC):** the Consumer Reviews rule and Endorsement Guides apply to paid links and reviews. Label every paid link plainly; invite reviews neutrally; never fabricate. Show the total price up front as a design standard even where the "junk fees" rule does not legally bind AUCTUM.

---

## 5. Front-end design system for trust

The trust surfaces reuse the existing token system (`packages/tokens`): parchment surfaces, ink text, oxblood accents, Fraunces display + Archivo body + IBM Plex Mono for every number, 2px radius, hairline borders. The partner sidecar is the canonical reference implementation of all of this:

| Element | Component / source | Rule |
|---|---|---|
| Seals & badges | `public/brand/*.svg` (seal, lockups, five badges) | Inline SVG, `aria-hidden` where decorative; visible labels for state |
| Receipt slip | sidecar `.slip` | Paper receipt look; parchment bg; serrated bottom edge |
| Fee split bar | sidecar `.bar` | Stacked horizontal bar, AUCTUM share in oxblood |
| Trust ladder | sidecar `#stack` | 6 rows; `accepted` green, `self_vouched` striped |
| Proof panel | sidecar `.prf` | Table of records + in-browser verify; tamper demo |
| Numbers | IBM Plex Mono | Every money and weight figure |

Accessibility and performance are non-negotiable: WCAG 2.2 AA contrast, keyboard + focus-visible, reduced-motion, < 2s LCP, < 100ms CLS, WebP/AVIF raster + inline SVG vector. The proof verification itself must run client-side without blocking the LCP.

---

## 6. How transparency becomes distribution

The "transparency in every click" layer is not a compliance cost — it is the **growth mechanism**:

- A receipt that names every payee is a document a buyer will **forward** — it carries the next counterparty to AUCTUM.
- A proof that verifies without an AUCTUM account is a record that **escapes** the platform — it becomes infrastructure.
- A fee split both sides can see is a **reason a marketplace or SaaS shows it** — it converts a potential competitor into a distributor.
- A trust stack that only counts independent acceptance is a **credible badge** — it is why a rival verifier's client can carry the record "anywhere, including away from AUCTUM."

That is the whole point of "protocol, not policy": **the more portable and neutral the protocol, the more businesses plug into it, and the more the record — not the salesperson — does the selling.**

---

## 7. Rules that must not be softened

1. Receipts cover economic events, **never ordinary clicks** — do not turn transparency into surveillance.
2. AUCTUM vouching for its own record **does not move the trust stack.**
3. A saving without a before/after/method shows **"Not measured yet"**, never an invented number.
4. **Rank is never for sale**; paid placement contradicts the neutrality promise — do not ship it.
5. Keep the estate-tax "trust stacking" meaning **out of all product and investor material.**

---

*See also:* [business-engine.md](business-engine.md) · [platform-engine.md](platform-engine.md) · `docs/voice-and-terminology.md` · `packages/evidence/src/{receipt,trustStack,blocks}.ts` · `_inputs/sidecar/index.html`.
