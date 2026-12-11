import { requireAuth } from './auth.js';
import { supabase } from './supabase.js';
import { renderLayout, showToast, escapeHtml, validateImageFile, getSignedImageUrl, exportToCsv } from './common.js';
import { formatPnl } from './calculations.js';

let currentUser = null;
let accounts = [];
let accountMap = new Map();
let allTrades = [];
let filteredTrades = [];
let currentPage = 1;
const PAGE_SIZE = 20;

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;
  const isAdd = new URLSearchParams(window.location.search).get('action') === 'add';
  renderLayout(isAdd ? 'trades.html?action=add' : 'trades.html', currentUser.email);
  setupEvents();
  await loadData();
  if (isAdd) openTradeModal(null);
}

async function loadData() {
  try {
    const [accRes, trRes] = await Promise.all([
      supabase.from('accounts').select('*').order('account_name'),
      supabase.from('trades').select('*, trade_images(id, image_path)').order('trade_date', { ascending: false })
    ]);
    if (accRes.error) throw accRes.error;
    if (trRes.error) throw trRes.error;

    accounts = accRes.data || [];
    accountMap = new Map(accounts.map((a) => [a.id, a]));
    allTrades = trRes.data || [];

    populateAccountSelects();
    applyFilters();
  } catch (err) {
    showToast(err.message || 'Failed to load trades.', 'error');
  }
}

function populateAccountSelects() {
  const filterSel = document.getElementById('filter-account');
  const formSel = document.getElementById('account_id');
  filterSel.innerHTML = '<option value="">All Accounts</option>' +
    accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.account_name)} (${a.currency})</option>`).join('');
  formSel.innerHTML = accounts.length
    ? accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.account_name)} (${a.currency})</option>`).join('')
    : '<option value="">No accounts — create one first</option>';
}

function applyFilters() {
  const sym = document.getElementById('filter-symbol').value.trim().toLowerCase();
  const acc = document.getElementById('filter-account').value;
  const dir = document.getElementById('filter-direction').value;
  const res = document.getElementById('filter-result').value;
  const dt = document.getElementById('filter-date').value;
  const sort = document.getElementById('sort-by').value;

  filteredTrades = allTrades.filter((t) => {
    if (sym && !t.symbol.toLowerCase().includes(sym)) return false;
    if (acc && t.account_id !== acc) return false;
    if (dir && t.direction !== dir) return false;
    if (res && t.result !== res) return false;
    if (dt && t.trade_date !== dt) return false;
    return true;
  });

  filteredTrades.sort((a, b) => {
    if (sort === 'date_asc') return a.trade_date.localeCompare(b.trade_date);
    if (sort === 'pnl_desc') return Number(b.pnl) - Number(a.pnl);
    if (sort === 'pnl_asc') return Number(a.pnl) - Number(b.pnl);
    return b.trade_date.localeCompare(a.trade_date);
  });

  currentPage = 1;
  renderTable();
}

function renderTable() {
  const tbody = document.getElementById('trades-tbody');
  const pagBar = document.getElementById('pagination-bar');

  if (filteredTrades.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-10 text-center text-slate-500">No trades found.</td></tr>`;
    pagBar.innerHTML = '';
    return;
  }

  const totalPages = Math.ceil(filteredTrades.length / PAGE_SIZE);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = filteredTrades.slice(start, start + PAGE_SIZE);

  tbody.innerHTML = pageItems.map((t) => {
    const acc = accountMap.get(t.account_id);
    const currency = acc ? acc.currency : 'USD';
    const pnlCls = Number(t.pnl) > 0 ? 'text-emerald-500' : Number(t.pnl) < 0 ? 'text-rose-500' : 'text-slate-500';
    const badgeCls = t.result === 'Win'
      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
      : t.result === 'Loss'
      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400';

    return `
      <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
        <td class="px-4 py-3 whitespace-nowrap">${escapeHtml(t.trade_date)}</td>
        <td class="px-4 py-3 font-semibold">${escapeHtml(t.symbol)}</td>
        <td class="px-4 py-3">${escapeHtml(t.direction)}</td>
        <td class="px-4 py-3 text-center">${Math.max(1, parseInt(t.trade_count, 10) || 1)}</td>
        <td class="px-4 py-3 text-slate-600 dark:text-slate-400">${escapeHtml(acc ? acc.account_name : 'Unknown')}</td>
        <td class="px-4 py-3 text-right font-semibold ${pnlCls}">${formatPnl(t.pnl, currency)}</td>
        <td class="px-4 py-3"><span class="px-2 py-0.5 rounded text-xs font-medium ${badgeCls}">${escapeHtml(t.result)}</span></td>
        <td class="px-4 py-3 text-right whitespace-nowrap space-x-1">
          <button data-view="${t.id}" class="p-1.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="View Details"><i data-lucide="eye" class="w-4 h-4"></i></button>
          <button data-edit="${t.id}" class="p-1.5 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Edit"><i data-lucide="pencil" class="w-4 h-4"></i></button>
          <button data-delete="${t.id}" class="p-1.5 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40" title="Delete"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
        </td>
      </tr>
    `;
  }).join('');

  pagBar.innerHTML = `
    <span>Showing ${start + 1}–${Math.min(start + PAGE_SIZE, filteredTrades.length)} of ${filteredTrades.length}</span>
    <div class="flex gap-2">
      <button id="prev-page" ${currentPage <= 1 ? 'disabled' : ''} class="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Prev</button>
      <button id="next-page" ${currentPage >= totalPages ? 'disabled' : ''} class="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Next</button>
    </div>
  `;

  if (window.lucide) window.lucide.createIcons();

  document.getElementById('prev-page')?.addEventListener('click', () => { currentPage--; renderTable(); });
  document.getElementById('next-page')?.addEventListener('click', () => { currentPage++; renderTable(); });
  tbody.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => viewTrade(b.dataset.view)));
  tbody.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => openTradeModal(allTrades.find((t) => t.id === b.dataset.edit))));
  tbody.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', () => deleteTrade(b.dataset.delete)));
}

