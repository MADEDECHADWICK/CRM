import { prisma } from "../../lib/prisma";
import { queueNotification } from "../../lib/audit";
import { formatNairobiDate, formatNairobiDateTime } from "../../lib/format";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

type PendingNotification = {
  userId: string;
  type: string;
  title: string;
  body: string;
  entityType?: string;
  entityId?: string;
  dedupeKey: string;
};

function milestone(dueAt: Date, now: Date): "24h" | "12h" | null {
  const remaining = dueAt.getTime() - now.getTime();
  if (remaining <= 0) return null;
  if (remaining <= 12 * HOUR) return "12h";
  if (remaining <= DAY) return "24h";
  return null;
}

export async function runReminderSweep(now = new Date()) {
  const horizon = new Date(now.getTime() + DAY);
  const deferredHorizon = new Date(now.getTime() + 5 * DAY);
  const pending: PendingNotification[] = [];

  const [followups, proposals, opportunityDeadlines, deferred] = await Promise.all([
    prisma.followup.findMany({
      where: { status: "PENDING", dueAt: { lte: horizon } },
      include: { opportunity: { include: { organization: { select: { name: true } } } }, organization: { select: { name: true } } },
      orderBy: { dueAt: "asc" },
      take: 200,
    }),
    prisma.proposal.findMany({
      where: {
        isArchived: false,
        OR: [
          { technicalDueAt: { gte: now, lte: horizon } },
          { bdDueAt: { gte: now, lte: horizon } },
          { partnerDueAt: { gte: now, lte: horizon } },
        ],
      },
      include: {
        opportunity: { select: { id: true, title: true, signingPartnerId: true } },
        revisions: {
          orderBy: { revisionNumber: "desc" },
          take: 1,
          select: { workflowStage: true, technicalCompletedAt: true, bdReviewedAt: true, partnerSignedAt: true, status: true },
        },
      },
      take: 100,
    }),
    prisma.opportunity.findMany({
      where: {
        stage: "PROPOSAL",
        outcome: "OPEN",
        proposalSubmittedAt: null,
        proposalDueAt: { gte: now, lte: horizon },
        OR: [{ signingPartnerId: { not: null } }, { ownerId: { not: null } }],
      },
      select: { id: true, title: true, proposalDueAt: true, signingPartnerId: true, ownerId: true },
      orderBy: { proposalDueAt: "asc" },
      take: 100,
    }),
    prisma.opportunity.findMany({
      where: {
        stage: "DEFERRED",
        outcome: "OPEN",
        revisitAt: { gte: now, lte: deferredHorizon },
        ownerId: { not: null },
      },
      select: { id: true, title: true, revisitAt: true, ownerId: true },
      orderBy: { revisitAt: "asc" },
      take: 100,
    }),
  ]);

  for (const followup of followups) {
    const userId = followup.assignedToId ?? followup.createdById;
    if (!userId) continue;
    const overdue = followup.dueAt.getTime() <= now.getTime();
    const context = followup.opportunity?.organization?.name ?? followup.organization?.name;
    pending.push({
      userId,
      type: overdue ? "FOLLOWUP_OVERDUE" : "FOLLOWUP_REMINDER_24H",
      title: overdue ? "Follow-up is overdue" : "Follow-up due within 24 hours",
      body: `Follow-up: ${followup.note}\nDue: ${formatNairobiDateTime(followup.dueAt)}${context ? `\nClient: ${context}` : ""}\n\nOpen the Follow-ups section to complete or reschedule it.`,
      entityType: "Followup",
      entityId: followup.id,
      dedupeKey: `followup:${followup.id}:${overdue ? "overdue" : "24h"}:${followup.dueAt.toISOString()}`,
    });
  }

  for (const proposal of proposals) {
    const latest = proposal.revisions[0] ?? null;
    const title = proposal.opportunity.title;

    const stage = latest?.workflowStage;
    if (proposal.technicalDueAt && proposal.technicalOwnerId) {
      const band = milestone(proposal.technicalDueAt, now);
      const stillTechnical = !stage || ["TECHNICAL_PREPARATION", "RETURNED_TO_TECHNICAL"].includes(stage);
      if (band && stillTechnical) {
        pending.push({
          userId: proposal.technicalOwnerId,
          type: `PROPOSAL_TECHNICAL_DUE_${band === "24h" ? "24H" : "12H"}`,
          title: `Team Lead proposal deadline in ${band === "24h" ? "24 hours" : "12 hours"}`,
          body: `Your technical checklist for "${title}" is due ${formatNairobiDateTime(proposal.technicalDueAt)}.\n\nComplete the Team Lead checklist and confirm technical work so it can move to BD review.`,
          entityType: "Proposal",
          entityId: proposal.id,
          dedupeKey: `proposal:${proposal.id}:technical:${band}:${proposal.technicalDueAt.toISOString()}`,
        });
      }
    }

    if (proposal.bdDueAt && proposal.bdOwnerId) {
      const band = milestone(proposal.bdDueAt, now);
      const stillBeforePartner = !stage || ["TECHNICAL_PREPARATION", "RETURNED_TO_TECHNICAL", "BD_QUALITY_REVIEW"].includes(stage);
      if (band && stillBeforePartner) {
        pending.push({
          userId: proposal.bdOwnerId,
          type: `PROPOSAL_BD_DUE_${band === "24h" ? "24H" : "12H"}`,
          title: `BD proposal deadline in ${band === "24h" ? "24 hours" : "12 hours"}`,
          body: `Your BD quality review for "${title}" is due ${formatNairobiDateTime(proposal.bdDueAt)}.\n\nComplete the BD checklist and send the proposal to the signing Partner.`,
          entityType: "Proposal",
          entityId: proposal.id,
          dedupeKey: `proposal:${proposal.id}:bd:${band}:${proposal.bdDueAt.toISOString()}`,
        });
      }
    }

    if (proposal.partnerDueAt && proposal.opportunity.signingPartnerId) {
      const band = milestone(proposal.partnerDueAt, now);
      const stillBeforeApproval = !stage || !["APPROVED_FOR_SUBMISSION", "SUBMITTED"].includes(stage);
      if (band && stillBeforeApproval) {
        pending.push({
          userId: proposal.opportunity.signingPartnerId,
          type: `PROPOSAL_PARTNER_DUE_${band === "24h" ? "24H" : "12H"}`,
          title: `Partner sign-off deadline in ${band === "24h" ? "24 hours" : "12 hours"}`,
          body: `Your Partner sign-off for "${title}" is due ${formatNairobiDateTime(proposal.partnerDueAt)}.\n\nReview the Partner checklist and approve or return the proposal.`,
          entityType: "Proposal",
          entityId: proposal.id,
          dedupeKey: `proposal:${proposal.id}:partner:${band}:${proposal.partnerDueAt.toISOString()}`,
        });
      }
    }
  }

  for (const opportunity of opportunityDeadlines) {
    if (!opportunity.proposalDueAt) continue;
    const band = milestone(opportunity.proposalDueAt, now);
    const userId = opportunity.signingPartnerId ?? opportunity.ownerId;
    if (!band || !userId) continue;
    pending.push({
      userId,
      type: `PROPOSAL_OPPORTUNITY_DUE_${band === "24h" ? "24H" : "12H"}`,
      title: `Partner action required - proposal due in ${band === "24h" ? "24 hours" : "12 hours"}`,
      body: `The proposal for "${opportunity.title}" is due ${formatNairobiDateTime(opportunity.proposalDueAt)} and has not been submitted.\n\nCheck the proposal workflow and take action so the deadline is not missed.`,
      entityType: "Opportunity",
      entityId: opportunity.id,
      dedupeKey: `opportunity:${opportunity.id}:proposal-due:${band}:${opportunity.proposalDueAt.toISOString()}`,
    });
  }

  for (const opportunity of deferred) {
    if (!opportunity.revisitAt || !opportunity.ownerId) continue;
    const dateKey = opportunity.revisitAt.toISOString().slice(0, 10);
    pending.push({
      userId: opportunity.ownerId,
      type: "OPPORTUNITY_DEFERRED_5D",
      title: "Deferred opportunity returns in 5 days",
      body: `"${opportunity.title}" is deferred until ${formatNairobiDate(opportunity.revisitAt)}.\n\nPlan the next action before it becomes due.`,
      entityType: "Opportunity",
      entityId: opportunity.id,
      dedupeKey: `opportunity:${opportunity.id}:deferred:${dateKey}:5d`,
    });
  }

  if (!pending.length) return { queued: 0 };
  await prisma.$transaction(async (tx) => {
    for (const notification of pending) {
      await queueNotification(tx, notification);
    }
  });
  return { queued: pending.length };
}
