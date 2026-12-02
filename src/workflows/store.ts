import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  CONTRACT_REGISTRY,
  ContractObjectType,
  nowUtc,
} from "../contracts/index.js";

export class ContractValidationError extends Error {
  readonly issues: unknown;
  constructor(objectType: string, issues: unknown) {
    super(`Contrato inválido para ${objectType}`);
    this.name = "ContractValidationError";
    this.issues = issues;
  }
}

export class BusinessIsolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BusinessIsolationError";
  }
}

export class ImmutableRecordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImmutableRecordError";
  }
}

const IMMUTABLE_EVENT_TYPES = new Set<ContractObjectType>([
  "O25_LeadEvent",
  "O29_ActionReceipt",
]);

const REFERENCE_FIELDS = [
  "business_id",
  "connection_id",
  "offer_id",
  "policy_id",
  "source_id",
  "claim_id",
  "experiment_id",
  "metric_id",
  "brief_id",
  "project_id",
  "export_asset_id",
  "draft_id",
  "lead_id",
  "run_id",
  "raw_asset_id",
  "logo_asset_ids",
  "approved_claim_ids",
  "proof_ids",
  "evidence_ids",
  "source_fragment_ids",
  "claim_ids",
  "source_ids",
  "review_ids",
  "evaluation_case_ids",
  "diagnostic_metric_ids",
  "asset_ids",
  "cost_entry_ids",
  "creative_ids",
  "receipt_ids",
  "campaign_ids",
  "lead_ids",
  "input_ids",
  "output_ids",
  "incident_ids",
  "experiment_ids",
] as const;

function extractReferencedIds(payload: Record<string, unknown>): string[] {
  const ids = new Set<string>();
  for (const key of REFERENCE_FIELDS) {
    if (key === "business_id") continue;
    const val = payload[key];
    if (typeof val === "string" && val.length > 0) {
      ids.add(val);
    } else if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === "string" && item.length > 0) {
          ids.add(item);
        }
      }
    }
  }
  return [...ids];
}

export interface RevisionEntry {
  revision_num: number;
  reason: string;
  changed_by: string;
  changed_at: string;
  payload: Record<string, unknown>;
}

/**
 * Persistent SQLite store enforcing O01..O32 validation, strict business isolation (G01),
 * append-only event immutability, and revision history (KT09).
 */
export class MarketingStore {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS entities (
        workspace_id TEXT NOT NULL,
        object_type TEXT NOT NULL,
        id TEXT NOT NULL,
        business_id TEXT,
        scope TEXT,
        content_hash TEXT,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (workspace_id, object_type, id)
      );

      CREATE INDEX IF NOT EXISTS idx_entities_biz
        ON entities (workspace_id, business_id, object_type);

      CREATE INDEX IF NOT EXISTS idx_entities_id
        ON entities (workspace_id, id);

      CREATE INDEX IF NOT EXISTS idx_entities_hash
        ON entities (workspace_id, object_type, content_hash);

