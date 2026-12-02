const state = {
  token: localStorage.getItem('smsica_token') || '',
  user: JSON.parse(localStorage.getItem('smsica_user') || 'null'),
  products: [],
  orders: [],
  store: { q: '', category: 'all', qty: {} },
};

const $ = (id) => document.getElementById(id);
const fmtMoney = (v) => `₱ ${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function uiModal({ title = 'Notice', message = '', input = false, defaultValue = '', okText = 'OK', cancelText = 'Cancel' }) {
  return new Promise((resolve) => {
    const overlay = $('modalOverlay');
    const titleEl = $('modalTitle');
    const msgEl = $('modalMessage');
    const inputEl = $('modalInput');
    const okBtn = $('modalOk');
    const cancelBtn = $('modalCancel');
    titleEl.textContent = title;
    msgEl.textContent = message;
    msgEl.classList.toggle('hidden', !message);
    inputEl.classList.toggle('hidden', !input);
    inputEl.value = input ? defaultValue : '';
    okBtn.textContent = okText;
    cancelBtn.textContent = cancelText;
    overlay.classList.remove('hidden');
    if (input) setTimeout(() => input.focus(), 50);

    const cleanup = (val) => {
      overlay.classList.add('hidden');
      okBtn.onclick = null; cancelBtn.onclick = null; overlay.onclick = null; document.removeEventListener('keydown', onKey);
      resolve(val);
    };
    const onKey = (e) => { if (e.key === 'Escape') cleanup(input ? null : false); if (e.key === 'Enter' && input) cleanup(inputEl.value); };
    okBtn.onclick = () => cleanup(input ? inputEl.value : true);
    cancelBtn.onclick = () => cleanup(input ? null : false);
    overlay.onclick = (e) => { if (e.target === overlay) cleanup(input ? null : false); };
    document.addEventListener('keydown', onKey);
  });
}
const uiConfirm = (message, title='Confirm') => uiModal({ title, message, okText:'Confirm' });
const uiPrompt = (message, defaultValue='', title='Input') => uiModal({ title, message, input:true, defaultValue, okText:'Save' });

function toast(msg, type = 'ok') {
  const el = $('toast');
  el.textContent = msg;
  el.className = `fixed top-4 right-4 z-50 max-w-sm rounded-lg px-4 py-3 text-sm shadow-lg ${type === 'err' ? 'toast-err' : 'toast-ok'}`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 3200);
  el.classList.remove('hidden');
}

function delay(ms) { return new Promise((r) => setTimeout(r, ms)); }
async function withMinLoading(message, fn, ms = 3000, { successMessage = '', successMs = 1600 } = {}) {
  const overlay = $('loadingOverlay');
  const text = $('loadingText');
  const success = $('loadingSuccess');
  const reset = () => {
    overlay?.classList.remove('is-success');
    overlay?.setAttribute('aria-busy', 'true');
    success?.classList.add('hidden');
  };
  reset();
  if (text) text.textContent = message || 'Loading...';
  overlay?.classList.remove('hidden');
  const start = Date.now();
  try {
    const result = await fn();
    const remaining = ms - (Date.now() - start);
    if (remaining > 0) await delay(remaining);
    if (successMessage && overlay && text && success) {
      overlay.classList.add('is-success');
      overlay.setAttribute('aria-busy', 'false');
      text.textContent = successMessage;
      success.classList.remove('hidden');
      await delay(successMs);
    }
    return result;
  } catch (err) {
    const remaining = ms - (Date.now() - start);
    if (remaining > 0) await delay(remaining);
    throw err;
  } finally {
    overlay?.classList.add('hidden');
    reset();
  }
}

async function api(method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
  if (!res.ok) {
    const err = new Error(data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function setSession(token, user) {
  state.token = token;
  state.user = user;
  if (token) localStorage.setItem('smsica_token', token); else localStorage.removeItem('smsica_token');
  if (user) localStorage.setItem('smsica_user', JSON.stringify(user)); else localStorage.removeItem('smsica_user');
}

function isAdmin() { return state.user?.role === 'admin'; }

function showApp() {
  $('authView').classList.add('hidden');
  $('appView').classList.remove('hidden');
  $('userBadge').textContent = `${state.user.name} · ${state.user.role}`;
  document.querySelectorAll('.admin-only').forEach(el => el.classList.toggle('hidden', !isAdmin()));
  document.querySelectorAll('.user-only').forEach(el => el.classList.toggle('hidden', isAdmin()));
  showTab(isAdmin() ? 'dashboard' : 'products');
}

function showAuth() {
  $('appView').classList.add('hidden');
  $('authView').classList.remove('hidden');
}

function updateNavIndicator() {
  const wrap = $('navTabs');
  const ind = $('navIndicator');
  const active = wrap?.querySelector('.nav-tab.active:not(.hidden)');
  if (!wrap || !ind || !active) { if (ind) ind.style.opacity = '0'; return; }
  const wRect = wrap.getBoundingClientRect();
  const aRect = active.getBoundingClientRect();
  ind.style.opacity = '1';
  ind.style.width = `${aRect.width}px`;
  ind.style.height = `${aRect.height}px`;
  ind.style.transform = `translate(${aRect.left - wRect.left}px, ${aRect.top - wRect.top}px)`;
}

function showTab(tab) {
  if (!isAdmin() && ['users', 'customers', 'dashboard', 'audit'].includes(tab)) tab = 'products';
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
  document.querySelectorAll('.nav-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  const panel = $(`tab-${tab}`);
  if (panel) panel.classList.remove('hidden');
  if (tab === 'users') loadUsers();
  if (tab === 'products') loadProducts();
  if (tab === 'orders') { loadProductsForOrder(); loadOrders(); }
  if (tab === 'customers') loadCustomers();
  if (tab === 'dashboard') loadDashboard();
  if (tab === 'audit') loadAudit();
  requestAnimationFrame(updateNavIndicator);
}

function statusBadge(status) {
  const s = String(status).toLowerCase();
  const cls = s === 'delivered' ? 'ok' : s === 'cancelled' ? 'danger' : s === 'pending' ? 'warn' : '';
  return `<span class="badge ${cls}">${esc(s)}</span>`;
}

async function loadUsers() {
  const users = await api('GET', '/api/users');
  $('usersTable').innerHTML = `<thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Role</th><th>Created</th></tr></thead><tbody>
    ${users.map(u => `<tr><td>${u.id}</td><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${new Date(u.created_at).toLocaleString()}</td></tr>`).join('')}
  </tbody>`;
}

async function loadProducts() {
  const cat = $('productCategoryFilter').value.trim();
  const qs = cat ? `?category=${encodeURIComponent(cat)}` : '';
  const products = await api('GET', `/api/products${qs}`);
  state.products = products;
  $('productsTable').innerHTML = `<thead><tr><th>ID</th><th>Name</th><th>Price</th><th>Stock</th><th>Reorder</th><th>Category</th><th>Actions</th></tr></thead><tbody>
    ${products.map(p => {
      const low = Number(p.stock) <= Number(p.reorder_level);
      const badge = low ? `<span class="badge ${Number(p.stock) <= 0 ? 'danger' : 'warn'}">${Number(p.stock) <= 0 ? 'OUT OF STOCK' : 'LOW'}</span>` : `<span class="badge ok">OK</span>`;
      const cat = p.metadata?.category || '—';
      const actions = isAdmin() ? `<button class="btn-secondary" onclick="restockProduct(${p.id})">Restock</button>` : '—';
      return `<tr><td>${p.id}</td><td>${esc(p.name)}</td><td>${fmtMoney(p.price)}</td><td>${p.stock} ${badge}</td><td>${p.reorder_level}</td><td>${esc(cat)}</td><td>${actions}</td></tr>`;
    }).join('')}
  </tbody>`;
}

const PRODUCT_ICONS = [
  { test: /laptop|notebook|macbook/i, icon: '💻' },
  { test: /mouse/i, icon: '🖱️' },
  { test: /keyboard/i, icon: '⌨️' },
  { test: /monitor|display|screen/i, icon: '🖥️' },
  { test: /ssd|flash|drive|storage|hdd/i, icon: '💾' },
  { test: /hub|adapter|cable|charger/i, icon: '🔌' },
  { test: /webcam|camera/i, icon: '📷' },
  { test: /headset|headphone|audio|speaker/i, icon: '🎧' },
  { test: /printer/i, icon: '🖨️' },
  { test: /router|wifi/i, icon: '📶' },
];
function productIcon(name) {
  const hit = PRODUCT_ICONS.find((x) => x.test.test(String(name || '')));
  return hit ? hit.icon : '📦';
}
const artClass = (id) => `art-${Math.abs(Number(id) || 0) % 6}`;
const productCategory = (p) => p.metadata?.category || 'General';

function renderStoreCategories() {
  const wrap = $('storeCategories');
  if (!wrap) return;
  const cats = ['all', ...new Set(state.products.map(productCategory))];
  if (state.store.category !== 'all' && !cats.includes(state.store.category)) state.store.category = 'all';
  wrap.innerHTML = cats.map((c) =>
    `<button type="button" class="store-chip${state.store.category === c ? ' active' : ''}" data-cat="${esc(c)}">${c === 'all' ? 'All products' : esc(c)}</button>`
  ).join('');
}

function renderStorefront() {
  const grid = $('productGrid');
  if (!grid) return;
  renderStoreCategories();

  const q = state.store.q.trim().toLowerCase();
  const cat = state.store.category;
  const items = state.products.filter((p) => {
    const nameOk = !q || String(p.name).toLowerCase().includes(q);
    const catOk = cat === 'all' || productCategory(p) === cat;
    return nameOk && catOk;
  });

  if (!items.length) {
    grid.innerHTML = `<div class="store-empty glass">No products match your search. Try another keyword or category.</div>`;
    return;
  }

  grid.innerHTML = items.map((p) => {
    const stock = Number(p.stock);
    const out = stock <= 0;
    const qty = Math.min(state.store.qty[p.id] || 1, Math.max(1, stock));
    const low = !out && stock <= Number(p.reorder_level);
    const badge = out
      ? '<span class="product-badge badge danger">Out of stock</span>'
      : `<span class="product-badge badge ${low ? 'warn' : 'ok'}">${stock} in stock</span>`;
    return `<article class="product-card glass${out ? ' is-out' : ''}" data-id="${p.id}">
      <div class="product-art ${artClass(p.id)}">
        <span class="product-emoji" aria-hidden="true">${productIcon(p.name)}</span>
        ${badge}
      </div>
      <div class="product-body">
        <span class="product-cat">${esc(productCategory(p))}</span>
        <h3 class="product-name">${esc(p.name)}</h3>
        <p class="product-price">${fmtMoney(p.price)}</p>
        <div class="product-foot">
          <div class="qty-stepper" data-id="${p.id}">
            <button type="button" data-step="-1" ${qty <= 1 ? 'disabled' : ''} aria-label="Decrease quantity">−</button>
            <span>${qty}</span>
            <button type="button" data-step="1" ${qty >= stock ? 'disabled' : ''} aria-label="Increase quantity">+</button>
          </div>
          <button type="button" class="btn-primary buy-btn" data-buy="${p.id}" ${out ? 'disabled' : ''}>${out ? 'Sold out' : 'Buy now'}</button>
        </div>
      </div>
    </article>`;
  }).join('');
}

function renderMyOrders(orders) {
  const list = $('myOrdersList');
  if (!list) return;
  if (!orders.length) {
    list.innerHTML = `<div class="store-empty glass">You haven't placed an order yet. Pick something from the shop above.</div>`;
    return;
  }
  list.innerHTML = orders.map((o) => `
    <article class="order-card glass">
      <div class="order-art ${artClass(o.product_id)}"><span aria-hidden="true">${productIcon(o.product_name)}</span></div>
      <div class="order-main">
        <div class="order-top"><span class="order-id">Order #${o.order_id}</span>${statusBadge(o.status)}</div>
        <p class="order-name">${esc(o.product_name)}</p>
        <p class="order-meta">${o.quantity} × ${fmtMoney(Number(o.total_price) / Number(o.quantity || 1))} · ${esc(o.payment_method)}</p>
        <p class="order-meta">${new Date(o.created_at).toLocaleString()}</p>
      </div>
      <div class="order-total">${fmtMoney(o.total_price)}</div>
    </article>`).join('');
}

