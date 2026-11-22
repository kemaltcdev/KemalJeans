# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated: custom code, no hosted e-commerce platform (Shopify, WooCommerce and similar are explicitly ruled out). Frontend-only in the current phase; framework, styling, interaction and testing choices are left to the build, each justified by a concrete benefit to this shop. Recorded choice lives in the README once made.

## Users

Men in Bosnia and Herzegovina buying jeans online, mostly on a phone. Two reference shoppers every flow must serve:

- **The decided buyer** (phone): knows the exact cut and size they want and wants to reach an available pair immediately, with no detours.
- **The first-time, hesitant buyer**: likes a model but does not know which size to take at KEMAL JEANS; needs enough information and trust to commit.

## Product Purpose

KEMAL JEANS is a multi-brand web shop for men's jeans, trousers and belts. Jeans are the primary product. The business goal is more sales; the most important problem to solve is returns and exchanges caused by the wrong size, because the same label size fits differently across brands, models, cuts and fabrics.

Success: a shopper finds the item, sees how it looks and fits, understands differences between models, is confident about their size, and completes the order.

## Positioning

A denim specialist that resolves size across brands. KEMAL JEANS carries several labels, and its claim is that it knows how each specific model actually fits, so the shopper can buy the right size the first time instead of guessing from a label.

## Operating Context

- Payment: cash on delivery (pouzećem) only, planned.
- Delivery: courier within BiH.
- Shoppers compare models, check measurements and choose sizes on small screens; the moment between viewing photos and choosing size / adding to cart is the critical conversion point.

## Capabilities and Constraints

- Language: all UI in Bosnian. Currency: KM (BAM).
- Assortment: men's jeans (primary), trousers, belts, from multiple brands.
- Current phase (from 2026-11-21): real shop backend. PostgreSQL (Docker) holds catalog, stock, settings and orders; checkout writes orders server-side (prices and stock from the database); a hidden, owner-only admin panel controls everything the shop shows. Customers buy without accounts.
- Out of scope this phase: online payment, customer accounts, multiple admin roles, editing help/legal page texts from admin.
- Product, variant, measurement and stock data must be structured so a real catalog can replace the demo data without rewriting the UI.
- Size exchange policy: shown as a demo value (14 days, unworn, tags on) in `src/lib/checkout/config.ts`; the owner must confirm the real terms before launch.
- Size recommendation runs locally in this phase; it must explain why a recommendation changed or stayed the same, and handle: between two sizes, best size out of stock, insufficient data for a reliable answer. Shoppers who already know their size can pick directly.

## Brand Commitments

- Name: KEMAL JEANS (new brand; unrelated to any earlier "KƎM JEANS" project).
- Palette constraint from the owner: red, white and black, or carefully chosen shades of them. Proportions and application are open.
- Owner's bar: sharp, modern, minimal, premium; must not read as generic, renameable e-commerce. It must feel from first contact that this shop knows denim.
- Standing preference (owner, 2026-11-20, after rejecting a loud first direction as "previše agresivan … kičasto"): expensive, quiet, minimal but not empty. Craft bar: levi.com, dsquared2.com, diesel.com. Red only as a small accent, never a field. No rounded corners anywhere. Glossy blur (frosted glass) on overlays: pop-ups, drawers, sheets, header over imagery. Hero simple and expensive; it must not open with a size picker. Friendly but serious.
- Voice: serious, concise, declarative, formal address ("Vi": Pronađite, Izaberite). No jokes, slang or exclamation marks; product facts over cleverness.
- No logo or existing brand assets yet.

## Evidence on Hand

None yet. No real product photography, brand assets, customer reviews, return-rate data or measured garment data exist. Future work must not fabricate testimonials, ratings, customer counts, press or return statistics; demo products are clearly demo content.

## Product Principles

1. **Right size first time.** Every product decision is judged by whether it reduces wrong-size returns.
2. **Explain, don't just recommend.** Size advice shows its reasoning and admits uncertainty instead of faking precision.
3. **Fast for the decided, deep for the hesitant.** Direct size choice is never blocked by the advisor; depth is available, never imposed.
4. **Denim literacy.** Cut, rise, leg opening, fabric weight and stretch are first-class product facts, not footnotes.
5. **Honest stock.** Availability is visible before the shopper commits to a choice.

## Accessibility & Inclusion

Target WCAG 2.2 AA. Mobile-first touch targets; size and variant selection fully keyboard and screen-reader operable.
