import { requireAuth } from './auth.js';
import { supabase } from './supabase.js';
import { renderLayout, showToast, escapeHtml } from './common.js';
import { formatCurrency, formatPnl } from './calculations.js';

let currentUser = null;
let accounts = [];
let tradesByAccount = new Map();

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;
  renderLayout('accounts.html', currentUser.email);
  setupEvents();
  await loadAccounts();
}

async function loadAccounts() {
  const grid = document.getElementById('accounts-grid');
  try {
    const [accRes, trRes] = await Promise.all([
      supabase.from('accounts').select('*').order('created_at', { ascending: true }),
      supabase.from('trades').select('account_id, pnl')
    ]);
    if (accRes.error) throw accRes.error;
    if (trRes.error) throw trRes.error;

    accounts = accRes.data || [];
    tradesByAccount = new Map();
    for (const t of trRes.data || []) {
      const prev = tradesByAccount.get(t.account_id) || { pnl: 0, count: 0 };
      prev.pnl += Number(t.pnl) || 0;
      prev.count += 1;
      tradesByAccount.set(t.account_id, prev);
    }
    renderAccounts();
  } catch (err) {
    showToast(err.message || 'Failed to load accounts.', 'error');
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-rose-500">Error loading accounts.</div>`;
  }
}

function renderAccounts() {
  const grid = document.getElementById('accounts-grid');
  if (accounts.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
        <p class="text-slate-500 dark:text-slate-400">No trading accounts yet. Create your first account to start logging trades.</p>
      </div>`;
    return;
  }

  grid.innerHTML = accounts.map((acc) => {
    const stats = tradesByAccount.get(acc.id) || { pnl: 0, count: 0 };
    const currentBalance = Number(acc.starting_balance) + stats.pnl;
    const pnlCls = stats.pnl > 0 ? 'text-emerald-500' : stats.pnl < 0 ? 'text-rose-500' : 'text-slate-500';

    return `
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 shadow-sm">
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="inline-block px-2 py-0.5 text-xs font-medium rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 mb-1.5">${escapeHtml(acc.account_type)}</span>
            <h3 class="font-bold text-lg">${escapeHtml(acc.account_name)}</h3>
            ${acc.firm_name ? `<p class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(acc.firm_name)}</p>` : ''}
          </div>
          <div class="flex items-center gap-1">
            <button data-edit="${acc.id}" class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Edit">
              <i data-lucide="pencil" class="w-4 h-4"></i>
            </button>
            <button data-delete="${acc.id}" class="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40" title="Delete">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-sm">
          <div>
            <p class="text-xs text-slate-500 dark:text-slate-400">Current Balance</p>
            <p class="font-bold text-base">${formatCurrency(currentBalance, acc.currency)}</p>
          </div>
          <div>
            <p class="text-xs text-slate-500 dark:text-slate-400">Net P&amp;L (${stats.count} trades)</p>
            <p class="font-semibold ${pnlCls}">${formatPnl(stats.pnl, acc.currency)}</p>
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (window.lucide) window.lucide.createIcons();

  grid.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openModal(accounts.find((a) => a.id === btn.dataset.edit)));
  });
  grid.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', () => deleteAccount(btn.dataset.delete));
  });
}

function openModal(acc = null) {
  document.getElementById('account-id').value = acc ? acc.id : '';
  document.getElementById('account_name').value = acc ? acc.account_name : '';
  document.getElementById('firm_name').value = acc ? (acc.firm_name || '') : '';
  document.getElementById('account_type').value = acc ? acc.account_type : 'Personal';
  document.getElementById('currency').value = acc ? acc.currency : 'USD';
  document.getElementById('starting_balance').value = acc ? acc.starting_balance : '';
  document.getElementById('modal-title').textContent = acc ? 'Edit Trading Account' : 'Add Trading Account';
  document.getElementById('account-modal').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('account-modal').classList.add('hidden');
}

async function deleteAccount(id) {
  if (!confirm('Delete this account and all its associated trades? This cannot be undone.')) return;
  try {
    const { error } = await supabase.from('accounts').delete().eq('id', id);
    if (error) throw error;
    showToast('Account deleted.', 'success');
    await loadAccounts();
  } catch (err) {
    showToast(err.message || 'Failed to delete account.', 'error');
  }
}

function setupEvents() {
  document.getElementById('add-account-btn').addEventListener('click', () => openModal(null));
  document.getElementById('close-modal-btn').addEventListener('click', closeModal);
  document.getElementById('cancel-modal-btn').addEventListener('click', closeModal);

  document.getElementById('account-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('account-id').value;
    const payload = {
      user_id: currentUser.id,
      account_name: document.getElementById('account_name').value.trim(),
      firm_name: document.getElementById('firm_name').value.trim() || null,
      account_type: document.getElementById('account_type').value,
      currency: document.getElementById('currency').value,
      starting_balance: Number(document.getElementById('starting_balance').value)
    };

    try {
      let res;
      if (id) {
        res = await supabase.from('accounts').update(payload).eq('id', id).select().single();
      } else {
        res = await supabase.from('accounts').insert(payload).select().single();
      }
      if (res.error) throw res.error;
      showToast(id ? 'Account updated.' : 'Account created.', 'success');
      closeModal();
      await loadAccounts();
    } catch (err) {
      showToast(err.message || 'Failed to save account.', 'error');
    }
  });
}

init();