      CREATE TABLE IF NOT EXISTS revision_history (
        revision_id INTEGER PRIMARY KEY AUTOINCREMENT,
        workspace_id TEXT NOT NULL,
        business_id TEXT,
        object_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        version_num INTEGER NOT NULL,
        payload_json TEXT NOT NULL,
        reason TEXT NOT NULL,
        changed_by TEXT NOT NULL,
        changed_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_rev_entity
        ON revision_history (workspace_id, object_type, entity_id, version_num);
    `);
  }

  close(): void {
    this.db.close();
  }

  private validateAndCheckIsolation(
    workspaceId: string,
    businessId: string | null,
    objectType: ContractObjectType,
    rawPayload: Record<string, unknown>
  ): Record<string, unknown> {
    const schema = CONTRACT_REGISTRY[objectType];
    const parsed = schema.safeParse(rawPayload);
    if (!parsed.success) {
      throw new ContractValidationError(objectType, parsed.error.issues);
    }
    const data = parsed.data as Record<string, unknown>;

    if (data.workspace_id !== workspaceId) {
      throw new BusinessIsolationError(
        `workspace_id mismatch: esperado ${workspaceId}, recibido ${String(data.workspace_id)}`
      );
    }

    const payloadBiz = (data.business_id as string | null | undefined) ?? null;
    if (businessId !== null && payloadBiz !== businessId) {
      throw new BusinessIsolationError(
        `business_id mismatch: contexto ${businessId} vs objeto ${String(payloadBiz)}`
      );
    }
    if (businessId === null && payloadBiz !== null) {
      throw new BusinessIsolationError(
        `Objeto de negocio ${String(payloadBiz)} no puede guardarse en contexto global null`
      );
    }

    // Check cross-business references (AT01 / G01)
    const refIds = extractReferencedIds(data);
    if (refIds.length > 0) {
      const checkStmt = this.db.prepare(
        `SELECT id, business_id, object_type FROM entities WHERE workspace_id = ? AND id = ?`
      );
      for (const refId of refIds) {
        const rows = checkStmt.all(workspaceId, refId) as Array<{
          id: string;
          business_id: string | null;
          object_type: string;
        }>;
        for (const row of rows) {
          if (row.business_id !== null && row.business_id !== businessId) {
            throw new BusinessIsolationError(
              `Referencia cruzada prohibida: ${objectType} (${businessId ?? "global"}) referencia ${row.object_type}:${row.id} perteneciente a ${row.business_id}`
            );
          }
        }
      }
    }

    return data;
  }

  saveEntity<T extends Record<string, unknown>>(
    workspaceId: string,
    businessId: string | null,
    objectType: ContractObjectType,
    rawPayload: T
  ): T {
    const data = this.validateAndCheckIsolation(
      workspaceId,
      businessId,
      objectType,
      rawPayload
    );
    const id = String(data.id);

    const existing = this.db
      .prepare(
        `SELECT business_id, payload_json FROM entities WHERE workspace_id = ? AND object_type = ? AND id = ?`
      )
      .get(workspaceId, objectType, id) as
      | { business_id: string | null; payload_json: string }
      | undefined;

    if (existing) {
      if (existing.business_id !== businessId) {
        throw new BusinessIsolationError(
          `No se puede sobreescribir ${objectType}:${id} perteneciente a otro negocio (${existing.business_id})`
        );
      }
      if (IMMUTABLE_EVENT_TYPES.has(objectType)) {
        throw new ImmutableRecordError(
          `El registro de evento ${objectType}:${id} es inmutable (Sección 3.1)`
        );
      }
    }

    const scope = typeof data.scope === "string" ? data.scope : null;
    const contentHash =
      typeof data.content_hash === "string"
        ? data.content_hash
        : typeof data.hash === "string"
          ? data.hash
          : null;

    this.db.exec("BEGIN");
    try {
      this.db
        .prepare(
          `INSERT INTO entities (workspace_id, object_type, id, business_id, scope, content_hash, payload_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(workspace_id, object_type, id) DO UPDATE SET
             scope = excluded.scope,
             content_hash = excluded.content_hash,
             payload_json = excluded.payload_json,
             updated_at = excluded.updated_at`
        )
        .run(
          workspaceId,
          objectType,
          id,
          businessId,
          scope,
          contentHash,
          JSON.stringify(data),
          String(data.created_at),
          String(data.updated_at)
        );

      if (!existing) {
        this.db
          .prepare(
            `INSERT INTO revision_history (workspace_id, business_id, object_type, entity_id, version_num, payload_json, reason, changed_by, changed_at)
             VALUES (?, ?, ?, ?, 1, ?, 'initial_creation', ?, ?)`
          )
          .run(
            workspaceId,
            businessId,
            objectType,
            id,
            JSON.stringify(data),
            String(data.created_by),
            String(data.created_at)
          );
      }
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    return data as T;
  }

  /**
   * Appends a tracked revision without erasing previous versions (KT09 / Section 3.1).
   */
  reviseEntity<T extends Record<string, unknown>>(
    workspaceId: string,
    businessId: string | null,
    objectType: ContractObjectType,
    id: string,
    updatedPayload: T,
    reason: string,
    changedBy: string
  ): T {
    if (IMMUTABLE_EVENT_TYPES.has(objectType)) {
      throw new ImmutableRecordError(
        `El evento ${objectType}:${id} es inmutable; agregue un nuevo evento en lugar de revisarlo`
      );
    }

    const existing = this.db
      .prepare(
        `SELECT business_id FROM entities WHERE workspace_id = ? AND object_type = ? AND id = ?`
      )
      .get(workspaceId, objectType, id) as { business_id: string | null } | undefined;

    if (!existing) {
      throw new Error(`No existe ${objectType}:${id} para revisar`);
    }
    if (existing.business_id !== businessId) {
      throw new BusinessIsolationError(
        `Acceso denegado a revisión de ${objectType}:${id}`
      );
    }

    const data = this.validateAndCheckIsolation(
      workspaceId,
      businessId,
      objectType,
      updatedPayload
    );

    const row = this.db
      .prepare(
        `SELECT COALESCE(MAX(version_num), 0) AS max_ver FROM revision_history WHERE workspace_id = ? AND object_type = ? AND entity_id = ?`
      )
      .get(workspaceId, objectType, id) as { max_ver: number };

    const nextVer = row.max_ver + 1;
    const changedAt = nowUtc();

    this.db.exec("BEGIN");
    try {
      this.db
        .prepare(
          `UPDATE entities SET payload_json = ?, updated_at = ? WHERE workspace_id = ? AND object_type = ? AND id = ?`
        )
        .run(JSON.stringify(data), changedAt, workspaceId, objectType, id);

      this.db
        .prepare(
          `INSERT INTO revision_history (workspace_id, business_id, object_type, entity_id, version_num, payload_json, reason, changed_by, changed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          workspaceId,
          businessId,
          objectType,
          id,
          nextVer,
          JSON.stringify(data),
          reason,
          changedBy,
          changedAt
        );
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }

    return data as T;
  }

