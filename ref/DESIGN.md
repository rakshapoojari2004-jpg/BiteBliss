# DESIGN.md

## Dune Desserts --- Midnight Gold Patisserie Design System

**Document purpose:** Primary visual and UX blueprint for designing a
premium dessert e-commerce storefront.

**Reference:** User-uploaded screenshot showing the DUNE DESSERTS
dessert storefront.

**Product category inferred from reference:** Premium desserts, cakes,
pastries and confectionery.

**Design direction:** Midnight Gold Patisserie --- luxury editorial,
dark boutique, product-led commerce.

**Status:** Design specification only. This document contains no website
implementation code.

------------------------------------------------------------------------

# 0. How to read this specification

This document distinguishes three kinds of information:

-   **Visible in reference:** Directly observable in the uploaded
    screenshot.
-   **Estimated:** A reasonable visual estimate based on the screenshot.
    It is not an exact measurement or recovered source value.
-   **Recommended:** A design decision proposed for the new storefront
    to improve consistency, accessibility, responsiveness or shopping
    usability.

The screenshot is a flattened image measuring 736 × 1224 pixels. It
shows a narrow two-column composition, with a wider main content area on
the left and a narrower promotional/sidebar area on the right. The
screenshot does not establish the original browser viewport, CSS
dimensions, source fonts, responsive breakpoints, interaction behavior
or whether the composition was originally designed for desktop, email or
another format. Treat the two-column composition as visual inspiration,
not as proof of the original responsive implementation.

Do not reproduce the reference pixel-for-pixel. Retain its visual
language while creating an original brand identity, original copy,
original product photography and a more robust shopping flow.

# 1. Design philosophy and visual direction

## 1.1 Design concept

**Midnight Gold Patisserie** is a premium dessert boutique identity
built around dark surfaces, warm metallic accents, elegant editorial
typography and rich dessert photography.

The website should feel like entering a high-end dessert atelier:
intimate, crafted, indulgent and memorable. The product should remain
the visual hero. Decorative gold elements should frame and elevate the
content rather than compete with it.

## 1.2 Brand personality

-   Luxurious, but welcoming.
-   Artisanal and carefully crafted.
-   Sensory and indulgent.
-   Confident and elegant.
-   Contemporary rather than old-fashioned.
-   Trustworthy and convenient when customers are ready to order.

## 1.3 Design principles

1.  **Product before decoration:** Dessert photography must receive the
    strongest visual emphasis.
2.  **Dark, not gloomy:** Use layered charcoal and near-black surfaces
    rather than a single flat black background everywhere.
3.  **Gold as an accent:** Reserve gold for important headings,
    dividers, icons, prices, badges and calls to action.
4.  **Editorial hierarchy:** Use expressive serif headlines paired with
    readable sans-serif supporting text.
5.  **Clear commerce:** Product names, prices, portions, availability
    and add-to-cart actions must be easy to locate.
6.  **Purposeful motion:** Use restrained transitions to clarify
    interaction and add polish.
7.  **Responsive by design:** The desktop composition must become a
    natural single-column mobile experience, not a compressed miniature.
8.  **Accessible luxury:** Contrast, readable text, keyboard operation
    and reduced-motion support are mandatory.

## 1.4 What to preserve from the reference

**Visible in reference:** - Black or near-black overall canvas. - Gold
logo and ornamental brand mark. - Small announcement text at the top. -
Large hero area featuring a chocolate cake. - Gold serif headline with a
short supporting paragraph. - Prominent gold rectangular CTA. - A "this
week's special" feature in a right-side column. - Three signature
dessert cards. - A row of four brand-benefit items. - A limited-time
discount banner. - A social-photo strip. - Testimonial, delivery promise
and newsletter blocks in the side column. - Thin gold outlines and
separators. - Trust and service information near the bottom.

**Recommended adaptation:** - Keep the same broad visual rhythm, but
make the main navigation explicit. - Add visible search, account,
wishlist and cart access. - Make category discovery and product
filtering easier. - Give every product card a clear price and purchase
action. - Treat testimonial, delivery and newsletter content as
supporting sections rather than competing with products. - Use a
full-width responsive page flow on small screens.

# 2. Complete color palette

All values in this section are **recommended starting tokens**,
estimated to reproduce the screenshot's visual character. They are not
sampled exact values from the image. Validate the final palette against
real photography and WCAG contrast checks.

