import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  MerchantContactNote,
  PolicyPageShell,
  PolicySection,
  useMerchantIdentity,
} from '../../components/storefront/PolicyPageShell';

export function PrivacyPolicyPage() {
  const { brandName, legalName, contactEmail, hasRealEmail, businessAddress } = useMerchantIdentity();

  useEffect(() => {
    document.title = `Privacy Policy — ${brandName}`;
    window.scrollTo(0, 0);
  }, [brandName]);

  return (
    <PolicyPageShell
      eyebrow="Legal & Data Protection"
      title="Privacy Policy"
      subtitle={`How ${brandName} collects, uses, safeguards, and processes personal information when you browse our online patisserie, customize cakes, and complete orders.`}
    >
      <PolicySection number="1" title="Scope & Data Controller">
        <p>
          This Privacy Policy explains how <strong>{legalName}</strong> (operating <strong>{brandName}</strong> at{' '}
          <span className="text-ivory">https://bitebliss-tawny.vercel.app</span>) collects, stores, and protects
          information provided by visitors, registered customers, and gift recipients across our online cake-ordering
          storefront.
        </p>
        <p>
          By creating an account, subscribing to patisserie notes, or placing an order, you acknowledge the data practices
          described in this policy.
        </p>
      </PolicySection>

      <PolicySection number="2" title="Information We Collect">
        <p>We collect only the information reasonably required to prepare, personalize, bill, and deliver your orders:</p>
        <ul className="list-disc pl-5 space-y-2 text-cream">
          <li>
            <strong>Account &amp; Identity Data:</strong> Full name, email address, phone number, and authentication
            identifiers managed through Supabase Auth.
          </li>
          <li>
            <strong>Delivery &amp; Recipient Details:</strong> Recipient name, phone number, street address, city, state,
            PIN code, delivery landmark, and selected scheduled delivery slot or self-pickup preference.
          </li>
          <li>
            <strong>Custom Cake &amp; Order Preferences:</strong> Selected cake weight, flavour, egg/eggless preference,
            inscribed cake message text, custom instructions, and reference photo uploads (where photo cakes are
            supported).
          </li>
          <li>
            <strong>Order &amp; Transaction Metadata:</strong> Order numbers, invoice numbers, item snapshots, tax
            details, payment status, Razorpay Order IDs, and Payment/Refund reference IDs returned by our payment
            processor.
          </li>
          <li>
            <strong>Newsletter Consent:</strong> Email address submitted voluntarily with explicit checkbox consent in our
            website footer.
          </li>
        </ul>
      </PolicySection>

      <PolicySection number="3" title="How We Use Personal Information">
        <ul className="list-disc pl-5 space-y-2 text-cream">
          <li>To authenticate your customer account and safeguard saved addresses and order history.</li>
          <li>To bake, customize, verify, dispatch, or prepare self-pickup for cakes and bakery items.</li>
          <li>To verify online transactions server-side, prevent fraud, generate receipts/invoices, and process approved refunds.</li>
          <li>To communicate order confirmations, preparation milestones, delivery updates, and customer support responses.</li>
          <li>To maintain statutory tax, accounting, and food-safety traceability records as required under applicable Indian law.</li>
        </ul>
      </PolicySection>

      <PolicySection number="4" title="Payment Processing & Financial Data Security">
        <p>
          Online payments on {brandName} are processed through <strong>Razorpay</strong> (where online payment gateway
          checkout is enabled) and cash-on-delivery collections (where COD is enabled).
        </p>
        <p>
          <strong>{brandName} never stores or has access to your full debit/credit card numbers, CVV, ATM PINs, UPI
          PINs, or internet banking credentials.</strong> Sensitive card and payment instrument details are entered
          directly into Razorpay&apos;s encrypted checkout interface and verified via server-side HMAC-SHA256 signatures.
        </p>
      </PolicySection>

      <PolicySection number="5" title="Cookies, Local Storage & Session Persistence">
        <p>
          We use essential browser storage solely to maintain authenticated user sessions, persist cart/wishlist state
          during shopping, and cache public catalogue metadata for fast storefront performance. We do not sell customer
          data to third-party advertising networks.
        </p>
        <p>
          Any optional third-party analytics or marketing tools, if introduced in the future, will be governed by{' '}
          <span className="text-gold-light">[Optional Cookie / Analytics Disclosure — Update if enabled]</span>.
        </p>
      </PolicySection>

      <PolicySection number="6" title="Data Sharing & Trusted Service Providers">
        <p>We share necessary order information strictly on a need-to-know basis with:</p>
        <ul className="list-disc pl-5 space-y-2 text-cream">
          <li>
            <strong>Supabase:</strong> Secure cloud database, authentication, and image storage infrastructure.
          </li>
          <li>
            <strong>Razorpay:</strong> Authorized payment gateway for UPI, card, wallet, and netbanking authorization,
            verification, and refund settlement.
          </li>
          <li>
            <strong>Authorized Kitchen &amp; Delivery Personnel:</strong> Internal bakery staff and assigned delivery
            personnel solely to prepare and hand over your order.
          </li>
          <li>
            <strong>Regulatory Authorities:</strong> Tax, food safety, or law-enforcement authorities only when legally
            mandated.
          </li>
        </ul>
      </PolicySection>

      <PolicySection number="7" title="Data Retention, Customer Rights & Grievance Officer">
        <p>
          Authenticated customers can review and update their profile details and saved delivery addresses anytime in the{' '}
          <Link to="/account/profile" className="text-gold-light underline hover:text-gold">
            Account Profile
          </Link>{' '}
          section. Transactional order and invoice records are retained for{' '}
          <span className="text-gold-light">[Retention Period — e.g., as required by applicable Indian tax &amp; commercial law]</span>.
        </p>
        <p>
          To request access, correction, or deletion of personal data (subject to statutory billing retention rules), or
          to raise a privacy concern, please contact our designated Grievance Officer:
        </p>
        <div className="rounded-xl bg-midnight/80 border border-gold-border/70 p-4 text-xs sm:text-sm space-y-1">
          <p>
            <span className="text-taupe">Grievance Officer: </span>
            <span className="text-gold-light">[Grievance Officer Name &amp; Designation]</span>
          </p>
          <p>
            <span className="text-taupe">Contact Email: </span>
            {hasRealEmail ? (
              <a href={`mailto:${contactEmail}`} className="text-gold-light underline">
                {contactEmail}
              </a>
            ) : (
              <span className="text-gold-light">{contactEmail}</span>
            )}
          </p>
          <p>
            <span className="text-taupe">Office Address: </span>
            <span>{businessAddress}</span>
          </p>
          <p>
            <span className="text-taupe">Response SLA: </span>
            <span className="text-gold-light">[Acknowledgement &amp; Resolution Timeline Placeholder]</span>
          </p>
        </div>
      </PolicySection>

      <MerchantContactNote />
    </PolicyPageShell>
  );
}
