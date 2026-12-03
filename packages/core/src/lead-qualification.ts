export type LeadQualificationItem = {
  key: string;
  label: string;
};

export type LeadQualificationGroup = {
  key: string;
  title: string;
  description: string;
  items: LeadQualificationItem[];
};

/**
 * The BD review gates a Partner's lead before it can become a proposal.
 * Every item is a yes/no check; GO requires all of them.
 */
export const LEAD_QUALIFICATION_GROUPS: LeadQualificationGroup[] = [
  {
    key: "eligibility",
    title: "1. Is our firm eligible and compliant for this tender?",
    description: "Fit and eligibility, statutory documents and firm certifications.",
    items: [
      { key: "scope", label: "Scope matches our core services; the tender and procuring entity are genuine" },
      { key: "deadline", label: "The submission deadline is achievable and the full tender documents and addenda are in hand" },
      { key: "certifications", label: "Required registrations, licences and certifications are held (sector regulator/professional body, ISO, OEM authorisation)" },
    ],
  },
  {
    key: "team",
    title: "2. Do we have the qualified team and track record the RFP asks for?",
    description: "Team qualifications and firm experience.",
    items: [
      { key: "named_team", label: "Every key position in the RFP has a named person" },
      { key: "team_certifications", label: "Each key person meets the academic and professional certification requirements, with current certificates" },
      { key: "team_experience", label: "Each key person has the minimum years of experience and similar assignments" },
      { key: "past_proof", label: "Proof of past projects is available: reference letters, completion certificates, contracts or LPOs" },
    ],
  },
  {
    key: "gaps",
    title: "3. Can any gaps be closed before the submission deadline?",
    description: "If any gap cannot be closed, the decision must be NO-GO.",
    items: [
      { key: "gaps_closable", label: "All identified gaps can be closed before the submission deadline" },
    ],
  },
];

export const LEAD_QUALIFICATION_ITEMS = LEAD_QUALIFICATION_GROUPS.flatMap((group) => group.items);

export type LeadQualificationAnswers = Record<string, boolean>;

export function leadQualificationIsComplete(answers: LeadQualificationAnswers): boolean {
  return LEAD_QUALIFICATION_ITEMS.every((item) => answers[item.key] === true);
}
