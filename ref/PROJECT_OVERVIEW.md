# PROJECT OVERVIEW

## Bite & Bliss --- Luxury Bakery E-commerce Website

**Document status:** Requirements planning baseline\
**Version:** 1.0\
**Business type:** Single-brand bakery store\
**Primary market:** India (initially a defined local delivery area)\
**Design direction:** Midnight Gold Patisserie --- luxury dark and gold

------------------------------------------------------------------------

## 1. Project Summary

Bite & Bliss is a single-brand e-commerce website for selling the
business's own bakery products: cakes, pastries, cupcakes, brownies and
desserts. Customers will be able to browse products, search and filter
the catalogue, place standard or customized orders, choose available
delivery or pickup options, pay online or by Cash on Delivery, and track
orders.

The business will manage its own products and inventory. An
administration area will support product, category, stock, order,
customer, payment, coupon, delivery and invoice management, along with
sales reporting. Staff access will be organized around operational
responsibilities.

The first release is intended to serve customers within a local delivery
area in India. Expansion to other parts of India is a future business
goal, not an assumed launch capability.

### 1.1 Project vision

Create an elegant, convenient and reliable online bakery shopping
experience that makes it easy to order everyday desserts and
special-occasion cakes, including personalized cakes.

### 1.2 Main objectives

-   Establish Bite & Bliss as a recognizable online bakery brand.
-   Present bakery products through an attractive, easy-to-browse
    catalogue.
-   Support standard orders, pre-orders and customized cake requests.
-   Provide a clear cart, checkout, payment and order-tracking journey.
-   Help staff manage stock, preparation, order processing and delivery.
-   Provide administrators with operational controls and useful sales
    information.
-   Build a responsive experience for desktop, tablet and mobile
    devices.

------------------------------------------------------------------------

## 2. Scope

### 2.1 In-scope capabilities

-   Responsive customer-facing e-commerce website.
-   Product catalogue for cakes, pastries, cupcakes, brownies and
    desserts.
-   Product categories, search and filters.
-   Customer registration, login, accounts and guest checkout.
-   Wishlist and shopping cart.
-   Standard product ordering and custom cake ordering.
-   Cake weight, flavour, eggless, message and photo-cake options where
    applicable.
-   Pre-orders and scheduled delivery selection.
-   Online payment and Cash on Delivery.
-   Order confirmation, notifications and order tracking.
-   Product reviews and ratings.
-   Coupons, discounts and seasonal offers.
-   Customer support/chat.
-   Admin dashboard and role-based staff functions.
-   Product, category, inventory, order, customer, payment and coupon
    management.
-   Delivery management, sales reports and invoice generation.
-   Order receipts, downloadable invoices and payment records.
-   Support for GST invoice details, subject to confirmation of the
    business's GST registration and applicable requirements.

### 2.2 Out of scope or not yet committed

-   Nationwide delivery at launch.
-   A native Android or iOS application.
-   A multi-vendor or multi-brand marketplace.
-   A final delivery operating model beyond the stated preference for
    own delivery and customer pickup.
-   A confirmed GST registration status or finalized tax configuration.
-   A confirmed production hosting, deployment, domain, backup or
    monitoring arrangement.
-   Any additional technology beyond the preferences listed in Section
    12.

------------------------------------------------------------------------

## 3. Business Model and Operating Approach

  -----------------------------------------------------------------------
  Area                                Requirement
  ----------------------------------- -----------------------------------
  Store model                         Single-brand store

  Product ownership                   Bite & Bliss sells its own bakery
                                      products

  Inventory                           Business-owned inventory

  Order types                         Standard product orders, customized
                                      cake orders and pre-orders

  Fulfilment                          Own delivery is preferred; customer
                                      pickup is also required

  Delivery timing                     Scheduled delivery should be
                                      supported

  Promotions                          Seasonal offers, coupons and
                                      discounts

  Initial market                      Local delivery area in India

  Future market                       Potential expansion across India
  -----------------------------------------------------------------------

The website should not assume that every product is available for
immediate dispatch. Product availability, preparation lead time, order
cut-off rules and delivery slots need to be configurable or defined by
the business before launch.

------------------------------------------------------------------------

## 4. Products and Catalogue Structure

### 4.1 Confirmed product groups

-   Cakes
-   Pastries
-   Cupcakes
-   Brownies
-   Desserts

### 4.2 Suggested catalogue organization

