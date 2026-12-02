export * from "./common.js";
export * from "./business.js";
export * from "./knowledge.js";
export * from "./experiments.js";
export * from "./media.js";
export * from "./ads.js";
export * from "./crm.js";
export * from "./operations.js";

import {
  BusinessSchema,
  BrandProfileSchema,
  OfferSchema,
  ConnectionSchema,
  CapabilityProofSchema,
  AuthorizationPolicySchema,
} from "./business.js";
import {
  KnowledgeSourceSchema,
  SourceFragmentSchema,
  MarketingClaimSchema,
  EvidenceItemSchema,
  ClaimReviewSchema,
  OperatingRuleSchema,
  ConflictCaseSchema,
  KnowledgeBatchSchema,
} from "./knowledge.js";
import {
  ExperimentSchema,
  MetricDefinitionSchema,
  MetricObservationSchema,
} from "./experiments.js";
import {
  CreativeBriefSchema,
  MediaAssetSchema,
  VideoProjectSchema,
  CreativeVersionSchema,
} from "./media.js";
import { CampaignDraftSchema, CampaignDeploymentSchema } from "./ads.js";
import {
  LeadSchema,
  LeadEventSchema,
  SaleSchema,
  CostEntrySchema,
} from "./crm.js";
import {
  WorkflowRunSchema,
  ActionReceiptSchema,
  IncidentSchema,
  DecisionReportSchema,
  EvaluationCaseSchema,
} from "./operations.js";

/**
 * Canonical registry of all 32 domain contracts (O01..O32).
 */
export const CONTRACT_REGISTRY = {
  O01_Business: BusinessSchema,
  O02_BrandProfile: BrandProfileSchema,
  O03_Offer: OfferSchema,
  O04_Connection: ConnectionSchema,
  O05_CapabilityProof: CapabilityProofSchema,
  O06_AuthorizationPolicy: AuthorizationPolicySchema,
  O07_KnowledgeSource: KnowledgeSourceSchema,
  O08_SourceFragment: SourceFragmentSchema,
  O09_MarketingClaim: MarketingClaimSchema,
  O10_EvidenceItem: EvidenceItemSchema,
  O11_ClaimReview: ClaimReviewSchema,
  O12_OperatingRule: OperatingRuleSchema,
  O13_ConflictCase: ConflictCaseSchema,
  O14_KnowledgeBatch: KnowledgeBatchSchema,
  O15_Experiment: ExperimentSchema,
  O16_MetricDefinition: MetricDefinitionSchema,
  O17_MetricObservation: MetricObservationSchema,
  O18_CreativeBrief: CreativeBriefSchema,
  O19_MediaAsset: MediaAssetSchema,
  O20_VideoProject: VideoProjectSchema,
  O21_CreativeVersion: CreativeVersionSchema,
  O22_CampaignDraft: CampaignDraftSchema,
  O23_CampaignDeployment: CampaignDeploymentSchema,
  O24_Lead: LeadSchema,
  O25_LeadEvent: LeadEventSchema,
  O26_Sale: SaleSchema,
  O27_CostEntry: CostEntrySchema,
  O28_WorkflowRun: WorkflowRunSchema,
  O29_ActionReceipt: ActionReceiptSchema,
  O30_Incident: IncidentSchema,
  O31_DecisionReport: DecisionReportSchema,
  O32_EvaluationCase: EvaluationCaseSchema,
} as const;

export type ContractObjectType = keyof typeof CONTRACT_REGISTRY;
