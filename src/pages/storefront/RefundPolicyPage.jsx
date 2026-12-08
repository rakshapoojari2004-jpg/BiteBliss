import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  MerchantContactNote,
  PolicyPageShell,
  PolicySection,
  useMerchantIdentity,
} from '../../components/storefront/PolicyPageShell';

export function RefundPolicyPage() {
  const { brandName } = useMerchantIdentity();

  useEffect(() => {
    document.title = `Refund & Cancellation Policy — ${brandName}`;
    window.scrollTo(0, 0);
  }, [brandName]);

  return (
    <PolicyPageShell
      eyebrow="Orders, Cancellations & Refunds"
      title="Refund & Cancellation Policy"
      subtitle={`Clear rules on when an online cake order can be cancelled, how perishable bakery items are handled, and how approved refunds are processed on ${brandName}.`}
    >
      <PolicySection number="1" title="Nature of Perishable Bakery Products">
        <p>
          All cakes, pastries, cupcakes, brownies, and custom celebration desserts at <strong>{brandName}</strong> are
          freshly baked and perishable food products prepared specifically for scheduled dates and customer
          customizations. Because ingredients and oven capacity are committed once an order enters preparation, strict
          cancellation rules apply.
        </p>
      </PolicySection>

      <PolicySection number="2" title="Order Cancellation Eligibility">
        <ul className="list-disc pl-5 space-y-2 text-cream">
          <li>
            <strong>Self-Service Cancellation (`Placed` Status):</strong> While an order remains in{' '}
            <code className="px-1.5 py-0.5 rounded bg-midnight border border-gold-border/70 text-gold-light text-xs">
              Placed
            </code>{' '}
            status (before bakery confirmation and preparation begin), authenticated customers may request cancellation
            directly from{' '}
            <Link to="/account/orders" className="text-gold-light underline hover:text-gold">
              Account &rarr; My Orders
            </Link>
            .
          </li>
          <li>
            <strong>Business Cancellation Cut-Off Window:</strong> For confirmed or custom orders, cancellation
            eligibility depends on the business cut-off rule:{' '}
            <span className="text-gold-light">
              [Cancellation Cut-Off Policy — e.g., Minimum X hours before scheduled delivery/pickup slot]
            </span>
            .
          </li>
          <li>
            <strong>Orders Already in Preparation or Out for Delivery:</strong> Once kitchen preparation, icing, custom
            photo printing, or dispatch has begun (`Confirmed`, `Preparing`, `Ready`, or `Out for Delivery`), orders are{' '}
            <span className="text-gold-light">
              [Post-Preparation Cancellation Policy — e.g., generally non-cancellable / subject to deduction]
            </span>
            .
          </li>
        </ul>
      </PolicySection>

      <PolicySection number="3" title="Refund Eligibility (Damaged, Incorrect, or Unfulfilled Orders)">
        <p>You may be eligible for a full or partial refund or replacement under the following circumstances:</p>
        <ul className="list-disc pl-5 space-y-2 text-cream">
          <li>
            <strong>Payment Captured Without Order Confirmation / Duplicate Debit:</strong> If an online payment was
            debited while order confirmation failed or a duplicate payment occurred, {brandName} reconciles the
            transaction against Razorpay records and initiates a refund for verified duplicate or unfulfilled charges.
          </li>
          <li>
            <strong>Wrong, Missing, or Damaged Item on Delivery:</strong> If an order arrives damaged in transit or differs
            materially from the confirmed items/customizations, please contact customer support within{' '}
            <span className="text-gold-light">[Reporting Window — e.g., X hours of delivery]</span> with your Order Number
            and clear photographs/unboxing evidence so our team can inspect the issue.
          </li>
          <li>
            <strong>Merchant-Initiated Cancellation:</strong> If {brandName} must cancel an order due to unforeseen
            operational constraints, ingredient unavailability, or unserviceable address conditions, any prepaid online
            amount will be refunded in full.
          </li>
          <li>
            <strong>Non-Refundable Scenarios:</strong>{' '}
            <span className="text-gold-light">
              [Non-Refundable Policy — e.g., Incorrect delivery address/phone provided by customer, recipient
              unavailability after attempted delivery, or post-delivery taste/aesthetic preferences when crafted per order]
            </span>
            .
          </li>
        </ul>
      </PolicySection>

      <PolicySection number="4" title="Refund Processing & Settlement Method">
        <ul className="list-disc pl-5 space-y-2 text-cream">
          <li>
            <strong>Online Payments (Razorpay):</strong> Approved refunds for UPI, cards, netbanking, or wallets are
            initiated back to the original payment source through Razorpay. Actual credit to your bank or card statement
            takes <span className="text-gold-light">[Refund Settlement Timeline — e.g., X–Y working days]</span>{' '}
            depending on your issuing bank or UPI provider.
          </li>
          <li>
            <strong>Cash on Delivery (COD) Orders:</strong> No online payment refund is triggered prior to cash
            collection. Where an approved adjustment applies after COD payment, settlement is handled via{' '}
            <span className="text-gold-light">[COD Refund Method Placeholder — e.g., bank transfer / store credit]</span>.
          </li>
          <li>
            <strong>Order Reference:</strong> Refund status for verified transactions can also be reviewed on your order
            detail page under{' '}
            <Link to="/account/orders" className="text-gold-light underline hover:text-gold">
              Order History
            </Link>{' '}
            or tracked via{' '}
            <Link to="/track-order" className="text-gold-light underline hover:text-gold">
              Track Order
            </Link>
            .
          </li>
        </ul>
      </PolicySection>

      <MerchantContactNote />
    </PolicyPageShell>
  );
}
