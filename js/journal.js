import { requireAuth } from './auth.js';
import { supabase } from './supabase.js';
import { renderLayout, showToast, escapeHtml } from './common.js';
import { formatPnl } from './calculations.js';

const DEFAULT_CHECKLIST = [
  'Waited for A+ setup',
  'Respected max daily loss',
  'Did not revenge trade',
  'Followed risk per trade',
  'Reviewed trades after session'
];

let currentUser = null;
let allJournals = [];

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;
  renderLayout('journal.html', currentUser.email);

  const dateInput = document.getElementById('journal-date');
  dateInput.value = new Date().toISOString().slice(0, 10);
  dateInput.addEventListener('change', () => loadForDate(dateInput.value));

  document.getElementById('journal-form').addEventListener('submit', saveJournal);
  await loadAllJournals();
  await loadForDate(dateInput.value);
}

async function loadAllJournals() {
  const { data, error } = await supabase
    .from('daily_journals')
    .select('*')
    .order('journal_date', { ascending: true });
  if (error) {
    showToast(error.message || 'Failed to load journal history.', 'error');
    return;
  }
  allJournals = data || [];
  const selectedDate = document.getElementById('journal-date').value;
  const iconList = document.getElementById('journal-icon-list');
  const hist = document.getElementById('journal-history');

  if (allJournals.length === 0) {
    iconList.innerHTML = '';
    hist.innerHTML = '<p class="py-4 text-slate-500">No journal entries yet.</p>';
    return;
  }

  iconList.innerHTML = allJournals.map((j) => {
    const isSel = j.journal_date === selectedDate;
    const cls = isSel
      ? 'bg-[#1E5ABC] text-white border-[#1E5ABC]'
      : 'bg-[#151C2E] text-slate-300 border-slate-700 hover:border-[#1E5ABC]';
    return `
      <button type="button" data-jicon="${j.journal_date}" title="${escapeHtml(j.journal_date)}"
        class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${cls}">
        <i data-lucide="notebook-pen" class="w-3.5 h-3.5"></i>
        <span>${escapeHtml(j.journal_date)}</span>
      </button>
    `;
  }).join('');

  iconList.querySelectorAll('[data-jicon]').forEach((b) => {
    b.addEventListener('click', () => {
      document.getElementById('journal-date').value = b.dataset.jicon;
      loadForDate(b.dataset.jicon);
      loadAllJournals();
    });
  });

  if (window.lucide) window.lucide.createIcons();

  hist.innerHTML = [...allJournals].reverse().slice(0, 20).map((j) => `
    <div class="py-3 flex items-center justify-between gap-4">
      <div>
        <button type="button" data-jdate="${j.journal_date}" class="font-semibold text-blue-600 hover:underline">${escapeHtml(j.journal_date)}</button>
        <span class="ml-2 text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">${escapeHtml(j.mood || '—')}</span>
        <p class="text-xs text-slate-500 mt-1 line-clamp-1">${escapeHtml(j.daily_reflection || '')}</p>
      </div>
      <span class="text-xs ${j.followed_trading_plan ? 'text-emerald-500' : 'text-slate-400'}">${j.followed_trading_plan ? 'Plan Followed' : '—'}</span>
    </div>
  `).join('');

  hist.querySelectorAll('[data-jdate]').forEach((b) => {
    b.addEventListener('click', () => {
      document.getElementById('journal-date').value = b.dataset.jdate;
      loadForDate(b.dataset.jdate);
    });
  });
}

async function loadForDate(dateStr) {
  try {
    const [trRes, jRes] = await Promise.all([
      supabase.from('trades').select('pnl, result, trade_count').eq('trade_date', dateStr),
      supabase.from('daily_journals').select('*').eq('journal_date', dateStr).maybeSingle()
    ]);
    if (trRes.error) throw trRes.error;
    if (jRes.error) throw jRes.error;

    const trades = trRes.data || [];
    const total = trades.reduce((s, t) => s + Math.max(1, parseInt(t.trade_count, 10) || 1), 0);
    const wins = trades.filter((t) => t.result === 'Win').length;
    const losses = trades.filter((t) => t.result === 'Loss').length;
    const be = trades.filter((t) => t.result === 'Breakeven').length;
    const netPnl = trades.reduce((s, t) => s + Number(t.pnl), 0);

    document.getElementById('daily-auto-stats').innerHTML = [
      { label: 'Total Trades', val: total },
      { label: 'Wins', val: wins },
      { label: 'Losses', val: losses },
      { label: 'Breakeven', val: be },
      { label: 'Daily P&L', val: formatPnl(netPnl, 'USD') }
    ].map((s) => `
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
        <p class="text-xs text-slate-500">${s.label}</p>
        <p class="text-lg font-bold">${s.val}</p>
      </div>
    `).join('');

    const j = jRes.data;
    document.getElementById('j-mood').value = j?.mood || 'Focused';
    document.getElementById('j-plan').checked = Boolean(j?.followed_trading_plan);
    document.getElementById('j-reflection').value = j?.daily_reflection || '';
    document.getElementById('j-well').value = j?.what_went_well || '';
    document.getElementById('j-wrong').value = j?.what_went_wrong || '';
    document.getElementById('j-mistakes').value = j?.mistakes || '';
    document.getElementById('j-improvements').value = j?.improvements || '';

    const savedList = Array.isArray(j?.discipline_checklist) ? j.discipline_checklist : [];
    document.getElementById('checklist-container').innerHTML = DEFAULT_CHECKLIST.map((item, idx) => `
      <label class="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
        <input type="checkbox" class="j-check-item w-4 h-4 rounded text-blue-600" value="${escapeHtml(item)}" ${savedList.includes(item) ? 'checked' : ''} />
        <span>${escapeHtml(item)}</span>
      </label>
    `).join('');
  } catch (err) {
    showToast(err.message || 'Failed to load journal.', 'error');
  }
}

async function saveJournal(e) {
  e.preventDefault();
  const journalDate = document.getElementById('journal-date').value;
  const checklist = Array.from(document.querySelectorAll('.j-check-item:checked')).map((el) => el.value);

  const payload = {
    user_id: currentUser.id,
    journal_date: journalDate,
    mood: document.getElementById('j-mood').value,
    followed_trading_plan: document.getElementById('j-plan').checked,
    daily_reflection: document.getElementById('j-reflection').value.trim() || null,
    what_went_well: document.getElementById('j-well').value.trim() || null,
    what_went_wrong: document.getElementById('j-wrong').value.trim() || null,
    mistakes: document.getElementById('j-mistakes').value.trim() || null,
    improvements: document.getElementById('j-improvements').value.trim() || null,
    discipline_checklist: checklist
  };

  try {
    const { error } = await supabase
      .from('daily_journals')
      .upsert(payload, { onConflict: 'user_id,journal_date' });
    if (error) throw error;
    showToast('Journal entry saved.', 'success');
    await loadAllJournals();
  } catch (err) {
    showToast(err.message || 'Failed to save journal.', 'error');
  }
}

init();