let checkout = null;

function checkoutTotals() {
  if (!checkout) return;
  const total = Number(checkout.product.price) * checkout.qty;
  $('checkoutTotal').textContent = fmtMoney(total);
  $('checkoutQtyValue').textContent = checkout.qty;
  const stock = Number(checkout.product.stock);
  $('checkoutQty').querySelector('[data-step="-1"]').disabled = checkout.qty <= 1;
  $('checkoutQty').querySelector('[data-step="1"]').disabled = checkout.qty >= stock;
}

function openCheckout(id) {
  const p = state.products.find((x) => Number(x.id) === Number(id));
  if (!p) return;
  const stock = Number(p.stock);
  if (stock <= 0) return toast('That item is out of stock.', 'err');

  checkout = { product: p, qty: Math.min(state.store.qty[p.id] || 1, stock), pay: 'cash' };
  $('checkoutArt').className = `checkout-art ${artClass(p.id)}`;
  $('checkoutArt').innerHTML = `<span aria-hidden="true">${productIcon(p.name)}</span>`;
  $('checkoutName').textContent = p.name;
  $('checkoutUnit').textContent = `${fmtMoney(p.price)} each`;
  $('checkoutStock').textContent = `${stock} available`;
  document.querySelectorAll('#checkoutPay [data-pay]').forEach((b) =>
    b.classList.toggle('active', b.dataset.pay === checkout.pay)
  );
  checkoutTotals();
  $('checkoutOverlay').classList.remove('hidden');
}

