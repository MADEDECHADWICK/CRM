import type { PrismaClient } from "../generated/prisma/client";
import type { ChecklistItemStatus } from "../generated/prisma/enums";

/**
 * The Proposal Quality Review Checklist supplied by Ronalds, split by the
 * person responsible for each section:
 *
 *   TEAM_LEAD — technical proposal review
 *   BD        — proposal consolidation, quality and compliance
 *   PARTNER   — final review and approval
 *
 * This remains configuration data: a new version can be published without a
 * code change. No document file is uploaded or stored.
 */
export const PROPOSAL_CHECKLIST_NAME = "Proposal Quality Review Checklist";

export type ChecklistResponsibility = "TEAM_LEAD" | "BD" | "PARTNER";

export type ProposalChecklistSeedItem = {
  code: string;
  label: string;
  responsibility: ChecklistResponsibility;
  section: string;
  scoring: string;
};

export const CHECKLIST_RESPONSIBILITY_LABELS: Record<ChecklistResponsibility, string> = {
  TEAM_LEAD: "Team Lead — Technical Proposal Review",
  BD: "Business Development — Proposal Review and Submission",
  PARTNER: "Partner — Final Review and Approval",
};

export const PROPOSAL_CHECKLIST_ITEMS: ProposalChecklistSeedItem[] = [
  // ── Team Lead — five consolidated checks ──────────────────────────────────
  { code: "TL-01", responsibility: "TEAM_LEAD", section: "Client understanding and positioning", scoring: "1-5", label: "A1/A2/A4/B1. Proposal opening demonstrates clear understanding of the client's scope, challenge and expected deliverables, with a compelling, professional positioning of why Ronalds LLP is best suited." },
  { code: "TL-02", responsibility: "TEAM_LEAD", section: "Technical approach", scoring: "1-5", label: "B2/B3/B5/B7. Technical methodology is sound and tailored to the requirements, supported by relevant experience and applicable regulations, with no material omissions from the client's TOR/RFP." },
  { code: "TL-03", responsibility: "TEAM_LEAD", section: "Delivery plan and team", scoring: "1-5", label: "B4/B6/E7. Delivery team, roles, work plan, timelines and milestones are clearly defined, realistic and achievable." },
  { code: "TL-04", responsibility: "TEAM_LEAD", section: "Technical exclusions", scoring: "1-5", label: "C4. Technical exclusions, assumptions, dependencies and out-of-scope activities are identified." },
  { code: "TL-05", responsibility: "TEAM_LEAD", section: "Technical sign-off", scoring: "Yes=5 / No=0", label: "F1. Technical approach reviewed and confirmed accurate, complete and feasible." },

  // ── Business Development — unchanged apart from moved items ────────────────
  { code: "BD-A3", responsibility: "BD", section: "Executive summary and positioning", scoring: "1-5", label: "A3. Executive summary does not exceed one page" },
  { code: "BD-C3", responsibility: "BD", section: "Fees and commercial terms", scoring: "1-5", label: "C3. Payment terms clearly stated" },
  { code: "BD-D1", responsibility: "BD", section: "Firm credentials and experience", scoring: "1-5", label: "D1. Ronalds LLP company profile current and accurate" },
  { code: "BD-D2", responsibility: "BD", section: "Firm credentials and experience", scoring: "1-5", label: "D2. At least three relevant client references or case studies included, where applicable" },
  { code: "BD-D3", responsibility: "BD", section: "Firm credentials and experience", scoring: "1-5", label: "D3. Allinial Global membership appropriately explained" },
  { code: "BD-D4", responsibility: "BD", section: "Firm credentials and experience", scoring: "1-5", label: "D4. Clear differentiator explaining why Ronalds LLP is the best choice" },
  { code: "BD-E1", responsibility: "BD", section: "Presentation, compliance and submission", scoring: "1-5", label: "E1. Proposal formatted with correct Ronalds LLP branding" },
  { code: "BD-E2", responsibility: "BD", section: "Presentation, compliance and submission", scoring: "1-5", label: "E2. Document proofread with no grammatical errors or inconsistencies" },
  { code: "BD-E3", responsibility: "BD", section: "Presentation, compliance and submission", scoring: "1-5", label: "E3. Proposal complies with all client requirements including page limits and formatting" },
  { code: "BD-E4", responsibility: "BD", section: "Presentation, compliance and submission", scoring: "1-5", label: "E4. All required attachments included, such as CR12, PIN certificate and CVs" },
  { code: "BD-E5", responsibility: "BD", section: "Presentation, compliance and submission", scoring: "1-5", label: "E5. Correct client name, contact details and proposal references throughout" },
  { code: "BD-E6", responsibility: "BD", section: "Presentation, compliance and submission", scoring: "1-5", label: "E6. Submission method and deadline confirmed" },
  { code: "BD-E7", responsibility: "BD", section: "Presentation, compliance and submission", scoring: "1-5", label: "E7. Team structure and roles presented consistently with the approved technical proposal" },
  { code: "BD-E8", responsibility: "BD", section: "Presentation, compliance and submission", scoring: "Yes=5 / No=0", label: "E8. All mandatory administrative and eligibility requirements verified against the client's TOR/RFP" },

  // ── Partner — four consolidated checks ────────────────────────────────────
  { code: "P-C1", responsibility: "PARTNER", section: "Commercial and final review", scoring: "Yes=5 / No=0", label: "C1/C2/C4/F2. Fee build-up, competitiveness, commercial terms and technical exclusions are complete, accurate and commercially approved." },
  { code: "P-F1", responsibility: "PARTNER", section: "Partner final review", scoring: "Yes=5 / No=0", label: "F1. Technical approach reviewed and accepted based on the Team Lead's confirmation" },
  { code: "P-F3", responsibility: "PARTNER", section: "Partner final review", scoring: "Yes=5 / No=0", label: "F3. Final proposal confirmed consistent with the reviewed and approved version" },
  { code: "P-F4", responsibility: "PARTNER", section: "Partner final review", scoring: "Yes=5 / No=0", label: "F4. Partner formally approves the proposal for submission" },
];

