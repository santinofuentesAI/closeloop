import crypto from "node:crypto";

export function contactToken(businessId: string, contactReference: string): string {
  const digest = crypto
    .createHash("sha256")
    .update(`${businessId}\n${contactReference.trim().toLowerCase()}`)
    .digest("hex")
    .slice(0, 16);
  return `ct_${digest}`;
}

export function redactLeadForAgent<T extends { business_id: string; contact_reference: string }>(
  lead: T
): Omit<T, "contact_reference"> & { contact_token: string } {
  const token = contactToken(lead.business_id, lead.contact_reference);
  const { contact_reference: _hidden, ...rest } = lead;
  void _hidden;
  return { ...rest, contact_token: token };
}
