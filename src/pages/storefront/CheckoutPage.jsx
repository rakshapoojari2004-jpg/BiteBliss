import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, CreditCard, Lock, MapPin, ShieldCheck, Store, TicketPercent, Truck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { buildRpcOrderItems, placeCustomerOrder, previewCheckoutTotals } from '../../services/checkoutService';
import {
  buildRazorpayCheckoutOptions,
  createRazorpayOrder,
  loadRazorpayCheckoutScript,
  reportRazorpayFailure,
  verifyRazorpayPayment,
} from '../../services/paymentService';
import { fetchMyAddresses } from '../../services/customerService';
import { fetchPublicDeliveryConfig } from '../../services/storefrontService';
import { Button, Card, EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { FormField, Input, Select, Textarea } from '../../components/forms/FormControls';
import { RequiredCustomizationResolver } from '../../components/storefront/RequiredCustomizationResolver';
import { formatCurrency, getErrorMessage, getTodayLocalDateString } from '../../utils/formatters';

export function CheckoutPage() {
  const { isAuthenticated, profile, customerProfile } = useAuth();
  const { items, clearCart, updateCustomizations } = useCart();
  const { settings } = useStore();
  const toast = useToast();
  const navigate = useNavigate();

  const symbol = settings?.currency_symbol || '₹';

  const [loadingInit, setLoadingInit] = useState(true);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('new');
  const [deliveryConfig, setDeliveryConfig] = useState({ zones: [], slots: [] });

  // Customer info
  const [custName, setCustName] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custPhone, setCustPhone] = useState('');

  // Fulfilment & Address
  const [fulfilmentType, setFulfilmentType] = useState('delivery');
  const [addressForm, setAddressForm] = useState({
    recipient_name: '',
    phone: '',
    address_line_1: '',
    address_line_2: '',
    landmark: '',
    city: '',
    state: '',
    postal_code: '',
  });

  // Schedule & Notes
  const [scheduledDate, setScheduledDate] = useState(() => getTodayLocalDateString());
  const [slotId, setSlotId] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');

  // Coupon
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');

  // Server-authoritative preview
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');

  // Payment method ('cod' | 'razorpay')
  const codEnabled = settings?.cod_enabled !== false;
  const [paymentMethod, setPaymentMethod] = useState(() => (settings?.cod_enabled === false ? 'razorpay' : 'cod'));
  const [pendingOrder, setPendingOrder] = useState(null);
  const [paymentRetryMessage, setPaymentRetryMessage] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  useEffect(() => {
    if (!codEnabled && paymentMethod === 'cod') {
      setPaymentMethod('razorpay');
    }
  }, [codEnabled, paymentMethod]);

  useEffect(() => {
    if (settings?.delivery_enabled === false && settings?.pickup_enabled) {
      setFulfilmentType('pickup');
    }
  }, [settings?.delivery_enabled, settings?.pickup_enabled]);

  // Initialize customer details, addresses & delivery config
  useEffect(() => {
    document.title = `Checkout — ${settings?.store_name || 'Bite & Bliss'}`;
    let active = true;

    async function init() {
      setLoadingInit(true);
      try {
        const deliv = await fetchPublicDeliveryConfig().catch(() => ({ zones: [], slots: [] }));
        if (!active) return;
        setDeliveryConfig(deliv);
        if (deliv.slots.length > 0) {
          setSlotId((prev) => prev || deliv.slots[0].id);
        }

        if (customerProfile?.id || profile?.id) {
          setCustName(customerProfile?.full_name || profile?.full_name || '');
          setCustEmail(customerProfile?.email || profile?.email || '');
          setCustPhone(customerProfile?.phone || profile?.phone || '');
          const addrs = await fetchMyAddresses(customerProfile?.id || null, profile?.id || null).catch(() => []);
          if (!active) return;
          setSavedAddresses(addrs);
          const def = addrs.find((a) => a.is_default) || addrs[0];
          if (def) {
            setSelectedAddressId(def.id);
          }
        }
      } finally {
        if (active) setLoadingInit(false);
      }
    }

    init();
    return () => {
      active = false;
    };
  }, [
    customerProfile?.id,
    customerProfile?.full_name,
    customerProfile?.email,
    customerProfile?.phone,
    profile?.id,
    profile?.full_name,
    profile?.email,
    profile?.phone,
    settings?.store_name,
  ]);

  const effectiveAddress = useMemo(() => {
    if (fulfilmentType === 'pickup') return null;
    if (selectedAddressId !== 'new') {
      const found = savedAddresses.find((a) => a.id === selectedAddressId);
      if (found) {
        return {
          recipient_name: found.recipient_name,
          phone: found.phone,
          address_line_1: found.address_line_1,
          address_line_2: found.address_line_2 || '',
          landmark: found.landmark || '',
          city: found.city,
          state: found.state,
          postal_code: found.postal_code,
        };
      }
    }
    return {
      ...addressForm,
      recipient_name: addressForm.recipient_name || custName,
      phone: addressForm.phone || custPhone,
    };
  }, [fulfilmentType, selectedAddressId, savedAddresses, addressForm, custName, custPhone]);

  // Recompute trusted totals via PostgreSQL RPC whenever inputs change
  const refreshServerTotals = useCallback(async () => {
    if (items.length === 0) {
      setPreview(null);
      return;
    }
    setPreviewLoading(true);
    setPreviewError('');
    try {
      const res = await previewCheckoutTotals({
        items,
        fulfilmentType,
        postalCode: fulfilmentType === 'delivery' ? effectiveAddress?.postal_code || '' : null,
        deliveryState: fulfilmentType === 'delivery' ? effectiveAddress?.state || '' : null,
        couponCode: appliedCoupon || null,
        deliveryZones: deliveryConfig.zones,
        businessSettings: settings,
      });
      setPreview(res);
    } catch (err) {
      setPreviewError(getErrorMessage(err, 'Unable to verify checkout pricing with the server.'));
      setPreview(null);
    } finally {
      setPreviewLoading(false);
    }
  }, [items, fulfilmentType, effectiveAddress?.postal_code, effectiveAddress?.state, appliedCoupon, deliveryConfig.zones, settings]);

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshServerTotals();
    }, 200);
    return () => clearTimeout(timer);
  }, [refreshServerTotals]);

  useEffect(() => {
    setPendingOrder(null);
    setPaymentRetryMessage('');
  }, [items, appliedCoupon, fulfilmentType, effectiveAddress?.postal_code, slotId]);

  const handleApplyCoupon = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    const clean = couponInput.trim().toUpperCase();
    if (!clean) {
      setAppliedCoupon('');
      toast.info('Coupon code is optional — leave blank to proceed without one.');
      return;
    }
    setAppliedCoupon(clean);
  };

  const submitCodOrder = async () => {
    setPlacingOrder(true);
    try {
      const result = await placeCustomerOrder(
        {
          idempotency_key: idempotencyKey,
          customer_name: custName.trim(),
          customer_email: custEmail.trim() || null,
          customer_phone: custPhone.trim(),
          fulfilment_type: fulfilmentType,
          delivery_address: effectiveAddress,
          delivery_slot_id: slotId || null,
          scheduled_date: scheduledDate || null,
          coupon_code: appliedCoupon || null,
          payment_method: 'cod',
          customer_notes: customerNotes.trim() || null,
          items: buildRpcOrderItems(items),
        },
        {
          preview,
          userId: profile?.id || null,
        }
      );

      await clearCart();
      toast.success(`Order ${result.order_number} placed!`);
      navigate('/order-confirmation', { state: { orderResult: result }, replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to place order. Please review your details.'));
    } finally {
      setPlacingOrder(false);
    }
  };

  const startLiveRazorpayCheckout = async (retryOrderId = null) => {
    setPlacingOrder(true);
    setPaymentRetryMessage('');
    try {
      const orderPayload = retryOrderId
        ? { existing_order_id: retryOrderId }
        : {
            idempotency_key: idempotencyKey,
            customer_name: custName.trim(),
            customer_email: custEmail.trim() || null,
            customer_phone: custPhone.trim(),
            fulfilment_type: fulfilmentType,
            delivery_address: effectiveAddress,
            delivery_slot_id: slotId || null,
            scheduled_date: scheduledDate || null,
            coupon_code: appliedCoupon || null,
            payment_method: 'razorpay',
            customer_notes: customerNotes.trim() || null,
            items: buildRpcOrderItems(items),
          };

      const [rzpInit, RazorpayCtor] = await Promise.all([
        createRazorpayOrder(orderPayload),
        loadRazorpayCheckoutScript(),
      ]);

      setPendingOrder({ orderId: rzpInit.order_id, orderNumber: rzpInit.order_number });

      const rzp = new RazorpayCtor(
        buildRazorpayCheckoutOptions({
          rzpInit,
          storeName: settings?.store_name || 'Bite & Bliss',
          description: `Order ${rzpInit.order_number}`,
          prefill: { name: custName.trim(), email: custEmail.trim(), contact: custPhone.trim() },
          handler: async (response) => {
            setPlacingOrder(true);
            try {
              const verified = await verifyRazorpayPayment({
                orderId: rzpInit.order_id,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              });
              if (!verified?.verified) {
                setPaymentRetryMessage(verified?.message || 'Payment verification is pending confirmation.');
                toast.info(verified?.message || 'Payment is awaiting gateway capture.');
                return;
              }
              await clearCart();
              toast.success(`Payment verified & order ${verified.order_number} confirmed!`);
              navigate('/order-confirmation', {
                state: {
                  orderResult: {
                    order_id: verified.order_id,
                    order_number: verified.order_number,
                    order_status: verified.order_status,
                    payment_status: verified.payment_status,
                    payment_reference: verified.razorpay_payment_id,
                    invoice_number: verified.invoice_number,
                    total_amount: verified.total_amount ?? rzpInit.amount / 100,
                  },
                },
                replace: true,
              });
            } catch (verErr) {
              setPaymentRetryMessage(getErrorMessage(verErr, 'Payment signature verification failed.'));
              toast.error(getErrorMessage(verErr, 'Payment verification failed.'));
            } finally {
              setPlacingOrder(false);
            }
          },
          ondismiss: async () => {
            await reportRazorpayFailure({
              orderId: rzpInit.order_id,
              razorpayOrderId: rzpInit.razorpay_order_id,
              reason: 'Customer closed Razorpay checkout window',
            });
            setPaymentRetryMessage(
              `Checkout window closed for order ${rzpInit.order_number}. Retry payment below or switch to Cash on Delivery.`
            );
            setPlacingOrder(false);
          },
        })
      );

      rzp.on('payment.failed', async (failResp) => {
        const desc = failResp?.error?.description || 'Payment failed at Razorpay gateway.';
        await reportRazorpayFailure({
          orderId: rzpInit.order_id,
          razorpayOrderId: rzpInit.razorpay_order_id,
          reason: desc,
        });
        setPaymentRetryMessage(`${desc} You can safely retry payment for order ${rzpInit.order_number}.`);
        toast.error(desc);
        setPlacingOrder(false);
      });

      rzp.open();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to start Razorpay Checkout.'));
      if (err?.code === 'SESSION_EXPIRED') {
        navigate('/login', { state: { from: { pathname: '/checkout' } } });
      }
      setPlacingOrder(false);
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.info('Please sign in before placing an order.');
      navigate('/login', { state: { from: { pathname: '/checkout' } } });
      return;
    }
    if (settings?.store_status !== 'open') {
      toast.error('The store is not accepting new orders right now.');
      return;
    }
    if (!custName.trim() || !custPhone.trim()) {
      toast.error('Please enter your full name and phone number.');
      return;
    }
    if (fulfilmentType === 'delivery') {
      if (
        !effectiveAddress?.address_line_1?.trim() ||
        !effectiveAddress?.city?.trim() ||
        !effectiveAddress?.state?.trim() ||
        !effectiveAddress?.postal_code?.trim()
      ) {
        toast.error('Please complete your delivery address and postal code.');
        return;
      }
      if (deliveryConfig.zones.length > 0 && !preview?.delivery_zone) {
        toast.error('Delivery is not available for the entered postal code.');
        return;
      }
    }
    if (deliveryConfig.slots.length > 0 && (!scheduledDate || !slotId)) {
      toast.error('Please select a delivery date and time slot.');
      return;
    }

    if (paymentMethod === 'razorpay') {
      await startLiveRazorpayCheckout(pendingOrder?.orderId || null);
      return;
    }

    await submitCodOrder();
  };

  if (loadingInit) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-16">
        <LoadingState message="Preparing secure checkout..." />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-16">
        <EmptyState
          title="Your bag is empty"
          description="Add cakes, pastries, or desserts before proceeding to checkout."
          action={
            <Button onClick={() => navigate('/shop')}>
              Browse Menu
            </Button>
          }
        />
      </div>
    );
  }

  const serverErrors = preview?.errors || [];
  const canPlaceOrder =
    settings?.store_status === 'open' &&
    !previewLoading &&
    !previewError &&
    preview?.valid !== false &&
    serverErrors.length === 0;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-ivory">Checkout</h1>
          <p className="text-sm text-cream mt-1">
            All prices, coupons, delivery fees, and taxes are verified directly by Bite &amp; Bliss servers.
          </p>
        </div>
      </div>

      {settings?.store_status !== 'open' && (
        <div role="alert" className="rounded-xl bg-warning/10 border border-warning/40 p-4 text-sm text-ivory">
          Bite &amp; Bliss is currently not accepting new online orders (status: {settings?.store_status}).
        </div>
      )}

      <ErrorBanner message={previewError} onRetry={refreshServerTotals} />

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Checkout Steps */}
        <div className="lg:col-span-7 space-y-6">
          {/* Step 1: Customer Information */}
          <Card title="1. Contact Information">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Full Name" htmlFor="chk-name" required>
                <Input id="chk-name" value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="Ananya Sharma" />
              </FormField>
              <FormField label="Phone Number" htmlFor="chk-phone" required>
                <Input id="chk-phone" type="tel" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="+91 98765 43210" />
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="Email Address" htmlFor="chk-email" hint="For order confirmation updates">
                  <Input id="chk-email" type="email" value={custEmail} onChange={(e) => setCustEmail(e.target.value)} placeholder="you@example.com" />
                </FormField>
              </div>
            </div>
          </Card>

          {/* Step 2: Fulfilment & Address */}
          <Card title="2. Delivery or Pickup">
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFulfilmentType('delivery')}
                  className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-colors ${
                    fulfilmentType === 'delivery'
                      ? 'bg-gold/15 border-gold text-ivory'
                      : 'bg-midnight border-gold-border text-cream hover:border-gold/60'
                  }`}
                >
                  <Truck className="w-5 h-5 text-gold shrink-0" />
                  <div>
                    <p className="font-medium text-sm text-ivory">Local Home Delivery</p>
                    <p className="text-xs text-taupe">Within configured serviceable PIN codes</p>
                  </div>
                </button>

                {settings?.pickup_enabled && (
                  <button
                    type="button"
                    onClick={() => setFulfilmentType('pickup')}
                    className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-colors ${
                      fulfilmentType === 'pickup'
                        ? 'bg-gold/15 border-gold text-ivory'
                        : 'bg-midnight border-gold-border text-cream hover:border-gold/60'
                    }`}
                  >
                    <Store className="w-5 h-5 text-gold shrink-0" />
                    <div>
                      <p className="font-medium text-sm text-ivory">Customer Pickup</p>
                      <p className="text-xs text-taupe">Collect directly from Bite &amp; Bliss</p>
                    </div>
                  </button>
                )}
              </div>

              {fulfilmentType === 'pickup' ? (
                <div className="rounded-lg bg-midnight border border-gold-border/70 p-4 space-y-1.5 text-sm">
                  <p className="font-medium text-gold-light flex items-center gap-2">
                    <MapPin className="w-4 h-4" /> Pickup Location
                  </p>
                  <p className="text-ivory">{settings?.pickup_address || settings?.business_address || 'Pickup address configured by Bite & Bliss'}</p>
                  {settings?.pickup_instructions && <p className="text-xs text-cream">{settings.pickup_instructions}</p>}
                </div>
              ) : (
                <div className="space-y-4">
                  {savedAddresses.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs uppercase tracking-wider text-gold-light font-semibold">Saved Addresses</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {savedAddresses.map((addr) => (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => setSelectedAddressId(addr.id)}
                            className={`text-left rounded-lg p-3.5 border text-xs space-y-1 ${
                              selectedAddressId === addr.id
                                ? 'bg-gold/15 border-gold text-ivory'
                                : 'bg-midnight border-gold-border text-cream hover:border-gold/60'
                            }`}
                          >
                            <p className="font-semibold text-ivory">
                              {addr.label} {addr.is_default && <span className="text-gold">(Default)</span>}
                            </p>
                            <p>{addr.address_line_1}</p>
                            <p className="text-taupe">
                              {addr.city}, {addr.state} — {addr.postal_code}
                            </p>
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setSelectedAddressId('new')}
                          className={`text-left rounded-lg p-3.5 border text-xs flex items-center justify-center font-medium ${
                            selectedAddressId === 'new'
                              ? 'bg-gold/15 border-gold text-gold-light'
                              : 'bg-midnight border-dashed border-gold-border text-cream hover:border-gold'
                          }`}
                        >
                          + Enter a Different Address
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedAddressId === 'new' && (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField label="House / Flat / Building" htmlFor="chk-a1" required>
                          <Input
                            id="chk-a1"
                            value={addressForm.address_line_1}
                            onChange={(e) => setAddressForm((f) => ({ ...f, address_line_1: e.target.value }))}
                          />
                        </FormField>
                        <FormField label="Postal Code (PIN)" htmlFor="chk-pin" required>
                          <Input
                            id="chk-pin"
                            value={addressForm.postal_code}
                            onChange={(e) => setAddressForm((f) => ({ ...f, postal_code: e.target.value }))}
                            placeholder="e.g. 400001"
                          />
                        </FormField>
                      </div>
                      <FormField label="Street / Area / Locality" htmlFor="chk-a2">
                        <Input
                          id="chk-a2"
                          value={addressForm.address_line_2}
                          onChange={(e) => setAddressForm((f) => ({ ...f, address_line_2: e.target.value }))}
                        />
                      </FormField>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <FormField label="Landmark" htmlFor="chk-land">
                          <Input
                            id="chk-land"
                            value={addressForm.landmark}
                            onChange={(e) => setAddressForm((f) => ({ ...f, landmark: e.target.value }))}
                          />
                        </FormField>
                        <FormField label="City" htmlFor="chk-city" required>
                          <Input
                            id="chk-city"
                            value={addressForm.city}
                            onChange={(e) => setAddressForm((f) => ({ ...f, city: e.target.value }))}
                          />
                        </FormField>
                        <FormField label="State" htmlFor="chk-state" required>
                          <Input
                            id="chk-state"
                            value={addressForm.state}
                            onChange={(e) => setAddressForm((f) => ({ ...f, state: e.target.value }))}
                          />
                        </FormField>
                      </div>
                    </div>
                  )}

                  {effectiveAddress?.postal_code && preview?.delivery_zone && (
                    <p className="text-xs text-success flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Serviceable zone: {preview.delivery_zone.zone_name} ({preview.delivery_zone.city})
                    </p>
                  )}
                </div>
              )}
            </div>
          </Card>

          {/* Step 3: Schedule & Notes */}
          <Card title="3. Schedule & Order Notes">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Preferred Date" htmlFor="chk-date" required>
                <Input
                  id="chk-date"
                  type="date"
                  min={getTodayLocalDateString()}
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                />
              </FormField>

              {deliveryConfig.slots.length > 0 && (
                <FormField label="Time Slot" htmlFor="chk-slot" required>
                  <Select id="chk-slot" value={slotId} onChange={(e) => setSlotId(e.target.value)}>
                    {deliveryConfig.slots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.slot_label} ({s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)})
                      </option>
                    ))}
                  </Select>
                </FormField>
              )}
            </div>
            <div className="mt-4">
              <FormField label="Delivery / Preparation Notes (Optional)" htmlFor="chk-notes">
                <Textarea
                  id="chk-notes"
                  rows={2}
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  placeholder="Gate instructions, celebration note, or special requests..."
                />
              </FormField>
            </div>
          </Card>

          {/* Step 4: Payment Option */}
          <Card
            title="4. Payment Method"
            subtitle="Pay securely using Razorpay (UPI, Cards, Netbanking) or Cash on Delivery where enabled"
          >
            <div className="space-y-3">
              {codEnabled && (
                <label
                  className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                    paymentMethod === 'cod' ? 'bg-gold/15 border-gold' : 'bg-midnight border-gold-border hover:border-gold/60'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment_method"
                    value="cod"
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                    className="mt-1 accent-[#C9A45C]"
                  />
                  <div>
                    <p className="text-sm font-medium text-ivory">
                      {fulfilmentType === 'pickup' ? 'Pay at Pickup' : 'Cash on Delivery (COD)'}
                    </p>
                    <p className="text-xs text-taupe mt-0.5">
                      Order is recorded separately from online payments with status &ldquo;COD Pending&rdquo; until collected.
                    </p>
                  </div>
                </label>
              )}

              <label
                className={`flex items-start justify-between gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                  paymentMethod === 'razorpay' ? 'bg-gold/15 border-gold' : 'bg-midnight border-gold-border hover:border-gold/60'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="payment_method"
                    value="razorpay"
                    checked={paymentMethod === 'razorpay'}
                    onChange={() => setPaymentMethod('razorpay')}
                    className="mt-1 accent-[#C9A45C]"
                  />
                  <div>
                    <p className="text-sm font-medium text-ivory flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-gold shrink-0" />
                      Online Payment — Razorpay
                    </p>
                    <p className="text-xs text-taupe mt-0.5">
                      Pay securely using Razorpay (UPI, Debit/Credit Cards, Netbanking). Verified automatically on our server.
                    </p>
                  </div>
                </div>
                <StatusBadge
                  tone={settings?.razorpay_mode === 'test' ? 'gold' : 'success'}
                >
                  {settings?.razorpay_mode === 'test'
                    ? 'Razorpay • Test Mode'
                    : 'Razorpay • Live'}
                </StatusBadge>
              </label>

              {paymentRetryMessage && (
                <div role="alert" className="rounded-lg bg-warning/10 border border-warning/40 p-3 text-xs text-ivory space-y-2">
                  <p>{paymentRetryMessage}</p>
                  {pendingOrder?.orderId && (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={placingOrder}
                      onClick={() => startLiveRazorpayCheckout(pendingOrder.orderId)}
                    >
                      Retry Payment for {pendingOrder.orderNumber}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Right: Coupon & Final Order Review */}
        <aside className="lg:col-span-5 rounded-xl bg-charcoal border border-gold-border p-6 space-y-5 sticky top-24 shadow-panel">
          <h2 className="font-serif text-2xl font-semibold text-ivory border-b border-gold-border/60 pb-3">
            Order Review
          </h2>

          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {(preview?.items || items).map((item, idx) => {
              const cartItem =
                items.find(
                  (ci) =>
                    ci.product_id === item.product_id &&
                    (ci.variant_id || null) === (item.variant_id || null)
                ) || item;
              const customList = Array.isArray(cartItem?.customizations)
                ? cartItem.customizations
                : Array.isArray(item.customizations)
                ? item.customizations
                : [];
              return (
                <div key={`${item.product_id}-${item.variant_id || 'base'}-${idx}`} className="space-y-1.5">
                  <div className="flex justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="text-ivory font-medium truncate">
                        {item.quantity} × {item.name}
                      </p>
                      {item.variant_name && <p className="text-xs text-taupe">{item.variant_name}</p>}
                      {customList.length > 0 && (
                        <p className="text-xs text-gold-light">
                          {customList.map((c) => `${c.option_label || c.option_key}: ${c.value}`).join(' • ')}
                        </p>
                      )}
                    </div>
                    <span className="tabular-nums text-cream shrink-0">
                      {formatCurrency(
                        item.line_subtotal ?? Number(item.unit_price || 0) * Number(item.quantity || 1),
                        symbol
                      )}
                    </span>
                  </div>
                  <RequiredCustomizationResolver
                    item={cartItem}
                    onUpdateCustomizations={updateCustomizations}
                    symbol={symbol}
                  />
                </div>
              );
            })}
          </div>

          {/* Coupon Input (Optional) */}
          <div className="pt-3 border-t border-gold-border/60 space-y-2">
            <label htmlFor="chk-coupon" className="block text-xs font-semibold uppercase tracking-wider text-gold-light">
              Promo / Coupon Code <span className="text-taupe font-normal normal-case">(Optional)</span>
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <TicketPercent className="w-4 h-4 text-taupe absolute left-3 top-3" aria-hidden="true" />
                <Input
                  id="chk-coupon"
                  value={couponInput}
                  onChange={(e) => {
                    const nextVal = e.target.value.toUpperCase();
                    setCouponInput(nextVal);
                    if (!nextVal.trim() && appliedCoupon) {
                      setAppliedCoupon('');
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyCoupon(e);
                    }
                  }}
                  placeholder="Enter code (optional)"
                  className="pl-9 uppercase"
                />
              </div>
              {appliedCoupon ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setAppliedCoupon('');
                    setCouponInput('');
                  }}
                >
                  Remove
                </Button>
              ) : (
                <Button variant="secondary" size="sm" onClick={handleApplyCoupon}>
                  Apply
                </Button>
              )}
            </div>
            {preview?.coupon?.valid && (
              <p className="text-xs text-success flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> {preview.coupon.code}: -{formatCurrency(preview.coupon.discount_amount, symbol)}
              </p>
            )}
            {appliedCoupon && preview?.coupon && preview.coupon.valid === false && (
              <div className="flex items-center justify-between gap-2 text-xs text-warning">
                <span>Coupon not applied. You can still order without a coupon.</span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon('');
                    setCouponInput('');
                  }}
                  className="text-gold-light font-semibold underline shrink-0"
                >
                  Skip Coupon
                </button>
              </div>
            )}
          </div>

          {/* Server Validation Errors */}
          {serverErrors.length > 0 && (
            <div role="alert" className="rounded-lg bg-danger/10 border border-danger/40 p-3 space-y-1 text-xs text-ivory">
              <p className="font-semibold text-danger flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> Action Required
              </p>
              {serverErrors.map((err, idx) => (
                <p key={idx}>• {err}</p>
              ))}
            </div>
          )}

          {/* Totals Breakdown */}
          <div className="pt-3 border-t border-gold-border/60 space-y-2 text-sm">
            <div className="flex justify-between text-cream">
              <span>Subtotal</span>
              <span className="tabular-nums text-ivory">{formatCurrency(preview?.subtotal_amount ?? 0, symbol)}</span>
            </div>
            {Number(preview?.discount_amount || 0) > 0 && (
              <div className="flex justify-between text-success">
                <span>Coupon Discount</span>
                <span className="tabular-nums">-{formatCurrency(preview.discount_amount, symbol)}</span>
              </div>
            )}
            <div className="flex justify-between text-cream">
              <span>{fulfilmentType === 'pickup' ? 'Pickup Fee' : 'Delivery Charge'}</span>
              <span className="tabular-nums text-ivory">{formatCurrency(preview?.delivery_charge ?? 0, symbol)}</span>
            </div>

            {preview?.tax_applicable && (
              <div className="space-y-1 pt-1 border-t border-gold-border/40 text-xs text-cream">
                {(preview.tax_breakdown || []).map((t, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {t.component_type} ({t.rate_percent}%)
                    </span>
                    <span className="tabular-nums">{formatCurrency(t.tax_amount, symbol)}</span>
                  </div>
                ))}
                <div className="flex justify-between font-medium text-ivory">
                  <span>Total GST</span>
                  <span className="tabular-nums">{formatCurrency(preview.tax_amount, symbol)}</span>
                </div>
              </div>
            )}

            <div className="flex justify-between text-xl font-semibold text-gold-light pt-3 border-t border-gold-border">
              <span>Total Payable</span>
              <span className="tabular-nums">{formatCurrency(preview?.total_amount ?? 0, symbol)}</span>
            </div>
          </div>

          <Button type="submit" size="lg" className="w-full" loading={placingOrder} disabled={!canPlaceOrder}>
            <Lock className="w-4 h-4" />{' '}
            {paymentMethod === 'razorpay' ? 'Pay with Razorpay' : 'Place Order'}
          </Button>

          <p className="text-[11px] text-taupe flex items-center justify-center gap-1.5 text-center">
            <ShieldCheck className="w-3.5 h-3.5 text-gold shrink-0" />
            Protected by server-side price, coupon, and stock verification.
          </p>
        </aside>
      </form>
    </div>
  );
}
