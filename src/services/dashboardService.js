import { requireSupabase } from './supabaseClient';
import { getTodayLocalDateString } from '../utils/formatters';
import { listAllDemoOrderRecords, listDemoCustomerRecords } from './checkoutService';

export async function fetchDashboardMetrics({ fromDate = '', toDate = '' } = {}) {
  const client = requireSupabase();

  let ordersQuery = client
    .from('orders')
    .select('id, order_number, customer_name_snapshot, order_status, payment_status, fulfilment_type, scheduled_date, total_amount, created_at')
    .order('created_at', { ascending: false });

  if (fromDate) ordersQuery = ordersQuery.gte('created_at', `${fromDate}T00:00:00Z`);
  if (toDate) ordersQuery = ordersQuery.lte('created_at', `${toDate}T23:59:59Z`);

  const [productsRes, categoriesRes, customersRes, inventoryRes, ordersRes] = await Promise.all([
    client.from('products').select('id, is_active'),
    client.from('categories').select('id, is_active'),
    client.from('customers').select('id, email'),
    client
      .from('inventory_items')
      .select('id, product_id, variant_id, track_inventory, stock_quantity, available_quantity, low_stock_threshold, products(name, sku), product_variants(variant_name)'),
    ordersQuery,
  ]);

  if (productsRes.error) throw productsRes.error;
  if (categoriesRes.error) throw categoriesRes.error;
  if (customersRes.error) throw customersRes.error;
  if (inventoryRes.error) throw inventoryRes.error;
  if (ordersRes.error) throw ordersRes.error;

  const products = productsRes.data || [];
  const categories = categoriesRes.data || [];
  const dbCustomers = customersRes.data || [];
  const demoCustomers = listDemoCustomerRecords('');
  const extraDemoCustomers = demoCustomers.filter((dc) => {
    const dcEmail = dc.email ? String(dc.email).trim().toLowerCase() : null;
    return !dbCustomers.some((c) => dcEmail && c.email && String(c.email).trim().toLowerCase() === dcEmail);
  });

  const inventory = (inventoryRes.data || []).filter((item) => item.track_inventory);
  const dbOrders = ordersRes.data || [];
  const demoOrders = listAllDemoOrderRecords().filter((o) => {
    if (fromDate && o.created_at && o.created_at < `${fromDate}T00:00:00`) return false;
    if (toDate && o.created_at && o.created_at > `${toDate}T23:59:59Z`) return false;
    return true;
  });

  const orders = [...dbOrders];
  for (const d of demoOrders) {
    if (!orders.some((o) => o.id === d.id || o.order_number === d.order_number)) {
      orders.push(d);
    }
  }
  orders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const pendingStatuses = new Set(['placed', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'ready_for_pickup', 'payment_pending']);
  const lowStockItems = inventory.filter((i) => i.available_quantity > 0 && i.available_quantity <= i.low_stock_threshold);
  const outOfStockItems = inventory.filter((i) => i.available_quantity <= 0);

  const completedOrders = orders.filter((o) => o.order_status === 'completed');
  const paidOrCompletedOrders = orders.filter(
    (o) => o.payment_status === 'paid' || o.payment_status === 'cod_collected' || o.order_status === 'completed'
  );
  const verifiedSalesTotal = paidOrCompletedOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);

  const todayStr = getTodayLocalDateString();
  const upcomingScheduledOrders = orders
    .filter((o) => o.scheduled_date && o.scheduled_date >= todayStr && !['cancelled', 'completed', 'refunded'].includes(o.order_status))
    .slice(0, 8);

  return {
    totalProducts: products.length,
    activeProducts: products.filter((p) => p.is_active).length,
    totalCategories: categories.length,
    totalCustomers: dbCustomers.length + extraDemoCustomers.length,
    totalOrders: orders.length,
    pendingOrders: orders.filter((o) => pendingStatuses.has(o.order_status)).length,
    completedOrders: completedOrders.length,
    verifiedSalesTotal,
    hasReliableSalesData: paidOrCompletedOrders.length > 0,
    lowStockItems,
    outOfStockItems,
    recentOrders: orders.slice(0, 8),
    upcomingScheduledOrders,
  };
}
