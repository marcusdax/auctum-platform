/**
 * Expanded Track F lesson bodies (500-1,000 words of instructional reading
 * per assessed lesson; curriculum spec v1). Keyed by lesson title. Thresholds
 * are policy tokens; no numbers-with-units, money figures or N-of-M policy
 * enumerations live here. Imported only by curriculum.track-f.ts — never by
 * the browser (the curriculum import ban is unchanged).
 */
export const EXPANDED_F: Record<string, string> = {
  'What the verification record tells you': `
Every lot carries a verification record, and every bag's QR code opens it. This lesson teaches you to read it the way a buyer should: as a chain of evidence, not a brochure.

Read it top to bottom:

- **The five badges** — origin verified, process documented, quality attested, logistics sealed, story published. A badge is green only when its evidence is on file; amber means in review; red means flagged. Tap one to read the evidence behind it. The badge is a summary; the evidence is the thing itself. A green origin badge means the lot ties back to identified plots and harvest records, not that someone wrote a province name on a label.
- **The cup score as measured** — the three-cup average, with who cupped it and the tolerance band it was checked against. "Who cupped it" matters: scores on this platform are recorded by credentialed cuppers whose calibration is tracked, and a verification cupping is checked against a reference score within a band that tightens as the stakes rise. You are looking at a measurement with a named author, not a tasting note.
- **Exceptions** — whether the lot ever sat inside an exception, and how it was disposed. An exception is not automatically a reason to walk away; it is a record that something unusual happened and was adjudicated in the open. Read the disposition: a lot that was re-verified and partitioned tells you more than a lot with no history at all.
- **The receipt** — the floor the farmer was paid at verification and the revenue share paid on top when the lot sold, line by line. This is the line other platforms cannot show you, because most of them do not pay it.

You do not have to trust the page. The Trust tab recomputes the proof in your browser — the hashes, the signatures, the timestamps — and shows you a forged record failing, so you can see what failure would look like before you ever meet one.

Use the record at the two moments it earns its keep: before you commit, to confirm the lot is what the offer says it is; and when something tastes wrong, to see whether the record already knew.

One more habit separates fluent readers from browsers: compare records, not lots in the abstract. Two lots at the same score can carry very different evidence — one with a clean record, one released from a re-verified exception — and the record is where that difference lives. Price the evidence, not just the number.

There is also a quiet skill in reading what is absent. A lot with no exception history is not automatically better than one with a well-documented, well-disposed exception — the second lot proved its process under stress. What should slow you down is absence of evidence behind a badge, a score without a cupper, a receipt that will not open. On this platform those gaps are rare and they are bugs; anywhere else you buy, they are the normal texture of the trade. Once you are fluent here, you will read every supplier's paperwork with the same questions, which is rather the point of this track.
  `,
  'Why nobody rounds a cup score up': `
Cup scores are published unrounded because the decimal is where the truth lives. This is a short lesson about why a tenth of a point is real money, and why you should be suspicious of any score that arrives pre-rounded.

The score sets the farmer's revenue-share tier. At {{policy.shareTier1Min}} and above the farmer's share is {{policy.shareTier1Pct}} %; from {{policy.shareTier2Min}} it is {{policy.shareTier2Pct}} %; from {{policy.shareTier3Min}} it is {{policy.shareTier3Pct}} %; and from {{policy.shareTier4Min}} it is {{policy.shareTier4Pct}} %. Below that, no share. The boundaries are exact, so a tenth of a point at a boundary is the difference between two tiers — two different payments to the farm that grew what you are brewing.

Now consider what rounding does. Round an 85.9 up and the lot crosses into the top tier: the farmer is paid a share the coffee did not earn, and every other farmer's tier is cheapened by the inflation. Round an 86.0 down and the farmer loses money the coffee did earn. Neither is a kindness; both are small falsifications, and small falsifications compound across a buying season into a price signal nobody can trust — including you, when you compare two lots on this marketplace.

Publishing the decimal lets you see exactly which tier you paid into. When you cup the lot yourself and land a tenth below the published score, you are looking at a difference inside normal cupping variance, not a scandal — the verification tolerance bands exist precisely because two honest cuppings of the same coffee can sit slightly apart. When you land far below it, that is what the dispute process and the retained sample are for.

The habit to take away: read scores to the decimal, compare decimals with decimals, and treat an integer-only score anywhere in the trade the way you would treat a receipt with no line items — as a summary someone chose to give you instead of the facts.

For your own buying, the tiers are also a pricing lens: the share percentages are what the platform pays back to the farm on top of the floor, so the tier you buy into is part of what your money does. Some buyers use the decimal the other way — hunting lots just below a boundary, where the cup is nearly identical and the price steps down. That is a legitimate read of the table; the table is published precisely so both sides can read it.

The same discipline runs in the other direction, into your own operation. When you write a tasting note or a buying memo, keep the measured score and your impression as separate lines — the platform's habit of numbers before adjectives is contagious, and it is a good infection. A note that says what was measured, by whom, and against what reference is a note you can act on a season later; a note that says "lovely, floral, great acidity" is a memory you will over-trust. The decimal is not pedantry. It is the difference between data and weather.

The same discipline runs through every number on the record: weights are weighed, dates are logged, and scores are published as measured. You can recompute each of them from the evidence behind the badges — the decimal is simply where that honesty is easiest to see.
  `,
  'What a retained sample is — and why it still exists months later': `
AUCTUM keeps a physical sample of your lot sealed in an evidence cabinet long after you bought the coffee. Buyers are often surprised by this; it is one of the most buyer-protective things the platform does.

The sample is pulled at receiving from the middle of a full bag — middle position, because the top of a container breathes and the bottom sweats — sealed on the floor with tamper-evident tape before it moves, labeled, signed by two people, and logged every time the cabinet opens. It is stored apart from active inventory, under controlled conditions, and it is retained for as long as the lot's status requires — indefinitely, if there is a live dispute.
Auctum keeps a physical sample of your lot sealed in an evidence cabinet long after you bought the coffee. Buyers are often surprised by this; it is one of the most buyer-protective things the platform does.

The sample is pulled at receiving from the middle of a full bag — middle position, because the top of a container breathes and the bottom sweats — sealed on the floor with tamper-evident tape before it moves, labelled, signed by two people, and logged every time the cabinet opens. It is stored apart from active inventory, under controlled conditions, and it is retained for as long as the lot's status requires — indefinitely, if there is a live dispute.

Its purpose is to give any future disagreement a fact to stand on. Coffee is an agricultural product; memory of how a lot tasted is not evidence, and two memories of the same lot can diverge honestly within a week. The retained sample is the reference of truth. If quality is ever questioned — by you or by us — that sample is what both sides cup against, presented blind, so the comparison answers the only question that matters: does the coffee in dispute taste like the coffee that arrived?

That is why the custody rules around it are so rigid, and why they matter to you even though you will never see the cabinet. A broken seal is reported, and a compromised sample is never cupped — a reading from a compromised sample would be quoted as evidence anyway, so the rules forbid producing it. Retention runs long precisely because disputes arrive late: months after delivery, when you finally roast through the lot and something is off, the sample is still there.

For you the practical content is simple: the sample exists, it is yours to invoke, and a platform that keeps it is a platform whose records you can test rather than trust.

If you ever need it, the path is short: raise the question from the lot page, and the custody record — every pull, seal and opening since receiving — comes with the answer. Retention also runs longer whenever a dispute is open, so the sample cannot be destroyed on schedule while a question about it is still being argued. The cabinet is patient so that your dispute does not have to be fast.

There is a buying-side benefit that is easy to miss: the sample disciplines your own memory. When you come back to a lot after a season and your notes say one thing while the record says another, the retained sample is how the disagreement gets settled — by coffee, not by confidence. Platforms and suppliers that keep no physical reference ask you to argue from recollection; recollection loses to paperwork every time. Here, the paperwork and the coffee agree, because the same custody chain produced both.

So when you read a verification record and see that the custody chain is intact, read it as an open invitation: this lot can still be questioned, months from now, against its own coffee. Very little you buy anywhere else comes with that invitation.
  `,
  'Sample-kit protocol': `
Evaluation samples you receive follow the same custody discipline as evidence samples: sealed, labeled with the lot reference, and tracked from origin to your door. The kit is small; the discipline around it is what makes your judgment of it worth anything.
Evaluation samples you receive follow the same custody discipline as evidence samples: sealed, labelled with the lot reference, and tracked from origin to your door. The kit is small; the discipline around it is what makes your judgement of it worth anything.

When the kit arrives, stop before you open anything. Check the seal: tamper-evident, unbroken, seated the way a fresh seal sits. Check the label against the lot's verification record — the lot reference on the bag must be the lot reference on the record, character for character. Then open, and cup promptly: a sample is a perishable measurement of a perishable product, and the verification record describes the coffee as received, so the longer the sample sits, the further your cup drifts from the record you are checking against.

Cup it properly. If you have a cupping protocol in-house, use it; if not, keep the variables you can control constant — same water, same grind, same vessels across the samples you are comparing — because a comparison run under shifting conditions compares your kitchen, not the coffees. Score to the decimal and write it down the same day. When your score lands near the published one, you have confirmed the record; when it lands far away, you have found something the platform wants to know about.

If the seal is broken or the label does not match, do not cup it — report it from the lot page. This is not bureaucracy. A sample that cannot be traced is not evidence, and a verdict reached on an untraceable sample contaminates every decision downstream of it. The platform would rather send another kit than let you judge a lot on the wrong coffee, and the report itself feeds the custody log that protects the next buyer.

The kit, in short, is the platform handing you the instrument instead of the conclusion. Use it like an instrument.

If you roast the sample yourself, keep the roast light and consistent across the samples you compare, give the roasted coffee its rest, and note the roast date next to the score — a fresh-roast cup and a rested cup of the same sample can read differently, and the note is what lets you interpret the difference later. Cup the kit blind against your own reference coffee if you can; the habit scales to every sample you will ever be sent.

Treat the kit's paperwork as part of the sample. The label is not packaging; it is the claim that this coffee is that lot, and the verification record is where the claim is checked. Buyers who build this habit early find that it reorganises how they receive everything else in the trade — a green-coffee sample without a traceable reference is just anonymous coffee with good manners. Cup it, enjoy it, but never let it sign a contract.

And when the cupping is done, keep the notes with the lot record on your side too. The platform's write-it-down habit works for buyers as well as operators: a dated score, a roast note and a seal photo are worth more at renewal time than any memory of a good cup.
  `,
  'EUDR documentation and what AUCTUM supplies': `
For EU-bound coffee, the EU Deforestation Regulation (EUDR) requires the geolocation of every plot the coffee came from and evidence that the land was not deforested after the regulation's cut-off date. AUCTUM supplies a documentation bundle with each lot: the plot polygons as GeoJSON, the harvest records that tie the lot to those plots, and the chain-of-custody log from farm gate to export.

Understand the division of labor, because getting it wrong is expensive. What AUCTUM supplies is the evidence; the due-diligence statement is filed by the operator placing the coffee on the EU market — which is you, or your importer of record. The obligation is lawful and non-optional: the statement declares, on the strength of the evidence, that the coffee is deforestation-free and legally produced. Filing it without reading the bundle is not compliance; it is a guess with your company name on it.

Read the bundle before you file. The polygons should cover the plots the harvest records name; the harvest records should cover the weight the lot documents claim; the custody log should show no unexplained gap between the farm gate and the port. Origin context helps you judge plausibility. Vietnam is classified low-risk under the regulation's benchmarking, which simplifies the inspection regime but does not remove the documentation duty — the geo-mapping of each plot is what AUCTUM's collector network exists to capture. Brazil starts from a structural advantage: almost every coffee farm is already georeferenced under the national rural environmental registry, and the bundle bridges that registration to the regulation's format. Colombia's smallholder structure means more, smaller polygons per lot — normal, not suspicious.

Ask for anything missing before the coffee ships, not after. A gap found at origin is a document request; the same gap found at a European port is a blocked consignment and a compliance file with your name in it. The bundle is also reusable intelligence: complete, well-formed lot documentation shortens every future customs interaction for that supply chain, which is the lawful way to buy speed at the border — with paperwork that survives audit, not with ingenuity that does not.

Keep the bundle with your import records, versioned with the lot. If an authority ever asks, the answer should be a folder, not a search. And when a supplier's documentation arrives complete and well-formed, say so — the market for compliant coffee is built by buyers who reward the paperwork as well as the cup. Compliance done properly is not a tax on trade; it is the license for it.
  'EUDR documentation and what Auctum supplies': `
For EU-bound coffee, the EU Deforestation Regulation (EUDR) requires the geolocation of every plot the coffee came from and evidence that the land was not deforested after the regulation's cut-off date. Auctum supplies a documentation bundle with each lot: the plot polygons as GeoJSON, the harvest records that tie the lot to those plots, and the chain-of-custody log from farm gate to export.

Understand the division of labour, because getting it wrong is expensive. What Auctum supplies is the evidence; the due-diligence statement is filed by the operator placing the coffee on the EU market — which is you, or your importer of record. The obligation is lawful and non-optional: the statement declares, on the strength of the evidence, that the coffee is deforestation-free and legally produced. Filing it without reading the bundle is not compliance; it is a guess with your company name on it.

Read the bundle before you file. The polygons should cover the plots the harvest records name; the harvest records should cover the weight the lot documents claim; the custody log should show no unexplained gap between the farm gate and the port. Origin context helps you judge plausibility. Vietnam is classified low-risk under the regulation's benchmarking, which simplifies the inspection regime but does not remove the documentation duty — the geo-mapping of each plot is what Auctum's collector network exists to capture. Brazil starts from a structural advantage: almost every coffee farm is already georeferenced under the national rural environmental registry, and the bundle bridges that registration to the regulation's format. Colombia's smallholder structure means more, smaller polygons per lot — normal, not suspicious.

Ask for anything missing before the coffee ships, not after. A gap found at origin is a document request; the same gap found at a European port is a blocked consignment and a compliance file with your name in it. The bundle is also reusable intelligence: complete, well-formed lot documentation shortens every future customs interaction for that supply chain, which is the lawful way to buy speed at the border — with paperwork that survives audit, not with ingenuity that does not.

Keep the bundle with your import records, versioned with the lot. If an authority ever asks, the answer should be a folder, not a search. And when a supplier's documentation arrives complete and well-formed, say so — the market for compliant coffee is built by buyers who reward the paperwork as well as the cup. Compliance done properly is not a tax on trade; it is the licence for it.

A final practical note on timing. The regulation's duties attach when the coffee is placed on the market, but the evidence is born at the farm, and evidence requested late arrives late. Build the bundle review into your buying routine — polygons, harvest records, custody log, all present, all consistent — before the contract is signed, and the filing afterwards is clerical. Skip it, and the filing is a scramble with a deadline. Buyers who make documentation part of quality, rather than paperwork after quality, are the ones the regulation barely inconveniences. That is the posture this platform is built to support: compliant by default, fast because compliant.
  `,
};
