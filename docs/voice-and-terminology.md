# AUCTUM voice and terminology

The single reference for every word a person reads on auctum.coffee: marketing pages, the app, errors, empty states, emails the platform sends, the user guides and the admin console. `scripts/voice.test.ts` enforces the mechanical rules below; the rest is editorial judgment.

## 1. The voice in one paragraph

AUCTUM writes like a good ledger and a good atelier at once: exact about what happened and what it costs, unhurried about craft. It states a fact once, plainly, with the number. It never raises its voice. It does not promise a result it does not control (a cup score, a sale price, a date), and it never invents proof. Warmth shows as care and specificity, not as enthusiasm.

## 2. Rules that apply everywhere

| Rule | Do | Do not |
|---|---|---|
| Brand | AUCTUM, always uppercase, in prose and UI, in every language. The brand is a proper name: never translated, transliterated or used as an adjective (write "coffee on AUCTUM", not "an AUCTUM coffee") | Auctum, Auctum's, a localized form (code identifiers such as `NewOnAuctum` are exempt) |
| Brand mark | AUCTUM.COFFEE, the full mark, in logo lockups, headers, the footer, page and document titles, email and template text and certificate display. Constants live in `src/lib/brand.ts` | AUCTUM alone in a lockup or title; lowercase "auctum" in prose. The domain `auctum.coffee` in a URL is correct |
| Punctuation | Full stops, no exclamation marks | "!" anywhere in prose |
| Hype | State the specific thing | seamless, revolutionary, game-changing, cutting-edge, world-class, unleash, supercharge, amazing, unlock |
| Spelling | American: organization, license, enrollment, recognize, canceled, color | organisation, licence, enrolment, recognise, cancelled |
| Casing | Headings and prose in sentence case. Small mono labels (buttons, captions, tabs, badges) are ALL CAPS by design | Title Case Headings; mixed casing inside one mono label |
| Tense and voice | Present tense, active voice, "you" for the reader. "The farmer accepts into a slot." | "will be", "is to be", passive stacks, "the user" |
| Auth | "Sign in" and "Sign up" ("sign-in" as a noun: "no sign-in needed") | Log in, Login, Create account, Register |
| Numbers | Digits for every fee, share and weight; "$900", "1.5%", "$3.00/lb", "600 kg" | Spelled-out amounts; "approx." without a basis |
| Fallbacks | Say what is true and what happens next: "Funding is coming soon." | Developer language: migration, table, SQL file names, "this release", "needs legal sign-off" |
| Errors | What happened, then what to do. No blame, no jokes | "Oops", "Sorry", "Something went wrong" with no next step |
| Empty states | Say what will appear here and who makes it appear: "No lot requests yet. Commission your first above." | A bare "Nothing here" |
| Buttons | A verb the user can predict the result of: "Commission a Foundry lot", "Begin a commission" | "Submit", "Click here", "Learn more" |

## 3. Persona voice

| Persona | What they want to read | Register |
|---|---|---|
| Farmer | That they pay nothing, are paid at least the $3/lb floor, and that every lot builds a record that belongs to them | Plain, respectful, concrete; never patronizing, never jargon-first |
| Roaster | Control, traceability, the cost to the dollar, no surprises | Operational and exact |
| Shop | What it does on a Tuesday morning | Practical |
| Cupper | That the score is theirs, independent, and the fee is disclosed | Professional, formal |
| Patron | Provenance and discretion; that AUCTUM charges them no rate and no membership fee; that the record is theirs to read | Private commission house: restrained, precise, never boastful; no invented counts, records or testimonials |
| Recipe author | That the royalty is kept in full | Matter-of-fact |
| Buyer, Flavor Foundry | Provenance, precision, discretion, the rigor of the process, and the cost laid out in the open | Haute-couture commission: restrained, confident, craft-forward; the voice of a private reserve, not a shop window |

### 3.1 Flavor Foundry tone, in detail

Flavor Foundry is a commissioning house for single lots. The page should read like an invitation to a private reserve.

1. **Lead with the work.** Process, farm, protocol, cupping. Never lead with a discount.
2. **Aspiration, not claim.** A buyer may intend to set a record for cup score or sale price. AUCTUM never states that a lot will. Write "for the buyer who intends to set a record", never "record-setting lots". No record price, score, ranking, testimonial or statistic appears unless it is real and sourced.
3. **Price is part of the craft.** State every fee, who pays it and who keeps it. Transparency is the luxury.
4. **No scarcity theater.** No "limited spots", countdown pressure, "exclusive access" or "invitation only" unless a rule in the product enforces it.
5. **Short sentences, specific nouns.** "A De Novo lot is judged by a three-seat panel." Not "Experience unparalleled quality assurance."
6. **Everyone in the commission is named and valued:** the buyer commissions, the farm ferments, the independent cupper judges, the recipe author is credited, the roaster brings the lot to the cup.

