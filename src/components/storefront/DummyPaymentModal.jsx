import { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Landmark, ShieldCheck, Smartphone, XCircle } from 'lucide-react';
import { Button, Modal, StatusBadge } from '../common/UI';
import { FormField, Input } from '../forms/FormControls';
import { formatCurrency } from '../../utils/formatters';

const CHANNELS = [
  { id: 'upi', label: 'UPI (GPay / PhonePe / Paytm)', icon: Smartphone },
  { id: 'card', label: 'Debit / Credit Card', icon: CreditCard },
  { id: 'netbanking', label: 'Netbanking', icon: Landmark },
];

export function DummyPaymentModal({ open, amount, symbol = '₹', customerName, onClose, onSuccess }) {
  const [channel, setChannel] = useState('upi');
  const [upiId, setUpiId] = useState('bitebliss@upi');
  const [cardLast4, setCardLast4] = useState('4242');
  const [bankName, setBankName] = useState('HDFC Bank');
  const [processing, setProcessing] = useState(false);
  const [simError, setSimError] = useState('');

  useEffect(() => {
    if (open) {
      setSimError('');
    }
  }, [open]);

  const handleConfirm = async () => {
    setSimError('');
    if (channel === 'upi' && !upiId.trim().includes('@')) {
      setSimError('Enter a valid test UPI ID (for example: name@upi).');
      return;
    }
    setProcessing(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 650));
      const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
      const reference = `DEMO-${channel.toUpperCase()}-${Date.now().toString().slice(-6)}-${suffix}`;
      await onSuccess({
        reference,
        channel,
        summary:
          channel === 'upi'
            ? `UPI (${upiId.trim()})`
            : channel === 'card'
            ? `Test Card •••• ${cardLast4 || '4242'}`
            : `Netbanking (${bankName})`,
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleSimulateFailure = () => {
    setSimError("Simulated decline triggered (Demo Mode test). Click 'Pay (Demo)' to test a successful order, or Cancel to choose Cash on Delivery.");
  };

  return (
    <Modal open={open} title="Bite & Bliss — Demo Payment Gateway" onClose={processing ? () => {} : onClose}>
      <div className="space-y-5">
        <div className="rounded-xl bg-midnight border border-gold-border/80 p-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-taupe">Payable Amount</p>
            <p className="font-serif text-3xl text-gold-light font-semibold tabular-nums">
              {formatCurrency(amount, symbol)}
            </p>
            {customerName && <p className="text-xs text-cream mt-0.5">Payer: {customerName}</p>}
          </div>
          <StatusBadge tone="gold">Test / Dummy Mode</StatusBadge>
        </div>

        <div className="space-y-2">
          <p className="text-xs uppercase tracking-wider text-gold-light font-semibold">Select Payment Option</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {CHANNELS.map((ch) => {
              const Icon = ch.icon;
              const active = channel === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setChannel(ch.id);
                    setSimError('');
                  }}
                  className={`flex items-center gap-2 p-3 rounded-lg border text-left text-xs transition-colors ${
                    active ? 'bg-gold/15 border-gold text-ivory font-medium' : 'bg-midnight border-gold-border text-cream hover:border-gold/60'
                  }`}
                >
                  <Icon className="w-4 h-4 text-gold shrink-0" />
                  <span>{ch.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {channel === 'upi' && (
          <FormField label="Test UPI ID" htmlFor="demo-upi" hint="Any test handle containing @ works in dummy mode">
            <Input id="demo-upi" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="yourname@upi" />
          </FormField>
        )}

        {channel === 'card' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Test Card (Last 4 Digits)" htmlFor="demo-card">
              <Input
                id="demo-card"
                maxLength={4}
                value={cardLast4}
                onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4242"
              />
            </FormField>
            <FormField label="Expiry & CVV (Simulated)" htmlFor="demo-exp">
              <Input id="demo-exp" value="12/30 • •••" disabled />
            </FormField>
          </div>
        )}

        {channel === 'netbanking' && (
          <FormField label="Select Test Bank" htmlFor="demo-bank">
            <select
              id="demo-bank"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              className="w-full h-11 rounded-[5px] bg-midnight border border-gold-border px-3 text-sm text-ivory"
            >
              <option value="HDFC Bank">HDFC Bank (Test)</option>
              <option value="ICICI Bank">ICICI Bank (Test)</option>
              <option value="State Bank of India">State Bank of India (Test)</option>
              <option value="Axis Bank">Axis Bank (Test)</option>
            </select>
          </FormField>
        )}

        {simError && (
          <div role="alert" className="rounded-lg bg-danger/10 border border-danger/40 px-3.5 py-2.5 text-xs text-ivory flex items-center gap-2">
            <XCircle className="w-4 h-4 text-danger shrink-0" />
            <span>{simError}</span>
          </div>
        )}

        <p className="text-[11px] text-taupe flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-gold shrink-0" />
          No real money is charged and no real card details are transmitted or stored.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gold-border/60">
          <Button variant="ghost" size="sm" onClick={handleSimulateFailure} disabled={processing} className="text-danger">
            Simulate Failure
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose} disabled={processing}>
              Cancel
            </Button>
            <Button onClick={handleConfirm} loading={processing}>
              <CheckCircle2 className="w-4 h-4" /> Pay {formatCurrency(amount, symbol)} (Demo)
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