function closeCheckout() {
  $('checkoutOverlay').classList.add('hidden');
  checkout = null;
}

async function confirmCheckout() {
  if (!checkout) return;
  const { product, qty, pay } = checkout;
  const btn = $('checkoutConfirm');
  btn.disabled = true;
  try {
    await withMinLoading('Placing your order...', () =>
      api('POST', '/api/orders', { product_id: Number(product.id), quantity: qty, payment_method: pay }),
      1200,
      { successMessage: 'Order placed successfully', successMs: 1300 }
    );
    closeCheckout();
    toast('Order placed! Track it under My Orders.');
    await Promise.all([loadOrders(), loadProductsForOrder()]);
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    btn.disabled = false;
  }
}

async function loadProductsForOrder() {
  const products = await api('GET', '/api/products');
  state.products = products;
  renderStorefront();
}

async function loadOrders() {
  const orders = await api('GET', '/api/orders');
  state.orders = orders;
  closeGlassMenu();
  $('ordersTable').innerHTML = `<thead><tr><th>ID</th><th>User</th><th>Product</th><th>Qty</th><th>Total</th><th>Payment</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>
    ${orders.map(o => {
      const adminActions = isAdmin() ? `
        <select class="input !w-auto !py-1" onchange="updateOrderStatus(${o.order_id}, this.value)">
          ${['pending','confirmed','shipped','delivered','cancelled'].map(s => `<option value="${s}" ${o.status===s?'selected':''}>${s}</option>`).join('')}
        </select>
        <button class="btn-secondary !py-1" onclick="deleteOrder(${o.order_id})">Delete</button>
      ` : '—';
      return `<tr><td>${o.order_id}</td><td>${esc(o.user_name)}</td><td>${esc(o.product_name)}</td><td>${o.quantity}</td><td>${fmtMoney(o.total_price)}</td><td>${esc(o.payment_method)}</td><td>${statusBadge(o.status)}</td><td>${new Date(o.created_at).toLocaleString()}</td><td><div class="flex gap-2 items-center">${adminActions}</div></td></tr>`;
    }).join('')}
  </tbody>`;
  initGlassSelects($('ordersTable'));
  renderMyOrders(orders);
}

