// cost.js — 순수 함수: 비용·호출 수·예산 역산. 네트워크·DOM 없음.
// 반올림 규칙: 내부 계산은 USD 소수 6자리 유지, 표시만 소수 2~4자리.

export function round6(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1e6) / 1e6;
}

function clampNonNegative(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// model: { input_per_1m, output_per_1m, cached_input_per_1m? } (USD / 1M tokens)
// cacheHitRate: 0..1. 캐시 단가가 없으면 캐시분도 일반 입력 단가로 계산한다(할인 없음).
export function perCallCost({ inputTokens = 0, outputTokens = 0, model, cacheHitRate = 0 } = {}) {
  if (!model) return 0;
  const input = clampNonNegative(inputTokens);
  const output = clampNonNegative(outputTokens);
  const hit = Math.min(1, Math.max(0, Number(cacheHitRate) || 0));
  const inputRate = clampNonNegative(model.input_per_1m);
  const outputRate = clampNonNegative(model.output_per_1m);
  const cachedRate =
    model.cached_input_per_1m == null ? inputRate : clampNonNegative(model.cached_input_per_1m);
  const uncached = input * (1 - hit);
  const cached = input * hit;
  return round6((uncached * inputRate + cached * cachedRate + output * outputRate) / 1e6);
}

export function totalCost(args = {}) {
  const calls = clampNonNegative(args.calls ?? 1);
  return round6(perCallCost(args) * calls);
}

// 예산으로 가능한 호출 수(내림). 1회 비용이 0이면 Infinity 대신 null.
export function callsForBudget({ budgetUsd = 0, ...rest } = {}) {
  const perCall = perCallCost(rest);
  const budget = clampNonNegative(budgetUsd);
  if (perCall <= 0) return null;
  return Math.floor(budget / perCall);
}

// 월 예산을 일 단위로 나눈 하루 호출 수(내림).
export function dailyCalls({ budgetUsd = 0, days = 30, ...rest } = {}) {
  const d = clampNonNegative(days);
  if (d <= 0) return null;
  return callsForBudget({ budgetUsd: clampNonNegative(budgetUsd) / d, ...rest });
}

// 하루 예산을 직접 받았을 때의 하루 호출 수.
export function callsForDailyBudget({ dailyBudgetUsd = 0, ...rest } = {}) {
  return callsForBudget({ budgetUsd: dailyBudgetUsd, ...rest });
}

export function compareModels(models = [], args = {}) {
  return models.map((model) => ({
    modelId: model.id,
    name: model.name,
    provider: model.provider,
    perCallUsd: perCallCost({ ...args, model }),
    totalUsd: totalCost({ ...args, model }),
    callsForBudget: callsForBudget({ ...args, model }),
    dailyCalls: dailyCalls({ ...args, model }),
  }));
}

// 표시용: $1 이상 소수 2자리, 그 미만 소수 4자리 (1회 비용 $0.004 미만도 4자리).
export function formatUSD(value) {
  const n = Number(value) || 0;
  const digits = Math.abs(n) >= 1 ? 2 : 4;
  return `$${n.toFixed(digits)}`;
}

// KRW는 환율을 하드코딩하지 않는다. rate가 없으면 null.
export function toKRW(usd, rate) {
  const r = Number(rate);
  if (!Number.isFinite(r) || r <= 0) return null;
  return Math.round((Number(usd) || 0) * r);
}

export function formatKRW(usd, rate) {
  const krw = toKRW(usd, rate);
  return krw == null ? null : `₩${krw.toLocaleString("ko-KR")}`;
}
