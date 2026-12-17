// ui.js — 렌더링·폼·상태. 계산은 cost.js/compress.js, 네트워크는 license.js만 쓴다.
import { perCallCost, totalCost, callsForBudget, dailyCalls, formatUSD, formatKRW } from "./cost.js";
import { estimateTokens, compressPrompt } from "./compress.js";

const $ = (id) => document.getElementById(id);
const PRESET_KEY = "webtool01.presets.v1";
const THEME_KEY = "webtool01.theme";
const LANG_KEY = "webtool01.lang";

const I18N = {
  ko: { tagline: "이번 달 예산 안에서 이 프롬프트를 몇 번 돌릴 수 있나 — 압축 전/후 비용 차액까지 한 화면에서." },
  en: { tagline: "How many times can you run this prompt inside this month's budget — including the cost difference before and after compression." },
};

export function initUI({ config, license, models, modelsMeta }) {
  let currentModels = models;
  let lastRows = [];
  let lastCompress = null;
  let compressUsedFree = false;

  const isPro = () => license.getState(location.search).isPro;

  function fillModelSelects() {
    for (const id of ["model-1", "model-2", "model-3"]) {
      const sel = $(id);
      const prev = sel.value;
      sel.innerHTML = "";
      for (const m of currentModels) {
        const opt = document.createElement("option");
        opt.value = m.id;
        opt.textContent = `${m.name} (${m.provider}) — $${m.input_per_1m}/$${m.output_per_1m}${m.verified ? "" : " · 미확인"}`;
        sel.appendChild(opt);
      }
      if (prev && currentModels.some((m) => m.id === prev)) sel.value = prev;
    }
    if (currentModels[1]) $("model-2").value = currentModels[1].id;
    if (currentModels[2]) $("model-3").value = currentModels[2].id;
    const m = currentModels.find((x) => x.id === $("model-1").value) || currentModels[0];
    $("models-meta").textContent = m
      ? `가격 출처: ${m.source} · 확인일 ${m.checked_at}${m.verified ? "" : " · 미확인"}${m.note ? ` · ${m.note}` : ""} · 가격표 ${modelsMeta}`
      : "";
    $("price-json").value = JSON.stringify(currentModels, null, 2);
  }

  function selectedModels() {
    const ids = isPro() ? ["model-1", "model-2", "model-3"] : ["model-1"];
    return ids.map((id) => currentModels.find((m) => m.id === $(id).value)).filter(Boolean);
  }

  function inputs() {
    return {
      inputTokens: estimateTokens($("prompt").value),
      outputTokens: Number($("output-tokens").value) || 0,
      calls: Number($("calls").value) || 0,
      budgetUsd: Number($("budget").value) || 0,
      days: Number($("days").value) || 30,
      cacheHitRate: (Number($("cache-rate").value) || 0) / 100,
      krwRate: $("krw-rate").value,
    };
  }

  function render() {
    const pro = isPro();
    $("pro-badge").hidden = !pro;
    for (const id of ["model-2", "model-3", "batch", "export-csv", "export-md", "price-json", "price-apply"]) {
      $(id).disabled = !pro;
    }
    $("compress-copy").disabled = !pro || !lastCompress;
    $("compress-diff").disabled = !pro || !lastCompress;

    const args = inputs();
    $("prompt-tokens").textContent = args.inputTokens.toLocaleString();

    if (pro && $("batch").value.trim()) {
      const lines = $("batch").value.split("\n").filter((l) => l.trim());
      const total = lines.reduce((sum, l) => sum + estimateTokens(l), 0);
      $("batch-result").textContent = `일괄 ${lines.length}개 · 추정 토큰 합계 ${total.toLocaleString()}`;
    } else {
      $("batch-result").textContent = pro ? "" : "일괄 입력은 Pro 기능입니다.";
    }

    lastRows = selectedModels().map((model) => ({
      model,
      perCall: perCallCost({ ...args, model }),
      total: totalCost({ ...args, model }),
      calls: callsForBudget({ ...args, model }),
      daily: dailyCalls({ ...args, model }),
    }));

    const krw = (usd) => {
      const v = formatKRW(usd, args.krwRate);
      return v ? ` (${v})` : "";
    };
    const rows = lastRows.map((r) => `<tr>
      <td>${r.model.name}${r.model.verified ? "" : " · 미확인"}</td>
      <td>${formatUSD(r.perCall)}${krw(r.perCall)}</td>
      <td>${formatUSD(r.total)}${krw(r.total)}</td>
      <td>${r.calls == null ? "—" : r.calls.toLocaleString()}</td>
      <td>${r.daily == null ? "—" : r.daily.toLocaleString()}</td>
    </tr>`).join("");
    $("results").innerHTML = `<table>
      <thead><tr><th>모델</th><th>1회 비용</th><th>총 비용 (${args.calls.toLocaleString()}회)</th><th>월 예산 가능 호출</th><th>하루 호출</th></tr></thead>
      <tbody>${rows}</tbody></table>`;

    const state = license.getState(location.search);
    const statusText = {
      demo: "데모 모드: Pro UI를 강제로 연 상태입니다.",
      active: "Pro 활성화됨.",
      "offline-grace": "라이선스 확인 실패 — 오프라인 유예로 Pro 유지 중 (마지막 성공에서 30일).",
      "offline-expired": "라이선스 확인 실패가 길어져 무료 모드입니다. 연결 후 다시 활성화해 주세요.",
      revoked: `Pro 회수됨: ${state.reason || "환불/분쟁"} 처리된 구매입니다.`,
      invalid: "라이선스를 찾을 수 없습니다. 키를 확인해 주세요.",
      "coming-soon": "Pro 준비 중입니다. (Gumroad 상품 연결 전)",
      none: "무료 모드입니다. Pro 키를 입력하면 비교·일괄·내보내기·프리셋 무제한이 열립니다.",
    }[state.status] || state.status;
    $("license-status").textContent = statusText;
    $("pro-hint").textContent = config.PRODUCT_URL === "REPLACE_ME"
      ? "구매 링크 준비 중"
      : `Pro 구매: ${config.PRODUCT_URL} ${config.PRICE_LABEL !== "REPLACE_ME" ? `(${config.PRICE_LABEL})` : ""}`;
    renderPresets();
  }

  function readPresets() {
    try { return JSON.parse(localStorage.getItem(PRESET_KEY) || "[]"); } catch { return []; }
  }
  function renderPresets() {
    const presets = readPresets();
    const sel = $("preset-list");
    sel.innerHTML = "";
    for (const p of presets) {
      const opt = document.createElement("option");
      opt.value = p.name; opt.textContent = p.name;
      sel.appendChild(opt);
    }
    $("preset-hint").textContent = isPro()
      ? `프리셋 ${presets.length}개 (Pro 무제한)`
      : `프리셋 ${presets.length}/1개 (무료는 1개, Pro는 무제한)`;
  }

  function download(filename, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  function bind() {
    for (const id of ["prompt", "batch", "output-tokens", "calls", "budget", "days", "cache-rate", "krw-rate", "model-1", "model-2", "model-3"]) {
      $(id).addEventListener("input", render);
      $(id).addEventListener("change", render);
    }
    $("model-1").addEventListener("change", fillModelSelects);

    $("compress-run").addEventListener("click", () => {
      const pro = isPro();
      if (!pro && compressUsedFree) {
        $("compress-result").textContent = "무료 미리보기는 1회입니다. 전체 압축·복사는 Pro에서 열립니다.";
        return;
      }
      if (!pro) compressUsedFree = true;
      const options = {};
      document.querySelectorAll(".compress-opt").forEach((el) => { options[el.value] = el.checked; });
      lastCompress = compressPrompt($("prompt").value, options);
      const model = selectedModels()[0];
      const savedUsd = model ? perCallCost({ inputTokens: lastCompress.savedTokens, outputTokens: 0, model }) : 0;
      const steps = lastCompress.steps.map((s) => `${s.label}: ${s.applied ? `${s.removedChars}자` : "끔"}`).join(" · ");
      $("compress-result").innerHTML =
        `<p>글자 ${lastCompress.beforeChars} → ${lastCompress.afterChars} · 추정 토큰 ${lastCompress.beforeTokens} → ${lastCompress.afterTokens}` +
        ` · 1회 절감 ${formatUSD(savedUsd)} (선택 모델 기준)</p><p class="hint">${steps}</p>` +
        (pro ? "" : "<p class=\"hint\">무료 미리보기: 결과 일부만 보이고 복사는 Pro에서 열립니다.</p>");
      $("compress-output").value = pro ? lastCompress.text : lastCompress.text.slice(0, 200);
      render();
    });
    $("compress-copy").addEventListener("click", async () => {
      if (lastCompress) await navigator.clipboard.writeText(lastCompress.text);
    });
    $("compress-diff").addEventListener("click", () => {
      if (!lastCompress) return;
      const before = $("prompt").value.split("\n");
      const after = lastCompress.text.split("\n");
      const lines = [];
      for (const l of before) if (!after.includes(l)) lines.push(`- ${l}`);
      for (const l of after) if (!before.includes(l)) lines.push(`+ ${l}`);
      $("diff-view").hidden = false;
      $("diff-view").textContent = lines.join("\n") || "(줄 단위 차이 없음)";
    });

    $("export-csv").addEventListener("click", () => {
      const csv = ["model,per_call_usd,total_usd,calls_for_budget,daily_calls",
        ...lastRows.map((r) => [r.model.name, r.perCall, r.total, r.calls ?? "", r.daily ?? ""].join(","))].join("\n");
      download("ai-cost-comparison.csv", csv, "text/csv");
    });
    $("export-md").addEventListener("click", () => {
      const md = ["| 모델 | 1회 비용 | 총 비용 | 월 예산 가능 호출 | 하루 호출 |", "|---|---|---|---|---|",
        ...lastRows.map((r) => `| ${r.model.name} | ${formatUSD(r.perCall)} | ${formatUSD(r.total)} | ${r.calls ?? "—"} | ${r.daily ?? "—"} |`)].join("\n");
      download("ai-cost-comparison.md", md, "text/markdown");
    });

    $("preset-save").addEventListener("click", () => {
      const name = $("preset-name").value.trim() || "preset";
      const presets = readPresets().filter((p) => p.name !== name);
      if (!isPro() && presets.length >= 1) {
        $("preset-hint").textContent = "무료는 프리셋 1개까지입니다. 기존 프리셋을 같은 이름으로 덮어쓰거나 Pro를 사용하세요.";
        return;
      }
      presets.push({ name, values: {
        prompt: $("prompt").value, outputTokens: $("output-tokens").value, calls: $("calls").value,
        budget: $("budget").value, days: $("days").value, cacheRate: $("cache-rate").value, model1: $("model-1").value,
      }});
      localStorage.setItem(PRESET_KEY, JSON.stringify(presets));
      render();
    });
    $("preset-load").addEventListener("click", () => {
      const p = readPresets().find((x) => x.name === $("preset-list").value);
      if (!p) return;
      $("prompt").value = p.values.prompt || "";
      $("output-tokens").value = p.values.outputTokens || 500;
      $("calls").value = p.values.calls || 1000;
      $("budget").value = p.values.budget || 50;
      $("days").value = p.values.days || 30;
      $("cache-rate").value = p.values.cacheRate || 0;
      if (p.values.model1) $("model-1").value = p.values.model1;
      render();
    });

    $("price-apply").addEventListener("click", () => {
      try {
        const parsed = JSON.parse($("price-json").value);
        if (!Array.isArray(parsed) || !parsed.length) throw new Error("empty");
        currentModels = parsed;
        fillModelSelects();
        $("price-hint").textContent = "가격표를 적용했습니다. (이 브라우저 세션에만 적용)";
        render();
      } catch {
        $("price-hint").textContent = "JSON 형식이 올바르지 않습니다.";
      }
    });

    $("license-activate").addEventListener("click", async () => {
      await license.activate($("license-key").value);
      render();
    });
    $("license-clear").addEventListener("click", () => { license.clear(); render(); });

    $("theme-toggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      localStorage.setItem(THEME_KEY, next);
    });
    $("lang-toggle").addEventListener("click", () => {
      const next = document.documentElement.lang === "ko" ? "en" : "ko";
      document.documentElement.lang = next;
      localStorage.setItem(LANG_KEY, next);
      $("lang-toggle").textContent = next === "ko" ? "EN" : "KO";
      document.querySelector("[data-i18n='tagline']").textContent = I18N[next].tagline;
    });
  }

  const savedTheme = localStorage.getItem(THEME_KEY);
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  fillModelSelects();
  bind();
  render();
  return { render };
}
