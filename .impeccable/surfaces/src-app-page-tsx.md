---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/app/katalog/page.tsx","src/app/proizvod/[slug]/page.tsx","src/app/korpa/page.tsx","src/app/narudzba/page.tsx"]
---

# KEMAL JEANS shop: home + shopping flow

Scope: home (Persuade), catalog, product, size advisor, cart, demo checkout (Operate). Mobile-first, Bosnian, KM, cash on delivery.
Audience/job: BiH men buying jeans, mostly on a phone. The decided buyer wants an available pair in his W/L in two taps; the first-time buyer needs a size he can trust.
Proof/content: demo catalog of fictional brands, labeled demo; Unsplash photos (provenance in public/demo/CREDITS.md); every pair has measured garment data.
History: the first direction (red tailor's ticket, roll seed:8207896e27b56308) was built, and the owner rejected it as too aggressive and kitschy. The owner then took the category standard in plain words, so this is a replacement world.

## Direction contract

THESIS: A quiet denim house. Photography and measured fact carry the page while the interface recedes. Quiet confidence is the signal of price. It refuses both the loud promo grid and a gimmick hero that opens with a size picker.

OWN-WORLD: White ground, cool stone plates (#F3F3F1, #E8E8E5), ink #0D0D0D, hairline rules. Red #B3151B appears only as a small dot or in figures (recommendation, sale price, cart count), never as a field. Indigo lives only in the photographs. One face, Host Grotesk: light-300 uppercase display with open tracking, 400 for prose, 500 for small uppercase labels, tabular figures. Square corners everywhere. Frosted glass (white ~65%, blur 24px, saturate 160%, a hairline edge) on the header over imagery, the menu, filters, the size sheet and the mini cart. Technical flats are drawn in a thin ink line.

STORY: The visitor meets a serious denim house and learns that every pair is measured. He picks a cut, opens a product, and gets his size from a glass sheet that shows the reasons in centimetres. He adds the pair, sees it confirmed in the glass mini cart, and orders cash on delivery.

FIRST VIEWPORT: A full-bleed editorial diptych: two studio frames from one shoot on desktop, one frame on mobile. Above it sits a transparent header with a white wordmark that turns to glass on scroll. Bottom-left carries one light uppercase line ("Denim, izmjeren.") and a sentence. Below that, the primary action "Pogledajte farmerke" plus a secondary "Pantalone", both as underlined text links. Bottom-right carries a small demo caption.

FORM: canon, premium denim retail played straight, at the craft level of the owner's named references; seed: none (pinned): "pogledaj levi.com, dsquared2.com, diesel … zelim da stvarno skupo izgleda", "pod glossy blur mislio sam neke pop upove prozore", "ne zelim zaobljeno nista", "hero treba da bude jednostavan ali dobar i skup, ne zelim da ga odmah doceka ovo biranje velicina". Signature interaction: the glass size sheet, with a live verdict and the thin-line flat redrawn per size. Motion grammar: hairlines draw in, glass panels slide on an exponential ease, the product image morphs from grid to product page.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved
- Real logo; real photography; real measured catalog and return data; real delivery price.
