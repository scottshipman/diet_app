# Verdalyne Health Sciences, LLC — Design Plan

## Purpose of this site

A one-page corporate placeholder site for Verdalyne Health Sciences, LLC — the parent company behind Convita (in development) and future mobile lifestyle apps. This site represents the *company*, not any single product: who Verdalyne is, how it approaches building lifestyle apps, and a placeholder home for its app portfolio. It is deliberately separate from, and visually distinct from, the existing Convita consumer-app site at `/website/`.

## Why a distinct visual identity from Convita

Convita's site (`/website/index.html`) is a warm, playful, consumer-wellness identity: cream background, rounded "Baloo 2" display type, sprout-green/papaya-orange/purple-gamification palette. That's correct for a direct-to-consumer app selling meal planning and habit-building.

A parent company representing itself to potential partners, App Store reviewers, or a visitor doing due diligence needs to read as a **credible institution**, not a consumer app. So this site:
- Drops the rounded/playful typography in favor of a serif display face (institutional, editorial gravitas)
- Drops Convita's cream background for a cooler, more neutral near-white
- Drops the purple/gold gamification accent colors entirely — they're specific to Convita's badge/streak features and have no place representing the company
- Keeps green as the throughline color, but a different, deeper shade — sampled directly from the real Verdalyne logo, not reused from Convita's palette

This was a deliberate decision confirmed with the owner before building (see prior conversation), not a default assumption.

## Brand assets

The owner supplied a real logo (`assets/logo-original.jpeg`, later optimized as `assets/logo.jpg`) — a head-profile-with-branches mark in a green gradient, with a serif "VERDALYNE HEALTH SCIENCES, LLC" wordmark below it. Two derived assets were cropped from it (not redesigned):
- `assets/logo-mark.png` — the icon alone, isolated from the wordmark text, for compact use in the nav/footer lockup (paired with live HTML text, since the wordmark becomes illegible at small raster sizes)
- `assets/favicon.png` — a tight 48×48 crop of the mark for the browser tab icon

The full `logo.jpg` (mark + wordmark + its own soft background) is used in the composed Open Graph image, where it can be displayed large enough for the wordmark to stay legible.

## Color palette

Sampled programmatically from the actual logo file (not eyeballed), then contrast-verified:

| Token | Hex | Role | Contrast |
|---|---|---|---|
| `--color-brand` | `#145A3A` | Primary buttons, links, headings, icons | 7.87:1 on `--color-bg` (AAA) |
| `--color-brand-light` | `#4A7856` | Hover states, secondary UI | — |
| `--color-brand-tint` | `#EAF2ED` | Card/section backgrounds | 12.88:1 text contrast (AAA) |
| `--color-bg` | `#FAFAF8` | Page background | cooler/more neutral than Convita's Warm Cream |
| `--color-surface` | `#FFFFFF` | Cards | — |
| `--color-text` | `#1F2937` | Body text | 14.05:1 on bg (AAA) |
| `--color-text-secondary` | `#5C6F65` | Secondary text (green-tinted, ties to brand) | 5.13:1 on bg (AA) |
| `--color-border` | `#E1E7E3` | Dividers | — |

No secondary accent color beyond the two green shades — a deliberately tight, monochrome-plus-neutrals palette. This is the single biggest lever separating this site from Convita's multi-accent gamification palette, and reads calmer/more institutional.

## Typography

- **Display/headings**: Source Serif 4 (self-hosted variable woff2, weight range 400–700) — echoes the logo wordmark's classic serif character.
- **Body**: Source Sans 3 (self-hosted variable woff2, weight range 350–700) — designed by the same foundry to pair with Source Serif, clean and highly legible.