The following is a proposed starting structure. The business can revise
it before products are entered.

  -----------------------------------------------------------------------
  Main category                       Suggested subcategories or
                                      attributes
  ----------------------------------- -----------------------------------
  Cakes                               Birthday cakes, anniversary cakes,
                                      wedding cakes, photo cakes, eggless
                                      cakes

  Pastries                            Chocolate, vanilla and fruit
                                      varieties

  Cupcakes                            Chocolate, vanilla and assorted
                                      varieties

  Brownies                            Chocolate and assorted varieties

  Desserts                            Other bakery desserts and sweet
                                      treats
  -----------------------------------------------------------------------

### 4.3 Product information

**Suggested product fields:**

-   Product name and description.
-   Category and optional subcategory.
-   Product images.
-   Price and applicable variants.
-   Availability or stock status.
-   Preparation time or pre-order requirement, where relevant.
-   Customization options, where relevant.
-   Ingredients, allergen and storage information, if supplied and
    verified by the business.

Prices, ingredients, allergens, shelf life and nutritional claims must
be provided or approved by the business; they should not be invented by
the website team.

------------------------------------------------------------------------

## 5. Target Customers

The intended customer groups are:

-   People ordering birthday cakes and treats.
-   Couples celebrating anniversaries and other occasions.
-   Families.
-   Students.
-   Wedding customers.
-   People celebrating special occasions.

The customer experience should make occasion-based discovery and
customization straightforward without making the standard shopping
journey complicated.

------------------------------------------------------------------------

## 6. Customer-Facing Functional Requirements

### 6.1 Account and access

**Confirmed:** - Customer registration and login. - Customer accounts. -
Guest checkout.

**Suggested behaviour:** - Allow customers to review their profile and
order history. - Explain which order details are required for guest
checkout. - Provide a secure account recovery process.

### 6.2 Product discovery

**Confirmed:** - Product catalogue. - Product search and filters. -
Product categories.

**Suggested filters:** category, price range, flavour, eggless
availability, occasion and availability, where the relevant product data
exists.

### 6.3 Wishlist and cart

**Confirmed:** - Wishlist. - Shopping cart.

**Suggested behaviour:** - Let customers add and remove products. - Show
selected variants and customizations clearly. - Show item totals and the
order subtotal. - Recheck availability and price before order placement.

### 6.4 Custom cake ordering

**Confirmed customization requirements:** - Cake weight options: 0.5 kg,
1 kg and 2 kg. - Flavour selection. - Eggless cake option. - Cake
message customization. - Photo cake ordering. - Birthday and anniversary
cake ordering.

**Suggested workflow:** 1. Customer selects a cake or custom cake
option. 2. Customer chooses the available weight and flavour. 3.
Customer selects eggless, if offered for that product. 4. Customer
enters a cake message, if required. 5. For photo cakes, customer
provides the required image through a defined upload process. 6.
Customer selects an available date and delivery or pickup option. 7.
Website displays the customization summary and final price before
checkout.

The business must define which products support each option,
customization price differences, image-file rules, minimum preparation
time and order cut-off times.

### 6.5 Checkout and orders

**Confirmed:** - Guest checkout. - Online payment. - Cash on Delivery. -
Scheduled delivery. - Customer pickup. - Order tracking. - Order
notifications.

**Suggested checkout information:** - Customer name and contact
details. - Delivery address or pickup selection. - Selected delivery
date and available time slot, if offered. - Order notes, where
permitted. - Item, customization, delivery and payment summary. - Final
payable amount and order confirmation.

The business must define delivery areas, delivery charges, time slots,
cancellation rules, refund rules and order cut-off times.

### 6.6 Reviews, promotions and support

**Confirmed:** - Product reviews and ratings. - Coupons and discounts. -
Seasonal offers. - Customer support/chat. - Personalized
recommendations.

**Suggested controls:** - Define whether reviews are limited to
customers with completed orders. - Define coupon validity, usage limits
and eligibility. - Make promotional prices and coupon effects clear
before payment. - Base personalized recommendations on available product
and customer interaction data, subject to an appropriate privacy
approach.

------------------------------------------------------------------------

## 7. Payment Requirements

### 7.1 Confirmed payment preferences

-   UPI.
-   Google Pay.
-   PhonePe.
-   Debit cards.
-   Credit cards.
-   Net banking.
-   Cash on Delivery.

**Preferred payment gateway:** Razorpay (written in the questionnaire as
"Razor pay").

The gateway's actual supported payment methods, account eligibility,
fees, settlement process and integration requirements must be verified
during implementation.

### 7.2 Suggested payment behaviour

-   Show payment status against each order.
-   Record payment reference details returned by the gateway.
-   Handle successful, failed, pending and cancelled payment outcomes.
-   Avoid marking an order as paid until payment confirmation is
    received.
