import { runBars } from "./vendor/makefun-bars.ts";

// Clean breakout: buy 48h highs with volume of trend, exit on 12h breakdown.
const history = new Map<string, number[]>();
let count = 0;

await runBars({
  onBatch(state, batch) {
    count++;
    for (const b of batch.bars) {
      const h = history.get(b.symbol) ?? [];
      h.push(Number(BigInt(b.c)));
      if (h.length > 96) h.shift();
      history.set(b.symbol, h);
    }
    if (state.warmingUp || count % 3 !== 0) return [];
    const orders: any[] = [];
    const breakouts: { sym: string; gain: number }[] = [];
    for (const [sym, h] of history) {
      if (h.length < 49) continue;
      const now = h[h.length - 1];
      const priorHigh = Math.max(...h.slice(-49, -1));
      const held = state.positions.has(sym);
      if (held) {
        const recentLow = Math.min(...h.slice(-13, -1));
        if (now < recentLow) {
          const pos = state.positions.get(sym)!;
          if (pos.qty > 0n) orders.push({ side: "sell", symbol: sym, qty: pos.qty, max_slippage_bps: 300 });
        }
      } else if (now > priorHigh) {
        breakouts.push({ sym, gain: now / h[h.length - 25] - 1 });
      }
    }
    breakouts.sort((a, b) => b.gain - a.gain);
    const room = Math.max(0, 3 - state.positions.size);
    const picks = breakouts.slice(0, room);
    if (picks.length && state.cash > 0n) {
      const each = (state.cash * 9n) / 10n / BigInt(picks.length);
      for (const p of picks) orders.push({ side: "buy", symbol: p.sym, notional_quote_units: each, max_slippage_bps: 300 });
    }
    return orders.slice(0, 8);
  },
});