## 2.1 Core palette

  -----------------------------------------------------------------------
  Token                   HEX                     Intended use
  ----------------------- ----------------------- -----------------------
  Midnight                `#080807`               Main page background

  Deep Charcoal           `#11100E`               Main cards and content
                                                  panels

  Raised Charcoal         `#191714`               Secondary cards,
                                                  drawers and elevated
                                                  panels

  Soft Black              `#050505`               Header/footer or
                                                  image-backed areas

  Champagne Gold          `#C9A45C`               Primary accent, CTA and
                                                  highlights

  Antique Gold            `#A77D36`               Secondary accent,
                                                  borders and muted icon
                                                  details

  Pale Gold               `#E4C987`               Highlighted headings
                                                  and active states

  Warm Ivory              `#F4EBDD`               Main text on dark
                                                  backgrounds

  Muted Cream             `#C9C0B2`               Secondary text

  Muted Taupe             `#928879`               Metadata and
                                                  low-emphasis text

  Deep Cocoa              `#3A241A`               Chocolate-themed
                                                  decorative surface

  Success Green           `#6E9B78`               Success feedback only

  Error Rose              `#D87970`               Error feedback only
  -----------------------------------------------------------------------

## 2.2 Suggested semantic tokens

-   `background-primary`: Midnight.
-   `background-secondary`: Deep Charcoal.
-   `background-elevated`: Raised Charcoal.
-   `text-primary`: Warm Ivory.
-   `text-secondary`: Muted Cream.
-   `text-muted`: Muted Taupe.
-   `accent-primary`: Champagne Gold.
-   `accent-hover`: Pale Gold.
-   `accent-border`: Antique Gold.
-   `state-success`: Success Green.
-   `state-error`: Error Rose.

## 2.3 Color usage rules

-   Keep approximately 70--80% of the interface in dark neutral
    surfaces, 10--20% in photography and the remainder in gold or other
    accents. This is a **recommended visual balance**, not a measured
    ratio from the screenshot.
-   Use champagne gold for primary actions, not for every link and
    label.
-   Use ivory for paragraph text. Gold body text can be difficult to
    read at small sizes.
-   Use muted cream for secondary copy, but do not reduce contrast so
    far that important information becomes difficult to read.
-   Avoid bright yellow gold, strong neon gradients and excessive
    multicolor accents.
-   Do not use gold text on a bright product photograph unless a
    sufficiently dark overlay or solid surface protects legibility.

## 2.4 Contrast requirements

Check all actual foreground/background combinations. Aim for WCAG 2.2 AA
contrast: - Normal text: at least 4.5:1. - Large text: at least 3:1. -
Meaningful interface boundaries and controls: at least 3:1 against
adjacent colors.

Gold is an accent, not an automatic guarantee of accessible contrast.
Use ivory for small text when gold fails contrast testing.

# 3. Typography system

The reference visibly combines elegant display serif typography with
simpler supporting text. Exact font files cannot be identified from the
screenshot.

## 3.1 Recommended font pairing

**Primary display serif:** `Cormorant Garamond` or `Playfair Display`.

**Primary UI sans-serif:** `DM Sans` or `Inter`.

Use one display serif and one sans-serif family. Do not add more font
families without a clear functional reason.

Recommended character: - Display serif: expressive, high contrast,
elegant. - Sans-serif: neutral, clean, legible and modern. - Use
uppercase sparingly for small section labels and category markers. - Use
title case or sentence case for longer headings and body copy.

## 3.2 Type scale

These are recommended CSS-independent design values, not measurements of
the screenshot.

  Role                   Desktop size   Mobile size Weight / line height
  -------------------- -------------- ------------- ----------------------
  Hero display              64--76 px     42--48 px Serif, 1.0--1.08
  Page heading              44--56 px     34--40 px Serif, 1.08
  Section heading           30--38 px     26--30 px Serif, 1.15
  Product title             18--22 px     17--20 px Serif or sans, 1.25
  Lead paragraph                18 px     16--17 px Sans, 1.55
  Body text                 15--16 px     14--16 px Sans, 1.5--1.65
  UI label                  12--14 px     12--14 px Sans, 1.3
  Eyebrow / metadata        11--12 px     11--12 px Sans, 1.4

## 3.3 Typography rules

-   Keep hero headings short enough to create a strong visual
    silhouette.
-   Use a controlled line length of approximately 45--70 characters for
    paragraphs.
-   Avoid widely letter-spaced body copy.
-   Use modest letter spacing for uppercase labels and navigation.
-   Use tabular numerals for prices, quantities and cart counts where
    available.
-   Do not use all-caps for long descriptions, product names or
    instructions.
-   Ensure font loading does not cause layout shifts; define appropriate
    fallback fonts.

# 4. Spacing and layout system

The screenshot has tight gold dividers, framed panels and compact
content groups. The new site should preserve the boutique feel but use
more consistent spacing and breathing room.

## 4.1 Spacing scale

Recommended 4 px base scale:

  Token          Value Typical use
  ------------ ------- -----------------------------------
  `space-1`       4 px Icon/text micro-gap
  `space-2`       8 px Compact internal gap
  `space-3`      12 px Labels and controls
  `space-4`      16 px Standard component padding
  `space-5`      20 px Card content spacing
  `space-6`      24 px Small section gaps
  `space-8`      32 px Section internal spacing
  `space-10`     40 px Large component gaps
  `space-12`     48 px Section spacing
  `space-16`     64 px Major section separation
  `space-20`     80 px Hero and editorial breathing room

