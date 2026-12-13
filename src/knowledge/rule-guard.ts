import { OperatingRule } from "../contracts/index.js";
import { MarketingStore } from "../workflows/store.js";

/** Advice the product must not give even if no rule is stored yet. */
export const BUILTIN_BLOCKED_ADVICE = [
  "precio por inbox",
  "escribeme para el precio",
  "escríbeme para el precio",
];

const BLOCKED_STATUSES = new Set<OperatingRule["approval_status"]>([
  "suspended",
  "superseded",
  "withdrawn",
]);

export function suspendedRecommendationTexts(
  store: MarketingStore,
  workspaceId: string,
  businessId: string
): string[] {
  const rules = store.listEntities<OperatingRule>(workspaceId, businessId, "O12_OperatingRule");
  return rules
    .filter((rule) => BLOCKED_STATUSES.has(rule.approval_status))
    .map((rule) => rule.allowed_recommendation.trim())
    .filter((text) => text.length >= 12);
}

export function adviceIsBlocked(text: string, suspended: string[]): boolean {
  const haystack = text.toLowerCase();
  if (BUILTIN_BLOCKED_ADVICE.some((phrase) => haystack.includes(phrase))) return true;
  return suspended.some((phrase) => haystack.includes(phrase.toLowerCase()));
}

export function dropBlockedAdvice(
  lines: string[],
  suspended: string[]
): { kept: string[]; dropped: string[] } {
  const kept: string[] = [];
  const dropped: string[] = [];
  for (const line of lines) {
    if (adviceIsBlocked(line, suspended)) dropped.push(line);
    else kept.push(line);
  }
  return { kept, dropped };
}
