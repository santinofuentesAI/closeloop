import { z } from "zod";

const RFC3339_UTC_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

/**
 * Instant in UTC formatted as RFC 3339 (Section 3.1).
 */
export const UtcTimestampSchema = z
  .string()
  .regex(RFC3339_UTC_REGEX, "Timestamp must be UTC RFC 3339 ending in Z")
  .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid UTC timestamp");

export function nowUtc(): string {
  return new Date().toISOString();
}

export const NonEmptyString = z.string().trim().min(1);

/**
 * Common audit and multi-tenant fields shared by all O01..O32 objects (Section 3.1).
 */
export const CommonFieldsSchema = z.object({
  id: NonEmptyString,
  workspace_id: NonEmptyString,
  schema_version: NonEmptyString,
  created_at: UtcTimestampSchema,
  updated_at: UtcTimestampSchema,
  created_by: NonEmptyString,
});

export type CommonFields = z.infer<typeof CommonFieldsSchema>;

/**
 * Business-scoped extension for objects tied to a specific business (G01).
 */
export const BusinessScopedFieldsSchema = CommonFieldsSchema.extend({
  business_id: NonEmptyString,
});

export type BusinessScopedFields = z.infer<typeof BusinessScopedFieldsSchema>;

/**
 * Monetary amount in integer minor units (e.g., centimos/cents) with explicit currency and scale.
 */
export const MoneyValueSchema = z.object({
  amount_minor: z.number().int(),
  currency: z.string().regex(/^[A-Z]{3}$/, "Currency must be 3-letter ISO-4217"),
  scale: z.number().int().min(0).max(6),
});

export type MoneyValue = z.infer<typeof MoneyValueSchema>;

export class CurrencyMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CurrencyMismatchError";
  }
}

/**
 * Adds two monetary amounts only when currency and scale match (Section 3.1).
 */
export function addMoney(a: MoneyValue, b: MoneyValue): MoneyValue {
  if (a.currency !== b.currency) {
    throw new CurrencyMismatchError(
      `No se pueden sumar monedas distintas sin tipo de cambio registrado: ${a.currency} vs ${b.currency}`
    );
  }
  if (a.scale !== b.scale) {
    throw new CurrencyMismatchError(
      `No se pueden sumar escalas distintas: ${a.scale} vs ${b.scale}`
    );
  }
  return {
    amount_minor: a.amount_minor + b.amount_minor,
    currency: a.currency,
    scale: a.scale,
  };
}

/**
 * Subtracts b from a only when currency and scale match (Section 3.1).
 */
export function subtractMoney(a: MoneyValue, b: MoneyValue): MoneyValue {
  return addMoney(a, {
    amount_minor: -b.amount_minor,
    currency: b.currency,
    scale: b.scale,
  });
}

/**
 * Evidence states defined in Section 3.2.
 */
export const EvidenceStateSchema = z.enum([
  "observed",
  "measured",
  "inferred",
  "hypothesis",
  "unverifiable",
]);

export type EvidenceState = z.infer<typeof EvidenceStateSchema>;

/**
 * Represents a nullable field that requires an explicit missing_reason when null (G04).
 */
export function nullableWithReason<T extends z.ZodTypeAny>(innerSchema: T) {
  return z.union([
    z.object({
      value: innerSchema,
      missing_reason: z.undefined().optional(),
    }),
    z.object({
      value: z.null(),
      missing_reason: NonEmptyString,
    }),
  ]);
}

export const EstimatedValueSchema = z.object({
  value_kind: z.literal("estimated"),
  value: z.number().finite(),
  method: NonEmptyString,
  assumptions: z.array(NonEmptyString).min(1),
  range: z
    .object({
      min: z.number().finite(),
      max: z.number().finite(),
    })
    .optional(),
});

export type EstimatedValue = z.infer<typeof EstimatedValueSchema>;

export interface RatioResult {
  status: "computed" | "not_computable";
  ratio: number | null;
  numerator: number;
  denominator: number;
  population: string;
  window: string;
  reason?: string;
}

/**
 * Computes a ratio storing numerator, denominator, population, and window (Section 3.1 / ET02).
 * Zero denominators always yield not_computable with null ratio.
 */
export function computeRatio(
  numerator: number,
  denominator: number,
  population: string,
  window: string
): RatioResult {
  if (denominator === 0) {
    return {
      status: "not_computable",
      ratio: null,
      numerator,
      denominator,
      population,
      window,
      reason: "denominator_zero",
    };
  }
  return {
    status: "computed",
    ratio: numerator / denominator,
    numerator,
    denominator,
    population,
    window,
  };
}