## 4.2 Container and grid

Recommended desktop content: - Maximum content width: 1280--1440 px. -
Center the content within the viewport. - Use 12-column grid at large
desktop widths. - Use 8-column or simplified grid at tablet widths. -
Use a single-column content flow on mobile. - Desktop page gutters:
40--64 px. - Tablet page gutters: 24--32 px. - Mobile page gutters:
16--20 px.

## 4.3 Reference composition adaptation

The reference shows a wide primary column and a narrow secondary column.
Reinterpret this as: - Main content: approximately 8/12 columns. -
Secondary feature rail: approximately 4/12 columns. - Suggested gap:
24--32 px.

Use the right rail for a weekly special, testimonial or delivery
information on sufficiently wide screens. On narrower screens, move
these sections into the main vertical flow. Do not preserve a narrow
fixed sidebar when it would make product images or text cramped.

## 4.4 Borders and corner radius

-   Standard card radius: 8--12 px.
-   Large promotional panel radius: 12--16 px.
-   Button radius: 4--6 px for a tailored, editorial feel.
-   Input radius: 4--6 px.
-   Use thin 1 px gold or muted charcoal borders.
-   Avoid excessive pill-shaped cards; reserve pill shapes for compact
    filters or status chips.

These are recommendations, not measured original values.

# 5. Page structure and section layouts

## 5.1 Global page order

Recommended homepage order:

1.  Announcement bar.
2.  Main header and navigation.
3.  Hero / brand introduction.
4.  Featured special or seasonal highlight.
5.  Signature creations / featured products.
6.  Brand benefits.
7.  Promotional offer banner.
8.  Shop by category or occasion.
9.  Customer testimonial / reviews.
10. Social gallery.
11. Newsletter signup.
12. Footer with service, policy and contact links.

This preserves the screenshot's content themes while giving shopping
discovery a clearer path.

## 5.2 Announcement bar

**Visible in reference:** A slim top strip with a short brand message
and a small secondary link.

**Recommended behavior:** - Display one useful message at a time, such
as a delivery threshold, seasonal offer or ordering deadline. - Use a
dark surface, small ivory text and a gold text link. - Keep height
compact, approximately 30--38 px on desktop. - Do not rotate messages
rapidly. - If dismissible, provide a clearly labelled close control and
preserve enough space for keyboard focus.

## 5.3 Hero section

**Visible in reference:** A dramatic chocolate cake photograph, brand
logo, short display heading, supporting copy and a gold CTA.

**Recommended layout:** - Large editorial image occupying roughly
55--65% of the hero visual area. - Text and CTA in a stable readable
column. - Desktop hero minimum height: approximately 560--680 px,
depending on image and content. - Mobile hero: stacked text and image,
or image-first with a readable text panel. - Use a dark image overlay
only where needed to preserve text contrast. - Primary CTA: "Explore the
menu" or "Shop desserts". - Secondary CTA may lead to bestsellers or
seasonal collection.

**Content hierarchy:** 1. Brand/collection eyebrow. 2. Main emotional
headline. 3. One or two sentences of product/brand value. 4. Primary
CTA. 5. Optional secondary link.

Avoid placing essential text directly over visually busy cake details.

## 5.4 Weekly special / featured dessert

**Visible in reference:** A framed side-column feature with a section
title, large dessert image, name, short description and CTA.

**Recommended treatment:** - Use a distinct raised charcoal panel with a
fine gold border. - Show one seasonal or limited product. - Include
product name, concise description, price and availability. - Use one
direct action such as "View this special". - Keep the image large enough
to identify the dessert. - Do not imply scarcity unless stock or
campaign data supports it.

## 5.5 Signature creations product section

**Visible in reference:** Three product cards in a horizontal row, each
with a dessert photograph, title, short description and order link.

**Recommended treatment:** - Use three columns on desktop when there is
adequate width. - Use two columns on tablet where card content remains
readable. - Use one or two columns on mobile depending on card width and
image quality. - Each card includes image, product name, short
descriptor, price, optional dietary/allergen note and a clear purchase
action. - Make the image and product name link to the product detail
page. - Keep image ratios consistent within the same collection. - Use a
subtle border and raised charcoal background. - Avoid placing long
descriptions inside compact cards.

## 5.6 Benefits row

**Visible in reference:** Four icon-led promises: premium ingredients,
artisan craft, fresh delivery and special occasions.

**Recommended treatment:** - Four evenly distributed benefits on large
screens. - Two-by-two grid on mobile. - Each benefit contains a simple
icon, short heading and one concise sentence. - Use original,
supportable claims only. Do not claim certifications, freshness
guarantees or ingredient provenance unless the business can substantiate
them.

## 5.7 Promotional banner

**Visible in reference:** A framed image-and-copy offer panel with a
discount, coupon code and CTA.

