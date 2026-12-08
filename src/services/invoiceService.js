import { requireSupabase } from './supabaseClient';
import { buildAppUrl } from '../utils/appUrl';
import { formatCurrency, formatDateTime, isMissingDatabaseObjectError } from '../utils/formatters';

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function issueOrderInvoice({ orderId, notes = null } = {}) {
  const client = requireSupabase();
  // Prefer Edge Function first (handles server checks cleanly)
  try {
    const { data, error } = await client.functions.invoke('razorpay-admin-actions', {
      body: { action: 'issue_invoice', order_id: orderId, notes },
    });
    if (!error && data?.invoice) {
      return data.invoice;
    }
  } catch {
    // Fallback to direct RPC when Edge Function isn't deployed
  }

  const { data, error } = await client.rpc('issue_order_invoice', {
    p_order_id: orderId,
    p_actor_id: null,
    p_notes: notes || null,
  });
  if (error) {
    if (isMissingDatabaseObjectError(error)) {
      const wrapped = new Error('Invoice generation RPC requires running database_phase4_migration.sql in Supabase SQL Editor.');
      wrapped.isMissingMigration = true;
      throw wrapped;
    }
    throw error;
  }
  return data;
}

export function buildPrintableInvoiceDocument(invoice, order = null) {
  const seller = invoice?.seller_snapshot || {};
  const buyer = invoice?.buyer_snapshot || {};
  const isTaxInvoice = invoice?.invoice_type === 'tax_invoice' && Boolean(invoice?.seller_gstin_snapshot || seller.gstin);
  const titleText = isTaxInvoice ? 'TAX INVOICE' : 'ORDER RECEIPT';
  const orderNumber = order?.order_number || '';
  const items = invoice?.invoice_items || [];
  const taxBreakdown = Array.isArray(invoice?.tax_breakdown_json) ? invoice.tax_breakdown_json : [];
  const portalUrl = buildAppUrl(order?.id ? `/account/orders/${order.id}` : '/track-order');

  const itemRowsHtml = items
    .map(
      (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>
          <strong>${escapeHtml(item.description_snapshot)}</strong>
          ${item.sku_snapshot ? `<div class="muted">SKU: ${escapeHtml(item.sku_snapshot)}</div>` : ''}
          ${item.hsn_code_snapshot ? `<div class="muted">HSN: ${escapeHtml(item.hsn_code_snapshot)}</div>` : ''}
        </td>
        <td class="num">${Number(item.quantity || 0)}</td>
        <td class="num">${escapeHtml(formatCurrency(item.unit_price))}</td>
        <td class="num">${escapeHtml(formatCurrency(item.taxable_value ?? item.unit_price * item.quantity))}</td>
        <td class="num">${escapeHtml(formatCurrency(item.tax_amount || 0))}</td>
        <td class="num"><strong>${escapeHtml(formatCurrency(item.line_total))}</strong></td>
      </tr>`
    )
    .join('');

  const taxRowsHtml = isTaxInvoice && taxBreakdown.length > 0
    ? taxBreakdown
        .map(
          (t) => `
          <div class="sum-row">
            <span>${escapeHtml(t.component_type)} (${Number(t.rate_percent || 0)}%)</span>
            <span>${escapeHtml(formatCurrency(t.tax_amount || 0))}</span>
          </div>`
        )
        .join('')
    : '';

  const address = buyer.address && typeof buyer.address === 'object' ? buyer.address : {};
  const buyerAddrText = buyer.fulfilment_type === 'pickup' || address.pickup_address
    ? `Store Pickup${address.pickup_address ? `: ${address.pickup_address}` : ''}`
    : [address.address_line_1, address.address_line_2, address.landmark, address.city, address.state, address.postal_code]
        .filter(Boolean)
        .join(', ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(invoice.invoice_number)} — ${escapeHtml(seller.store_name || 'Bite & Bliss')}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #191714; background: #fff; margin: 0; padding: 32px; font-size: 13px; line-height: 1.5; }
    .sheet { max-width: 820px; margin: 0 auto; border: 1px solid #d7c7a2; padding: 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #c9a45c; padding-bottom: 18px; margin-bottom: 20px; }
    .brand { font-size: 26px; font-weight: 700; color: #191714; margin: 0; letter-spacing: 0.02em; }
    .doc-badge { text-align: right; }
    .doc-badge h2 { margin: 0; font-size: 18px; color: #8c6928; letter-spacing: 0.08em; }
    .muted { color: #665f54; font-size: 11px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 22px; }
    .box { background: #faf8f4; border: 1px solid #eadfcd; padding: 12px 14px; }
    .box h3 { margin: 0 0 6px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #8c6928; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; background: #f4efe5; color: #5b4d34; padding: 9px 8px; border-bottom: 1px solid #d7c7a2; }
    td { padding: 10px 8px; border-bottom: 1px solid #eee6d8; vertical-align: top; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .summary { max-width: 310px; margin-left: auto; border-top: 1px solid #d7c7a2; padding-top: 12px; }
    .sum-row { display: flex; justify-content: space-between; padding: 3px 0; }
    .sum-total { display: flex; justify-content: space-between; font-size: 16px; font-weight: 700; border-top: 2px solid #c9a45c; margin-top: 8px; padding-top: 8px; }
    .footer { margin-top: 28px; padding-top: 14px; border-top: 1px solid #eee6d8; font-size: 11px; color: #665f54; display: flex; justify-content: space-between; gap: 16px; }
    @media print { body { padding: 0; } .sheet { border: none; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="no-print" style="margin-bottom:16px;text-align:right;">
      <button onclick="window.print()" style="background:#c9a45c;color:#111;border:none;padding:8px 16px;border-radius:4px;font-weight:600;cursor:pointer;">Print / Save as PDF</button>
    </div>
    <div class="header">
      <div>
        <h1 class="brand">${escapeHtml(seller.legal_business_name || seller.store_name || 'Bite & Bliss')}</h1>
        ${seller.business_address ? `<div>${escapeHtml(seller.business_address)}</div>` : ''}
        <div class="muted">${[seller.city, seller.state, seller.postal_code, seller.country].filter(Boolean).map(escapeHtml).join(', ')}</div>
        ${seller.contact_email || seller.contact_phone ? `<div class="muted">${[seller.contact_email, seller.contact_phone].filter(Boolean).map(escapeHtml).join(' • ')}</div>` : ''}
        ${isTaxInvoice ? `<div><strong>GSTIN:</strong> ${escapeHtml(invoice.seller_gstin_snapshot || seller.gstin)}</div>` : ''}
        ${seller.fssai_number ? `<div class="muted">FSSAI: ${escapeHtml(seller.fssai_number)}</div>` : ''}
      </div>
      <div class="doc-badge">
        <h2>${titleText}</h2>
        <div><strong>${escapeHtml(invoice.invoice_number)}</strong></div>
        <div class="muted">Issued: ${escapeHtml(formatDateTime(invoice.issued_at))}</div>
        ${orderNumber ? `<div class="muted">Order Ref: ${escapeHtml(orderNumber)}</div>` : ''}
      </div>
    </div>

    <div class="grid-2">
      <div class="box">
        <h3>Billed To</h3>
        <div><strong>${escapeHtml(buyer.name || 'Customer')}</strong></div>
        ${buyer.email ? `<div class="muted">${escapeHtml(buyer.email)}</div>` : ''}
        ${buyer.phone ? `<div class="muted">${escapeHtml(buyer.phone)}</div>` : ''}
        ${buyerAddrText ? `<div class="muted" style="margin-top:4px;">${escapeHtml(buyerAddrText)}</div>` : ''}
      </div>
      <div class="box">
        <h3>Payment &amp; Supply Details</h3>
        <div>Method: <strong style="text-transform:uppercase;">${escapeHtml(invoice.payment_method_snapshot || order?.payment_method || 'cod')}</strong></div>
        <div>Status: <span style="text-transform:capitalize;">${escapeHtml(String(invoice.payment_status_snapshot || order?.payment_status || 'pending').replace(/_/g, ' '))}</span></div>
        ${invoice.payment_reference_snapshot ? `<div class="muted">Ref: ${escapeHtml(invoice.payment_reference_snapshot)}</div>` : ''}
        ${isTaxInvoice && invoice.supply_type && invoice.supply_type !== 'none' ? `<div class="muted">Supply: ${escapeHtml(invoice.supply_type.replace(/_/g, ' '))}</div>` : ''}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Description</th>
          <th class="num">Qty</th>
          <th class="num">Unit</th>
          <th class="num">Taxable</th>
          <th class="num">Tax</th>
          <th class="num">Total</th>
        </tr>
      </thead>
      <tbody>
        ${itemRowsHtml}
      </tbody>
    </table>

    <div class="summary">
      <div class="sum-row"><span>Subtotal</span><span>${escapeHtml(formatCurrency(invoice.subtotal_amount))}</span></div>
      ${Number(invoice.discount_amount) > 0 ? `<div class="sum-row"><span>Discount</span><span>-${escapeHtml(formatCurrency(invoice.discount_amount))}</span></div>` : ''}
      <div class="sum-row"><span>Delivery / Shipping</span><span>${escapeHtml(formatCurrency(invoice.delivery_charge))}</span></div>
      ${Number(invoice.shipping_tax_amount) > 0 ? `<div class="sum-row"><span>Shipping Tax</span><span>${escapeHtml(formatCurrency(invoice.shipping_tax_amount))}</span></div>` : ''}
      ${taxRowsHtml}
      ${Number(invoice.tax_amount) > 0 ? `<div class="sum-row"><span>Total Tax</span><span>${escapeHtml(formatCurrency(invoice.tax_amount))}</span></div>` : ''}
      <div class="sum-total"><span>Total Payable</span><span>${escapeHtml(formatCurrency(invoice.total_amount))}</span></div>
    </div>

    <div class="footer">
      <div>${invoice.notes ? escapeHtml(invoice.notes) : 'This is an immutable historical record preserved as issued.'}</div>
      <div>${escapeHtml(portalUrl)}</div>
    </div>
  </div>
</body>
</html>`;
}

export function openPrintableInvoiceWindow(invoice, order = null) {
  if (typeof window === 'undefined' || !invoice) return;
  const html = buildPrintableInvoiceDocument(invoice, order);
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (!win) {
    throw new Error('Pop-up blocked. Please allow pop-ups to view or print your invoice PDF.');
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