function openTradeModal(trade = null) {
  if (accounts.length === 0) {
    showToast('Please create a trading account first.', 'error');
    return;
  }
  document.getElementById('trade-id').value = trade ? trade.id : '';
  document.getElementById('trade_date').value = trade ? trade.trade_date : new Date().toISOString().slice(0, 10);
  document.getElementById('symbol').value = trade ? trade.symbol : '';
  document.getElementById('direction').value = trade ? trade.direction : 'Buy';
  document.getElementById('trade_count').value = trade ? Math.max(1, parseInt(trade.trade_count, 10) || 1) : 1;
  document.getElementById('pnl').value = trade ? trade.pnl : '';
  document.getElementById('account_id').value = trade ? trade.account_id : accounts[0].id;
  document.getElementById('notes').value = trade ? (trade.notes || '') : '';
  document.getElementById('screenshot').value = '';
  document.getElementById('trade-modal-title').textContent = trade ? 'Edit Trade' : 'Add Trade';
  document.getElementById('trade-modal').classList.remove('hidden');
}

async function viewTrade(id) {
  const trade = allTrades.find((t) => t.id === id);
  if (!trade) return;
  const acc = accountMap.get(trade.account_id);
  const content = document.getElementById('detail-content');
  content.innerHTML = `
    <div class="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg">
      <div><span class="text-slate-500">Date:</span> <strong>${escapeHtml(trade.trade_date)}</strong></div>
      <div><span class="text-slate-500">Symbol:</span> <strong>${escapeHtml(trade.symbol)}</strong></div>
      <div><span class="text-slate-500">Direction:</span> <strong>${escapeHtml(trade.direction)}</strong></div>
      <div><span class="text-slate-500">P&amp;L:</span> <strong>${formatPnl(trade.pnl, acc?.currency)}</strong></div>
    </div>
    <div><p class="text-xs text-slate-500 mb-1">Notes</p><p class="whitespace-pre-wrap">${escapeHtml(trade.notes || 'No notes.')}</p></div>
    <div id="detail-images" class="space-y-2"><p class="text-xs text-slate-500">Loading screenshots...</p></div>
  `;
  document.getElementById('detail-modal').classList.remove('hidden');

  const imgBox = document.getElementById('detail-images');
  const imgs = trade.trade_images || [];
  if (imgs.length === 0) {
    imgBox.innerHTML = '<p class="text-xs text-slate-500">No screenshots attached.</p>';
    return;
  }
  try {
    const urls = await Promise.all(imgs.map((img) => getSignedImageUrl('trade-screenshots', img.image_path)));
    imgBox.innerHTML = urls.map((u, idx) => `
      <div class="space-y-1">
        <img src="${u}" alt="Trade screenshot" class="rounded-lg border border-slate-200 dark:border-slate-700 max-h-64 w-auto" />
        <button data-del-img="${imgs[idx].id}" data-path="${imgs[idx].image_path}" class="text-xs text-rose-500 hover:underline">Delete screenshot</button>
      </div>
    `).join('');
    imgBox.querySelectorAll('[data-del-img]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this screenshot?')) return;
        await supabase.storage.from('trade-screenshots').remove([btn.dataset.path]);
        await supabase.from('trade_images').delete().eq('id', btn.dataset.delImg);
        showToast('Screenshot deleted.', 'success');
        document.getElementById('detail-modal').classList.add('hidden');
        await loadData();
      });
    });
  } catch (err) {
    imgBox.innerHTML = `<p class="text-xs text-rose-500">Failed to load screenshots.</p>`;
  }
}

