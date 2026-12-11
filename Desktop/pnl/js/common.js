const ICONS_READY = () => window.lucide?.createIcons?.();

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('tradetrack-theme', theme);
  document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
    button.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
  });
}

function initializeTheme() {
  setTheme(localStorage.getItem('tradetrack-theme') || 'dark');
}

function formatMoney(value, currency = 'USD') {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return 'N/A';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value));
}

function formatNumber(value, suffix = '') {
  return value === null || value === undefined ? 'N/A' : `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}${suffix}`;
}

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3200);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  })[character]);
}

function todayLocal() {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function downloadCsv(filename, rows) {
  if (!rows.length) return showToast('No records to export', 'error');
  const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

async function loadProfile(user) {
  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  return data;
}

async function signedImageUrl(bucket, path) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
}

function confirmDelete(message = 'Delete this record?') {
  return window.confirm(message);
}

async function renderAppShell(activePath) {
  initializeTheme();
  const user = await requireAuth();
  if (!user) return null;
  await ensureProfile(user);

  const { data: accounts = [] } = await window.TradeTrackSupabase
    .from('accounts')
    .select('*')
    .eq('user_id', user.id)
    .order('account_name');

  const profile = await loadProfile(user);
  const nav = [
    ['dashboard.html','Dashboard','layout-dashboard'], ['calendar.html','P&L Calendar','calendar-days'],
    ['trades.html','Add & Manage Trades','circle-dollar-sign'], ['trades.html','Trade History','chart-no-axes-combined'],
    ['strategies.html','Strategy Library','book-open'], ['journal.html','Daily Journal','notebook-tabs'],
    ['analytics.html','Analytics','chart-spline'], ['accounts.html','Accounts','wallet-cards'], ['settings.html','Settings','settings']
  ];

  document.getElementById('app').innerHTML = `
    <div class="app-shell">
      <aside class="sidebar" id="sidebar">
        <div class="brand-row"><div class="brand-mark">T</div><span class="brand-name">TradeTrack</span><button class="icon-button sidebar-toggle" id="collapseSidebar" aria-label="Collapse sidebar">‹</button></div>
        <nav class="nav-list">${nav.map(([href,label,icon],index) => `<a class="nav-item ${href === activePath || (activePath === 'trades.html' && index === 2) ? 'active' : ''}" href="${href}"><i data-lucide="${icon}"></i><span>${label}</span></a>`).join('')}</nav>
        <div class="profile-row"><div class="profile-avatar">${escapeHtml((profile?.full_name || user.email || 'T').charAt(0).toUpperCase())}</div><div class="profile-copy"><strong>${escapeHtml(profile?.full_name || profile?.username || 'Trader')}</strong><small>${escapeHtml(user.email)}</small></div></div>
        <select id="currentAccount" class="account-select" aria-label="Current account"><option value="">All accounts</option>${accounts.map((account) => `<option value="${account.id}">${escapeHtml(account.account_name)}</option>`).join('')}</select>
        <div class="footer-actions"><button class="secondary-button" data-theme-toggle onclick="setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')"><span>Light mode</span></button><button class="secondary-button" onclick="logoutUser()"><span>Logout</span></button></div>
      </aside>
      <main class="main-area"><header class="topbar"><button class="icon-button mobile-menu" id="openMobileMenu" aria-label="Open menu">☰</button></header><div class="page-content" id="pageContent"></div></main>
    </div>`;

  document.getElementById('collapseSidebar').addEventListener('click', () => document.querySelector('.app-shell').classList.toggle('sidebar-collapsed'));
  document.getElementById('openMobileMenu').addEventListener('click', () => document.getElementById('sidebar').classList.toggle('mobile-open'));
  const savedAccount = localStorage.getItem('tradetrack-account');
  if (savedAccount) document.getElementById('currentAccount').value = savedAccount;
  document.getElementById('currentAccount').addEventListener('change', (event) => {
    localStorage.setItem('tradetrack-account', event.target.value);
    window.dispatchEvent(new CustomEvent('account-changed', { detail: event.target.value }));
  });
  ICONS_READY();
  return { user, accounts, profile };
}
