async function initializePage() {
  const context = await renderAppShell('dashboard.html'); if (!context) return;
  const client = window.TradeTrackSupabase;
  const content = document.getElementById('pageContent');
  content.innerHTML = `<div class="page-heading"><div><h1>Dashboard</h1><p>Trading performance overview.</p></div><select id="dashboardFilter"><option value="all">All Time</option><option value="today">Today</option><option value="week">This Week</option><option value="month">This Month</option><option value="lastMonth">Last Month</option><option value="custom">Custom Range</option></select></div><div id="customDates" class="filter-bar" hidden><input id="startDate" type="date"><input id="endDate" type="date"></div><div class="metric-grid" id="metrics"></div><div class="chart-grid"><div class="card chart-card"><h3>Equity Curve</h3><canvas id="equityChart"></canvas></div><div class="card chart-card"><h3>Daily P&amp;L</h3><canvas id="dailyChart"></canvas></div></div><div class="card" style="margin-top:14px;padding:18px"><div class="page-heading"><div><h2>Recent Trades</h2></div><a class="secondary-button" href="trades.html" style="display:grid;place-items:center;text-decoration:none">View history</a></div><div id="recentTrades" class="table-wrap"></div></div>`;
  let trades = [];
  async function load() {
    const { data, error } = await client.from('trades').select('*,accounts(account_name,currency)').eq('user_id', context.user.id).order('trade_date', { ascending:false });
    if (error) return showToast(error.message,'error'); trades = data || []; render();
  }
  function dateRange() {
    const filter = document.getElementById('dashboardFilter').value; const now = new Date(); let start = '', end = todayLocal();
    if (filter === 'today') start = end;
    if (filter === 'week') { const d = new Date(now); d.setDate(d.getDate()-((d.getDay()+6)%7)); start=d.toISOString().slice(0,10); }
    if (filter === 'month') start=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-01`;
    if (filter === 'lastMonth') { const d=new Date(now.getFullYear(),now.getMonth()-1,1); const last=new Date(now.getFullYear(),now.getMonth(),0); start=d.toISOString().slice(0,10); end=last.toISOString().slice(0,10); }
    if (filter === 'custom') { start=document.getElementById('startDate').value; end=document.getElementById('endDate').value; }
    return { start,end,all:filter==='all' };
  }
  function render() {
    const range=dateRange(); let filtered=trades;
    const accountId=document.getElementById('currentAccount')?.value;
    if (accountId) filtered=filtered.filter((trade)=>trade.account_id===accountId);
    if (!range.all) filtered=filterTradesByDate(filtered,range.start,range.end);
    const metrics=calculateMetrics(filtered);
    const cards=[['Total Net P&L',formatMoney(metrics.netPnl,'USD')],['Total Trades',metrics.totalTrades],['Win Rate',metrics.winRate===null?'N/A':`${metrics.winRate.toFixed(1)}%`],['Profit Factor',metrics.profitFactor===null?'N/A':metrics.profitFactor.toFixed(2)],['Gross Profit',formatMoney(metrics.grossProfit,'USD')],['Gross Loss',formatMoney(metrics.grossLoss,'USD')],['Average Win',metrics.averageWin===null?'N/A':formatMoney(metrics.averageWin,'USD')],['Average Loss',metrics.averageLoss===null?'N/A':formatMoney(metrics.averageLoss,'USD')],['Maximum Drawdown',formatMoney(metrics.maximumDrawdown,'USD')],['Best Trading Day',metrics.bestDay?`${metrics.bestDay.date} (${formatMoney(metrics.bestDay.pnl,'USD')})`:'N/A'],['Worst Trading Day',metrics.worstDay?`${metrics.worstDay.date} (${formatMoney(metrics.worstDay.pnl,'USD')})`:'N/A']];
    document.getElementById('metrics').innerHTML=cards.map(([label,value])=>`<div class="card metric-card"><div class="metric-label">${label}</div><div class="metric-value">${escapeHtml(value)}</div></div>`).join('');
    drawChart('equityChart','line',metrics.equityCurve.map((point)=>point.date),metrics.equityCurve.map((point)=>point.equity));
    drawChart('dailyChart','bar',metrics.dailyPnl.map((point)=>point.date),metrics.dailyPnl.map((point)=>point.pnl));
    const recent=filtered.slice(0,8);
    document.getElementById('recentTrades').innerHTML=recent.length?`<table><thead><tr><th>Date</th><th>Symbol</th><th>Account</th><th>P&amp;L</th><th>Result</th></tr></thead><tbody>${recent.map((trade)=>`<tr><td>${trade.trade_date}</td><td>${escapeHtml(trade.symbol)}</td><td>${escapeHtml(trade.accounts?.account_name||'')}</td><td class="${Number(trade.pnl)>=0?'positive':'negative'}">${formatMoney(trade.pnl,trade.accounts?.currency||'USD')}</td><td>${trade.result}</td></tr>`).join('')}</tbody></table>`:'<div class="empty-state"><h3>No recent trades</h3><p>Record a trade to populate this dashboard.</p></div>';
  }
  function drawChart(id,type,labels,data){const canvas=document.getElementById(id); if(!canvas)return; if(canvas.chart)canvas.chart.destroy(); canvas.chart=new Chart(canvas,{type,data:{labels,datasets:[{label:'P&L',data,borderColor:'#3B82F6',backgroundColor:type==='bar'?'rgba(59,130,246,.45)':'rgba(59,130,246,.12)',fill:type==='line',tension:.25}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{ticks:{color:'#94A3B8'}},y:{ticks:{color:'#94A3B8'}}}}});}
  document.getElementById('dashboardFilter').addEventListener('change',(event)=>{document.getElementById('customDates').hidden=event.target.value!=='custom';render();});
  ['startDate','endDate'].forEach((id)=>document.getElementById(id).addEventListener('change',render));
  window.addEventListener('account-changed',render);
  load();
}
