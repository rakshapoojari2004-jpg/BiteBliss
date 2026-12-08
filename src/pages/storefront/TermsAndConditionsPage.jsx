import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  MerchantContactNote,
  PolicyPageShell,
  PolicySection,
  useMerchantIdentity,
} from '../../components/storefront/PolicyPageShell';

export function TermsAndConditionsPage() {
  const { settings, brandName, legalName, fssaiNumber, gstDisplay } = useMerchantIdentity();
  const currencyCode = settings?.currency_code || 'INR';
  const currencySymbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    document.title = `Terms & Conditions — ${brandName}`;
    window.scrollTo(0, 0);
  }, [brandName]);

  return (
    <PolicyPageShell
      eyebrow="Terms of Service"
      title="Terms & Conditions"
      subtitle={`Rules governing website access, custom cake ordering, pricing, payments, and fulfilment on ${brandName}.`}
    >
      <PolicySection number="1" title="Acceptance of Terms & Merchant Identity">
        <p>
          Welcome to <strong>{brandName}</strong>. This website is owned and operated by <strong>{legalName}</strong>.
          By accessing our storefront, registering an account, or placing an order for cakes, pastries, cupcakes,
          brownies, or desserts, you agree to be bound by these Terms &amp; Conditions along with our{' '}
          <Link to="/privacy-policy" className="text-gold-light underline hover:text-gold">
            Privacy Policy
          </Link>
          ,{' '}
          <Link to="/refund-policy" className="text-gold-light underline hover:text-gold">
            Refund &amp; Cancellation Policy
          </Link>
          , and{' '}
          <Link to="/shipping-policy" className="text-gold-light underline hover:text-gold">
            Shipping &amp; Delivery Policy
          </Link>
          .
        </p>
        <div className="rounded-xl bg-midnight/80 border border-gold-border/70 p-4 text-xs sm:text-sm space-y-1">
          <p>
            <span className="text-taupe">Merchant Entity: </span>
            <span className="text-ivory">{legalName}</span>
          </p>
          <p>
            <span className="text-taupe">FSSAI Registration: </span>
            <span className="text-ivory">{fssaiNumber}</span>
          </p>
          <p>
            <span className="text-taupe">Tax Registration: </span>
            <span className="text-ivory">{gstDisplay}</span>
          </p>
        </div>
      </PolicySection>

      <PolicySection number="2" title="Eligibility & Customer Accounts">
        <p>
          You must be legally competent to enter into a binding contract under the Indian Contract Act, 1872 (or ordering
          under a parent/guardian&apos;s supervision) to place orders on {brandName}.
        </p>
        <p>
          You are responsible for maintaining the confidentiality of your account credentials and providing accurate
          delivery addresses, recipient contact details, and allergy/customization notes during checkout.
        </p>
      </PolicySection>

      <PolicySection number="3" title="Bakery Products, Handcrafted Variations & Allergens">
        <ul className="list-disc pl-5 space-y-2 text-cream">
          <li>
            <strong>Artisanal Preparation:</strong> All cakes and desserts are handcrafted to order. Subtle variations in
            piping, chocolate garnishes, glaze finish, and colour shade from product photography are natural characteristics
            of fresh patisserie craft.
          </li>
          <li>
            <strong>Cake Customizations &amp; Photo Cakes:</strong> Custom inscriptions, flavour selections, and uploaded
            reference images must not contain offensive, unlawful, or third-party copyright-infringing material.{' '}
            {brandName} reserves the right to decline unsuitable customization requests and contact the customer for an
            alternative.
          </li>
          <li>
            <strong>Allergen &amp; Dietary Notice:</strong> Bakery items are prepared in a kitchen environment that may
            handle dairy, wheat/gluten, eggs, soy, peanuts, and tree nuts. Even when selecting an eggless option,{' '}
            <span className="text-gold-light">[Allergen &amp; Trace Cross-Contact Policy — Confirm kitchen controls]</span>.
            Customers with severe food allergies should contact support before ordering.
          </li>
          <li>
            <strong>Freshness &amp; Storage:</strong> Please follow storage and refrigeration instructions shown on product
            detail pages upon delivery or pickup.
          </li>
        </ul>
      </PolicySection>

      <PolicySection number="4" title="Pricing, Taxes & Server-Side Verification">
        <p>
          All prices on {brandName} are displayed in <strong>{currencyCode} ({currencySymbol})</strong>. When you place
          an order, product unit prices, variant adjustments, coupon discounts, applicable delivery charges, and taxes (GST
          where registered and enabled) are strictly recalculated and verified on our backend servers before order or
          payment confirmation.
        </p>
        <p>
          In the event of an obvious pricing, typographical, or stock discrepancy prior to dispatch, {brandName} reserves
          the right to cancel or hold the affected order and coordinate an appropriate resolution or refund with you.
        </p>
      </PolicySection>

      <PolicySection number="5" title="Payments, Order Acceptance & Fulfilment">
        <ul className="list-disc pl-5 space-y-2 text-cream">
          <li>
            <strong>Online Payments (Razorpay):</strong> Where online checkout is active, payments are processed via
            Razorpay (UPI, Google Pay, PhonePe, Debit/Credit Cards, Netbanking, or other Razorpay-supported methods).
            An online order becomes eligible for preparation only after server-side signature and payment verification.
          </li>
          <li>
            <strong>Cash on Delivery (COD):</strong> Available only when COD is enabled by {brandName} in store settings
            and for eligible order amounts/zones.{' '}
            <span className="text-gold-light">[COD Verification / Order Limit Terms — If applicable]</span>.
          </li>
          <li>
            <strong>Order Confirmation:</strong> Placement of an order creates a purchase request (`Placed` status).
            Acceptance and preparation depend on live stock availability, serviceable postal-code rules, and scheduled slot
            cut-off windows.
          </li>
        </ul>
      </PolicySection>

      <PolicySection number="6" title="Intellectual Property & Limitation of Liability">
        <p>
          All brand trademarks, the {brandName} emblem, product photography, descriptions, and website UI assets remain
          the intellectual property of {legalName}. Unauthorized reproduction or commercial scraping is prohibited.
        </p>
        <p>
          To the maximum extent permitted by law, {legalName}&apos;s aggregate liability for any order-related claim shall
          not exceed the total amount paid by the customer for the specific order in question.
        </p>
      </PolicySection>

      <PolicySection number="7" title="Governing Law & Dispute Resolution">
        <p>
          These Terms &amp; Conditions are governed by the laws of India. Any disputes arising out of or relating to
          orders placed on {brandName} shall be subject to the jurisdiction of competent courts in{' '}
          <span className="text-gold-light">[City, State, India — Insert Jurisdiction]</span>.
        </p>
      </PolicySection>

      <MerchantContactNote />
    </PolicyPageShell>
  );
}