  getEntity<T = Record<string, unknown>>(
    workspaceId: string,
    businessId: string | null,
    objectType: ContractObjectType,
    id: string
  ): T | null {
    const row = this.db
      .prepare(
        `SELECT business_id, scope, payload_json
         FROM entities
         WHERE workspace_id = ? AND object_type = ? AND id = ?`
      )
      .get(workspaceId, objectType, id) as
      | { business_id: string | null; scope: string | null; payload_json: string }
      | undefined;

    if (!row) return null;

    if (row.business_id !== null && row.business_id !== businessId) {
      return null;
    }

    if (row.business_id === null && row.scope === "business_private") {
      return null;
    }

    return JSON.parse(row.payload_json) as T;
  }

  listEntities<T = Record<string, unknown>>(
    workspaceId: string,
    businessId: string,
    objectType: ContractObjectType,
    options: { includeSharedReferences?: boolean } = {}
  ): T[] {
    const includeShared = options.includeSharedReferences ?? false;
    const sql = includeShared
      ? `SELECT payload_json FROM entities
         WHERE workspace_id = ? AND object_type = ?
           AND (business_id = ? OR (business_id IS NULL AND (scope IS NULL OR scope IN ('workspace_reference', 'public_reference'))))
         ORDER BY created_at ASC`
      : `SELECT payload_json FROM entities
         WHERE workspace_id = ? AND object_type = ? AND business_id = ?
         ORDER BY created_at ASC`;

    const rows = this.db.prepare(sql).all(workspaceId, objectType, businessId) as Array<{
      payload_json: string;
    }>;
    return rows.map((r) => JSON.parse(r.payload_json) as T);
  }

  getRevisionHistory(
    workspaceId: string,
    objectType: ContractObjectType,
    entityId: string
  ): RevisionEntry[] {
    const rows = this.db
      .prepare(
        `SELECT version_num, reason, changed_by, changed_at, payload_json
         FROM revision_history
         WHERE workspace_id = ? AND object_type = ? AND entity_id = ?
         ORDER BY version_num ASC`
      )
      .all(workspaceId, objectType, entityId) as Array<{
      version_num: number;
      reason: string;
      changed_by: string;
      changed_at: string;
      payload_json: string;
    }>;

    return rows.map((r) => ({
      revision_num: r.version_num,
      reason: r.reason,
      changed_by: r.changed_by,
      changed_at: r.changed_at,
      payload: JSON.parse(r.payload_json) as Record<string, unknown>,
    }));
  }

  /**
   * Detects duplicate KnowledgeSource submissions by content_hash within allowed scope (KT05).
   */
  findKnowledgeSourceByHash(
    workspaceId: string,
    businessId: string | null,
    contentHash: string
  ): Record<string, unknown> | null {
    const row = this.db
      .prepare(
        `SELECT payload_json, business_id, scope
         FROM entities
         WHERE workspace_id = ? AND object_type = 'O07_KnowledgeSource' AND content_hash = ?`
      )
      .get(workspaceId, contentHash) as
      | { payload_json: string; business_id: string | null; scope: string | null }
      | undefined;

    if (!row) return null;
    if (row.business_id !== null && row.business_id !== businessId) return null;
    return JSON.parse(row.payload_json) as Record<string, unknown>;
  }
}
