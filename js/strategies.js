import { requireAuth } from './auth.js';
import { supabase } from './supabase.js';
import { renderLayout, showToast, escapeHtml, validateImageFile } from './common.js';

let currentUser = null;
let strategies = [];
let selectedStrategyId = null;

async function init() {
  currentUser = await requireAuth();
  if (!currentUser) return;
  renderLayout('strategies.html', currentUser.email);
  setupEvents();
  await loadStrategies();
}

async function loadStrategies() {
  try {
    const { data, error } = await supabase
      .from('strategies')
      .select('*, strategy_images(id, image_path)')
      .order('created_at', { ascending: true });
    if (error) throw error;
    strategies = data || [];
    renderStrategies();
  } catch (err) {
    showToast(err.message || 'Failed to load strategies.', 'error');
  }
}

function renderStrategies() {
  const q = document.getElementById('search-strategy').value.trim().toLowerCase();
  const cat = document.getElementById('filter-category').value;
  const grid = document.getElementById('strategies-grid');

  const filtered = strategies.filter((s) => {
    if (q && !s.name.toLowerCase().includes(q) && !(s.description || '').toLowerCase().includes(q)) return false;
    if (cat && s.category !== cat) return false;
    return true;
  });

  const iconList = document.getElementById('strategies-icon-list');
  iconList.innerHTML = filtered.map((s) => {
    const isSel = s.id === selectedStrategyId;
    const cls = isSel
      ? 'bg-[#1E5ABC] text-white border-[#1E5ABC]'
      : 'bg-[#151C2E] text-slate-300 border-slate-700 hover:border-[#1E5ABC]';
    return `
      <button type="button" data-icon-id="${s.id}" title="${escapeHtml(s.name)}"
        class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${cls}">
        <i data-lucide="book-open" class="w-3.5 h-3.5"></i>
        <span class="max-w-[120px] truncate">${escapeHtml(s.name)}</span>
      </button>
    `;
  }).join('');

  iconList.querySelectorAll('[data-icon-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedStrategyId = btn.dataset.iconId;
      renderStrategies();
      openModal(strategies.find((s) => s.id === selectedStrategyId));
    });
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-slate-500">No strategies found.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((s) => `
    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-3 shadow-sm">
      <div>
        <div class="flex items-start justify-between gap-2">
          <span class="px-2 py-0.5 text-xs font-medium rounded bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">${escapeHtml(s.category)}</span>
          <div class="flex gap-1">
            <button data-edit="${s.id}" class="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><i data-lucide="pencil" class="w-4 h-4"></i></button>
            <button data-delete="${s.id}" class="p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
          </div>
        </div>
        <h3 class="font-bold text-lg mt-2">${escapeHtml(s.name)}</h3>
        <p class="text-sm text-slate-600 dark:text-slate-400 mt-1 line-clamp-3">${escapeHtml(s.description || 'No description.')}</p>
      </div>
      <div class="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
        <span>${s.strategy_images?.length || 0} image(s)</span>
        <span>Updated ${new Date(s.updated_at).toLocaleDateString()}</span>
      </div>
    </div>
  `).join('');

  if (window.lucide) window.lucide.createIcons();
  grid.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => openModal(strategies.find((s) => s.id === b.dataset.edit))));
  grid.querySelectorAll('[data-delete]').forEach((b) => b.addEventListener('click', () => deleteStrategy(b.dataset.delete)));
}

function openModal(s = null) {
  document.getElementById('strategy-id').value = s ? s.id : '';
  document.getElementById('s-name').value = s ? s.name : '';
  document.getElementById('s-category').value = s ? s.category : 'ICT';
  document.getElementById('s-desc').value = s ? (s.description || '') : '';
  document.getElementById('s-market').value = s ? (s.market_conditions || '') : '';
  document.getElementById('s-entry').value = s ? (s.entry_conditions || '') : '';
  document.getElementById('s-confirm').value = s ? (s.confirmation || '') : '';
  document.getElementById('s-exit').value = s ? (s.exit_conditions || '') : '';
  document.getElementById('s-risk').value = s ? (s.risk_management || '') : '';
  document.getElementById('s-inval').value = s ? (s.invalidation_conditions || '') : '';
  document.getElementById('s-notes').value = s ? (s.additional_notes || '') : '';
  document.getElementById('s-images').value = '';
  document.getElementById('strategy-modal-title').textContent = s ? 'Edit Strategy' : 'New Strategy';
  document.getElementById('strategy-modal').classList.remove('hidden');
}

async function deleteStrategy(id) {
  if (!confirm('Delete this strategy?')) return;
  const s = strategies.find((x) => x.id === id);
  try {
    if (s?.strategy_images?.length) {
      await supabase.storage.from('strategy-screenshots').remove(s.strategy_images.map((i) => i.image_path));
    }
    const { error } = await supabase.from('strategies').delete().eq('id', id);
    if (error) throw error;
    showToast('Strategy deleted.', 'success');
    await loadStrategies();
  } catch (err) {
    showToast(err.message || 'Failed to delete strategy.', 'error');
  }
}

function setupEvents() {
  document.getElementById('add-strategy-btn').addEventListener('click', () => openModal(null));
  document.getElementById('close-strategy-modal').addEventListener('click', () => document.getElementById('strategy-modal').classList.add('hidden'));
  document.getElementById('cancel-strategy-modal').addEventListener('click', () => document.getElementById('strategy-modal').classList.add('hidden'));
  document.getElementById('search-strategy').addEventListener('input', renderStrategies);
  document.getElementById('filter-category').addEventListener('change', renderStrategies);

  document.getElementById('strategy-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('strategy-id').value;
    const files = Array.from(document.getElementById('s-images').files || []);
    for (const f of files) {
      const check = validateImageFile(f);
      if (!check.valid) { showToast(check.error, 'error'); return; }
    }

    const payload = {
      user_id: currentUser.id,
      name: document.getElementById('s-name').value.trim(),
      category: document.getElementById('s-category').value.trim() || 'Custom',
      description: document.getElementById('s-desc').value.trim() || null,
      market_conditions: document.getElementById('s-market').value.trim() || null,
      entry_conditions: document.getElementById('s-entry').value.trim() || null,
      confirmation: document.getElementById('s-confirm').value.trim() || null,
      exit_conditions: document.getElementById('s-exit').value.trim() || null,
      risk_management: document.getElementById('s-risk').value.trim() || null,
      invalidation_conditions: document.getElementById('s-inval').value.trim() || null,
      additional_notes: document.getElementById('s-notes').value.trim() || null
    };

    try {
      let saved;
      if (id) {
        const { data, error } = await supabase.from('strategies').update(payload).eq('id', id).select().single();
        if (error) throw error;
        saved = data;
      } else {
        const { data, error } = await supabase.from('strategies').insert(payload).select().single();
        if (error) throw error;
        saved = data;
      }

      for (const file of files) {
        const path = `${currentUser.id}/${saved.id}/${Date.now()}-${file.name}`;
        const { error: upErr } = await supabase.storage.from('strategy-screenshots').upload(path, file, { upsert: true });
        if (upErr) throw upErr;
        const { error: imgErr } = await supabase.from('strategy_images').insert({
          user_id: currentUser.id,
          strategy_id: saved.id,
          image_path: path
        });
        if (imgErr) throw imgErr;
      }

      showToast(id ? 'Strategy updated.' : 'Strategy saved.', 'success');
      document.getElementById('strategy-modal').classList.add('hidden');
      await loadStrategies();
    } catch (err) {
      showToast(err.message || 'Failed to save strategy.', 'error');
    }
  });
}

init();