## 4. Glossary: one term per concept

Use the first column. The third column lists wording that is retired.

| Term | Means | Retired or confusing wording |
|---|---|---|
| **Flavor Foundry** | The product: design the cup, then commission the lot. | "the Foundry" alone in headings (fine in captions once the product is named) |
| **Foundry lot** | A lot made through Flavor Foundry. | "custom lot" for a commissioned lot |
| **Lot request** | The record of one commission, from request to feedback. | "custom lot request", "RFQ" for this |
| **Commission** (verb and noun in CTAs) | To place a lot request. "Commission a Foundry lot." | "Order a lot", "Request a custom lot" |
| **Protocol** and **protocol version** | The nine fermentation dials saved with a history. | "recipe" for a fermentation protocol |
| **Recipe** | A roast or composition authored in AUCTUM. | |
| **Fermentation Lab** | The farmer's tool for running a process step by step. | |
| **Lab slot** and **tank** | A week of capacity on a tank, with a kg capacity; open, held or booked. | "window" without a date |
| **Verified relationship** | A farmer and a roaster who proved a prior lot together; both profiles carry the badge. The Market tab is RELATIONSHIPS. The tab key stays `partners` so old links work. | "Verified partner(s)", "partnership" |
| **Credential ladder** and **level** | Listed, Qualified, Proven, Partner: earned from the record, never bought. | "tier" (tier is for plans and cuppers) |
| **Patron** | A buyer approved by an administrator to commission Foundry lots; a persona, not a plan. "Patron access" is by application. | "VIP", "elite member", "premium tier" |
| **Commission** | A Patron's brief to a roaster or the board; the roaster of record takes it and it becomes a lot request. | "order", "request" for the Patron's side |
| **Provenance dossier** | What a Patron reads of one commission: farm, roaster, protocol (hash, never the dials), lab slot, cupping, roast recipe, release. | "report", "certificate" |
| **Opportunity board** | A roaster posts an open lot; farmers apply; the pick becomes a lot request. | "job board", "marketplace of lots" |
| **Custom lot sale** | A farm-opened sale of a finished custom lot, in shares, against a countdown (Market: CUSTOM LOT SALES). | "group sell", "custom lot sell" |
| **Buyer** | Whoever pays: the roaster who commissions a lot, or the roaster or shop that commits kilograms to a custom lot sale. There is no separate buyer account type. | |
| **Farmer** and **farm** | Farmer is the account and the person; farm is the operation. "Farmers pay nothing." "The farm receives the full lot price." | "grower", "producer" in UI (fine in a door's kicker) |
| **Independent cupper** | A cupper holding Cupper Tier 2 who has no stake in the lot. "Cupper Tier 2" is the credential name. | "QC person", "judge" |
| **Cupper fee** | $75 for a House or Semi lot, $300 for a De Novo panel; AUCTUM keeps 20%. | "cupping fee" |
| **Cupping gate** | Independent scoring at the lot's pass score; a lot that fails does not ship. | |
| **Farmer OSP** | The roaster-set price per kg, paid to the farm in full; at least $3.00/lb ($6.62/kg). Never a fee. | "lot price" when the farm's price is meant |
| **Ledger & Escrow Fee** | 1.5% of the Farmer OSP, paid by the roaster on top (replaced the 5% lot fee on 2026-10-28). | "lot fee", "platform fee" without a rate |
| **Design & Protocol Fee** | $900 per lot; 50% is credited to a later lot, never the lot it was paid on. | "design fee credited to the lot", "kept if no lot in 90 days" |
| **Value Share** | Post-sale estimate: AUCTUM 15% of gross profit, the rest 60/40 farm/roaster. Shown, never charged. | |
| **Price floor** | $3.00/lb minimum on every lot (the True Price Floor). | "minimum price" |
| **Recipe royalty** | Set by the author; the buyer pays it plus 15% on top; the author keeps 100%. | "tip", "commission" for the royalty |
| **Milestone release** | When funding is live: 30% / 20% / 40% / 10% of the lot price to the farm at acceptance, fermentation, delivery and feedback. | "escrow" in customer copy (say "held") |
| **Cup-score bonus** | Paid to the farm on the lot price: 86+ earns 5%, 80+ earns 3%, 75+ earns 1%. | |
| **Funding** | Holding and releasing the lot price through AUCTUM. Built, in Stripe test mode, switched off. Always "Funding is coming soon." | "this release", "later release", "not in this release" |
| **Ledger** | The append-only record; every stage is an entry. | "blockchain", "database" |
| **Minimum** | The least a tier can run: House 300 kg, Semi 600 kg, De Novo 600 kg (compact tables may write MOQ). | |
| **De Novo** | A process authored from zero. "De Novo" in prose, "DE NOVO" in mono labels. | "Denovo", "de-novo" |
| **Table Kit** | The Cupper and Cupper Pro studio at `/app/studio`: profile cover, score card (credential card on Pro) and table invite. | "Cupper Marketing Studio" |
| **Patron Atelier** | The Patron studio at `/app/studio`: profile cover, private provenance card and name card. Real photographs only. "ATELIER" in the app bar. | "Patron Studio", "Patron Marketing" |
| **Provenance check** | The consumer scan page's breakdown of one bag: where every dollar went and the evidence behind each badge. "AUCTUM PROVENANCE CHECK" in mono labels. | "autopsy" |
| **Brand line** | `BRAND_LINE` in `src/lib/brand.ts`: "AUCTUM.COFFEE · VERIFIED, FROM ORIGIN", under a member's own brand on posters, signs, badges and the app footer. | "Powered by auctum.coffee" |
| **Member identity** | What a member reads for their own persona: FARMER, ROASTER, SHOP, PATRON, CUPPER PRO, PARTNER or MEMBER (`src/lib/identity.ts`). | "CONSUMER" shown to a member |
| **Door** | A persona's entry to the platform (Farmers, Roasters, Shops, Drinkers). | |
| **Plan** | A paid subscription (Roaster Pro, Shop Business…). | "tier" for plans |
| **Tier** | A cupper credential (Tier 1, Tier 2) or a lot tier (House, Semi, De Novo). | "plan" for these |

### 4.1 "Partner" is overloaded; keep the four uses apart

1. **Ladder level** "Partner": the top credential level. Kept.
2. **Partner program**: referral credit on an AUCTUM bill. Use "referral" in sentences ("refer a business").
3. **Settlement tier A/B/C** in revenue share: say "settlement tier".
4. **Copartner**: the AI assistant. Always one word.

"Verified partner" meant a fifth thing and is retired in favor of "Verified relationship".

## 5. Fact table (do not change without an owner decision)

| Fact | Value | Where it lives in code |
|---|---|---|
| Ledger & Escrow Fee | 1.5% of the Farmer OSP, roaster-paid; farmers pay nothing | `ESCROW_FEE_PCT`, `FUNDING_RULES.feeBps` |
| Design & Protocol Fee | $900 per lot; 50% credited to a later lot | `DESIGN_FEE_USD`, `DESIGN_FEE_CREDITABLE_PCT`, `FUNDING_RULES.designFeeCents` |
| Worked example | 300 kg House at $8/kg: $3,411; 600 kg Semi: $5,847 | `lotRequestQuote` |
| Cupper fee | $75 House/Semi, $300 De Novo; AUCTUM keeps 20% | `CUPPER_FEE_USD`, `PLATFORM_SHARE_PCT` |
| Royalty surcharge | 15%, buyer-paid; author keeps 100% | `ROYALTY_SURCHARGE_BPS` |
| Floor | $3/lb | `floorPerKgCents` |
| Milestones | 30 / 20 / 40 / 10 + cup bonus (86+ 5%, 80+ 3%, 75+ 1%) | `FUNDING_RULES.milestones`, `bonusLadder` |
| QC | Independent Cupper Tier 2; De Novo needs a panel | `lotRequests.ts` |
| Funding | Not live: built, Stripe test mode, off | `app_LOT_FUNDING_ENABLED` |

Numbers in customer copy are read from those exports wherever a component can import them, so the copy cannot drift from the product.

## 6. Where fallbacks say "not switched on yet"

A feature that exists but is not enabled for a workspace says "… is not switched on yet" (the phrase some components also detect in code). A feature that is planned says "coming soon". Never expose a file name, table name, migration or internal sign-off process.

## 7. Brand and language decisions

- The brand rule holds in Vietnamese, Spanish and every other locale: "Hỏi AUCTUM", "Pregunta a AUCTUM". The brand never takes a locale form. `scripts/voice.test.ts` fails on "Auctum" anywhere in source, docs and function code, on a locale file that spells the brand any other way, and on a lockup, title, manifest, footer, email or certificate that drops the full mark.
- Learn lesson bodies, quiz items, i18n strings and catalog content were corrected with a content migration (`20261219000000_brand_content.sql`), which also moved English lesson text to American spelling (flavor, judgment, labeled, mold, color). It is idempotent and leaves the hash-chained `transparency_log` untouched.
- The certificate `issuer` field keeps its historical spelling ("Auctum Learn") because it is part of the hashed certificate payload. Only the displayed label (title, kicker) uses AUCTUM.COFFEE. The test pins both.
- American spelling applies to English text only. Other languages keep their own orthography; only the brand is held constant.

## 8. Automated checks added 2026-10-29

`scripts/voice.test.ts` also fails on "Powered by auctum", on a line that says "coming soon" and "not switched on" at once, on "autopsy", on a quoted "platform fee", on a "5% lot/coordinator/platform fee", and on Marketing Studio copy that claims "all personas".

## 9. Known follow-ups

- Non-English strings other than the brand were not rewritten; only the English source was audited.