**Recommended treatment:** - Use one campaign image with clear text
hierarchy. - Display offer, expiry or terms only when accurate. - Keep
coupon code selectable and easy to copy. - Add an accessible copy-code
control if implemented. - Ensure the CTA goes to the relevant collection
or offer. - On mobile, stack image and offer copy vertically. - Do not
use fake countdowns or misleading urgency.

## 5.8 Social gallery

**Visible in reference:** A "follow our sweet journey" title, social
handle and four small image tiles.

**Recommended treatment:** - Use real brand-owned or licensed images. -
Link to the brand's verified social profile. - Use a consistent crop and
visual tone. - Provide descriptive alternative text. - Avoid embedding
third-party feeds that slow the page unless they add meaningful value.

## 5.9 Testimonial panel

**Visible in reference:** Quote icon, customer statement, customer name,
avatar and star rating.

**Recommended treatment:** - Use verified customer reviews only. -
Include review context where possible, such as the purchased dessert. -
Do not fabricate customer names, avatars or star ratings. - Use a
restrained gold quote mark and rating treatment. - Support multiple
reviews with accessible controls if a carousel is used. - Do not
auto-advance rapidly.

## 5.10 Delivery panel

**Visible in reference:** Delivery icon, heading, short promise and CTA.

**Recommended treatment:** - State service area, delivery windows and
fees accurately. - Provide a route to delivery information or delivery
availability checking. - Do not promise delivery speed or coverage
unless operations support it. - Use a small illustrative icon and clear
copy.

## 5.11 Newsletter panel

**Visible in reference:** Email field, short invitation and gold
subscribe button.

**Recommended treatment:** - Explain what subscribers receive. - Use a
properly labelled email field. - Include consent language and a
privacy-policy link as required by applicable law. - Show success,
validation and error states. - Never treat placeholder text as the only
field label.

## 5.12 Footer

**Visible in reference:** Logo, short brand statement, social icons,
address and preference/unsubscribe links.

**Recommended footer structure:** - Brand mark and concise
description. - Shop links and product categories. - Customer service
links. - Delivery, returns, allergens and care information. - Contact
information and business hours. - Social links. - Newsletter or
preferences link where appropriate. - Copyright and legal links.

Keep important service links easy to find. Do not bury delivery,
allergen or refund information.

# 6. Navigation and header design

The screenshot shows a small announcement area and a gold brand mark,
but does not clearly establish a complete navigation menu. The following
is a recommended enhancement.

## 6.1 Desktop header

Recommended structure: - Left: brand logo. - Center: Shop, Cakes,
Desserts, Collections, Our Story. - Right: search, account, wishlist and
cart icons. - Optional category mega-menu for a large catalogue.

Design: - Near-black background. - Fine lower divider in muted gold or
charcoal. - Gold or ivory logo. - Ivory navigation text with gold
hover/active state. - Comfortable click targets. - Sticky behavior may
be used after the announcement strip scrolls away.

## 6.2 Mobile header

-   Compact logo.
-   Menu button.
-   Search access.
-   Cart icon with accessible item count.
-   Use a full-height or large slide-in navigation drawer.
-   Keep close control obvious.
-   Prevent background page scrolling while the drawer is open.
-   Return focus to the menu trigger when closed.

## 6.3 Search

Search should support: - Product names. - Product categories. - Relevant
dietary or occasion terms if the catalogue supports them. - Clear empty,
loading and no-results states. - Keyboard navigation through
suggestions. - A visible clear-search control.

Do not make search icon-only without an accessible name.

# 7. Product cards and product display system

## 7.1 Product card anatomy

Each product card should contain: 1. Product image. 2. Optional badge
such as "Bestseller", "New" or "Seasonal". 3. Product name. 4. One short
descriptor. 5. Price and, where applicable, size/portion choice. 6.
Optional rating based on genuine reviews. 7. Add-to-cart or
choose-options action. 8. Optional wishlist control.

## 7.2 Product photography

-   Use high-resolution original or properly licensed product
    photography.
-   Prefer warm directional lighting and deep shadows that complement
    the dark theme.
-   Preserve accurate dessert color and texture.
-   Use consistent background treatment across a collection.
-   Keep product framing consistent.
-   Use image ratios around 4:5 for product cards as a recommended
    starting point.
-   Use 1:1 or 4:5 for product gallery thumbnails, depending on the
    source assets.
-   Product detail hero images may use 4:5 or a balanced 1:1 crop.
-   Provide multiple views for layered cakes, toppings, packaging and
    portion scale when available.

## 7.3 Product card interaction

Recommended: - Hover: slight image scale, subtle border highlight or
reveal of a secondary action. - Focus: visible keyboard focus ring. -
Click: product image/title opens the product detail page. - Add-to-cart:
immediate visual confirmation and cart count update. - Choose-options
products: open a clear option selector rather than silently adding a
default variant. - Wishlist: announce saved/removed state to assistive
technology.

Hover-only controls must also be available to touch and keyboard users.

## 7.4 Product detail page