async function deleteTrade(id) {
  if (!confirm('Delete this trade?')) return;
  const trade = allTrades.find((t) => t.id === id);
  try {
    if (trade?.trade_images?.length) {
      await supabase.storage.from('trade-screenshots').remove(trade.trade_images.map((i) => i.image_path));
    }
    const { error } = await supabase.from('trades').delete().eq('id', id);
    if (error) throw error;
    showToast('Trade deleted.', 'success');
    await loadData();
  } catch (err) {
    showToast(err.message || 'Failed to delete trade.', 'error');
  }
}

function setupEvents() {
  document.getElementById('add-trade-btn').addEventListener('click', () => openTradeModal(null));
  document.getElementById('close-trade-modal').addEventListener('click', () => document.getElementById('trade-modal').classList.add('hidden'));
  document.getElementById('cancel-trade-modal').addEventListener('click', () => document.getElementById('trade-modal').classList.add('hidden'));
  document.getElementById('close-detail-modal').addEventListener('click', () => document.getElementById('detail-modal').classList.add('hidden'));

  ['filter-symbol', 'filter-account', 'filter-direction', 'filter-result', 'filter-date', 'sort-by'].forEach((id) => {
    document.getElementById(id).addEventListener('input', applyFilters);
    document.getElementById(id).addEventListener('change', applyFilters);
  });

  document.getElementById('export-csv-btn').addEventListener('click', () => {
    const headers = ['Date', 'Symbol', 'Direction', 'Number of Trades', 'Account', 'Currency', 'PnL', 'Result', 'Notes'];
    const rows = filteredTrades.map((t) => {
      const acc = accountMap.get(t.account_id);
      return [t.trade_date, t.symbol, t.direction, Math.max(1, parseInt(t.trade_count, 10) || 1), acc?.account_name || '', acc?.currency || 'USD', t.pnl, t.result, t.notes || ''];
    });
    exportToCsv(`tradetrack-trades-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  });

  document.getElementById('trade-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('trade-id').value;
    const fileInput = document.getElementById('screenshot');
    const file = fileInput.files[0];

    if (file) {
      const check = validateImageFile(file);
      if (!check.valid) {
        showToast(check.error, 'error');
        return;
      }
    }

    const tradeCount = parseInt(document.getElementById('trade_count').value, 10);
    if (!Number.isInteger(tradeCount) || tradeCount < 1) {
      showToast('Number of Trades must be a positive integer.', 'error');
      return;
    }

    const tradeData = {
      user_id: currentUser.id,
      account_id: document.getElementById('account_id').value,
      trade_date: document.getElementById('trade_date').value,
      symbol: document.getElementById('symbol').value.trim().toUpperCase(),
      direction: document.getElementById('direction').value,
      trade_count: tradeCount,
      pnl: Number(document.getElementById('pnl').value),
      notes: document.getElementById('notes').value.trim() || null
    };

    try {
      let savedTrade;
      if (id) {
        const { data, error } = await supabase.from('trades').update(tradeData).eq('id', id).select().single();
        if (error) throw error;
        savedTrade = data;
      } else {
        const { data, error } = await supabase.from('trades').insert(tradeData).select().single();
        if (error) throw error;
        savedTrade = data;
      }

      if (file && savedTrade) {
        const path = `${currentUser.id}/${savedTrade.id}/${Date.now()}-${file.name}`;
        const { error: upErr } = await supabase.storage.from('trade-screenshots').upload(path, file, { upsert: true });
        if (upErr) throw upErr;
        const { error: imgErr } = await supabase.from('trade_images').insert({
          user_id: currentUser.id,
          trade_id: savedTrade.id,
          image_path: path
        });
        if (imgErr) throw imgErr;
      }

      showToast(id ? 'Trade updated.' : 'Trade saved.', 'success');
      document.getElementById('trade-modal').classList.add('hidden');
      await loadData();
    } catch (err) {
      showToast(err.message || 'Failed to save trade.', 'error');
    }
  });
}

init();
