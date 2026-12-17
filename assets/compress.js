// compress.js — 순수 함수: 토큰 추정 + 규칙 기반 압축. 네트워크·DOM 없음.
// 정확한 토크나이저가 아니다. 추정 모드: 영문 약 4자/토큰, 한글·CJK 약 1.5자/토큰, 코드 약 3자/토큰.

const CJK_RE = /[\u1100-\u11FF\u2E80-\u9FFF\uA960-\uA97F\uAC00-\uD7AF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60]/g;

export function estimateTokens(text, mode = "auto") {
  const s = String(text ?? "");
  if (!s) return 0;
  if (mode === "code") return Math.ceil(s.length / 3);
  const cjk = (s.match(CJK_RE) || []).length;
  const rest = s.length - cjk;
  return Math.ceil(cjk / 1.5 + rest / 4);
}

export const FILLER_PHRASES = [
  "please kindly",
  "please",
  "kindly",
  "당신은 최고의 전문가입니다",
  "당신은 세계 최고의 전문가입니다",
  "최고의 전문가로서",
  "전문가로서 답변해 주세요",
  "부디",
  "제발",
];

const STEPS = [
  {
    id: "filler",
    label: "상투적 지시문 제거",
    apply(text) {
      let out = text;
      for (const phrase of FILLER_PHRASES) {
        out = out.split(phrase).join("");
      }
      return out.replace(/[ \t]{2,}/g, " ").replace(/ +([,.!?])/g, "$1");
    },
  },
  {
    id: "bullets",
    label: "목록 불릿 통일",
    apply(text) {
      return text
        .split("\n")
        .map((line) => line.replace(/^(\s*)(?:[*•·+]|\d+[.)])\s+/, "$1- "))
        .join("\n");
    },
  },
  {
    id: "dedupeLines",
    label: "반복 줄 1개만 유지",
    apply(text) {
      const seen = new Set();
      return text
        .split("\n")
        .filter((line) => {
          const key = line.trim();
          if (!key) return true;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .join("\n");
    },
  },
  {
    id: "sentenceEndings",
    label: "문장 종결 중복 제거",
    apply(text) {
      return text.replace(/\.{2,}/g, ".").replace(/!{2,}/g, "!").replace(/\?{2,}/g, "?").replace(/。{2,}/g, "。");
    },
  },
  {
    id: "whitespace",
    label: "중복 공백·빈 줄 정리",
    apply(text) {
      return text
        .split("\n")
        .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    },
  },
];

export const COMPRESS_STEP_IDS = STEPS.map((s) => s.id);

// options: { filler, bullets, dedupeLines, sentenceEndings, whitespace } 각 boolean (기본 true)
// 원문 의미를 바꾸는 요약은 하지 않는다. 결정적(deterministic) 변환만 한다.
export function compressPrompt(text, options = {}) {
  const original = String(text ?? "");
  let current = original;
  const steps = [];
  for (const step of STEPS) {
    if (options[step.id] === false) {
      steps.push({ id: step.id, label: step.label, removedChars: 0, applied: false });
      continue;
    }
    const next = step.apply(current);
    steps.push({ id: step.id, label: step.label, removedChars: current.length - next.length, applied: true });
    current = next;
  }
  const beforeTokens = estimateTokens(original);
  const afterTokens = estimateTokens(current);
  return {
    text: current,
    steps,
    beforeChars: original.length,
    afterChars: current.length,
    beforeTokens,
    afterTokens,
    savedTokens: beforeTokens - afterTokens,
  };
}