Recommended hierarchy: - Breadcrumb. - Product image gallery. - Product
name. - Price. - Short description. - Portion/size selector. - Quantity
selector. - Dietary/allergen information. - Availability and delivery
details. - Add-to-cart CTA. - Product story and ingredients. - Storage
instructions. - Related products.

For desserts, allergen and ingredient information is particularly
important. Display it accurately and in a predictable location.

# 8. Buttons, badges, icons and UI components

## 8.1 Primary button

-   Background: Champagne Gold.
-   Text: Midnight or Soft Black.
-   Shape: compact rectangle with 4--6 px radius.
-   Weight: medium or semibold sans-serif.
-   Desktop height: approximately 46--52 px.
-   Mobile height: approximately 48--54 px.
-   Horizontal padding: approximately 20--28 px.
-   Hover: slightly lighter gold and subtle elevation.
-   Active: reduced elevation or slight darkening.
-   Disabled: muted surface and clear disabled state.

## 8.2 Secondary button

-   Transparent or Deep Charcoal background.
-   Thin gold or muted border.
-   Ivory text.
-   Gold hover state.
-   Same height and alignment as primary button.

## 8.3 Text links

-   Ivory by default.
-   Gold on hover/focus.
-   Underline on hover where it improves link recognition.
-   Never rely on color alone to communicate that text is clickable.

## 8.4 Badges

Suggested: - Bestseller. - New. - Seasonal. - Limited batch. -
Vegetarian, where verified. - Contains nuts / allergen indicators where
relevant.

Use small uppercase sans-serif labels with a dark or gold surface. Avoid
cluttering product images with multiple badges.

## 8.5 Icons

-   Use one consistent icon family and stroke weight.
-   Prefer simple line icons.
-   Gold icons may be used for decorative benefit features.
-   Ivory icons are preferable for functional controls on dark
    backgrounds.
-   Functional icons need accessible names or accompanying text.
-   Do not mix filled, outlined and ornamental icon styles without a
    clear system.

## 8.6 Form components

Inputs should include: - Persistent visible labels. - Clear placeholder
examples only as supplemental guidance. - Gold or ivory focus border. -
Error text adjacent to the relevant field. - Success feedback. -
Adequate height and spacing. - Keyboard-friendly controls.

# 9. Backgrounds, gradients, shadows, glass effects and depth

## 9.1 Background layers

Use a restrained layered system: - Base: Midnight. - Content panels:
Deep Charcoal. - Elevated panels: Raised Charcoal. - Image-backed
sections: dark photography with a controlled overlay. - Dividers:
low-contrast charcoal or Antique Gold.

## 9.2 Gradients

Recommended subtle gradients: - Midnight to Deep Charcoal for large
section backgrounds. - Transparent black overlay over photography where
text overlays are necessary. - Very restrained champagne-gold highlight
for a primary CTA.

Avoid large bright gold gradients or glossy metallic effects on every
component.

## 9.3 Shadows

The screenshot suggests depth mainly through photography, contrast and
thin framing; it does not establish exact shadow values.

Recommended shadow behavior: - Cards: very subtle dark shadow. -
Dropdowns and drawers: stronger shadow to separate from the page. -
Buttons: minimal elevation. - Gold glow: only for selected hover/focus
emphasis, with restraint.

## 9.4 Glassmorphism

Glassmorphism is not a defining feature of the reference. Do not
introduce it as a major visual language. If used for a floating overlay
on photography, keep blur subtle and maintain solid-enough contrast
behind all text.

## 9.5 Gold borders and ornaments

-   Use fine 1 px borders.
-   Use small decorative stars, flourishes or separators sparingly.
-   Keep ornamentation away from form controls and dense product
    information.
-   Decorative elements should be hidden from assistive technology when
    they convey no meaning.

# 10. Animation and interaction specifications

The screenshot is static. No animation or interaction behavior can be
confirmed from it. The following are **recommended inferred
interactions**, not observed original behavior.

## 10.1 Motion principles

-   Motion should communicate state or add a subtle sense of polish.
-   Keep most transitions between 150 and 250 ms.
-   Use easing that feels natural, not elastic or exaggerated.
-   Avoid large parallax movement on product photography.
-   Do not delay access to product information or purchase actions.
-   Respect reduced-motion preferences.

## 10.2 Recommended interaction details

  ------------------------------------------------------------------------
  Element               Recommended behavior            Suggested duration
  --------------------- --------------------- ----------------------------
  Primary button        Gold tone and slight                   150--180 ms
                        elevation on hover    

  Product image         Subtle scale up to                     200--250 ms
                        about 1.03            

  Product card border   Fade to gold accent                    150--200 ms

  Dropdown menu         Fade and short                         160--200 ms
                        vertical movement     

  Cart feedback         Small confirmation                     180--250 ms
                        state / cart drawer   

  Wishlist control      State change with                      150--200 ms
                        subtle icon feedback  

  Scroll reveal         Gentle opacity and                     300--450 ms
                        short upward movement 

  Mobile drawer         Slide in with                          220--280 ms
                        backdrop fade         

  Accordion             Smooth height/state                    180--250 ms
                        transition            
  ------------------------------------------------------------------------

