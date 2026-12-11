function classifyTrade(pnl) {
  const value = Number(pnl);
  if (value > 0) return 'Win';
  if (value < 0) return 'Loss';
  return 'Breakeven';
}

function filterTradesByDate(trades, startDate, endDate) {
  return trades.filter((trade) => trade.trade_date >= startDate && trade.trade_date <= endDate);
}

function calculateMetrics(trades) {
  const closedTrades = trades.filter((trade) => Number(trade.pnl) !== 0 || trade.result);
  const wins = trades.filter((trade) => Number(trade.pnl) > 0);
  const losses = trades.filter((trade) => Number(trade.pnl) < 0);
  const grossProfit = wins.reduce((sum, trade) => sum + Number(trade.pnl), 0);
  const grossLoss = losses.reduce((sum, trade) => sum + Number(trade.pnl), 0);
  const absoluteLoss = Math.abs(grossLoss);
  const netPnl = grossProfit - absoluteLoss;

  const dailyMap = new Map();
  trades.forEach((trade) => {
    const date = trade.trade_date;
    dailyMap.set(date, (dailyMap.get(date) || 0) + Number(trade.pnl));
  });

  const points = [];
  let equity = 0;
  let peak = 0;
  let maximumDrawdown = 0;
  [...dailyMap.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([date, pnl]) => {
    equity += pnl;
    peak = Math.max(peak, equity);
    maximumDrawdown = Math.max(maximumDrawdown, peak - equity);
    points.push({ date, pnl, equity, drawdown: peak - equity });
  });

  const dailyPnl = [...dailyMap.entries()].map(([date, pnl]) => ({ date, pnl }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const winDays = dailyPnl.filter((day) => day.pnl > 0).sort((a, b) => b.pnl - a.pnl);
  const lossDays = dailyPnl.filter((day) => day.pnl < 0).sort((a, b) => a.pnl - b.pnl);

  return {
    netPnl,
    totalTrades: trades.length,
    closedTrades: closedTrades.length,
    wins: wins.length,
    losses: losses.length,
    breakeven: trades.length - wins.length - losses.length,
    winRate: closedTrades.length ? (wins.length / closedTrades.length) * 100 : null,
    profitFactor: absoluteLoss > 0 ? grossProfit / absoluteLoss : null,
    grossProfit,
    grossLoss: absoluteLoss,
    averageWin: wins.length ? grossProfit / wins.length : null,
    averageLoss: losses.length ? absoluteLoss / losses.length : null,
    expectancy: trades.length ? netPnl / trades.length : null,
    maximumDrawdown,
    bestDay: winDays[0] || null,
    worstDay: lossDays[0] || null,
    dailyPnl,
    equityCurve: points
  };
}

function startOfWeek(dateString) {
  const date = new Date(`${dateString}T00:00:00`);
  const day = date.getDay();
  date.setDate(date.getDate() - ((day + 6) % 7));
  return date.toISOString().slice(0, 10);
}

function aggregateWeeks(trades) {
  const map = new Map();
  trades.forEach((trade) => {
    const key = startOfWeek(trade.trade_date);
    const group = map.get(key) || { start: key, pnl: 0, trades: 0 };
    group.pnl += Number(trade.pnl);
    group.trades += 1;
    map.set(key, group);
  });
  return [...map.values()].sort((a, b) => a.start.localeCompare(b.start));
}

function aggregateMonths(trades) {
  const map = new Map();
  trades.forEach((trade) => {
    const key = trade.trade_date.slice(0, 7);
    const group = map.get(key) || { month: key, pnl: 0, trades: 0 };
    group.pnl += Number(trade.pnl);
    group.trades += 1;
    map.set(key, group);
  });
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
}