async function loadCustomers() {
  const customers = await api('GET', '/api/customers');
  $('customersTable').innerHTML = `<thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Address</th></tr></thead><tbody>
    ${customers.map(c => `<tr><td>${c.id}</td><td>${esc(c.name)}</td><td>${esc(c.email)}</td><td>${esc(c.phone||'—')}</td><td>${esc(c.address||'—')}</td></tr>`).join('')}
  </tbody>`;
}

async function loadDashboard() {
  const [dash, sales, byProd, low] = await Promise.all([
    api('GET', '/api/dashboard'),
    api('GET', `/api/reports/sales?from=${encodeURIComponent($('reportFrom').value)}&to=${encodeURIComponent($('reportTo').value)}`),
    api('GET', '/api/reports/products'),
    api('GET', '/api/products/low-stock'),
  ]);
  const cards = [
    ['Active users', dash.active_users], ['Products', dash.products], ['Orders (not cancelled)', dash.orders_not_cancelled], ['Revenue (PHP)', fmtMoney(dash.revenue)], ['Low-stock items', dash.low_stock_items]
  ];
  $('dashboardCards').innerHTML = cards.map(([k,v]) => `<div class="panel"><div class="text-xs text-slate-500">${k}</div><div class="text-2xl font-bold mt-1">${esc(v)}</div></div>`).join('');
  $('salesReportTable').innerHTML = `<thead><tr><th>Date</th><th>Orders</th><th>Units</th><th>Revenue</th></tr></thead><tbody>
    ${sales.map(r => `<tr><td>${esc(r.sales_date)}</td><td>${r.orders_count}</td><td>${r.units_sold}</td><td>${fmtMoney(r.revenue)}</td></tr>`).join('') || '<tr><td colspan="4">No data</td></tr>'}
  </tbody>`;
  $('productSalesTable').innerHTML = `<thead><tr><th>Product</th><th>Units</th><th>Revenue</th><th>Cancelled</th></tr></thead><tbody>
    ${byProd.map(r => `<tr><td>${esc(r.product_name)}</td><td>${r.units_sold}</td><td>${fmtMoney(r.revenue)}</td><td>${r.cancelled_count}</td></tr>`).join('')}
  </tbody>`;
  $('lowStockTable').innerHTML = `<thead><tr><th>Product</th><th>Stock</th><th>Reorder</th><th>Status</th><th>Action</th></tr></thead><tbody>
    ${low.map(r => `<tr><td>${esc(r.name)}</td><td>${r.stock}</td><td>${r.reorder_level}</td><td><span class="badge ${r.stock_status==='OUT OF STOCK'?'danger':'warn'}">${esc(r.stock_status)}</span></td><td><button class="btn-secondary !py-1" onclick="restockProduct(${r.id})">Restock</button></td></tr>`).join('') || '<tr><td colspan="5">No low-stock products</td></tr>'}
  </tbody>`;
}

