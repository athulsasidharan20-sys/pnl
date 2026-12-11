import { requireAuth } from './auth.js';
import { supabase } from './supabase.js';
import { renderLayout, showToast, escapeHtml } from './common.js';
import { formatPnl, groupTradesByDate } from './calculations.js';

let currentUser = null;
let accounts = [];
let allTrades = [];
let journalsByDate = new Map();
let currentYear = new Date().getFullYear();
let currentMonth = new Date().getMonth();

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;
  renderLayout('calendar.html', currentUser.email);
  setupEvents();
  await loadData();
}

async function loadData() {
  try {
    const [accRes, trRes, jRes] = await Promise.all([
      supabase.from('accounts').select('*').order('account_name'),
      supabase.from('trades').select('*').order('trade_date', { ascending: true }),
      supabase.from('daily_journals').select('*')
    ]);
    if (accRes.error) throw accRes.error;
    if (trRes.error) throw trRes.error;
    if (jRes.error) throw jRes.error;

    accounts = accRes.data || [];
    allTrades = trRes.data || [];
    journalsByDate = new Map((jRes.data || []).map((j) => [j.journal_date, j]));

    const sel = document.getElementById('cal-account');
    sel.innerHTML = '<option value="all">All Accounts</option>' +
      accounts.map((a) => `<option value="${a.id}">${escapeHtml(a.account_name)} (${a.currency})</option>`).join('');

    renderCalendar();
  } catch (err) {
    showToast(err.message || 'Failed to load calendar data.', 'error');
  }
}

