// app.js — 진입점. 모듈 로드·이벤트 연결만 한다. 계산 로직 없음.
import { CONFIG, FALLBACK_MODELS } from "./config.js";
import { createLicenseManager, loadModels } from "./license.js";
import { initUI } from "./ui.js";

const license = createLicenseManager({ config: CONFIG });
const { models, asOf, source } = await loadModels({ fallback: FALLBACK_MODELS });
const modelsMeta = source === "models.json" ? `models.json (as_of ${asOf || "?"})` : "내장 기본값 (models.json 로드 실패 시 폴백)";
const ui = initUI({ config: CONFIG, license, models, modelsMeta });

// 페이지 로드 시 라이선스 재확인 (24시간에 최대 1회, 오프라인 유예는 license.js 규칙)
license.recheckIfDue().then(() => ui.render()).catch(() => {});