async function loadAudit() {
  const table = $('auditTable').value;
  const action = $('auditAction').value;
  const qs = new URLSearchParams();
  if (table) qs.set('table', table);
  if (action) qs.set('action', action);
  const [logs, stock] = await Promise.all([
    api('GET', `/api/audit-logs${qs.toString() ? `?${qs}` : ''}`),
    api('GET', '/api/stock-movements'),
  ]);
  $('auditTableEl').innerHTML = `<thead><tr><th>Time</th><th>User</th><th>Table</th><th>Record</th><th>Action</th><th>Changed fields</th></tr></thead><tbody>
    ${logs.map(l => `<tr><td>${new Date(l.performed_at).toLocaleString()}</td><td>${esc(l.performed_by_name || 'system')}</td><td>${esc(l.table_name)}</td><td>#${l.record_id}</td><td><span class="badge">${esc(l.action)}</span></td><td>${esc((l.changed_fields||[]).join(', ') || '—')}</td></tr>`).join('') || '<tr><td colspan="6">No audit logs</td></tr>'}
  </tbody>`;
  $('stockMovementsTable').innerHTML = `<thead><tr><th>Time</th><th>Product</th><th>Change</th><th>Before→After</th><th>Reason</th></tr></thead><tbody>
    ${stock.map(s => `<tr><td>${new Date(s.created_at).toLocaleString()}</td><td>${esc(s.product_name)}</td><td>${s.change_qty > 0 ? '+' : ''}${s.change_qty}</td><td>${s.stock_before} → ${s.stock_after}</td><td>${esc(s.reason)}</td></tr>`).join('') || '<tr><td colspan="5">No stock movements</td></tr>'}
  </tbody>`;
}

window.restockProduct = async (id) => {
  const val = await uiPrompt('Restock quantity:', '5', 'Restock Product');
  if (val === null) return;
  const qty = Number(val);
  if (!Number.isInteger(qty) || qty < 1) return toast('Quantity must be at least 1.', 'err');
  try {
    const res = await api('POST', `/api/products/${id}/restock`, { quantity: qty });
    toast(`Product restocked. New stock: ${res.stock}`);
    loadProducts(); if (isAdmin()) loadDashboard();
  } catch (e) { toast(e.message, 'err'); }
};

window.updateOrderStatus = async (id, status) => {
  try {
    await api('PATCH', `/api/orders/${id}/status`, { status });
    toast(`Order #${id} updated to ${status}`);
    loadOrders();
  } catch (e) { toast(e.message, 'err'); loadOrders(); }
};

