async function initializePage() {
  const context = await renderAppShell('accounts.html');
  if (!context) return;
  const client = window.TradeTrackSupabase;
  const content = document.getElementById('pageContent');

  content.innerHTML = `
    <div class="page-heading"><div><h1>Accounts</h1><p>Manage personal and funded trading accounts.</p></div><button class="primary-button" id="accountAdd">Add Account</button></div>
    <div class="card" style="padding:18px;margin-bottom:14px"><form id="accountForm" class="form-grid">
      <input id="accountId" type="hidden"><div class="form-field"><label>Account name</label><input id="accountName" required></div>
      <div class="form-field"><label>Firm name</label><input id="firmName"></div>
      <div class="form-field"><label>Account type</label><select id="accountType"><option>Personal</option><option>Prop Firm</option><option>Demo</option></select></div>
      <div class="form-field"><label>Starting balance</label><input id="startingBalance" type="number" step="0.01" value="0" required></div>
      <div class="form-field"><label>Currency</label><input id="currency" value="USD" maxlength="3" required></div>
      <div class="form-field" style="align-self:end"><button class="primary-button" type="submit">Save Account</button></div>
    </form></div>
    <div class="card table-wrap"><table><thead><tr><th>Account</th><th>Type</th><th>Starting Balance</th><th>Current Balance</th><th>Net P&amp;L</th><th>Actions</th></tr></thead><tbody id="accountRows"></tbody></table></div>`;

  async function loadAccounts() {
    const { data: accounts, error } = await client.from('accounts').select('*').eq('user_id', context.user.id).order('account_name');
    if (error) return showToast(error.message, 'error');
    const { data: trades = [] } = await client.from('trades').select('account_id,pnl').eq('user_id', context.user.id);
    document.getElementById('accountRows').innerHTML = accounts.length ? accounts.map((account) => {
      const pnl = trades.filter((trade) => trade.account_id === account.id).reduce((sum, trade) => sum + Number(trade.pnl), 0);
      const balance = Number(account.starting_balance) + pnl;
      return `<tr><td><strong>${escapeHtml(account.account_name)}</strong><br><small>${escapeHtml(account.firm_name || 'Independent')}</small></td><td>${escapeHtml(account.account_type)}</td><td>${formatMoney(account.starting_balance, account.currency)}</td><td>${formatMoney(balance, account.currency)}</td><td class="${pnl >= 0 ? 'positive' : 'negative'}">${formatMoney(pnl, account.currency)}</td><td><button class="secondary-button account-edit" data-id="${account.id}">Edit</button> <button class="danger-button account-delete" data-id="${account.id}">Delete</button></td></tr>`;
    }).join('') : '<tr><td colspan="6"><div class="empty-state"><h3>No accounts</h3><p>Create your first trading account.</p></div></td></tr>';

    document.querySelectorAll('.account-edit').forEach((button) => button.addEventListener('click', () => {
      const account = accounts.find((item) => item.id === button.dataset.id);
      document.getElementById('accountId').value = account.id;
      document.getElementById('accountName').value = account.account_name;
      document.getElementById('firmName').value = account.firm_name || '';
      document.getElementById('accountType').value = account.account_type;
      document.getElementById('startingBalance').value = account.starting_balance;
      document.getElementById('currency').value = account.currency;
      document.getElementById('accountForm').scrollIntoView({ behavior:'smooth' });
    }));
    document.querySelectorAll('.account-delete').forEach((button) => button.addEventListener('click', async () => {
      if (!confirmDelete('Delete this account and its associated trades?')) return;
      const { error } = await client.from('accounts').delete().eq('id', button.dataset.id).eq('user_id', context.user.id);
      if (error) showToast(error.message, 'error'); else { showToast('Account deleted'); loadAccounts(); }
    }));
  }

  document.getElementById('accountForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = document.getElementById('accountId').value;
    const payload = { user_id:context.user.id, account_name:document.getElementById('accountName').value.trim(), firm_name:document.getElementById('firmName').value.trim() || null, account_type:document.getElementById('accountType').value, starting_balance:Number(document.getElementById('startingBalance').value), currency:document.getElementById('currency').value.trim().toUpperCase() };
    const query = id ? client.from('accounts').update(payload).eq('id', id).eq('user_id', context.user.id) : client.from('accounts').insert(payload);
    const { error } = await query;
    if (error) return showToast(error.message, 'error');
    showToast(id ? 'Account updated' : 'Account created');
    event.target.reset(); document.getElementById('accountId').value = ''; document.getElementById('startingBalance').value = 0; document.getElementById('currency').value = 'USD';
    loadAccounts();
  });
  document.getElementById('accountAdd').addEventListener('click', () => document.getElementById('accountForm').scrollIntoView({ behavior:'smooth' }));
  loadAccounts();
}
