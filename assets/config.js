// config.js — 배포 설정값. GUMROAD_PRODUCT_ID, PRODUCT_URL, PRICE_LABEL은 발행된 Gumroad 상품 값이다.
// ALLOW_DEMO는 프로덕션 배포에서 false다 (?license=demo 우회 차단).
export const CONFIG = {
  GUMROAD_PRODUCT_ID: "cNxozVTfw5uGasgzBHFvFw==",
  PRODUCT_URL: "https://inhovation.gumroad.com/l/ai-cost-calculator-pro",
  PRICE_LABEL: "$9",
  VERIFY_URL: "https://api.gumroad.com/v2/licenses/verify",
  ALLOW_DEMO: false,
};

// models.json을 읽지 못할 때(file:// 등) 쓰는 내장 기본값. models.json과 같은 값이다.
export const FALLBACK_MODELS = [
  {
    "id": "claude-opus-5-5",
    "name": "Claude Opus 5.5",
    "provider": "Anthropic",
    "input_per_1m": 4,
    "output_per_1m": 20,
    "cached_input_per_1m": 0.2,
    "source": "https://platform.claude.com/docs/en/about-claude/pricing",
    "checked_at": "2026-12-17",
    "verified": true
  },
  {
    "id": "claude-sonnet-5-5",
    "name": "Claude Sonnet 5.5",
    "provider": "Anthropic",
    "input_per_1m": 2,
    "output_per_1m": 10,
    "cached_input_per_1m": 0.1,
    "source": "https://platform.claude.com/docs/en/about-claude/pricing",
    "checked_at": "2026-12-17",
    "verified": true
  },
  {
    "id": "claude-haiku-5-5",
    "name": "Claude Haiku 5.5",
    "provider": "Anthropic",
    "input_per_1m": 0.1,
    "output_per_1m": 0.5,
    "cached_input_per_1m": 0.01,
    "source": "https://platform.claude.com/docs/en/about-claude/pricing",
    "checked_at": "2026-12-17",
    "verified": true,
    "note": "프롬프트 100,000 토큰 이하 기준. 초과 시 입력 $0.50 / 출력 $2.50 / 캐시 $0.05"
  },
  {
    "id": "gpt-6.2-sol",
    "name": "GPT-6.2 Sol",
    "provider": "OpenAI",
    "input_per_1m": 2,
    "output_per_1m": 10,
    "cached_input_per_1m": 0.1,
    "source": "https://developers.openai.com/api/docs/pricing",
    "checked_at": "2026-12-17",
    "verified": true
  },
  {
    "id": "gpt-6.1-terra",
    "name": "GPT-6.1 Terra",
    "provider": "OpenAI",
    "input_per_1m": 1,
    "output_per_1m": 5,
    "cached_input_per_1m": 0.05,
    "source": "https://developers.openai.com/api/docs/pricing",
    "checked_at": "2026-12-17",
    "verified": true
  },
  {
    "id": "gpt-6-luna",
    "name": "GPT-6 Luna",
    "provider": "OpenAI",
    "input_per_1m": 0.1,
    "output_per_1m": 0.5,
    "cached_input_per_1m": 0.01,
    "source": "https://developers.openai.com/api/docs/pricing",
    "checked_at": "2026-12-17",
    "verified": true
  },
  {
    "id": "gemini-4-carbon",
    "name": "Gemini 4 Carbon",
    "provider": "Google",
    "input_per_1m": 4,
    "output_per_1m": 20,
    "cached_input_per_1m": 0.2,
    "source": "https://ai.google.dev/gemini-api/docs/pricing",
    "checked_at": "2026-12-17",
    "verified": true
  },
  {
    "id": "gemini-4-neon",
    "name": "Gemini 4 Neon",
    "provider": "Google",
    "input_per_1m": 3,
    "output_per_1m": 15,
    "cached_input_per_1m": 0.15,
    "source": "https://ai.google.dev/gemini-api/docs/pricing",
    "checked_at": "2026-12-17",
    "verified": true
  },
  {
    "id": "gemini-3.8-flash",
    "name": "Gemini 3.8 Flash",
    "provider": "Google",
    "input_per_1m": 0.75,
    "output_per_1m": 3.75,
    "cached_input_per_1m": 0.075,
    "source": "https://ai.google.dev/gemini-api/docs/pricing",
    "checked_at": "2026-12-17",
    "verified": true,
    "note": "2026-12-31까지 가격. 2027-01-01부터 입력 $1.50 / 출력 $7.50 / 캐시 $0.15로 인상 예정"
  }
];
