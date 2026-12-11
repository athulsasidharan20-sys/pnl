// Shared UI, Navigation, Theme, Toast, and Storage Helpers
import { signOut } from './auth.js';
import { MAX_UPLOAD_BYTES, ALLOWED_IMAGE_TYPES } from './config.js';
import { supabase } from './supabase.js';

const NAV_ITEMS = [
  { href: 'dashboard.html', label: 'Dashboard', icon: 'layout-dashboard' },
  { href: 'calendar.html', label: 'P&L Calendar', icon: 'calendar-days' },
  { href: 'trades.html?action=add', label: 'Add Trade', icon: 'plus-circle' },
  { href: 'trades.html', label: 'Trade History', icon: 'list-ordered' },
  { href: 'strategies.html', label: 'Strategy Library', icon: 'book-open' },
  { href: 'journal.html', label: 'Daily Journal', icon: 'notebook-pen' },
  { href: 'analytics.html', label: 'Analytics', icon: 'bar-chart-3' },
  { href: 'accounts.html', label: 'Accounts', icon: 'wallet' },
  { href: 'settings.html', label: 'Settings', icon: 'settings' }
];

export function initTheme() {
  const saved = localStorage.getItem('tradetrack_theme') || 'dark';
  applyTheme(saved);
}

export function applyTheme(theme) {
  const html = document.documentElement;
  if (theme === 'dark') {
    html.classList.add('dark');
  } else {
    html.classList.remove('dark');
  }
  localStorage.setItem('tradetrack_theme', theme);
}

export function toggleTheme() {
  const isDark = document.documentElement.classList.contains('dark');
  applyTheme(isDark ? 'light' : 'dark');
  return !isDark ? 'dark' : 'light';
}

export function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none';
    document.body.appendChild(container);
  }

  const colors = {
    success: 'bg-emerald-600 text-white border-emerald-500',
    error: 'bg-rose-600 text-white border-rose-500',
    info: 'bg-slate-800 text-white border-slate-700 dark:bg-slate-700'
  };

  const toast = document.createElement('div');
  toast.className = `toast-enter pointer-events-auto px-4 py-3 rounded-lg shadow-lg border text-sm font-medium flex items-center justify-between gap-3 ${colors[type] || colors.info}`;
  toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 4000);
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function renderLayout(activeHref, userEmail = '') {
  initTheme();
  const sidebar = document.getElementById('app-sidebar');
  const mobileNav = document.getElementById('mobile-nav');
  if (!sidebar) return;

  const currentPath = window.location.pathname.split('/').pop() || 'dashboard.html';
  const navLinksHtml = NAV_ITEMS.map((item) => {
    const isActive =
      activeHref === item.href ||
      (item.href === currentPath && !window.location.search.includes('action=add'));
    const activeCls = isActive
      ? 'bg-blue-600 text-white shadow-sm'
      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800';
    return `
      <a href="${item.href}" class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${activeCls}">
        <i data-lucide="${item.icon}" class="w-4 h-4 shrink-0"></i>
        <span class="nav-label truncate">${item.label}</span>
      </a>
    `;
  }).join('');

  sidebar.innerHTML = `
    <div class="flex items-center justify-between px-4 py-4 border-b border-slate-200 dark:border-slate-800">
      <a href="dashboard.html" class="flex items-center gap-2.5 font-bold text-lg tracking-tight text-slate-900 dark:text-white">
        <div class="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
          <i data-lucide="trending-up" class="w-5 h-5"></i>
        </div>
        <span class="brand-text">TradeTrack</span>
      </a>
      <button id="collapse-sidebar-btn" title="Toggle sidebar" class="hidden lg:inline-flex p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
        <i data-lucide="panel-left-close" class="w-4 h-4"></i>
      </button>
    </div>
    <nav class="flex-1 overflow-y-auto p-3 space-y-1">
      ${navLinksHtml}
    </nav>
    <div class="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
      <div class="px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400 truncate nav-label">${escapeHtml(userEmail)}</div>
      <div class="flex items-center gap-2">
        <button id="theme-toggle-btn" class="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
          <i data-lucide="sun-moon" class="w-4 h-4"></i>
          <span class="nav-label">Theme</span>
        </button>
        <button id="logout-btn" class="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors" title="Sign Out">
          <i data-lucide="log-out" class="w-4 h-4"></i>
        </button>
      </div>
    </div>
  `;

  if (mobileNav) {
    mobileNav.innerHTML = `
      <div class="flex items-center justify-between px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <a href="dashboard.html" class="flex items-center gap-2 font-bold text-base text-slate-900 dark:text-white">
          <div class="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white">
            <i data-lucide="trending-up" class="w-4 h-4"></i>
          </div>
          <span>TradeTrack</span>
        </a>
        <div class="flex items-center gap-2">
          <button id="mobile-theme-btn" class="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
            <i data-lucide="sun-moon" class="w-4 h-4"></i>
          </button>
          <button id="mobile-menu-btn" class="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
            <i data-lucide="menu" class="w-5 h-5"></i>
          </button>
        </div>
      </div>
      <div id="mobile-drawer" class="hidden fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm">
        <div class="w-64 h-full bg-white dark:bg-slate-900 p-4 flex flex-col justify-between shadow-xl">
          <div>
            <div class="flex items-center justify-between mb-4">
              <span class="font-bold text-lg text-slate-900 dark:text-white">Menu</span>
              <button id="mobile-close-btn" class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <i data-lucide="x" class="w-5 h-5"></i>
              </button>
            </div>
            <nav class="space-y-1">${navLinksHtml}</nav>
          </div>
          <button id="mobile-logout-btn" class="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
            <i data-lucide="log-out" class="w-4 h-4"></i> Sign Out
          </button>
        </div>
      </div>
    `;

    document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
      document.getElementById('mobile-drawer')?.classList.remove('hidden');
    });
    document.getElementById('mobile-close-btn')?.addEventListener('click', () => {
      document.getElementById('mobile-drawer')?.classList.add('hidden');
    });
    document.getElementById('mobile-theme-btn')?.addEventListener('click', toggleTheme);
    document.getElementById('mobile-logout-btn')?.addEventListener('click', signOut);
  }

  document.getElementById('collapse-sidebar-btn')?.addEventListener('click', () => {
    sidebar.classList.toggle('sidebar-collapsed');
  });
  document.getElementById('theme-toggle-btn')?.addEventListener('click', toggleTheme);
  document.getElementById('logout-btn')?.addEventListener('click', signOut);

  if (window.lucide) {
    window.lucide.createIcons();
  }
}

export function validateImageFile(file) {
  if (!file) return { valid: false, error: 'No file selected.' };
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return { valid: false, error: 'Invalid file type. Allowed: JPG, JPEG, PNG, WEBP.' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { valid: false, error: 'File exceeds 5 MB maximum size.' };
  }
  return { valid: true };
}

export async function getSignedImageUrl(bucket, path, expiresIn = 3600) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}

export function exportToCsv(filename, headers, rows) {
  const escapeCsv = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) => r.map(escapeCsv).join(','))
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