-   Record Cash on Delivery as a separate payment method and track
    collection status.
-   Provide customers with an order receipt and relevant payment
    information.

------------------------------------------------------------------------

## 8. Delivery, Pickup and Fulfilment

### 8.1 Confirmed preferences

-   Own delivery staff are preferred.
-   Scheduled delivery is required.
-   Customer pickup is required.
-   Delivery management is an admin requirement.

The questionnaire also says "Own delivery / decide later"; therefore,
the final delivery operating model is **partly undecided**. Own delivery
is the current preference, not a fully finalized operational commitment.

### 8.2 Suggested fulfilment workflow

1.  Order is received.
2.  Order handler verifies order details and payment status.
3.  Bakery staff prepare the products.
4.  Manager or authorized staff updates preparation status.
5.  Order is assigned for delivery or marked for pickup.
6.  Delivery staff complete delivery, or customer collects the order.
7.  Order is marked completed.

**Decisions required:** delivery radius, serviceable postal codes,
delivery charges, delivery slots, preparation lead times, pickup
location, failed-delivery handling and delivery status definitions.

------------------------------------------------------------------------

## 9. Admin Dashboard and Management Requirements

### 9.1 Confirmed admin features

-   Admin dashboard.
-   Product management.
-   Category management.
-   Inventory management.
-   Order management.
-   Customer management.
-   Payment management.
-   Coupon management.
-   Sales reports.
-   Delivery management.
-   Invoice generation.

### 9.2 Suggested dashboard information

-   New, active and completed orders.
-   Orders awaiting payment or preparation.
-   Low-stock products.
-   Sales summaries for a selected period.
-   Upcoming scheduled orders.
-   Delivery and pickup workload.
-   Coupon usage.

The exact reports, metrics, export formats and access permissions should
be agreed before development.

### 9.3 Inventory management

Inventory management is required. The business should decide whether
stock is tracked as finished products, ingredients, or both. The initial
system should at minimum support product availability and stock updates.
Ingredient-level recipes and stock deduction are optional extensions
unless specifically approved.

------------------------------------------------------------------------

## 10. Staff Roles and Access

The following roles are confirmed by the questionnaire. Role-specific
permissions below are suggested and should be approved by the business.

  -----------------------------------------------------------------------
  Role                    Responsibility          Suggested access
  ----------------------- ----------------------- -----------------------
  Admin                   Manage the entire       Full system and staff
                          website                 access

  Manager                 Manage products, stock  Product, inventory and
                          and orders              order operations;
                                                  relevant reports

  Bakery staff            Prepare cakes, pastries View assigned
                          and desserts            preparation details and
                                                  update preparation
                                                  status

  Order handler           Verify and process      View and process
                          customer orders         orders; update order
                                                  status

  Delivery staff          Deliver products to     View assigned
                          customers               deliveries and update
                                                  delivery status
  -----------------------------------------------------------------------

Staff should only see the information needed for their work.
Administrative actions and sensitive payment information should be
restricted to authorized roles.

------------------------------------------------------------------------

## 11. GST, Invoices and Records

### 11.1 Current status

**Undecided:** GST registration status is not yet known.

### 11.2 Confirmed website requirements

-   Support GST invoices.
-   Generate order receipts.
-   Allow invoice downloads.
-   Maintain payment records.
-   Generate invoices through the admin area.

### 11.3 Important qualification

The website should be designed to accommodate the business's confirmed
tax configuration, but it must not assume that the business is
GST-registered. GSTIN, tax rates, invoice numbering, tax breakdowns and
invoice wording must be configured only after the business confirms its
registration status and obtains appropriate tax guidance.

------------------------------------------------------------------------

## 12. Technical Preferences

The questionnaire lists these preferred technologies:

  Layer / service              Preference          Status
  ---------------------------- ------------------- ---------------------
  Frontend                     React + Vite        Selected preference
  Backend                      Node.js + Express   Selected preference
  Database / backend service   Supabase            Selected preference

These are planning preferences, not a completed technical architecture.
The exact Supabase services to use, authentication approach, file
storage, database schema, payment integration, hosting and deployment
arrangement remain to be designed and validated.

No code or development prompt is included in this document.

------------------------------------------------------------------------

## 13. Design Direction --- Midnight Gold Patisserie

This section carries forward the previously established Step 2 visual
direction. No change to that direction was specified.

### 13.1 Design concept

A premium, elegant bakery storefront using a dark editorial style with
refined gold accents. The experience should feel luxurious and
appetizing while remaining easy to use for shopping.

### 13.2 Visual principles

