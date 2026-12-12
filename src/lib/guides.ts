/** Customer-facing user guides hosted on the site (public/guides). The README copy and admin docs are not hosted. */
export type GuideKey = "farmer" | "roaster" | "shop" | "cupper" | "partner" | "brochure" | "foundry" | "patron";
export const GUIDES: Record<GuideKey, { title: string; for: string; href: string }> = {
  brochure: { title: "AUCTUM overview", for: "New to AUCTUM? Start here: four pages on what it is and who it's for.", href: "/guides/brochure.pdf" },
  farmer: { title: "Farmer / Producer guide", for: "Producers, co-ops, collectors and processors.", href: "/guides/farmer.pdf" },
  roaster: { title: "Roaster / Distiller guide", for: "Roasters, green buyers, QC and wholesale teams.", href: "/guides/roaster.pdf" },
  foundry: { title: "Flavor Foundry guide", for: "Roasters and farmers: protocols, roast versions, Artisan export, the capacity calendar, custom lots and what they cost.", href: "/guides/foundry.pdf" },
  patron: { title: "Patron guide", for: "Patrons, by application: commissioning a Foundry lot, following it, and reading the provenance dossier.", href: "/guides/patron.pdf" },
  shop: { title: "Café / Shop / Bar guide", for: "Café, bar and shop owners, managers and staff.", href: "/guides/shop.pdf" },
  cupper: { title: "Cupper / Member guide", for: "Coffee drinkers, home brewers, circle regulars and cuppers.", href: "/guides/cupper.pdf" },
  partner: { title: "Affiliate / Partner guide", for: "Referral partners, circle owners, educators and consultants.", href: "/guides/partner.pdf" },
};
/** Guide for a persona tier (consumer → cupper). */
export const guideForTier = (tier: string): GuideKey =>
  tier === "farmer" || tier === "roaster" || tier === "shop" || tier === "patron" ? tier : tier === "partner" ? "partner" : "cupper";
