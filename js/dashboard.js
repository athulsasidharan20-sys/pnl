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
  renderLayout('dashboard.html', currentUser.email);
  setupEvents();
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

    const accSel = document.getElementById('dash-account');
    accSel.innerHTML = '<option value="all">All Accounts</option>' +
      accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.account_name)} (${a.currency})</option>`).join('');

    updateDashboard();
  } catch (err) {
    showToast(err.message || 'Failed to load dashboard data.', 'error');
  }
}

function getDateBounds() {
  const range = document.getElementById('dash-date-range').value;
  const now = new Date();
  const toIso = (d) => d.toISOString().slice(0, 10);

  if (range === 'today') {
    const t = toIso(now);
    return { start: t, end: t };
  }
  if (range === 'week') {
    const day = now.getDay() || 7;
    const mon = new Date(now);
    mon.setDate(now.getDate() - day + 1);
    return { start: toIso(mon), end: toIso(now) };
  }
  if (range === 'month') {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: toIso(first), end: toIso(now) };
  }
  if (range === 'last_month') {
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    return { start: toIso(first), end: toIso(last) };
  }
  if (range === 'custom') {
    return {
      start: document.getElementById('dash-start').value || null,
      end: document.getElementById('dash-end').value || null
    };
  }
  return { start: null, end: null };
}

function updateDashboard() {
  const accId = document.getElementById('dash-account').value;
  const { start, end } = getDateBounds();
  const warnBox = document.getElementById('currency-warning');

  let selectedAccounts = accId === 'all' ? accounts : accounts.filter((a) => a.id === accId);
  const currencies = [...new Set(selectedAccounts.map((a) => a.currency))];

  if (accId === 'all' && currencies.length > 1) {
    warnBox.textContent = `Multiple currencies detected (${currencies.join(', ')}). Select an individual account to avoid mixing currencies.`;
    warnBox.classList.remove('hidden');
  } else {
    warnBox.classList.add('hidden');
  }

  const currency = currencies[0] || 'USD';

  const filtered = allTrades.filter((t) => {
    if (accId !== 'all' && t.account_id !== accId) return false;
    if (start && t.trade_date < start) return false;
    if (end && t.trade_date > end) return false;
    return true;
  });

  const m = calculateMetrics(filtered);
  renderCards(m, currency);
  renderCharts(m, filtered);
}

function renderCards(m, currency) {
  const cards = [
    { label: 'Total Net P&L', value: formatPnl(m.netPnl, currency), cls: m.netPnl >= 0 ? 'text-emerald-500' : 'text-rose-500' },
    { label: 'Total Trades', value: m.totalTrades, cls: '' },
    { label: 'Win Rate', value: `${m.winRate.toFixed(1)}%`, cls: '' },
    { label: 'Profit Factor', value: m.profitFactor === 'N/A' ? 'N/A' : m.profitFactor.toFixed(2), cls: '' },
    { label: 'Gross Profit', value: formatCurrency(m.grossProfit, currency), cls: 'text-emerald-500' },
    { label: 'Gross Loss', value: formatCurrency(m.grossLoss, currency), cls: 'text-rose-500' },
    { label: 'Average Win', value: formatCurrency(m.averageWin, currency), cls: 'text-emerald-500' },
    { label: 'Average Loss', value: formatCurrency(m.averageLoss, currency), cls: 'text-rose-500' },
    { label: 'Max Drawdown', value: formatCurrency(m.maxDrawdown, currency), cls: 'text-rose-500' },
    { label: 'Best Day', value: m.bestDay ? `${formatPnl(m.bestDay.pnl, currency)} (${m.bestDay.date})` : '—', cls: 'text-emerald-500' },
    { label: 'Worst Day', value: m.worstDay ? `${formatPnl(m.worstDay.pnl, currency)} (${m.worstDay.date})` : '—', cls: 'text-rose-500' }
  ];

  document.getElementById('summary-cards').innerHTML = cards.map((c) => `
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
      <p class="text-xs text-slate-500 dark:text-slate-400 mb-1">${c.label}</p>
      <p class="text-lg font-bold truncate ${c.cls}">${c.value}</p>
    </div>
  `).join('');
}

const crosshairPlugin = {
  id: 'tradetrackCrosshair',
  afterDatasetsDraw(chart) {
    const active = chart.tooltip?.getActiveElements?.();
    if (!active || active.length === 0) return;
    const x = active[0].element.x;
    const { top, bottom } = chart.chartArea;
    const ctx = chart.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(156, 163, 175, 0.45)';
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.restore();
  }
};

function renderChart(id, type, data, options = {}) {
  if (charts[id]) charts[id].destroy();
  const ctx = document.getElementById(id).getContext('2d');
  const isLine = type === 'line';
  charts[id] = new Chart(ctx, {
    type,
    data,
    plugins: isLine ? [crosshairPlugin] : [],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: isLine ? { mode: 'index', intersect: false } : { mode: 'nearest', intersect: true },
      plugins: {
        legend: { display: type === 'doughnut' },
        tooltip: {
          backgroundColor: '#0B1020',
          titleColor: '#9CA3AF',
          bodyColor: '#FFFFFF',
          borderColor: '#1e293b',
          borderWidth: 1,
          padding: 8,
          displayColors: false
        }
      },
      scales: type === 'doughnut' ? {} : {
        x: { grid: { color: 'rgba(148, 163, 184, 0.08)' }, ticks: { color: '#9CA3AF', maxTicksLimit: 8 } },
        y: { grid: { color: 'rgba(148, 163, 184, 0.1)' }, ticks: { color: '#9CA3AF' } }
      },
      ...options
    }
  });
}

function renderCharts(m, trades) {
  const emptyBox = document.getElementById('charts-empty');
  const gridBox = document.getElementById('charts-grid');
  if (trades.length === 0) {
    emptyBox.classList.remove('hidden');
    gridBox.classList.add('hidden');
    Object.values(charts).forEach((c) => c?.destroy());
    return;
  }
  emptyBox.classList.add('hidden');
  gridBox.classList.remove('hidden');

  renderChart('chart-equity', 'line', {
    labels: m.equityCurve.map((p) => p.date),
    datasets: [{
      label: 'Cumulative P&L',
      data: m.equityCurve.map((p) => p.equity),
      borderColor: '#1E5ABC',
      backgroundColor: 'rgba(30,90,188,0.12)',
      borderWidth: 2,
      pointRadius: 0,
      pointHoverRadius: 4,
      pointHoverBackgroundColor: '#1E5ABC',
      pointHoverBorderColor: '#FFFFFF',
      pointHoverBorderWidth: 1.5,
      fill: true,
      tension: 0.2
    }]
  });

  renderChart('chart-drawdown', 'line', {
    labels: m.drawdownCurve.map((p) => p.date),
    datasets: [{
      label: 'Drawdown',
      data: m.drawdownCurve.map((p) => p.drawdown),
      borderColor: '#e11d48',
      backgroundColor: 'rgba(225,29,72,0.12)',
      borderWidth: 2,
      pointRadius: 0,
      pointHoverRadius: 4,
      pointHoverBackgroundColor: '#e11d48',
      pointHoverBorderColor: '#FFFFFF',
      pointHoverBorderWidth: 1.5,
      fill: true,
      tension: 0.2
    }]
  });

  const dailyMap = new Map();
  const monthlyMap = new Map();
  for (const t of trades) {
    const pnl = Number(t.pnl) || 0;
    dailyMap.set(t.trade_date, (dailyMap.get(t.trade_date) || 0) + pnl);
    const ym = t.trade_date.slice(0, 7);
    monthlyMap.set(ym, (monthlyMap.get(ym) || 0) + pnl);
  }
  const dailyLabels = [...dailyMap.keys()].sort();
  const dailyVals = dailyLabels.map((d) => dailyMap.get(d));

  renderChart('chart-daily', 'bar', {
    labels: dailyLabels,
    datasets: [{ label: 'Daily P&L', data: dailyVals, backgroundColor: dailyVals.map((v) => v >= 0 ? '#10b981' : '#f43f5e'), barPercentage: 0.55, categoryPercentage: 0.7 }]
  });

  const monthlyLabels = [...monthlyMap.keys()].sort();
  const monthlyVals = monthlyLabels.map((ym) => monthlyMap.get(ym));

  renderChart('chart-monthly', 'bar', {
    labels: monthlyLabels,
    datasets: [{ label: 'Monthly P&L', data: monthlyVals, backgroundColor: monthlyVals.map((v) => v >= 0 ? '#10b981' : '#f43f5e'), barPercentage: 0.55, categoryPercentage: 0.7 }]
  });

  renderChart('chart-winloss', 'doughnut', {
    labels: ['Wins', 'Losses', 'Breakeven'],
    datasets: [{ data: [m.wins, m.losses, m.breakeven], backgroundColor: ['#10b981', '#f43f5e', '#64748b'] }]
  });
}

function setupEvents() {
  document.getElementById('dash-account').addEventListener('change', updateDashboard);
  document.getElementById('dash-date-range').addEventListener('change', (e) => {
    document.getElementById('custom-date-box').classList.toggle('hidden', e.target.value !== 'custom');
    updateDashboard();
  });
  document.getElementById('dash-start').addEventListener('change', updateDashboard);
  document.getElementById('dash-end').addEventListener('change', updateDashboard);
}

init();