Durations are suggested design values, not source measurements.

## 10.3 Cart interaction

Recommended flow: 1. Customer selects options and quantity. 2. Customer
activates Add to Cart. 3. Button gives immediate feedback. 4. Cart count
updates. 5. A cart drawer or confirmation appears. 6. Customer can
continue shopping or proceed to cart.

Ensure the same feedback is available without relying on animation.

## 10.4 Reduced motion

When reduced motion is requested: - Disable nonessential scroll reveals
and parallax. - Remove large image zoom effects. - Use immediate or very
short state transitions. - Preserve clear state changes and feedback.

# 11. Responsive design rules and breakpoints

The screenshot does not provide reliable responsive behavior or
breakpoint evidence. These are recommended starting breakpoints to
validate during design and implementation.

  ------------------------------------------------------------------------
  Breakpoint                                   Width Layout guidance
  --------------------- ---------------------------- ---------------------
  Small mobile                          Below 480 px Single column,
                                                     compact navigation

  Large mobile                           480--767 px Single column or
                                                     compact two-column
                                                     product grid

  Tablet                                768--1023 px Simplified
                                                     navigation,
                                                     two-column product
                                                     grid

  Desktop                              1024--1279 px Full navigation,
                                                     flexible grid

  Wide desktop                     1280 px and above Main content plus
                                                     optional feature rail
  ------------------------------------------------------------------------

## 11.1 Responsive rules

-   Do not scale the desktop two-column screenshot down proportionally.
-   Reflow the feature rail into the content sequence on tablet/mobile.
-   Preserve readable text widths.
-   Keep product image ratios consistent.
-   Allow buttons to become full-width when that improves mobile
    usability.
-   Avoid horizontal scrolling except for intentional, clearly
    signposted carousels.
-   Keep the cart and main shopping actions easy to reach.
-   Test at intermediate widths, not only at named breakpoints.

# 12. Mobile-specific UI/UX behavior

Mobile is a first-class shopping experience.

Recommended mobile behavior: - Compact header with menu, logo, search
and cart. - Single-column hero or image-first hero with text below. -
Product grid of two columns only when cards remain readable; otherwise
one column. - Move weekly special into a full-width section. - Benefits
in a two-by-two grid. - Promotional banner stacked vertically. - Social
gallery as a compact grid or swipeable row. - Newsletter field and CTA
stacked. - Footer sections in accessible accordions if the footer
becomes too long. - Sticky add-to-cart bar on product pages where it
does not obscure content. - Minimum touch target around 44 × 44 CSS
pixels. - Avoid hover-dependent information and actions.

# 13. Image and asset guidelines

## 13.1 Photography direction

The reference uses rich, dramatic dessert imagery. Continue this visual
style with: - Dark or neutral backgrounds. - Warm directional
lighting. - Controlled highlights on chocolate, glaze and toppings. -
Close-up texture details. - Carefully styled garnishes. - Premium
plates, glassware or serving surfaces. - Consistent color grading across
the catalogue.

## 13.2 Image content

Recommended asset set: - Hero dessert photograph. - Signature product
photography. - Weekly/seasonal special. - Product detail gallery
images. - Brand/atelier imagery. - Promotional campaign image. - Social
gallery images. - Optional ingredient or craft-process photography.

## 13.3 Image handling

-   Use modern responsive image formats such as AVIF or WebP where
    supported.
-   Supply appropriately sized image variants.
-   Reserve image aspect ratios to reduce layout shift.
-   Lazy-load below-the-fold imagery.
-   Prioritize the hero image when it is the main visual content.
-   Use descriptive alt text for meaningful product images.
-   Use empty alt text for purely decorative images.
-   Avoid embedding essential product names or prices inside image
    files.

## 13.4 Asset rights and authenticity

Use original photography, commissioned assets or properly licensed
images. Do not use the reference screenshot's logo, product images,
customer portrait, brand copy or distinctive artwork as assets for the
new brand. Create original branding and content.

# 14. Component design specifications

