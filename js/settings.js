import { requireAuth } from './auth.js';
import { supabase } from './supabase.js';
import { renderLayout, showToast, applyTheme, escapeHtml } from './common.js';

let currentUser = null;
let settingsId = null;
let customRules = [];

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;
  renderLayout('settings.html', currentUser.email);
  setupEvents();
  await loadSettings();
}

async function loadSettings() {
  try {
    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', currentUser.id)
      .maybeSingle();
    if (error) throw error;
    if (data) {
      settingsId = data.id;
      document.getElementById('d-max-trades').value = data.max_trades_per_day ?? '';
      document.getElementById('d-max-loss').value = data.max_daily_loss ?? '';
      document.getElementById('d-profit-target').value = data.daily_profit_target ?? '';
      document.getElementById('d-risk').value = data.risk_per_trade ?? '';
      document.getElementById('d-stop-win').checked = Boolean(data.stop_after_winning_trade);
      customRules = Array.isArray(data.discipline_rules) ? data.discipline_rules : [];
    }
    renderCustomRules();
  } catch (err) {
    showToast(err.message || 'Failed to load settings.', 'error');
  }
}

async function persistSettings(extraFields = {}) {
  const payload = {
    user_id: currentUser.id,
    max_trades_per_day: document.getElementById('d-max-trades').value ? Number(document.getElementById('d-max-trades').value) : null,
    max_daily_loss: document.getElementById('d-max-loss').value ? Number(document.getElementById('d-max-loss').value) : null,
    daily_profit_target: document.getElementById('d-profit-target').value ? Number(document.getElementById('d-profit-target').value) : null,
    risk_per_trade: document.getElementById('d-risk').value ? Number(document.getElementById('d-risk').value) : null,
    stop_after_winning_trade: document.getElementById('d-stop-win').checked,
    discipline_rules: customRules,
    ...extraFields
  };

  let res;
  if (settingsId) {
    res = await supabase.from('user_settings').update(payload).eq('id', settingsId).eq('user_id', currentUser.id).select().single();
  } else {
    res = await supabase.from('user_settings').insert(payload).select().single();
  }
  if (res.error) throw res.error;
  settingsId = res.data.id;
}

function renderCustomRules() {
  const list = document.getElementById('custom-rules-list');
  if (customRules.length === 0) {
    list.innerHTML = '<p class="py-3 text-slate-500 text-xs">No custom discipline rules yet.</p>';
    return;
  }
  list.innerHTML = customRules.map((r, idx) => `
    <div class="py-2.5 flex items-center justify-between gap-3">
      <label class="flex items-center gap-2.5 flex-1 cursor-pointer">
        <input type="checkbox" data-toggle-rule="${idx}" ${r.enabled ? 'checked' : ''} class="w-4 h-4 rounded text-[#1E5ABC]" />
        <span class="${r.enabled ? '' : 'line-through text-slate-500'}">${escapeHtml(r.text)}</span>
      </label>
      <div class="flex items-center gap-1">
        <button type="button" data-edit-rule="${idx}" class="p-1 text-slate-400 hover:text-white" title="Edit"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>
        <button type="button" data-del-rule="${idx}" class="p-1 text-rose-500 hover:text-rose-400" title="Delete"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
      </div>
    </div>
  `).join('');

  if (window.lucide) window.lucide.createIcons();

  list.querySelectorAll('[data-toggle-rule]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      customRules[Number(cb.dataset.toggleRule)].enabled = cb.checked;
      try { await persistSettings(); showToast('Rule updated.', 'success'); renderCustomRules(); }
      catch (err) { showToast(err.message, 'error'); }
    });
  });

  list.querySelectorAll('[data-edit-rule]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.editRule);
      const updated = prompt('Edit discipline rule:', customRules[idx].text);
      if (updated === null || !updated.trim()) return;
      customRules[idx].text = updated.trim();
      try { await persistSettings(); showToast('Rule updated.', 'success'); renderCustomRules(); }
      catch (err) { showToast(err.message, 'error'); }
    });
  });

  list.querySelectorAll('[data-del-rule]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.delRule);
      customRules.splice(idx, 1);
      try { await persistSettings(); showToast('Rule deleted.', 'success'); renderCustomRules(); }
      catch (err) { showToast(err.message, 'error'); }
    });
  });
}

function setupEvents() {
  document.getElementById('discipline-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('save-discipline-btn');
    btn.disabled = true;
    btn.textContent = 'Saving...';
    try {
      await persistSettings();
      showToast('Discipline settings saved.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to save settings.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Discipline Rules';
    }
  });

  document.getElementById('add-rule-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('new-rule-text');
    const text = input.value.trim();
    if (!text) return;
    customRules.push({ id: crypto.randomUUID(), text, enabled: true });
    try {
      await persistSettings();
      input.value = '';
      renderCustomRules();
      showToast('Rule added.', 'success');
    } catch (err) {
      customRules.pop();
      showToast(err.message || 'Failed to add rule.', 'error');
    }
  });

  document.getElementById('set-dark').addEventListener('click', () => { applyTheme('dark'); showToast('Dark theme applied.', 'info'); });
  document.getElementById('set-light').addEventListener('click', () => { applyTheme('light'); showToast('Light theme applied.', 'info'); });
}

init();
