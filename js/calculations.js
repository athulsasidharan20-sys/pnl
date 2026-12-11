// Shared Financial Calculations Module (Single Source of Truth)

/**
 * Compute all core trading performance metrics from an array of trade records.
 * @param {Array} trades - Array of trade objects with `pnl`, `trade_date`, `result`
 * @returns {Object} Calculated metrics
 */
export function calculateMetrics(trades = []) {
  if (trades.length === 0) {
    return {
      totalTrades: 0,
      wins: 0,
      losses: 0,
      breakeven: 0,
      grossProfit: 0,
      grossLoss: 0,
      netPnl: 0,
      winRate: 0,
      profitFactor: 'N/A',
      averageWin: 0,
      averageLoss: 0,
      expectancy: 0,
      maxDrawdown: 0,
      bestDay: null,
      worstDay: null,
      equityCurve: [],
      drawdownCurve: []
    };
  }

  let totalTrades = 0;
  let wins = 0;
  let losses = 0;
  let breakeven = 0;
  let grossProfit = 0;
  let grossLoss = 0;

  const dailyMap = new Map();

  // Sort chronologically for equity curve & drawdown
  const sorted = [...trades].sort((a, b) => {
    if (a.trade_date !== b.trade_date) return a.trade_date.localeCompare(b.trade_date);
    return (a.created_at || '').localeCompare(b.created_at || '');
  });

  for (const t of sorted) {
    const pnl = Number(t.pnl) || 0;
    const count = Math.max(1, parseInt(t.trade_count, 10) || 1);
    totalTrades += count;
    if (pnl > 0) {
      wins++;
      grossProfit += pnl;
    } else if (pnl < 0) {
      losses++;
      grossLoss += Math.abs(pnl);
    } else {
      breakeven++;
    }

    const day = t.trade_date;
    dailyMap.set(day, (dailyMap.get(day) || 0) + pnl);
  }

  const totalEntries = sorted.length;
  const netPnl = grossProfit - grossLoss;
  const winRate = totalEntries > 0 ? (wins / totalEntries) * 100 : 0;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : 'N/A';
  const averageWin = wins > 0 ? grossProfit / wins : 0;
  const averageLoss = losses > 0 ? grossLoss / losses : 0;
  const expectancy = totalTrades > 0 ? netPnl / totalTrades : 0;

  // Cumulative P&L curve & Maximum Drawdown (starts at 0, no initial balance)
  let cumulative = 0;
  let peak = 0;
  let maxDrawdown = 0;
  const equityCurve = [];
  const drawdownCurve = [];

  for (const t of sorted) {
    cumulative += Number(t.pnl) || 0;
    if (cumulative > peak) peak = cumulative;
    const dd = peak - cumulative;
    if (dd > maxDrawdown) maxDrawdown = dd;
    equityCurve.push({ date: t.trade_date, equity: cumulative });
    drawdownCurve.push({ date: t.trade_date, drawdown: -dd });
  }

  // Best and Worst Trading Day
  let bestDay = null;
  let worstDay = null;
  for (const [date, pnl] of dailyMap.entries()) {
    if (!bestDay || pnl > bestDay.pnl) bestDay = { date, pnl };
    if (!worstDay || pnl < worstDay.pnl) worstDay = { date, pnl };
  }

  return {
    totalTrades,
    wins,
    losses,
    breakeven,
    grossProfit,
    grossLoss,
    netPnl,
    winRate,
    profitFactor,
    averageWin,
    averageLoss,
    expectancy,
    maxDrawdown,
    bestDay,
    worstDay,
    equityCurve,
    drawdownCurve
  };
}

/**
 * Group trades by date (YYYY-MM-DD)
 */
export function groupTradesByDate(trades = []) {
  const map = new Map();
  for (const t of trades) {
    const key = t.trade_date;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(t);
  }
  return map;
}

/**
 * Format currency value consistently
 */
export function formatCurrency(amount, currency = 'USD') {
  const num = Number(amount) || 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(num);
  } catch {
    return `${currency || 'USD'} ${num.toFixed(2)}`;
  }
}

/**
 * Format signed P&L string
 */
export function formatPnl(amount, currency = 'USD') {
  const num = Number(amount) || 0;
  const formatted = formatCurrency(Math.abs(num), currency);
  if (num > 0) return `+${formatted}`;
  if (num < 0) return `-${formatted}`;
  return formatted;
}