window.deleteOrder = async (id) => {
  const ok = await uiConfirm(`Soft delete order #${id}?`, 'Delete Order');
  if (!ok) return;
  try {
    await api('DELETE', `/api/orders/${id}`);
    toast(`Order #${id} deleted`);
    loadOrders();
  } catch (e) { toast(e.message, 'err'); }
};

// Auth
function switchAuthForm(target) {
  const isLogin = target === 'login';
  const showForm = $(isLogin ? 'loginForm' : 'registerForm');
  const hideForm = $(isLogin ? 'registerForm' : 'loginForm');
  const showBtn = $(isLogin ? 'showLoginBtn' : 'showRegisterBtn');
  const hideBtn = $(isLogin ? 'showRegisterBtn' : 'showLoginBtn');
  const card = showForm.closest('.auth-card');

  const startH = card ? card.getBoundingClientRect().height : 0;
  if (card) { card.style.height = startH + 'px'; card.style.overflow = 'hidden'; }

  hideForm.classList.add('hidden');
  hideForm.classList.remove('form-switch-enter');
  showForm.classList.remove('hidden');
  showForm.classList.remove('form-switch-enter');
  card?.classList.remove('auth-card-switch');

  if (card) {
    card.style.height = 'auto';
    const endH = card.getBoundingClientRect().height;
    card.style.height = startH + 'px';
    void card.offsetWidth;
    card.style.height = endH + 'px';
    const cleanup = () => { card.style.height = ''; card.style.overflow = ''; card.removeEventListener('transitionend', cleanup); };
    card.addEventListener('transitionend', cleanup);
    setTimeout(cleanup, 450);
  }

  void showForm.offsetWidth;
  showForm.classList.add('form-switch-enter');
  card?.classList.add('auth-card-switch');
  showBtn.classList.add('active');
  hideBtn.classList.remove('active');
}
$('showLoginBtn').onclick = () => switchAuthForm('login');
$('showRegisterBtn').onclick = () => switchAuthForm('register');

$('loginForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const data = await withMinLoading('Signing in...', () =>
      api('POST', '/api/auth/login', { email: $('loginEmail').value, password: $('loginPassword').value })
    );
    setSession(data.token, data.user);
    toast('Signed in');
    showApp();
  } catch (err) { toast(err.message, 'err'); }
};

$('registerForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    await withMinLoading('Creating account...', () =>
      api('POST', '/api/auth/register', { name: $('registerName').value, email: $('registerEmail').value, password: $('registerPassword').value }),
      3000,
      { successMessage: 'Account created successfully', successMs: 1600 }
    );
    $('registerForm').reset();
    toast('Account created. You can sign in now.');
    $('showLoginBtn').click();
  } catch (err) { toast(err.message, 'err'); }
};

$('logoutBtn').onclick = async () => {
  await withMinLoading('Signing out...', async () => {});
  setSession('', null);
  showAuth();
};

// Nav
document.querySelectorAll('.nav-tab').forEach(btn => btn.onclick = () => showTab(btn.dataset.tab));

$('refreshUsersBtn').onclick = () => loadUsers().catch(e=>toast(e.message,'err'));
$('refreshProductsBtn').onclick = () => loadProducts().catch(e=>toast(e.message,'err'));
$('filterProductsBtn').onclick = () => loadProducts().catch(e=>toast(e.message,'err'));
$('refreshOrdersBtn').onclick = () => loadOrders().catch(e=>toast(e.message,'err'));
$('refreshMyOrdersBtn').onclick = () => loadOrders().catch(e=>toast(e.message,'err'));
$('refreshCustomersBtn').onclick = () => loadCustomers().catch(e=>toast(e.message,'err'));