The following component inventory defines the reusable design language.
These are design responsibilities and appearance specifications, not
implementation code.

  -----------------------------------------------------------------------
  Component               Required content/states Visual specification
  ----------------------- ----------------------- -----------------------
  Announcement bar        Message, optional link, Compact dark strip,
                          optional dismiss        ivory copy, gold link

  Site header             Logo, nav, search,      Dark surface, fine
                          account, wishlist, cart divider

  Navigation drawer       Category links, close,  Dark panel, clear focus
                          active state            and close action

  Hero                    Eyebrow, headline,      Editorial image, serif
                          copy, CTA, image        headline, gold CTA

  Featured special        Image, title, price,    Framed charcoal panel
                          description, CTA        

  Product card            Image, name, price,     Consistent ratio, fine
                          badge, action           border

  Product grid            Cards, sorting,         Responsive grid
                          filters, result count   

  Product gallery         Main image, thumbnails, Dark canvas, clear
                          zoom                    image controls

  Quantity selector       Decrease, quantity,     High-contrast compact
                          increase                control

  Variant selector        Size/portion/options    Clear selected and
                                                  unavailable states

  Add-to-cart button      Label, loading,         Gold primary action
                          success, disabled       

  Cart drawer             Items, quantity,        Elevated dark panel
                          subtotal, checkout      

  Benefit item            Icon, title, short      Simple icon and compact
                          description             copy

  Promo banner            Offer, terms, code, CTA Image-led framed panel

  Testimonial             Verified quote,         Editorial quote panel
                          attribution, rating     

  Newsletter form         Label, email, consent,  Dark field, gold focus
                          feedback                and CTA

  Social gallery          Image tiles, profile    Consistent crops and
                          link                    spacing

  Footer                  Brand, links, contact,  Deep dark surface and
                          policies, social        clear columns

  Toast/status message    Confirmation or error   High contrast, concise
                                                  and dismissible

  Modal/dialog            Title, content,         Dark elevated panel,
                          actions, close          focus management
  -----------------------------------------------------------------------

## 14.1 Product states

Every commerce component must define: - Default. - Hover. - Keyboard
focus. - Active/pressed. - Loading. - Disabled. - Success. - Error. -
Empty state where relevant.

## 14.2 Commerce states

Define explicit designs for: - Empty cart. - Populated cart. -
Out-of-stock product. - Unavailable variant. - Invalid coupon. -
Successful coupon. - Delivery not available for address. - Search with
no results. - Wishlist empty. - Form validation error. - Order
confirmation.

# 15. Accessibility and usability guidelines

Accessibility is part of the premium experience, not an optional
enhancement.

## 15.1 Visual accessibility

-   Meet WCAG 2.2 AA contrast requirements.
-   Do not rely on gold alone to distinguish states.
-   Keep body text comfortably readable.
-   Avoid tiny metadata for important information.
-   Provide visible focus indicators.
-   Do not communicate product availability or errors through color
    alone.

## 15.2 Keyboard and assistive technology

-   All interactive elements must be keyboard accessible.
-   Use semantic headings in logical order.
-   Give icon-only buttons accessible names.
-   Label form fields explicitly.
-   Manage focus correctly in menus, drawers and dialogs.
-   Announce cart updates and form outcomes to screen readers.
-   Ensure carousel controls have clear labels and keyboard operation.

## 15.3 Dessert-specific information

-   Display ingredients and allergen information clearly.
-   Avoid unsupported "allergen-free" or "safe for everyone" claims.
-   Explain cross-contact risk where relevant and known.
-   Provide portion/serving information where possible.
-   Ensure delivery and storage information is easy to find.
-   Make dietary labels accurate and verifiable.

## 15.4 Usability

-   Keep primary shopping actions obvious.
-   Show price before the customer commits to a cart action.
-   Explain required product customizations.
-   Avoid unnecessary checkout steps.
-   Keep delivery fees and relevant terms transparent.
-   Provide clear error recovery.
-   Do not use deceptive urgency, fake reviews or hidden costs.

# 16. Frontend implementation recommendations

This section gives architectural guidance for translating the design
into a frontend. It intentionally does not provide code or a coding
prompt.

## 16.1 Design tokens first

Create a single source of truth for: - Colors. - Typography. -
Spacing. - Border radii. - Shadows. - Breakpoints. - Content widths. -
Motion durations. - Layering/z-index conventions.

Avoid one-off visual values unless a component has a documented
exception.

## 16.2 Component architecture

Organize the experience around reusable groups: - Global shell:
announcement, header, navigation and footer. - Discovery: hero,
categories, featured collection and promotional sections. - Catalogue:
product grid, sorting and filters. - Product: gallery, variants,
quantity and purchase actions. - Commerce: cart, checkout and order
feedback. - Content: brand story, testimonials, delivery information and
newsletter.

Each component should have a clear responsibility and predictable
states.

## 16.3 State and interaction design

Define clear state behavior for: - Navigation open/closed. - Search
query and results. - Filter and sort selections. - Product variants. -
Quantity. - Cart contents. - Wishlist status. - Coupon validation. -
Newsletter submission. - Checkout validation.

The visual design must account for loading, error, success and empty
states, not only the ideal static state.

## 16.4 Performance

-   Optimize hero and product images.
-   Avoid loading every below-the-fold image at once.
-   Use limited, purposeful animation.
-   Avoid unnecessary third-party scripts.
-   Prevent layout shifts.
-   Ensure product and navigation content remains usable while
    noncritical assets load.
-   Test on mid-range mobile devices and slower connections.

## 16.5 Search engine and content structure

