async function initializePage() {
  const context = await renderAppShell('trades.html');
  if (!context) return;
  const client = window.TradeTrackSupabase;
  const content = document.getElementById('pageContent');

  content.innerHTML = `
    <div class="page-heading"><div><h1>Add &amp; Manage Trades</h1><p>Record realized P&amp;L and review trade history.</p></div><button class="secondary-button" id="exportTrades">Export CSV</button></div>
    <div class="card" style="padding:18px;margin-bottom:14px"><form id="tradeForm" class="form-grid">
      <input id="tradeId" type="hidden"><div class="form-field"><label>Trade date</label><input id="tradeDate" type="date" required></div>
      <div class="form-field"><label>Trading pair or instrument</label><input id="symbol" required></div>
      <div class="form-field"><label>Direction</label><select id="direction"><option>Buy</option><option>Sell</option></select></div>
      <div class="form-field"><label>P&amp;L (net realized)</label><input id="pnl" type="number" step="0.01" required></div>
      <div class="form-field"><label>Account</label><select id="accountId" required></select></div>
      <div class="form-field"><label>Screenshot</label><input id="screenshot" type="file" accept="image/jpeg,image/png,image/webp"></div>
      <div class="form-field full"><label>Notes</label><textarea id="notes"></textarea></div>
      <div class="form-field"><button class="primary-button" type="submit">Save Trade</button></div>
    </form></div>
    <div class="filter-bar"><input id="searchSymbol" placeholder="Search symbol"><input id="dateFrom" type="date"><input id="dateTo" type="date"><select id="filterAccount"><option value="">All accounts</option></select><select id="filterDirection"><option value="">All directions</option><option>Buy</option><option>Sell</option></select><select id="filterResult"><option value="">All results</option><option>Win</option><option>Loss</option><option>Breakeven</option></select></div>
    <div class="card table-wrap"><table><thead><tr><th>Date</th><th>Symbol</th><th>Direction</th><th>Account</th><th>P&amp;L</th><th>Result</th><th>Actions</th></tr></thead><tbody id="tradeRows"></tbody></table></div>`;

  document.getElementById('tradeDate').value = todayLocal();
  const accountOptions = context.accounts.map((account) => `<option value="${account.id}">${escapeHtml(account.account_name)}</option>`).join('');
  document.getElementById('accountId').innerHTML = accountOptions;
  document.getElementById('filterAccount').insertAdjacentHTML('beforeend', accountOptions);
  const selectedAccount = localStorage.getItem('tradetrack-account');
  if (selectedAccount) { document.getElementById('accountId').value = selectedAccount; document.getElementById('filterAccount').value = selectedAccount; }

  let allTrades = [];
  async function loadTrades() {
    const { data, error } = await client.from('trades').select('*,accounts(account_name,currency)').eq('user_id', context.user.id).order('trade_date', { ascending:false }).order('created_at', { ascending:false });
    if (error) return showToast(error.message, 'error');
    allTrades = data || [];
    renderTrades();
  }

  function renderTrades() {
    const symbol = document.getElementById('searchSymbol').value.trim().toLowerCase();
    const dateFrom = document.getElementById('dateFrom').value;
    const dateTo = document.getElementById('dateTo').value;
    const accountId = document.getElementById('filterAccount').value;
    const direction = document.getElementById('filterDirection').value;
    const result = document.getElementById('filterResult').value;
    const rows = allTrades.filter((trade) => (!symbol || trade.symbol.toLowerCase().includes(symbol)) && (!dateFrom || trade.trade_date >= dateFrom) && (!dateTo || trade.trade_date <= dateTo) && (!accountId || trade.account_id === accountId) && (!direction || trade.direction === direction) && (!result || trade.result === result));
    document.getElementById('tradeRows').innerHTML = rows.length ? rows.map((trade) => {
      const pnl = Number(trade.pnl);
      return `<tr><td>${escapeHtml(trade.trade_date)}</td><td><strong>${escapeHtml(trade.symbol)}</strong></td><td>${escapeHtml(trade.direction)}</td><td>${escapeHtml(trade.accounts?.account_name || '')}</td><td class="${pnl > 0 ? 'positive' : pnl < 0 ? 'negative' : 'neutral'}">${formatMoney(pnl, trade.accounts?.currency || 'USD')}</td><td>${escapeHtml(trade.result)}</td><td><button class="secondary-button trade-edit" data-id="${trade.id}">Edit</button> <button class="danger-button trade-delete" data-id="${trade.id}">Delete</button></td></tr>`;
    }).join('') : '<tr><td colspan="7"><div class="empty-state"><h3>No trades</h3><p>Record your first realized trade.</p></div></td></tr>';

    document.querySelectorAll('.trade-edit').forEach((button) => button.addEventListener('click', () => {
      const trade = allTrades.find((item) => item.id === button.dataset.id);
      document.getElementById('tradeId').value = trade.id; document.getElementById('tradeDate').value = trade.trade_date; document.getElementById('symbol').value = trade.symbol; document.getElementById('direction').value = trade.direction; document.getElementById('pnl').value = trade.pnl; document.getElementById('accountId').value = trade.account_id; document.getElementById('notes').value = trade.notes || ''; document.getElementById('tradeForm').scrollIntoView({ behavior:'smooth' });
    }));
    document.querySelectorAll('.trade-delete').forEach((button) => button.addEventListener('click', async () => {
      if (!confirmDelete('Delete this trade and its screenshots?')) return;
      const { data: images } = await client.from('trade_images').select('image_path').eq('trade_id', button.dataset.id).eq('user_id', context.user.id);
      if (images?.length) await client.storage.from('trade-screenshots').remove(images.map((image) => image.image_path));
      const { error } = await client.from('trades').delete().eq('id', button.dataset.id).eq('user_id', context.user.id);
      if (error) showToast(error.message, 'error'); else { showToast('Trade deleted'); loadTrades(); }
    }));
  }

  ['searchSymbol','dateFrom','dateTo','filterAccount','filterDirection','filterResult'].forEach((id) => document.getElementById(id).addEventListener('input', renderTrades));
  document.getElementById('tradeForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!context.accounts.length) return showToast('Create an account before recording a trade', 'error');
    const id = document.getElementById('tradeId').value;
    const payload = { user_id:context.user.id, account_id:document.getElementById('accountId').value, trade_date:document.getElementById('tradeDate').value, symbol:document.getElementById('symbol').value.trim(), direction:document.getElementById('direction').value, pnl:Number(document.getElementById('pnl').value), notes:document.getElementById('notes').value.trim() || null };
    const query = id ? client.from('trades').update(payload).eq('id', id).eq('user_id', context.user.id).select().single() : client.from('trades').insert(payload).select().single();
    const { data: trade, error } = await query;
    if (error) return showToast(error.message, 'error');

    const file = document.getElementById('screenshot').files[0];
    if (file) {
      if (!['image/jpeg','image/png','image/webp'].includes(file.type)) return showToast('Use JPG, PNG or WEBP', 'error');
      if (file.size > 5242880) return showToast('Maximum image size is 5 MB', 'error');
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
      const path = `${context.user.id}/${trade.id}/${Date.now()}-${safeName}`;
      const { error: uploadError } = await client.storage.from('trade-screenshots').upload(path, file, { contentType:file.type, upsert:false });
      if (uploadError) showToast(uploadError.message, 'error');
      else {
        const { error:imageError } = await client.from('trade_images').insert({ user_id:context.user.id, trade_id:trade.id, image_path:path });
        if (imageError) showToast(imageError.message, 'error');
      }
    }
    showToast(id ? 'Trade updated' : 'Trade created');
    event.target.reset(); document.getElementById('tradeId').value = ''; document.getElementById('tradeDate').value = todayLocal(); if (accountOptions) document.getElementById('accountId').innerHTML = accountOptions;
    loadTrades();
  });

  document.getElementById('exportTrades').addEventListener('click', () => downloadCsv('trade-history.csv', [['trade_date','symbol','direction','account','pnl','result','notes'], ...allTrades.map((trade) => [trade.trade_date,trade.symbol,trade.direction,trade.accounts?.account_name || '',trade.pnl,trade.result,trade.notes || ''])]));
  loadTrades();
}