$('userForm').onsubmit = async (e) => { e.preventDefault(); try { await api('POST','/api/users',{name:$('userName').value,email:$('userEmail').value,password:$('userPassword').value,role:$('userRole').value}); toast('User created'); e.target.reset(); loadUsers(); } catch(err){toast(err.message,'err');}};
$('productForm').onsubmit = async (e) => { e.preventDefault(); try { await api('POST','/api/products',{name:$('productName').value,price:Number($('productPrice').value),stock:Number($('productStock').value||0),reorder_level:Number($('productReorder').value||10),metadata:{category:$('productCategory').value||undefined}}); toast('Product created'); e.target.reset(); loadProducts(); } catch(err){toast(err.message,'err');}};
// Storefront: search, category filter, quantity stepper, buy
$('storeSearch')?.addEventListener('input', (e) => {
  state.store.q = e.target.value;
  renderStorefront();
});
$('storeCategories')?.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-cat]');
  if (!chip) return;
  state.store.category = chip.dataset.cat;
  renderStorefront();
});
$('productGrid')?.addEventListener('click', (e) => {
  const step = e.target.closest('[data-step]');
  if (step) {
    const wrap = step.closest('.qty-stepper');
    const id = Number(wrap.dataset.id);
    const product = state.products.find((p) => Number(p.id) === id);
    const max = Math.max(1, Number(product?.stock || 1));
    const current = state.store.qty[id] || 1;
    state.store.qty[id] = Math.min(max, Math.max(1, current + Number(step.dataset.step)));
    renderStorefront();
    return;
  }
  const buy = e.target.closest('[data-buy]');
  if (buy) openCheckout(Number(buy.dataset.buy));
});

// Checkout sheet
$('checkoutClose').onclick = () => closeCheckout();
$('checkoutCancel').onclick = () => closeCheckout();
$('checkoutConfirm').onclick = () => confirmCheckout();
$('checkoutOverlay').onclick = (e) => { if (e.target === $('checkoutOverlay')) closeCheckout(); };
$('checkoutQty').addEventListener('click', (e) => {
  const step = e.target.closest('[data-step]');
  if (!step || !checkout) return;
  const stock = Math.max(1, Number(checkout.product.stock));
  checkout.qty = Math.min(stock, Math.max(1, checkout.qty + Number(step.dataset.step)));
  checkoutTotals();
});
$('checkoutPay').addEventListener('click', (e) => {
  const opt = e.target.closest('[data-pay]');
  if (!opt || !checkout) return;
  checkout.pay = opt.dataset.pay;
  document.querySelectorAll('#checkoutPay [data-pay]').forEach((b) =>
    b.classList.toggle('active', b.dataset.pay === checkout.pay)
  );
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && checkout) closeCheckout(); });
$('customerForm').onsubmit = async (e) => { e.preventDefault(); try { await api('POST','/api/customers',{name:$('customerName').value,email:$('customerEmail').value,phone:$('customerPhone').value,address:$('customerAddress').value}); toast('Customer created'); e.target.reset(); loadCustomers(); } catch(err){toast(err.message,'err');}};
$('salesReportForm').onsubmit = async (e) => { e.preventDefault(); try { await loadDashboard(); } catch(err){toast(err.message,'err');}};
$('auditFilterForm').onsubmit = async (e) => { e.preventDefault(); try { await loadAudit(); } catch(err){toast(err.message,'err');}};

let glassMenuEl = null;
let glassOwner = null;

function getGlassMenu() {
  if (!glassMenuEl) {
    glassMenuEl = document.createElement('div');
    glassMenuEl.className = 'glass-select-menu';
    glassMenuEl.setAttribute('role', 'listbox');
    document.body.appendChild(glassMenuEl);
  }
  return glassMenuEl;
}

function closeGlassMenu() {
  if (!glassMenuEl) return;
  glassMenuEl.classList.remove('open', 'drop-up');
  if (glassOwner) {
    glassOwner.wrap.classList.remove('open');
    glassOwner.btn.setAttribute('aria-expanded', 'false');
  }
  glassOwner = null;
}

// Menus live on <body> so the table's scroll container can't clip them.
function positionGlassMenu() {
  if (!glassOwner || !glassMenuEl) return;
  const r = glassOwner.btn.getBoundingClientRect();
  const gap = 6;
  const width = Math.max(r.width, 150);
  const left = Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - width - 8));
  const height = glassMenuEl.offsetHeight;
  const spaceBelow = window.innerHeight - r.bottom - gap;
  const spaceAbove = r.top - gap;
  const dropUp = spaceBelow < height && spaceAbove > spaceBelow;
  glassMenuEl.style.width = `${width}px`;
  glassMenuEl.style.left = `${left}px`;
  glassMenuEl.style.top = `${dropUp ? r.top - height - gap : r.bottom + gap}px`;
  glassMenuEl.classList.toggle('drop-up', dropUp);
}

