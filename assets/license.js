// license.js — 이 앱의 유일한 네트워크 모듈.
// 1) Gumroad 라이선스 검증, 2) models.json 로드(실패 시 내장 폴백).
// 입력 텍스트는 어디로도 전송하지 않는다. 라이선스 키만 Gumroad로 보낸다.
//
// 정직한 한계: 클라이언트 게이트는 우회 가능하다(JS를 고치면 열린다).
// DRM이 아니라 "정직한 사용자용 잠금"이며, Pro의 값은 번거로움 제거에 둔다.

const STORAGE_KEY = "webtool01.license.v1";
const DAY_MS = 24 * 60 * 60 * 1000;
const RECHECK_MS = DAY_MS; // 재확인은 최대 24시간에 1회
const OFFLINE_GRACE_MS = 30 * DAY_MS; // 네트워크 실패 시 마지막 성공에서 30일 Pro 유지

export function isDemoMode(config, search) {
  if (!config?.ALLOW_DEMO) return false;
  try {
    return new URLSearchParams(search || "").get("license") === "demo";
  } catch {
    return false;
  }
}

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

// storage: { getItem, setItem, removeItem } (테스트에서 스텁 주입)
// fetchFn: 테스트에서 스텁 주입. 기본값은 전역 fetch.
export function createLicenseManager({ config, storage = defaultStorage(), fetchFn, now = () => Date.now() } = {}) {
  const doFetch = fetchFn || ((...args) => globalThis.fetch(...args));

  function read() {
    try {
      const raw = storage?.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  function write(state) {
    try {
      if (state) storage?.setItem(STORAGE_KEY, JSON.stringify(state));
      else storage?.removeItem(STORAGE_KEY);
    } catch {
      /* localStorage 불가 환경에서는 메모리 상태만으로 동작 */
    }
  }

  // status: none | active | revoked | invalid | offline-grace | offline-expired | coming-soon | demo
  function getState(search = "") {
    if (isDemoMode(config, search)) return { status: "demo", isPro: true };
    if (!config?.GUMROAD_PRODUCT_ID || config.GUMROAD_PRODUCT_ID === "REPLACE_ME") {
      const saved = read();
      if (saved?.status === "active") return { ...saved, isPro: true };
      return { status: "coming-soon", isPro: false };
    }
    const saved = read();
    if (!saved) return { status: "none", isPro: false };
    if (saved.status === "revoked") return { ...saved, isPro: false };
    if (saved.status === "active") {
      const sinceSuccess = now() - (saved.lastSuccessAt || 0);
      if (saved.lastCheckFailed && sinceSuccess > OFFLINE_GRACE_MS) {
        return { ...saved, status: "offline-expired", isPro: false };
      }
      if (saved.lastCheckFailed) return { ...saved, status: "offline-grace", isPro: true };
      return { ...saved, isPro: true };
    }
    return { ...saved, isPro: false };
  }

  async function verify(licenseKey, { incrementUsesCount = false } = {}) {
    const body = new URLSearchParams({
      product_id: config.GUMROAD_PRODUCT_ID,
      license_key: licenseKey,
      increment_uses_count: incrementUsesCount ? "true" : "false",
    });
    const res = await doFetch(config.VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const data = await res.json().catch(() => ({}));
    return { httpStatus: res.status, data };
  }

  // 최초 활성화: increment_uses_count=true 1회만.
  async function activate(licenseKey) {
    const key = String(licenseKey || "").trim();
    if (!key) return { status: "invalid", isPro: false, reason: "empty-key" };
    if (!config?.GUMROAD_PRODUCT_ID || config.GUMROAD_PRODUCT_ID === "REPLACE_ME") {
      return { status: "coming-soon", isPro: false };
    }
    let result;
    try {
      result = await verify(key, { incrementUsesCount: true });
    } catch {
      return { status: "offline", isPro: false, reason: "network" };
    }
    return applyVerifyResult(key, result);
  }

  function applyVerifyResult(key, { httpStatus, data }) {
    const t = now();
    if (data?.success) {
      const purchase = data.purchase || {};
      // purchase.email 등 개인정보는 저장·표시하지 않는다.
      if (purchase.refunded || purchase.disputed || purchase.chargebacked) {
        const reason = purchase.refunded ? "refunded" : purchase.disputed ? "disputed" : "chargebacked";
        const state = { status: "revoked", reason, licenseKey: key, lastCheckedAt: t };
        write(state);
        return { ...state, isPro: false };
      }
      const state = {
        status: "active",
        licenseKey: key,
        uses: data.uses ?? null,
        lastCheckedAt: t,
        lastSuccessAt: t,
        lastCheckFailed: false,
      };
      write(state);
      return { ...state, isPro: true };
    }
    // HTTP 404 + success:false = 라이선스 없음
    const state = { status: "invalid", reason: data?.message || `http-${httpStatus}`, lastCheckedAt: t };
    write(state);
    return { ...state, isPro: false };
  }

  // 페이지 로드 시 재확인. 24시간 이내면 건너뛴다. 재확인은 increment=false.
  async function recheckIfDue() {
    const saved = read();
    if (!saved?.licenseKey || saved.status !== "active") return getState();
    if (now() - (saved.lastCheckedAt || 0) < RECHECK_MS) return getState();
    let result;
    try {
      result = await verify(saved.licenseKey, { incrementUsesCount: false });
    } catch {
      // 네트워크 실패는 잠금이 아니다: 30일 유예.
      const state = { ...saved, lastCheckedAt: now(), lastCheckFailed: true };
      write(state);
      return getState();
    }
    return applyVerifyResult(saved.licenseKey, result);
  }

  function clear() {
    write(null);
    return getState();
  }

  return { getState, activate, recheckIfDue, clear };
}

// models.json 로더: file:// 등에서 실패하면 내장 기본값으로 폴백한다.
export async function loadModels({ url = "assets/models.json", fallback, fetchFn } = {}) {
  const doFetch = fetchFn || ((...args) => globalThis.fetch(...args));
  try {
    const res = await doFetch(url);
    if (!res.ok) throw new Error(`http-${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data?.models) || data.models.length === 0) throw new Error("empty-models");
    return { models: data.models, asOf: data.as_of || null, source: "models.json" };
  } catch {
    return { models: fallback, asOf: null, source: "embedded-fallback" };
  }
}
