import { requireAuth, signOut } from './auth.js';
import { supabase } from './supabase.js';
import { renderLayout, showToast, applyTheme } from './common.js';

let currentUser = null;

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;
  renderLayout('settings.html', currentUser.email);
  setupEvents();
  await loadSettings();
}

async function loadSettings() {
  try {
    const [pRes, sRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', currentUser.id).maybeSingle(),
      supabase.from('user_settings').select('*').eq('user_id', currentUser.id).maybeSingle()
    ]);
    if (pRes.error) throw pRes.error;
    if (sRes.error) throw sRes.error;

    const p = pRes.data;
    if (p) {
      document.getElementById('p-username').value = p.username || '';
      document.getElementById('p-fullname').value = p.full_name || '';
      document.getElementById('p-currency').value = p.preferred_currency || 'USD';
      document.getElementById('p-timezone').value = p.timezone || 'Asia/Kolkata';
    }

    const s = sRes.data;
    if (s) {
      document.getElementById('d-max-trades').value = s.max_trades_per_day ?? '';
      document.getElementById('d-max-loss').value = s.max_daily_loss ?? '';
      document.getElementById('d-profit-target').value = s.daily_profit_target ?? '';
      document.getElementById('d-risk').value = s.risk_per_trade ?? '';
      document.getElementById('d-stop-win').checked = Boolean(s.stop_after_winning_trade);
    }
  } catch (err) {
    showToast(err.message || 'Failed to load settings.', 'error');
  }
}

function setupEvents() {
  document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      id: currentUser.id,
      username: document.getElementById('p-username').value.trim() || null,
      full_name: document.getElementById('p-fullname').value.trim() || null,
      preferred_currency: document.getElementById('p-currency').value,
      timezone: document.getElementById('p-timezone').value.trim() || 'Asia/Kolkata'
    };
    const { error } = await supabase.from('profiles').upsert(payload);
    if (error) showToast(error.message, 'error');
    else showToast('Profile updated.', 'success');
  });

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
    const { error } = await supabase.from('user_settings').upsert(payload, { onConflict: 'user_id' });
    if (error) showToast(error.message, 'error');
    else showToast('Discipline settings saved.', 'success');
  });

  document.getElementById('set-dark').addEventListener('click', () => { applyTheme('dark'); showToast('Dark theme applied.', 'info'); });
  document.getElementById('set-light').addEventListener('click', () => { applyTheme('light'); showToast('Light theme applied.', 'info'); });
  document.getElementById('settings-logout').addEventListener('click', signOut);
}

init();