function openGlassMenu(sel, btn, wrap) {
  if (glassOwner && glassOwner.sel === sel) { closeGlassMenu(); return; }
  closeGlassMenu();
  const menu = getGlassMenu();
  glassOwner = { sel, btn, wrap };

  menu.innerHTML = '';
  [...sel.options].forEach((opt) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'glass-select-option' + (opt.selected ? ' selected' : '');
    b.textContent = opt.textContent;
    b.setAttribute('role', 'option');
    b.onclick = () => {
      sel.value = opt.value;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      closeGlassMenu();
      btn.focus();
    };
    menu.appendChild(b);
  });

  wrap.classList.add('open');
  btn.setAttribute('aria-expanded', 'true');
  menu.classList.add('open');
  positionGlassMenu();

  const selectedEl = menu.querySelector('.glass-select-option.selected');
  if (selectedEl && selectedEl.offsetTop + selectedEl.offsetHeight > menu.scrollTop + menu.clientHeight) {
    menu.scrollTop = selectedEl.offsetTop - menu.clientHeight + selectedEl.offsetHeight;
  }
}

function initGlassSelects(root = document) {
  root.querySelectorAll('select.input:not([data-glass-ready])').forEach((sel) => {
    sel.dataset.glassReady = '1';
    const wrap = document.createElement('div');
    wrap.className = 'glass-select';
    if (sel.classList.contains('!w-auto')) wrap.classList.add('glass-select-inline');
    if (sel.classList.contains('!py-1')) wrap.classList.add('glass-select-sm');
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    sel.classList.add('glass-select-native');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'glass-select-btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    wrap.appendChild(btn);

    const syncLabel = () => {
      const selected = sel.options[sel.selectedIndex];
      btn.textContent = selected ? selected.textContent : 'Select';
    };

    btn.onclick = (e) => {
      e.stopPropagation();
      openGlassMenu(sel, btn, wrap);
    };
    sel.addEventListener('change', syncLabel);
    new MutationObserver(syncLabel).observe(sel, { childList: true });
    syncLabel();
  });
}

window.addEventListener('scroll', positionGlassMenu, true);
window.addEventListener('resize', positionGlassMenu);

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeGlassMenu();
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.glass-select') && !e.target.closest('.glass-select-menu')) {
    closeGlassMenu();
  }
  const btn = e.target.closest('.password-toggle');
  if (!btn) return;
  const input = document.getElementById(btn.dataset.target);
  if (!input) return;
  const show = input.type === 'password';
  input.classList.add('pw-peek-anim');
  setTimeout(() => {
    input.type = show ? 'text' : 'password';
    requestAnimationFrame(() => {
      input.classList.remove('pw-peek-anim');
    });
  }, 90);
  btn.textContent = show ? 'Hide' : 'Show';
  btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

const THEME_KEY = 'smsica_theme';
function applyTheme(theme) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
  localStorage.setItem(THEME_KEY, t);
  const btn = $('themeToggleBtn');
  if (btn) {
    btn.textContent = t === 'dark' ? 'Light' : 'Dark';
    btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  }
}
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  applyTheme(saved === 'dark' ? 'dark' : 'light');
}
initTheme();
$('themeToggleBtn')?.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
});

initGlassSelects();

function initBgParallax() {
  const blobs = [...document.querySelectorAll('.bg-blob')];
  if (!blobs.length) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mx = 0, my = 0, tx = 0, ty = 0, scrollY = window.scrollY || 0, t = 0;
  const onMove = (e) => {
    const x = (e.clientX / window.innerWidth - 0.5) * 2;
    const y = (e.clientY / window.innerHeight - 0.5) * 2;
    tx = x; ty = y;
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('scroll', () => { scrollY = window.scrollY || 0; }, { passive: true });
  if (reduce) return;
  const tick = () => {
    t += 0.003;
    mx += (tx - mx) * 0.05;
    my += (ty - my) * 0.05;
    blobs.forEach((b, i) => {
      const d = parseFloat(b.dataset.depth || 0.02);
      const dx = mx * d * window.innerWidth + Math.sin(t + i) * 18;
      const dy = my * d * window.innerHeight + Math.cos(t * 0.9 + i) * 14 + scrollY * d * 0.6;
      b.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
initBgParallax();

window.addEventListener('resize', () => requestAnimationFrame(updateNavIndicator));

async function boot() {
  if (!state.token || !state.user) return showAuth();
  try {
    const me = await api('GET', '/api/auth/me');
    state.user = me.user;
    localStorage.setItem('smsica_user', JSON.stringify(me.user));
    showApp();
  } catch {
    setSession('', null);
    showAuth();
  }
}

boot();