-   Deep charcoal and near-black surfaces.
-   Champagne or muted gold for selected accents and highlights.
-   High-quality dessert and cake photography.
-   Elegant serif typography for prominent headings.
-   Clean sans-serif typography for navigation, product details and
    controls.
-   Spacious layouts and clear visual hierarchy.
-   Restrained shadows and subtle transitions.
-   Strong readability and clear purchase actions.

### 13.3 Suggested palette

These are suggested starting values, not mandatory final brand
specifications.

  Use                     Suggested colour
  ----------------------- ------------------
  Main background         `#111111`
  Secondary surface       `#1B1B1B`
  Elevated card surface   `#242424`
  Gold accent             `#C8A45D`
  Light gold highlight    `#E2C98B`
  Main text               `#F5F1E8`
  Secondary text          `#B9B4AA`
  Borders                 `#3A342A`

### 13.4 Suggested page structure

1.  Header with Bite & Bliss branding and primary navigation.
2.  Hero section with a featured cake or dessert and a clear shopping
    action.
3.  Featured products or weekly special.
4.  Main product categories.
5.  Signature products / best sellers.
6.  Benefits and service information.
7.  Seasonal promotion banner.
8.  Occasion or custom cake feature.
9.  Customer reviews.
10. Delivery and pickup information.
11. Newsletter or promotional signup, if the business wants it.
12. Footer with contact, policies and social links.

The exact layout and section order can be refined during interface
design. The design must adapt cleanly to mobile screens, with accessible
navigation and usable product cards.

### 13.5 Accessibility and usability

-   Maintain readable contrast on dark surfaces.
-   Do not use gold alone to communicate errors or status.
-   Provide clear labels and validation messages for forms.
-   Support keyboard navigation and visible focus states.
-   Provide meaningful alternative text for product images.
-   Make buttons and touch targets comfortable to use on mobile.
-   Keep checkout steps clear and avoid unnecessary friction.

------------------------------------------------------------------------

## 14. Non-Functional Requirements

These are recommended quality requirements and should be validated
during design and testing.

### 14.1 Responsiveness

The website should provide a consistent, usable experience on desktop,
tablet and mobile.

### 14.2 Security and privacy

-   Protect customer accounts and personal information.
-   Use secure authentication and access control.
-   Restrict staff permissions by role.
-   Use the payment gateway's approved secure payment flow.
-   Do not store sensitive card details in the website database.
-   Define privacy, data retention and customer communication practices.

### 14.3 Reliability and data integrity

-   Prevent accidental duplicate order creation where practical.
-   Preserve accurate order, payment and inventory records.
-   Validate product availability and price at checkout.
-   Handle payment interruptions and failed requests clearly.
-   Back up important business data using an agreed operational process.

### 14.4 Performance

-   Optimize product images.
-   Keep catalogue and checkout pages responsive.
-   Avoid unnecessary animations that slow down shopping or reduce
    accessibility.

### 14.5 Maintainability

-   Keep product, category, promotion and delivery settings manageable
    by authorized staff.
-   Document important business rules and administrative processes.
-   Keep the system structure suitable for future growth.

------------------------------------------------------------------------

## 15. Business Rules to Define

The following rules are not fully specified and must be decided by the
business:

1.  Local delivery area and serviceable postal codes.
2.  Delivery fees and any free-delivery threshold.
3.  Available delivery slots and cut-off times.
4.  Minimum lead time for standard and customized cakes.
5.  Cancellation, modification, refund and failed-delivery policies.
6.  Product stock rules and whether ingredients are tracked.
7.  Customization availability and additional charges.
8.  Photo upload file types, size limits and handling.
9.  Coupon rules, expiry dates and usage limits.
10. Review eligibility and moderation.
11. Customer support contact channels and operating hours.
12. Whether customer accounts are required for particular order types.
13. GST registration status and approved invoice configuration.
14. Product ingredients, allergen disclosures and storage information.
15. Final delivery model and staff operating procedures.

------------------------------------------------------------------------

## 16. Suggested Order Lifecycle

The following is a suggested workflow for discussion, not a finalized
business policy:

**Placed → Confirmed → Preparing → Ready for delivery / Ready for pickup
→ Out for delivery (delivery orders only) → Completed**

Additional exception states should be defined for cancelled orders,
failed payments, refunds, rejected orders and unsuccessful deliveries.
The business should approve the final status names and who is permitted
to change them.

------------------------------------------------------------------------

## 17. Suggested Priorities for the Initial Release

### Priority 1 --- Core shopping and order operations