function renderCalendar() {
  const accId = document.getElementById('cal-account').value;
  const currency = accId === 'all' ? (accounts[0]?.currency || 'USD') : (accounts.find((a) => a.id === accId)?.currency || 'USD');
  const filtered = accId === 'all' ? allTrades : allTrades.filter((t) => t.account_id === accId);
  const byDate = groupTradesByDate(filtered);

  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  document.getElementById('month-label').textContent = `${monthNames[currentMonth]} ${currentYear}`;

  const firstDay = new Date(currentYear, currentMonth, 1);
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
  const todayStr = new Date().toISOString().slice(0, 10);

  const grid = document.getElementById('calendar-grid');
  let html = '';
  let dayCounter = 1;

  for (let week = 0; week < 6 && dayCounter <= daysInMonth; week++) {
    let weekPnl = 0;
    let weekTrades = 0;
    let weekWins = 0;
    let weekLosses = 0;
    let rowHtml = '<div class="grid grid-cols-8 gap-2">';

    for (let col = 0; col < 7; col++) {
      if ((week === 0 && col < startOffset) || dayCounter > daysInMonth) {
        rowHtml += '<div class="calendar-day rounded-lg bg-slate-50/50 dark:bg-slate-950/30 border border-transparent"></div>';
      } else {
        const dStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(dayCounter).padStart(2, '0')}`;
        const dayTrades = byDate.get(dStr) || [];
        const dayPnl = dayTrades.reduce((s, t) => s + Number(t.pnl), 0);
        const dayCount = dayTrades.reduce((s, t) => s + Math.max(1, parseInt(t.trade_count, 10) || 1), 0);
        weekPnl += dayPnl;
        weekTrades += dayCount;
        weekWins += dayTrades.filter((t) => t.result === 'Win').length;
        weekLosses += dayTrades.filter((t) => t.result === 'Loss').length;

        let cardCls = 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800';
        let pnlCls = 'text-slate-500';
        if (dayTrades.length > 0 && dStr <= todayStr) {
          if (dayPnl > 0) {
            cardCls = 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800';
            pnlCls = 'text-emerald-600 dark:text-emerald-400';
          } else if (dayPnl < 0) {
            cardCls = 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800';
            pnlCls = 'text-rose-600 dark:text-rose-400';
          }
        }

        rowHtml += `
          <button data-date="${dStr}" class="calendar-day text-left p-2 rounded-lg border ${cardCls} flex flex-col justify-between">
            <span class="text-xs font-semibold ${dStr === todayStr ? 'text-blue-600 underline' : ''}">${dayCounter}</span>
            ${dayTrades.length > 0 ? `
              <div>
                <p class="text-xs font-bold truncate ${pnlCls}">${formatPnl(dayPnl, currency)}</p>
                <p class="text-[11px] text-slate-500">${dayCount} trade${dayCount > 1 ? 's' : ''}</p>
              </div>
            ` : '<span class="text-[11px] text-slate-400">—</span>'}
          </button>
        `;
        dayCounter++;
      }
    }

    const weekCls = weekPnl > 0 ? 'text-emerald-500' : weekPnl < 0 ? 'text-rose-500' : 'text-slate-500';
    rowHtml += `
      <div class="calendar-day p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex flex-col justify-between">
        <span class="text-[11px] font-semibold text-blue-600">W${week + 1}</span>
        <div>
          <p class="text-xs font-bold truncate ${weekCls}">${formatPnl(weekPnl, currency)}</p>
          <p class="text-[10px] text-slate-500">${weekTrades}T (${weekWins}W/${weekLosses}L)</p>
        </div>
      </div>
    </div>`;
    html += rowHtml;
  }

  grid.innerHTML = html;
  grid.querySelectorAll('[data-date]').forEach((btn) => {
    btn.addEventListener('click', () => openDayModal(btn.dataset.date, byDate.get(btn.dataset.date) || [], currency));
  });
}

function openDayModal(dateStr, dayTrades, currency) {
  document.getElementById('day-modal-title').textContent = `Summary for ${dateStr}`;
  const netPnl = dayTrades.reduce((s, t) => s + Number(t.pnl), 0);
  const totalCount = dayTrades.reduce((s, t) => s + Math.max(1, parseInt(t.trade_count, 10) || 1), 0);
  const wins = dayTrades.filter((t) => t.result === 'Win').length;
  const losses = dayTrades.filter((t) => t.result === 'Loss').length;
  const be = dayTrades.filter((t) => t.result === 'Breakeven').length;
  const journal = journalsByDate.get(dateStr);

  document.getElementById('day-modal-body').innerHTML = `
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-lg">
      <div><span class="text-xs text-slate-500">Net P&amp;L</span><p class="font-bold">${formatPnl(netPnl, currency)}</p></div>
      <div><span class="text-xs text-slate-500">Trades</span><p class="font-bold">${totalCount}</p></div>
      <div><span class="text-xs text-slate-500">W / L / BE</span><p class="font-bold">${wins} / ${losses} / ${be}</p></div>
    </div>
    <div>
      <h4 class="font-semibold mb-1.5">Trades</h4>
      ${dayTrades.length ? dayTrades.map((t) => `
        <div class="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
          <span><strong>${escapeHtml(t.symbol)}</strong> (${t.direction})</span>
          <span class="${Number(t.pnl) >= 0 ? 'text-emerald-500' : 'text-rose-500'} font-semibold">${formatPnl(t.pnl, currency)}</span>
        </div>
      `).join('') : '<p class="text-slate-500">No trades recorded.</p>'}
    </div>
    <div>
      <h4 class="font-semibold mb-1">Daily Journal</h4>
      ${journal ? `<p class="text-slate-600 dark:text-slate-300"><strong>Mood:</strong> ${escapeHtml(journal.mood || '—')}</p><p class="mt-1 whitespace-pre-wrap">${escapeHtml(journal.daily_reflection || '')}</p>` : '<p class="text-slate-500">No journal entry for this date.</p>'}
    </div>
  `;
  document.getElementById('day-modal').classList.remove('hidden');
}

function setupEvents() {
  document.getElementById('cal-account').addEventListener('change', renderCalendar);
  document.getElementById('prev-month').addEventListener('click', () => {
    currentMonth--;
    if (currentMonth < 0) { currentMonth = 11; currentYear--; }
    renderCalendar();
  });
  document.getElementById('next-month').addEventListener('click', () => {
    currentMonth++;
    if (currentMonth > 11) { currentMonth = 0; currentYear++; }
    renderCalendar();
  });
  document.getElementById('close-day-modal').addEventListener('click', () => {
    document.getElementById('day-modal').classList.add('hidden');
  });
}

init();