-   Use meaningful page titles and headings.
-   Provide descriptive product names and descriptions.
-   Keep important product information in readable page content rather
    than image text.
-   Provide appropriate product metadata and structured data where
    applicable.
-   Maintain descriptive links and clear URL structure.

## 16.6 Browser and device testing

Test: - Current Chrome, Edge, Firefox and Safari. - iOS Safari and
Android Chrome. - Keyboard-only navigation. - Screen-reader basics. -
Reduced-motion mode. - Narrow screens and zoomed text. - Slow network
and image-loading failures.

# 17. Design quality checklist

## Brand and visual consistency

-   [ ] The site feels like a coherent premium dessert brand.
-   [ ] Gold is used as a deliberate accent.
-   [ ] Dark surfaces have enough tonal variation.
-   [ ] Serif and sans-serif typography are consistent.
-   [ ] Photography has a consistent lighting and color treatment.
-   [ ] Borders and decorative details are restrained.

## Homepage

-   [ ] The hero explains the brand and gives a clear shopping action.
-   [ ] Featured products are easy to discover.
-   [ ] Weekly/seasonal special has a clear destination.
-   [ ] Benefits are concise and supportable.
-   [ ] Promotions have clear terms.
-   [ ] Testimonials are genuine.
-   [ ] Newsletter explains its value.
-   [ ] Footer includes important service and policy links.

## Product experience

-   [ ] Product images are clear and consistent.
-   [ ] Names and prices are easy to scan.
-   [ ] Product options are understandable.
-   [ ] Add-to-cart feedback is immediate.
-   [ ] Allergen and ingredient information is accessible.
-   [ ] Unavailable products and variants have clear states.

## Responsive behavior

-   [ ] The desktop layout reflows naturally.
-   [ ] The mobile navigation is easy to use.
-   [ ] Product cards remain readable.
-   [ ] No unintended horizontal overflow occurs.
-   [ ] Touch targets are sufficiently large.
-   [ ] Sticky controls do not obscure content.

## Accessibility

-   [ ] Text contrast meets WCAG 2.2 AA.
-   [ ] Keyboard focus is visible.
-   [ ] Icon-only controls have accessible names.
-   [ ] Forms have persistent labels.
-   [ ] Motion preferences are respected.
-   [ ] Errors and success states are announced.
-   [ ] Product imagery has appropriate alt text.

## Quality and performance

-   [ ] Images are optimized.
-   [ ] Layout shifts are minimized.
-   [ ] Animations are restrained.
-   [ ] No important content depends on hover.
-   [ ] Empty, loading and error states are designed.
-   [ ] Checkout and delivery information are transparent.

# 18. Implementation priorities

Use the following order to preserve design quality and avoid polishing
decorative details before the core shopping experience works.

## Priority 1 --- Brand foundation

-   Confirm brand name, logo and brand voice.
-   Approve the Midnight Gold Patisserie direction.
-   Finalize the core color palette.
-   Select display and body fonts.
-   Define spacing, border and button tokens.
-   Establish the photography art direction.

## Priority 2 --- Core shopping structure

-   Define announcement bar and responsive header.
-   Design homepage hero.
-   Design category discovery.
-   Design product cards and product grid.
-   Design product detail page.
-   Design cart and checkout experience.

## Priority 3 --- Trust and supporting content

-   Add accurate delivery and service information.
-   Add ingredients and allergen presentation.
-   Design verified review presentation.
-   Design promotional campaign module.
-   Design newsletter and footer.

## Priority 4 --- Interaction polish

-   Define hover and focus states.
-   Define add-to-cart feedback.
-   Define navigation drawer and search behavior.
-   Define wishlist and filter behavior.
-   Add restrained motion and reduced-motion behavior.

## Priority 5 --- Validation

-   Review desktop, tablet and mobile.
-   Test contrast and keyboard access.
-   Test realistic product content and image crops.
-   Review empty, error and loading states.
-   Validate performance and content clarity.

------------------------------------------------------------------------

# Final design decision

The recommended design direction is:

**MIDNIGHT GOLD PATISSERIE**

A premium, dark editorial dessert storefront with: - Midnight and
charcoal backgrounds. - Champagne-gold accents. - Elegant serif display
typography. - Clean sans-serif UI typography. - Dramatic, warm-lit
dessert photography. - Fine gold framing and restrained ornamental
details. - A strong hero and curated signature product collection. -
Clear product pricing and shopping actions. - Trustworthy delivery,
ingredient and allergen information. - Responsive layouts that
prioritize mobile usability. - Subtle, accessible motion.

The uploaded reference should guide the mood, contrast, photography and
editorial composition. It should not dictate exact dimensions, source
assets, brand identity or unverified interactions.

**Design acceptance condition:** The design is ready for implementation
only when the brand assets, final font pairing, color contrast,
responsive page layouts, product-card anatomy, product detail
experience, cart flow and key interaction states have been reviewed and
approved.

------------------------------------------------------------------------

**End of DESIGN.md**
