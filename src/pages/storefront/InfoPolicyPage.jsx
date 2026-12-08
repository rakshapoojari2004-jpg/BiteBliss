import { ContactUsPage } from './ContactUsPage';
import { PrivacyPolicyPage } from './PrivacyPolicyPage';
import { RefundPolicyPage } from './RefundPolicyPage';
import { ShippingDeliveryPolicyPage } from './ShippingDeliveryPolicyPage';
import { TermsAndConditionsPage } from './TermsAndConditionsPage';

/**
 * Backward-compatible wrapper preserved in case external routes reference InfoPolicyPage.
 */
export function InfoPolicyPage({ page }) {
  switch (page) {
    case 'privacy':
      return <PrivacyPolicyPage />;
    case 'refund':
      return <RefundPolicyPage />;
    case 'delivery':
      return <ShippingDeliveryPolicyPage />;
    case 'contact':
      return <ContactUsPage />;
    case 'terms':
    default:
      return <TermsAndConditionsPage />;
  }
}
