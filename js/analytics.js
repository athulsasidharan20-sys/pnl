import { requireAuth } from './auth.js';
import { supabase } from './supabase.js';
import { renderLayout, showToast, escapeHtml } from './common.js';
import { calculateMetrics, formatCurrency, formatPnl } from './calculations.js';

let currentUser = null;
let accounts = [];
let allTrades = [];
const charts = {};

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;
  renderLayout('analytics.html', currentUser.email);
  document.getElementById('analytics-account').addEventListener('change', renderAnalytics);
  await loadData();
}

async function loadData() {
  try {
    const [accRes, trRes] = await Promise.all([
      supabase.from('accounts').select('*').order('account_name'),
      supabase.from('trades').select('*').order('trade_date', { ascending: true })
    ]);
    if (accRes.error) throw accRes.error;
    if (trRes.error) throw trRes.error;

    accounts = accRes.data || [];
    allTrades = trRes.data || [];

    const sel = document.getElementById('analytics-account');
    sel.innerHTML = '<option value="all">All Accounts</option>' +
      accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.account_name)} (${a.currency})</option>`).join('');

    renderAnalytics();
  } catch (err) {
    showToast(err.message || 'Failed to load analytics.', 'error');
  }
}

function renderAnalytics() {
  const accId = document.getElementById('analytics-account').value;
  const selectedAccounts = accId === 'all' ? accounts : accounts.filter((a) => a.id === accId);
  const currency = selectedAccounts[0]?.currency || 'USD';
  const trades = accId === 'all' ? allTrades : allTrades.filter((t) => t.account_id === accId);

  const m = calculateMetrics(trades);

  const items = [
    ['Net P&L', formatPnl(m.netPnl, currency)],
    ['Gross Profit', formatCurrency(m.grossProfit, currency)],
    ['Gross Loss', formatCurrency(m.grossLoss, currency)],
    ['Total Trades', m.totalTrades],
    ['Wins / Losses / BE', `${m.wins} / ${m.losses} / ${m.breakeven}`],
    ['Win Rate', `${m.winRate.toFixed(1)}%`],
    ['Profit Factor', m.profitFactor === 'N/A' ? 'N/A' : m.profitFactor.toFixed(2)],
    ['Expectancy', formatPnl(m.expectancy, currency)],
    ['Average Win', formatCurrency(m.averageWin, currency)],
    ['Average Loss', formatCurrency(m.averageLoss, currency)],
    ['Max Drawdown', formatCurrency(m.maxDrawdown, currency)],
    ['Best / Worst Day', `${m.bestDay ? formatPnl(m.bestDay.pnl, currency) : '—'} / ${m.worstDay ? formatPnl(m.worstDay.pnl, currency) : '—'}`]
  ];

  document.getElementById('analytics-metrics').innerHTML = items.map(([label, val]) => `
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
      <p class="text-xs text-slate-500 dark:text-slate-400 mb-1">${label}</p>
      <p class="text-base font-bold truncate">${val}</p>
    </div>
  `).join('');

  if (charts.eq) charts.eq.destroy();
  charts.eq = new Chart(document.getElementById('an-equity').getContext('2d'), {
    type: 'line',
    data: {
      labels: m.equityCurve.map((p) => p.date),
      datasets: [{
        label: 'Cumulative P&L',
        data: m.equityCurve.map((p) => p.equity),
        borderColor: '#1E5ABC',
        fill: true,
        backgroundColor: 'rgba(30,90,188,0.12)',
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0.2
      }]
    },
    options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false } }
  });

  const symMap = new Map();
  for (const t of trades) symMap.set(t.symbol, (symMap.get(t.symbol) || 0) + Number(t.pnl));
  const syms = [...symMap.keys()];
  const symVals = syms.map((s) => symMap.get(s));

  if (charts.sym) charts.sym.destroy();
  charts.sym = new Chart(document.getElementById('an-symbol').getContext('2d'), {
    type: 'bar',
    data: {
      labels: syms,
      datasets: [{ label: 'P&L by Symbol', data: symVals, backgroundColor: symVals.map((v) => v >= 0 ? '#10b981' : '#f43f5e') }]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });
}

init();