-   Responsive website and brand presentation.
-   Product catalogue, categories, search and filters.
-   Product details and availability.
-   Customer registration/login and guest checkout.
-   Cart and checkout.
-   Online payment and Cash on Delivery.
-   Standard order management.
-   Basic inventory management.
-   Delivery scheduling and customer pickup.
-   Admin dashboard.

### Priority 2 --- Bakery-specific experience

-   Custom cake ordering.
-   Weight and flavour selection.
-   Eggless options and cake messages.
-   Photo cake requests.
-   Pre-orders and preparation lead times.
-   Order notifications and tracking.
-   Delivery staff workflow.

### Priority 3 --- Engagement and business reporting

-   Wishlist.
-   Reviews and ratings.
-   Coupons and seasonal offers.
-   Customer support/chat.
-   Personalized recommendations.
-   Expanded sales reports and invoice features.

This priority grouping is a suggested release strategy. The business may
change it based on budget, time and operational needs.

------------------------------------------------------------------------

## 18. Acceptance Criteria

The project can be considered ready for an initial business acceptance
review when:

-   Customers can browse the confirmed product categories on desktop and
    mobile.
-   Customers can search and filter products.
-   Customers can add products to a cart and complete a valid checkout.
-   Guest checkout and customer accounts work as agreed.
-   Supported payment methods show accurate payment outcomes.
-   Cash on Delivery orders are recorded distinctly.
-   Customers can select an available delivery or pickup option.
-   Custom cake options work for products configured to support them.
-   Customers can receive order confirmation and view order status.
-   Authorized staff can manage products, categories, stock and orders.
-   Staff access is limited according to approved roles.
-   Admin users can manage coupons, delivery and invoice generation.
-   Order receipts and payment records are available.
-   GST invoice behaviour matches the business's confirmed registration
    and tax configuration.
-   The dark-and-gold design remains readable, accessible and usable on
    mobile.

------------------------------------------------------------------------

## 19. Confirmed, Suggested and Undecided Requirements

### 19.1 Confirmed by the questionnaire

-   Brand: Bite & Bliss.
-   Single-brand store.
-   Product groups: cakes, pastries, cupcakes, brownies and desserts.
-   Target customer groups listed in Section 5.
-   Initial local service in India, with future expansion planned.
-   Midnight Gold Patisserie luxury dark-and-gold design direction.
-   Own products and own inventory.
-   Responsive website for desktop, tablet and mobile.
-   Customer catalogue, search, filters, cart, wishlist, accounts, guest
    checkout, payments, order tracking, reviews, coupons, notifications,
    custom ordering and support.
-   Admin dashboard and the management functions in Section 9.
-   Staff roles listed in Section 10.
-   UPI, Google Pay, PhonePe, cards, net banking and Cash on Delivery as
    desired payment methods.
-   Razorpay as the preferred payment gateway.
-   Scheduled delivery and customer pickup.
-   Custom cake options listed in Section 6.4.
-   Order receipts, downloadable invoices and payment records.
-   React + Vite, Node.js + Express and Supabase as technology
    preferences.

### 19.2 Suggested in this document

-   Initial catalogue subcategories and product data fields.
-   Detailed customer and staff workflows.
-   Suggested admin dashboard metrics.
-   Role-specific permissions.
-   Suggested order lifecycle and release priorities.
-   Design colour values and page-section structure.
-   Security, privacy, performance, accessibility and reliability
    expectations.
-   Business rules and operational controls that should be defined
    before launch.

### 19.3 Undecided or requiring confirmation

-   Exact local delivery area and future expansion schedule.
-   Whether own delivery will be the final operating model.
-   Delivery charges, delivery slots and serviceability rules.
-   Pickup location and process.
-   GST registration status and final tax configuration.
-   Product prices, ingredients, allergens, preparation times and stock
    policy.
-   Custom cake pricing and minimum lead times.
-   Cancellation, refund and order modification policies.
-   Final hosting, domain, deployment, backups and monitoring.
-   Detailed Supabase architecture and the exact services to use.
-   Customer support channels and operating hours.

------------------------------------------------------------------------

## 20. Conclusion

Bite & Bliss is planned as a luxury, single-brand bakery e-commerce
website focused on cakes and desserts, with a strong special-occasion
and customization experience. The project combines a premium Midnight
Gold Patisserie visual identity with practical online shopping, order
processing, inventory, staff and delivery management.

The requirements in this document form a planning baseline. Confirmed
requirements should guide the next design and analysis stages. Suggested
requirements should be reviewed with the business, and undecided items
should be resolved before they are treated as implementation
commitments.

**Document end --- PROJECT_OVERVIEW.md**
