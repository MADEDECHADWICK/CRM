import type { Prisma } from "../../../generated/prisma/client";
import { queueNotification } from "../../lib/audit";

type LeadOpportunity = {
  id: string;
  title: string;
  ownerId?: string | null;
  createdById?: string | null;
};

/** Ask every active BD reviewer to complete the lead qualification checklist. */
export async function notifyBdLeadQualificationReview(
  tx: Prisma.TransactionClient,
  opportunity: LeadOpportunity
) {
  const reviewers = await tx.user.findMany({
    where: {
      isActive: true,
      role: { in: ["MARKETING_BD", "PROPOSAL_COORDINATOR"] },
    },
    select: { id: true },
  });

  for (const reviewer of reviewers) {
    await queueNotification(tx, {
      userId: reviewer.id,
      type: "LEAD_QUALIFICATION_REVIEW",
      title: "Lead qualification review required",
      body: `"${opportunity.title}" has been qualified by a Partner and needs BD authorization before it can move to Proposal.\n\nOpen the lead and complete the three-question eligibility, team and gaps checklist.`,
      entityType: "Opportunity",
      entityId: opportunity.id,
      dedupeKey: `opportunity:${opportunity.id}:bd-qualification-review:${reviewer.id}`,
    });
  }
}

/** Tell the Partner/owner whether BD has cleared the lead for Proposal. */
export async function notifyLeadQualificationDecision(
  tx: Prisma.TransactionClient,
  opportunity: LeadOpportunity,
  decision: "GO" | "NO_GO",
  notes?: string | null
) {
  const recipients = [...new Set([opportunity.ownerId, opportunity.createdById].filter(Boolean))] as string[];
  const approved = decision === "GO";
  for (const recipient of recipients) {
    await queueNotification(tx, {
      userId: recipient,
      type: approved ? "LEAD_QUALIFICATION_APPROVED" : "LEAD_QUALIFICATION_REJECTED",
      title: approved ? "BD approved the lead for Proposal" : "BD did not approve the lead for Proposal",
      body: approved
        ? `"${opportunity.title}" has passed BD qualification. You can continue to the Proposal stage.${notes ? `\n\nBD feedback: ${notes}` : ""}`
        : `"${opportunity.title}" was not approved for Proposal by BD.${notes ? `\n\nBD feedback: ${notes}` : ""}`,
      entityType: "Opportunity",
      entityId: opportunity.id,
    });
  }
}
