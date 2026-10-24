/**
 * Expanded Track D lesson bodies (500-1,000 words of instructional reading
 * per assessed lesson; curriculum spec v1). Keyed by lesson title. Thresholds
 * are policy tokens; no numbers-with-units, money figures or N-of-M policy
 * enumerations live here. Imported only by curriculum.track-d.ts — never by
 * the browser (the curriculum import ban is unchanged).
 */
export const EXPANDED_D: Record<string, string> = {
  'Floor payment and revenue share are separate': `
Two different payments reach you, and they answer two different questions. Mixing them up is the oldest confusion in coffee trading, so this lesson separates them before anything else.

The floor payment answers: what is my coffee worth today, before anyone knows its final quality? When your lot is delivered, weighed and verified at receiving, the floor is paid at \${{policy.floorPerLb}} per lb of verified weight. It is not an advance against a guess and it is not a loan. It is a guaranteed base price for sound, honestly delivered coffee, paid fast — within {{policy.floorRemitBusinessDays}} business days of verification — so that your household does not wait months to see money from coffee that has already left your farm.

The revenue share answers a different question: what did my coffee finally earn? Later, your lot is cupped and scored, the score places it in a tier, and when the lot sells, a percentage of the sale comes back to you according to that tier. The share tiers are public policy: from {{policy.shareTier4Min}} the share is {{policy.shareTier4Pct}} %, from {{policy.shareTier3Min}} it is {{policy.shareTier3Pct}} %, from {{policy.shareTier2Min}} it is {{policy.shareTier2Pct}} %, and from {{policy.shareTier1Min}} it is {{policy.shareTier1Pct}} %. The floor is never subtracted from the share; the share comes on top of money you already received.

Keep the two timelines separate in your head. Floor: delivery, verification, payment — days. Share: cupping, tier, sale, settlement — longer, because it depends on the sale. Both lines appear on your True Price Receipt, so you never have to take anyone's word for either.

Why structure payments this way at all? Because the old way forces you to choose between selling early and blind, or waiting months for a quality price while school fees do not wait. The floor removes the desperation from your decision. The share keeps the upside of quality with the person who produced it. If you remember nothing else from this lesson, remember the order: deliver, verify, floor — then later, sale, share. Every other lesson in this track hangs on that order.

One practical consequence: because the floor is guaranteed at verification, the condition of the lot at delivery matters immediately — weight, moisture, soundness. That is why the drying and moisture lessons in this track are not theory. A lot that arrives well dried and clean is verified without findings and paid without delay. A lot with problems is still handled — but through findings and, if needed, the exception process you will meet in lesson D6. Bring sound coffee, and the machine in this lesson simply runs.

Think about the harvest year the way the platform does. You carry the cost of seedlings, fertiliser, pruning and picking for months before anyone pays you anything. The floor payment is where that carrying ends: the day your lot is verified, money moves to you, and the market's swings from that day onward are shared instead of yours alone. The revenue share is where your patience is rewarded: if the lot cups well and sells well, more arrives later. Two promises, two dates, two lines on the receipt — keep them separate in your head and no one can blur them together.
  `,
  'Every line on the receipt, explained': `
The True Price Receipt is the document this platform is named for. It is not an invoice summary; it is every figure that touched your lot, in the order it happened, with nothing netted away. This lesson walks the receipt line by line so that you can check it yourself — because a receipt you cannot check is just a promise.

The receipt opens with the lot: its reference, the delivery date, and the verified weight. Weight is measured at receiving on a calibrated scale, and the verified weight is what every later calculation uses. If the scale reading ever surprises you, say so at the door, while the coffee is still on it — re-weighing a week later is re-weighing a story.

Next comes the floor section: the verified weight multiplied by the floor rate of \${{policy.floorPerLb}} per lb, the date the floor was paid, and how. That product is money owed to you within {{policy.floorRemitBusinessDays}} business days of verification; the receipt shows the payment itself once made.

Then the quality section: the cup score your lot earned, exactly as measured — never rounded — and the tier that score falls into. The tiers and their shares are printed on the receipt because they are public policy: {{policy.shareTier1Pct}} % from {{policy.shareTier1Min}}, {{policy.shareTier2Pct}} % from {{policy.shareTier2Min}}, {{policy.shareTier3Pct}} % from {{policy.shareTier3Min}}, {{policy.shareTier4Pct}} % from {{policy.shareTier4Min}}. The score, the tier, and the percentage sit side by side so the arithmetic is checkable by anyone with a pencil.

Then the sale section: what the lot sold for, the percentage applied, and the share in money. Last, the total: floor plus share, and nothing else — no handling deduction, no administration fee, no storage charge appearing for the first time at settlement. When any party in the chain is paid out of your lot's money, that payment is a line on the receipt too.

Keep your receipts. They are your record of weight, of score, of price and of payment, and they are what you would bring if you ever dispute any of those numbers — lesson D7 teaches that process. A trader's word fades; a filed receipt does not.

If a line is missing or a figure looks wrong, raise it in writing and keep a copy. The receipt is designed so that every number on it can be traced: weight to the scale log, score to the scorecard, sale to the contract, payment to the transfer. Tracing is your right, not a favour, and the platform's own audits run the same traces you can. Read the receipt the way an auditor would, and you will never be confused about where your coffee's money went.

Here is a habit worth building: once a season, sit down with your oldest receipt and your newest one side by side. Same lines, same order, same arithmetic — only the numbers should move, and they should move for reasons you can name: riper picking, steadier drying, a better score. If a line ever changes shape without a reason, that is a question to ask, and asking it early costs nothing. The receipt is not a favour handed to you; it is the platform's working, shown so that you can check it.
  `,
  'Ten attributes, three bowls, and why one decimal matters': `
Your lot's score comes from a cupping — a standardised tasting — and this lesson explains just enough of that craft for you to read your own score with understanding. You do not need to become a cupper; you need to know what the number on your receipt is made of.

A scorecard has ten attributes: fragrance and aroma, flavour, aftertaste, acidity, body, balance, sweetness, uniformity, clean cup, and overall. Some judge quality directly; uniformity, clean cup and sweetness judge consistency across the bowls of the set, so one defective bowl pulls the attribute down for the whole lot. The attributes sum to a cup score, and the lot score is the average of three bowls — not one, because a single bowl can hide a defective bean or exaggerate a lucky pour, and not more, because the set is sized so one odd bowl is noticed without convicting the lot.

Scores are kept to the decimal, and the decimal is where your money lives. The tier boundaries are exact policy values: {{policy.shareTier1Min}}, {{policy.shareTier2Min}}, {{policy.shareTier3Min}} and {{policy.shareTier4Min}}. A tenth of a point at a boundary is the difference between two tiers — between {{policy.shareTier2Pct}} % and {{policy.shareTier1Pct}} % of the sale, for example. That is why nobody on this platform rounds your score up or down, and why you should be suspicious of anyone anywhere who reports your coffee's quality as a round number.

The cupping itself follows a fixed protocol — the same roast, the same grind, the same water, the same timetable — because two competent cuppers tasting the same coffee under the same conditions should land close together, and your score must mean the same thing in Buôn Ma Thuột as in Hamburg. The cuppers are credentialed, and their consistency is measured over time, so a drifting cupper is caught by the system before your lot is.

What is in your control? More than the folklore says. Clean cherry selection, controlled fermentation, patient drying to the target band, clean storage — each shows up on the scorecard as flavour, clean cup and uniformity. The lessons on drying and process discipline in this track are, quite literally, lessons in raising this number.

When your score arrives, read it with the tier table beside it, and read the decimal. Then compare it with your own sense of the lot — you know your coffee. If the gap ever feels wrong, the dispute path in lesson D7 exists, and it includes an independent re-grade. The score is a measurement, and measurements can be challenged with better measurements.

You do not need to memorise the scorecard to use it. Read it as a description of your own work: aroma and flavour carry what happened on the drying bed; uniformity and clean cup carry how the picking and sorting went; sweetness carries ripeness. When a score disappoints you, the attribute lines tell you where the loss entered — that is why you may always ask for the attribute sheet and not only the total. A single number can judge you; the ten lines can teach you, and teaching is what they are for.
  `,
  'Score bands to share percentages, with worked arithmetic': `
This lesson does the arithmetic of the tier table slowly, with worked numbers, so that when your lot sells you can check the settlement yourself. No formulas to memorise — just the habit of checking.

The table, from public policy: a lot scoring {{policy.shareTier1Min}} or above shares at {{policy.shareTier1Pct}} % of the sale; from {{policy.shareTier2Min}} the share is {{policy.shareTier2Pct}} %; from {{policy.shareTier3Min}} it is {{policy.shareTier3Pct}} %; from {{policy.shareTier4Min}} it is {{policy.shareTier4Pct}} %. Below the lowest boundary there is no share — the floor you already received is the payment. The boundaries are exact, so the score's decimal decides the tier: a lot just below a boundary and a lot just above it are nearly the same coffee with different settlements. That is not unfairness; it is what any tiered system does at its edges, and it is why scoring is kept to the decimal and never rounded.

Work through an example the way the receipt does. Take your verified weight from the receipt's first section and the price the lot later fetched. First the floor was already paid at delivery: the verified weight times \${{policy.floorPerLb}} per lb. That money is yours regardless of what follows. Then the lot is cupped, lands in a tier, and when it sells, the tier's percentage of the sale total is calculated — that share comes to you on top. Floor plus share is your total, and each part has its own line on the receipt so you never have to untangle them.

Notice what the arithmetic implies for your decisions. Moving a lot from below a boundary to above it is worth the difference between one band and the next on the same sale — real money, earned on the drying bed and in the fermentation tank, not at the negotiating table. The share percentage is fixed by policy; nobody negotiates it down. What you negotiate with is your score.

Two safeguards keep the arithmetic honest. First, the score input is produced under the protocol you met in D3, by cuppers whose consistency is measured. Second, the settlement calculation is generated from policy values, not typed by a clerk — the same numbers you read on the public table are the numbers the system multiplies.

Practise once with your own figures: last season's weight, last season's score, the tier it landed in, the share you received. If any line does not reproduce, ask — in writing. A settlement you can reproduce is a settlement you can trust, and teaching you to reproduce it is the entire point of this lesson.

You can also run the check backwards, and it is worth learning how. Take the share amount printed on your receipt and divide it by your band's percentage — a calculator on any phone does this in seconds. What comes out should be the sale figure after the listed deductions, the same number printed a few lines above. If the two figures do not meet, something is wrong, and it is your right to ask which line moved. Arithmetic that you can redo yourself is arithmetic nobody can use against you.
  `,
  'The target band and what both over- and under-drying cost': `
Of everything you control, drying controls the most money. The platform verifies moisture at receiving, and the target band is {{policy.moistureMinPct}}–{{policy.moistureMaxPct}} %. This lesson explains what the band protects, and what each side of it costs.

Water is the enemy and the tool. Fresh cherry carries most of its weight as water, and drying removes it slowly enough to keep the seed alive and stable. Inside the band, the bean is stable: mould cannot grow, and the internal chemistry that carries flavour is preserved. Below the band — over-dried — the bean turns brittle, the cup thins and flattens, and you have literally dried away weight you would have been paid for. Above the band — under-dried — the lot keeps paying water's price: mould risk in storage and transit, musty flavour in the cup, and findings at verification.

Under-drying is the more dangerous failure. A lot that arrives too wet does not just score lower; it can fail verification entirely, because no buyer's warehouse will hold a moulding lot, and a musty note in the cup is one of the defects that escalates automatically on this platform. The fix costs more than the drying would have: re-drying at the station under supervision, delay, and a finding on the lot's record.

Over-drying is quieter but real. The scale pays verified weight, and every point of moisture below the band is weight you grew, picked and carried that the scale no longer sees. The cup suffers too — scorched, flat, lifeless — which reaches you again through the tier and the share.

Measure as you dry. A hand feel is not a measurement; use the meter, and dry toward the middle of the band, not the edge — the edge leaves no room for a humid night in storage. Raised beds or clean tarpaulins, turned regularly, thin layers, covered against rain and night dew: the method is unglamorous and it is exactly what the target band rewards.

Vietnam's harvest rains make this lesson personal in the Central Highlands — the weeks your coffee dries are the weeks the weather is most likely to interrupt it. Plan for the interruption: cover early, turn often, and do not let a deadline talk you into delivering wet coffee. The band is not a hurdle set by the platform; it is the same band the science of stable coffee points to. Hit it, and verification is a formality. Miss it, and everything downstream — score, tier, share — starts uphill.

One more habit separates careful farms from lucky ones: measure before you deliver, not after. Borrow or share a meter with neighbours if buying one is too much for a single farm, and test the lot on the morning you plan to take it in. If the reading sits above the band, the lot needs more time, not more hope. If it sits below, you have already paid for dryness in weight. The reading at receiving should never surprise you — it should confirm what you already knew when you loaded the coffee. The band is printed in the contract and on the receipt, so nobody at the receiving table can invent a stricter number on a bad day.
  `,
  'Disclosed deviation is not penalised; undisclosed is an exception': `
Coffee is agriculture, and agriculture deviates. Rain interrupts drying; a fermentation runs long; a bag is torn and re-sewn. The platform does not punish deviation — it punishes concealment. This lesson teaches the difference, because the difference decides whether a problem is paperwork or an exception.

A disclosed deviation is one you report when it happens or when you deliver. The lot record carries your note: what happened, when, what you did about it. Verification then checks the lot with your note in hand, and the finding process handles most disclosed deviations quietly — a remark on the record, perhaps a re-check, and the lot moves on. Your honesty is part of the lot's file, and a file that shows a farmer who reports problems is a file buyers and cuppers trust.

An undisclosed deviation is the same event without the note — and it is discovered, because verification exists to discover it: moisture outside the band, a musty or phenolic note in the cup, a weight that does not reconcile, a seal that tells a different story than the paperwork. Discovery converts a quality issue into a trust issue, and trust issues go to the exception process: the lot is held, evidence is gathered, and the disposition can reach partition or rejection. The coffee may be identical in both cases; the outcome is not, because a platform that moves money on measurements cannot tolerate hidden ones.

Understand the asymmetry and you understand the system. Disclosing costs you a note and sometimes a re-check. Concealing risks the lot, the payment timeline, and your standing — and standing is an asset: a history of clean, well-disclosed lots is what makes your next delivery fast.

Some deviations are serious even when disclosed — a lot that arrives musty is musty, note or no note, and red-flag defects escalate regardless. Disclosure does not launder bad coffee. What it does is keep a quality problem a quality problem instead of letting it become an integrity finding.

The habit to build: write it down when it happens, on paper if the app is not at hand, and hand it over at delivery. Date, lot, what happened, what you did. Farmers who keep this small notebook find that the platform's paperwork starts working for them instead of against them — every record they kept is evidence that their word is good, and a good word, on this platform, has a price.

What does a declaration sound like? Short and plain: the rain came and drying took longer than planned; we changed how long the fermentation ran this season; a new worker sorted differently and we caught it late. Say it at the receiving table, let it be written down, and you are done. That written line then travels with the lot — to the cupping table, to the sale, to any dispute that ever touches it — as proof that nothing was hidden. A lot with an honest note is a lot that can still be trusted; a lot with a discovered secret cannot. If you are ever unsure whether something counts as a deviation, declare it anyway — a note that was never needed costs nothing at all.
  `,
  'Scorecards, disputes, independent re-grade, exit, non-retaliation': `
Your lot is scored by people, and people can be wrong. This lesson is about your remedies — what you can challenge, how, and what the platform guarantees while you do.

Start with transparency: the scorecard behind your lot's score is visible to you — the ten attributes, the three bowls, the average — not just the final number. Read it the way lesson D3 taught you. Many disagreements die at this step: a uniformity hit you can trace to one wet bag, a clean-cup deduction you recognise from a fermentation that ran long. The scorecard is an explanation, not just a verdict.

If you still believe the measurement is wrong, you can dispute it. The notice window is {{policy.claimNoticeBusinessDays}} business days from the receipt of the figure you challenge; the platform responds within {{policy.claimResponseDays}} days; and where the dispute turns on the coffee itself, an independent re-grade is ordered — cupped blind against the retained sample your lot left behind at receiving, by cuppers who did not score the original. If you bring counter-evidence, it must arrive within {{policy.counterEvidenceHours}} hours to count in the disposition. These windows are policy, and they bind the platform as much as they bind you.

Two guarantees make this usable rather than theoretical. First, non-retaliation: disputing a score cannot be held against you — not in the lot's handling, not in your standing, not in your next delivery. A system that punishes questions gets silence, and silence hides error, so retaliation is treated as a violation itself. Second, exit: you may leave the platform between settlements, taking your records with you. A remedy you cannot afford to use is not a remedy, so the right to walk away is part of the remedy.

Use the process calmly and in writing. State the figure you challenge, the receipt line it sits on, and what you believe it should be and why. "I disagree" starts a conversation; "the uniformity attribute was hit, but all bags were verified in band at delivery, and here is my drying log" starts an investigation. The records you keep — drying notes, delivery notes, receipts — are what turn a dispute from your word against theirs into evidence against evidence.

The deeper point of this lesson is that the dispute path is load-bearing for the whole platform: farmers who can challenge scores keep the scoring honest, and honest scoring is what your share is paid on. Using it well is not conflict; it is maintenance.

Using a right is simpler than it sounds. You name the lot, you name the receipt, and you say what you are asking for — the score sheet, a re-grade, an explanation of a line. The answer comes back in writing, and if the answer is a re-grade, it is done blind against the retained sample by someone with no stake in the outcome. While any of this runs, your floor payment stays paid and your next lot is still welcome. A question asked in good order is never held against you — that is not a courtesy, it is a term of the contract.
  `,
  'Pass-through, remittance deadlines, and the audit right': `
Between your farm and the buyer, money and coffee move through collectors and stations. This lesson is about the rules that keep that middle honest — and your right to check.

The pass-through rule is simple: money owed to you passes through; it is not held, traded with, or trimmed. A collector who handles your lot's payment must pass through {{policy.collectorPassThroughPct}} % of it — all of it — and may retain at most {{policy.collectorRetainMaxPct}} % as the disclosed service margin. The margin is on the receipt, not hidden in the price. If anyone in the chain earns from your lot, that earning is a line you can read.

Deadlines make pass-through real. The floor reaches you within {{policy.floorRemitBusinessDays}} business days of verification, and each remittance step in the chain has its own clock. A collector who sits on a payment is not "holding it safely"; after {{policy.floorSlaMissDays}} days of missed service level the delay escalates, because a platform that measures everything can measure lateness too. You do not have to chase money that the system is already chasing.

The audit right is the part most farmers have never had before: you may ask to see the records behind your lot's money — the weights, the scores, the sale, each payment, each margin — and the platform must show them. Not a summary; the records. The same receipts and logs you learned to read in D2 are the auditor's raw material, and they are kept precisely so that your question has an answer in documents, not in assurances.

Use these rights the way you use the drying meter: calmly, and before there is a crisis. Read the margin line on your receipt. Note the payment dates against the deadlines. Ask for the records once, when nothing is wrong, so you know the path before you need it. An audit right exercised in peacetime is worth ten exercised in anger.

Why does the platform bind its own collectors this tightly? Because the entire design — floor, share, receipt — collapses if the middle leaks. Your coffee's value is created at the farm and proven by the score; the chain's only job is to carry it without loss. Pass-through, deadlines and audit are how "without loss" is enforced rather than promised. Know these numbers, keep your receipts, and the chain works for you the way it was designed to.

For the farmer, the check takes a minute: your receipt shows the share percentage of your band and the amount that reached you, and the contract publishes what the collector may retain. If the amount in your hand falls short of what the percentage promises, you do not need anyone's permission to ask the company directly — the audit right exists for exactly that moment. For the collector, the discipline is equally simple: move the money inside the deadline, pass the percentage through in full, keep the proof of both. Do those things and an audit is a short, boring afternoon — which is exactly what an audit should be. Keep your copy of every receipt and every transfer note, because the records you keep are the records an auditor will ask to see first.
  `,
};