/**
 * Ensures the role-split checklist version exists. Existing proposals keep the
 * checklist version they were created with; new revisions use the new version.
 */
export async function ensureProposalChecklist(
  prisma: PrismaClient,
  createdById: string
) {
  const template = await prisma.checklistTemplate.upsert({
    where: { name: PROPOSAL_CHECKLIST_NAME },
    update: {
      description:
        "Role-split proposal quality review: Team Lead technical review, BD quality and compliance, Partner final approval.",
      isActive: true,
    },
    create: {
      name: PROPOSAL_CHECKLIST_NAME,
      description:
        "Role-split proposal quality review: Team Lead technical review, BD quality and compliance, Partner final approval.",
      createdById,
    },
  });

  const existing = await prisma.checklistTemplateVersion.findFirst({
    where: {
      templateId: template.id,
      configuration: { path: ["schema"], equals: "role-split-v3" },
    },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });
  if (existing) return existing;

  const latest = await prisma.checklistTemplateVersion.findFirst({
    where: { templateId: template.id },
    orderBy: { version: "desc" },
  });
  const versionNumber = (latest?.version ?? 0) + 1;

  const version = await prisma.$transaction(async (tx) => {
    await tx.checklistTemplateVersion.updateMany({
      where: { templateId: template.id, status: "ACTIVE" },
      data: { status: "RETIRED" },
    });
    return tx.checklistTemplateVersion.create({
      data: {
        templateId: template.id,
        version: versionNumber,
        status: "ACTIVE",
        publishedAt: new Date(),
        publishedById: createdById,
        createdById,
        configuration: {
          schema: "role-split-v3",
          source: "Proposal Quality Review Checklist (1).xlsx",
          responsibilities: ["TEAM_LEAD", "BD", "PARTNER"],
          note: "Team Lead completes five consolidated technical checks. BD completes its remaining quality/compliance checks. Partner completes four consolidated final checks.",
        },
        items: {
          create: PROPOSAL_CHECKLIST_ITEMS.map((item, index) => ({
            code: item.code,
            label: item.label,
            description: `${item.section} · Scoring: ${item.scoring}`,
            required: true,
            requiresReview: false,
            responsibleRole: item.responsibility,
            sortOrder: index + 1,
            metadata: {
              section: item.section,
              scoring: item.scoring,
              responsibility: item.responsibility,
            },
          })),
        },
      },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });
  });
  return version;
}

const SOURCE_CODES_BY_NEW_CODE: Record<string, string[]> = {
  "TL-01": ["TL-B1", "BD-A1", "BD-A2", "BD-A4"],
  "TL-02": ["TL-B2", "TL-B3", "TL-B5", "TL-B7"],
  "TL-03": ["TL-B4", "TL-B6", "TL-E7"],
  "TL-04": ["TL-C4"],
  "TL-05": ["TL-F1"],
  "P-C1": ["BD-C1", "BD-C2", "BD-C4", "P-F2"],
};

const COMPLETE_STATUSES = new Set<ChecklistItemStatus>(["COMPLETE", "REVIEWED", "NOT_APPLICABLE"]);

/** Applies the latest checklist shape to open proposals while preserving completed checks. */
export async function syncOpenRevisionsToChecklist(prisma: PrismaClient, versionId: string) {
  const version = await prisma.checklistTemplateVersion.findUnique({
    where: { id: versionId },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });
  if (!version) return 0;

  const revisions = await prisma.proposalRevision.findMany({
    where: {
      status: { not: "SUBMITTED" },
      NOT: { checklistTemplateVersionId: versionId },
    },
    include: { checklistItems: true },
  });

  let updated = 0;
  await prisma.$transaction(async (tx) => {
    for (const revision of revisions) {
      const previous = new Map(revision.checklistItems.map((item) => [item.code, item]));
      const items = version.items.map((templateItem) => {
        const sourceCodes = SOURCE_CODES_BY_NEW_CODE[templateItem.code] ?? [templateItem.code];
        const sources = sourceCodes.map((code) => previous.get(code)).filter(Boolean);
        const allSourcesComplete = sources.length > 0 && sources.every((item) => COMPLETE_STATUSES.has(item!.status));
        const sameCode = previous.get(templateItem.code);
        const status: ChecklistItemStatus = sameCode && sameCode.status !== "PENDING"
          ? sameCode.status
          : allSourcesComplete
            ? "COMPLETE"
            : "PENDING";
        return {
          revisionId: revision.id,
          templateItemId: templateItem.id,
          code: templateItem.code,
          label: templateItem.label,
          description: templateItem.description,
          required: templateItem.required,
          requiresReview: templateItem.requiresReview,
          sortOrder: templateItem.sortOrder,
          responsibleRole: templateItem.responsibleRole,
          status,
          ...(COMPLETE_STATUSES.has(status) ? { completedAt: new Date() } : {}),
        };
      });

      await tx.proposalChecklistItem.deleteMany({ where: { revisionId: revision.id } });
      await tx.proposalChecklistItem.createMany({ data: items });
      await tx.proposalRevision.update({
        where: { id: revision.id },
        data: { checklistTemplateVersionId: versionId },
      });
      updated += 1;
    }
  });
  return updated;
}
