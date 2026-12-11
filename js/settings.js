import { requireAuth } from './auth.js';
import { supabase } from './supabase.js';
import { renderLayout, showToast, applyTheme } from './common.js';

let currentUser = null;
let settingsId = null;

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;
  renderLayout('settings.html', currentUser.email);
  setupEvents();
  await loadSettings();
}

async function loadSettings() {
  try {
    const { data, error } = await supabase.from('user_settings').select('*').limit(1).maybeSingle();
    if (error) throw error;
    if (data) {
      settingsId = data.id;
      document.getElementById('d-max-trades').value = data.max_trades_per_day ?? '';
      document.getElementById('d-max-loss').value = data.max_daily_loss ?? '';
      document.getElementById('d-profit-target').value = data.daily_profit_target ?? '';
      document.getElementById('d-risk').value = data.risk_per_trade ?? '';
      document.getElementById('d-stop-win').checked = Boolean(data.stop_after_winning_trade);
    }
  } catch (err) {
    showToast(err.message || 'Failed to load settings.', 'error');
  }
}

function setupEvents() {
  document.getElementById('discipline-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      user_id: currentUser.id,
      max_trades_per_day: document.getElementById('d-max-trades').value ? Number(document.getElementById('d-max-trades').value) : null,
      max_daily_loss: document.getElementById('d-max-loss').value ? Number(document.getElementById('d-max-loss').value) : null,
      daily_profit_target: document.getElementById('d-profit-target').value ? Number(document.getElementById('d-profit-target').value) : null,
      risk_per_trade: document.getElementById('d-risk').value ? Number(document.getElementById('d-risk').value) : null,
      stop_after_winning_trade: document.getElementById('d-stop-win').checked
    };

    try {
      let res;
      if (settingsId) {
        res = await supabase.from('user_settings').update(payload).eq('id', settingsId).select().single();
      } else {
        res = await supabase.from('user_settings').insert(payload).select().single();
      }
      if (res.error) throw res.error;
      settingsId = res.data.id;
      showToast('Discipline settings saved.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to save settings.', 'error');
    }
  });

  document.getElementById('set-dark').addEventListener('click', () => { applyTheme('dark'); showToast('Dark theme applied.', 'info'); });
  document.getElementById('set-light').addEventListener('click', () => { applyTheme('light'); showToast('Light theme applied.', 'info'); });
}

init();