Both self-hosted (own copy in `assets/fonts/`, not shared with Convita's `../assets/fonts/`) — zero external network requests, consistent with the zero-dependency approach already established for the Convita site.

## Shape and spacing

Reuses the same 4px spacing scale convention as Convita (craft consistency), but with tighter, sharper corner radii — 8px cards and 6px buttons versus Convita's playful 16px — another deliberate signal that this is the "institutional" sibling site, not the consumer app.

## Content strategy

### What the source docs did and didn't provide
`diet-app-competitive-analysis.md` and `diet-app-prd.md` (in `/Users/kenneth/Claude/Diet App/`) are entirely scoped to the Convita product — there is no existing company-level mission statement, "About us" copy, founder bio, or multi-product framing anywhere in either document. All company-level copy on this site (mission statement, About section, Our Approach pillars) was drafted fresh, generalizing up from Convita's actual product principles (deterministic-over-hype design philosophy, USDA data grounding, privacy-by-design, FDA general-wellness register) to a company-wide statement of how Verdalyne builds, without inventing specifics the company hasn't actually done.

### The government-data claim — why it's phrased the way it is
The owner's original brief said the company "relies on verified USDA, FDA, NIH and other government data." The source docs only substantiate USDA FoodData Central as an actual data source; FDA appears only as regulatory-compliance framing (how marketing language must stay in "general wellness" register), and NIH isn't mentioned at all. The FTC's Health Products Compliance Guidance explicitly covers health-related apps and requires substantiated claims, and the FTC Endorsement Guides (16 CFR Part 255) govern anything that could imply a government agency's endorsement or affiliation. Given that, and the owner's explicit direction to soften this, every instance of this claim on the site reads: *"informed by publicly available guidance and data from agencies including the USDA, FDA, and NIH"* — accurate to what's true today, and worded so it can never be read as a claim of certification, partnership, or endorsement by those agencies.

### FTC-compliance guardrails applied throughout
- No diagnosis/treatment/cure language anywhere — every mention of what the apps do stays in "supports healthy, everyday decisions" register, and the load-bearing disclaimer ("lifestyle support tools, not diagnostic or treatment tools") appears in the hero-adjacent disclaimer callout and again in the footer of every page.
- No fabricated social proof — Convita is unreleased, so its card is explicitly labeled "Coming Soon" with no user counts, ratings, or testimonials.
- No claims beyond what's substantiated — "grounded in public data," not "verified by the USDA."

### Privacy Policy scope
This is a **website** privacy policy, not an app privacy policy — a meaningfully different (and simpler) document than Convita's, which covers on-device health-data handling. This one covers: the contact form is the only data-collection surface, no cookies/analytics/tracking exist on the site, and it explicitly cross-references that Convita (and any future Verdalyne app) carries its own separate, app-specific privacy policy rather than conflating the two.

## Images

Both photos are CC0-licensed (public domain, zero restrictions), sourced via the Openverse API and verified via its per-image license-detail endpoint before download — distinct images from the ones already used on Convita's site:
- **Hero background** (`assets/images/hero-canopy.jpg`): "Tree Up" by Matt Moloney (StockSnap) — converging tree trunks opening into a green canopy, echoing the logo's branching motif.
- **About/Mission section** (`assets/images/mission-hand-leaf.jpg`): "Free close hand holding leaf" (rawpixel) — a simple, calm hand-offering-a-leaf composition against a plain wall, chosen to keep the nature/giving-hand feel without the visual oddity of the original seedling-planting-tool image.

## Contact form

Static, serverless site — the form submits via `action="mailto:support@verdalynehealth.com"`, which opens the visitor's own email client with the form fields pre-filled, rather than a silent server-side POST. This was a deliberate tradeoff confirmed with the owner: it keeps the site fully self-contained with no backend and no third-party form-handling service to sign up for, at the cost of a less seamless submission experience than a real AJAX form would offer.

## Open items for the owner

- `support@verdalynehealth.com` / `privacy@verdalynehealth.com` are treated as real, intended addresses per the brief — confirm these inboxes actually exist and are monitored before this goes live.
- `verdalynehealth.com` is used as the placeholder canonical domain in Open Graph tags — update if the real domain differs.
- No Terms of Service page was built for this site (by explicit choice) — only Privacy Policy, matching what was actually requested.
