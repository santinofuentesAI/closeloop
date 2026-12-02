import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CommonFieldsSchema,
  MoneyValueSchema,
  EvidenceStateSchema,
  nullableWithReason,
  addMoney,
  computeRatio,
  nowUtc,
} from "../../src/contracts/common.js";

describe("Common data conventions (Section 3)", () => {
  it("validates RFC 3339 UTC timestamps and rejects non-UTC or invalid dates", () => {
    const valid = CommonFieldsSchema.safeParse({
      id: "obj_1",
      workspace_id: "ws_1",
      schema_version: "1.0",
      created_at: nowUtc(),
      updated_at: "2026-12-01T12:00:00Z",
      created_by: "user:santino",
    });
    assert.equal(valid.success, true);

    const invalid = CommonFieldsSchema.safeParse({
      id: "obj_1",
      workspace_id: "ws_1",
      schema_version: "1.0",
      created_at: "2026-12-01",
      updated_at: "2026-12-01T12:00:00-06:00",
      created_by: "user:santino",
    });
    assert.equal(invalid.success, false);
  });

  it("enforces integer minor units for MoneyValue and blocks summing different currencies", () => {
    const floatMoney = MoneyValueSchema.safeParse({
      amount_minor: 100.5,
      currency: "CRC",
      scale: 2,
    });
    assert.equal(floatMoney.success, false);

    const crc1 = MoneyValueSchema.parse({ amount_minor: 10000000, currency: "CRC", scale: 2 });
    const crc2 = MoneyValueSchema.parse({ amount_minor: 2000000, currency: "CRC", scale: 2 });
    const usd = MoneyValueSchema.parse({ amount_minor: 5000, currency: "USD", scale: 2 });

    assert.equal(addMoney(crc1, crc2).amount_minor, 12000000);
    assert.throws(() => addMoney(crc1, usd), /currency|moneda/i);
  });

  it("requires missing_reason when a nullable field is null (G04)", () => {
    const NullablePrice = nullableWithReason(MoneyValueSchema);
    assert.equal(NullablePrice.safeParse({ value: null }).success, false);
    assert.equal(
      NullablePrice.safeParse({ value: null, missing_reason: "no_margin_data_from_client" }).success,
      true
    );
  });

  it("returns not_computable when ratio denominator is zero (ET02)", () => {
    const zeroDenom = computeRatio(10, 0, "leads_validos", "2026-12-01/2026-12-07");
    assert.equal(zeroDenom.status, "not_computable");
    assert.equal(zeroDenom.ratio, null);

    const validRatio = computeRatio(5, 20, "leads_calificados", "2026-12-01/2026-12-07");
    assert.equal(validRatio.status, "computed");
    assert.equal(validRatio.ratio, 0.25);
  });

  it("accepts only the 5 defined EvidenceState values", () => {
    for (const s of ["observed", "measured", "inferred", "hypothesis", "unverifiable"]) {
      assert.equal(EvidenceStateSchema.safeParse(s).success, true);
    }
    assert.equal(EvidenceStateSchema.safeParse("validated_by_vibes").success, false);
  });
});
