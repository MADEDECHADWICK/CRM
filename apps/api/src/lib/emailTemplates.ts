type EmailInput = {
  type: string;
  title: string;
  body: string;
  userName?: string;
  entityType?: string | null;
  entityId?: string | null;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function paragraphs(body: string): string {
  return body
    .split(/\n{2,}/)
    .map((part) => {
      const linked = escapeHtml(part).replace(
        /(https?:\/\/[^\s<]+)/g,
        '<a href="$1" style="color:#1d4ed8;text-decoration:underline">$1</a>'
      );
      return `<p style="margin:0 0 14px;color:#3f4650;font-size:15px;line-height:1.65">${linked.replaceAll("\n", "<br />")}</p>`;
    })
    .join("");
}

const TYPE_META: Record<string, { label: string; colour: string }> = {
  PROSPECT_ASSIGNED: { label: "Prospect assignment", colour: "#1d4ed8" },
  PROSPECT_REASSIGNED: { label: "Prospect reassignment", colour: "#1d4ed8" },
  USER_INVITE: { label: "CRM invitation", colour: "#1d4ed8" },
  LEAD_QUALIFICATION_REVIEW: { label: "Lead qualification review", colour: "#b45309" },
  LEAD_QUALIFICATION_APPROVED: { label: "Lead qualification approved", colour: "#059669" },
  LEAD_QUALIFICATION_REJECTED: { label: "Lead qualification not approved", colour: "#b91c1c" },
  FOLLOWUP_CREATED: { label: "Follow-up scheduled", colour: "#0f766e" },
  FOLLOWUP_REMINDER_24H: { label: "Follow-up reminder", colour: "#b45309" },
  FOLLOWUP_OVERDUE: { label: "Follow-up overdue", colour: "#b91c1c" },
  PROPOSAL_TECHNICAL_ASSIGNED: { label: "Proposal assignment", colour: "#1d4ed8" },
  PROPOSAL_BD_ASSIGNED: { label: "Proposal assignment", colour: "#1d4ed8" },
  PROPOSAL_PARTNER_ASSIGNED: { label: "Partner sign-off assignment", colour: "#1d4ed8" },
  PROPOSAL_CHECKLIST_RETURNED: { label: "Proposal returned for correction", colour: "#b91c1c" },
  PROPOSAL_TECHNICAL_DUE_24H: { label: "Proposal timeline - 24 hours", colour: "#b45309" },
  PROPOSAL_TECHNICAL_DUE_12H: { label: "Proposal timeline - 12 hours", colour: "#b91c1c" },
  PROPOSAL_BD_DUE_24H: { label: "Proposal timeline - 24 hours", colour: "#b45309" },
  PROPOSAL_BD_DUE_12H: { label: "Proposal timeline - 12 hours", colour: "#b91c1c" },
  PROPOSAL_PARTNER_DUE_24H: { label: "Proposal timeline - 24 hours", colour: "#b45309" },
  PROPOSAL_PARTNER_DUE_12H: { label: "Proposal timeline - 12 hours", colour: "#b91c1c" },
  PROPOSAL_OPPORTUNITY_DUE_24H: { label: "Partner action required", colour: "#b45309" },
  PROPOSAL_OPPORTUNITY_DUE_12H: { label: "Partner action required", colour: "#b91c1c" },
  OPPORTUNITY_DEFERRED_5D: { label: "Deferred opportunity reminder", colour: "#0f766e" },
};

export function renderNotificationEmail(input: EmailInput) {
  const meta = TYPE_META[input.type] ?? { label: "Ronalds CRM notification", colour: "#1d4ed8" };
  const appUrl = (process.env.APP_BASE_URL ?? "").trim().replace(/\/$/, "");
  const button = appUrl
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0 4px"><tr><td style="border-radius:8px;background:${meta.colour}"><a href="${escapeHtml(appUrl)}" style="display:inline-block;padding:12px 20px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700">Open Ronalds CRM</a></td></tr></table>`
    : "";

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(input.body)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f4f6;padding:32px 12px">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e5e7eb">
            <tr>
              <td style="padding:26px 30px;background:#101828">
                <div style="font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#93c5fd">Ronalds Africa CRM</div>
                <div style="margin-top:8px;font-size:24px;font-weight:800;color:#ffffff">${escapeHtml(input.title)}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:26px 30px 8px">
                <div style="display:inline-block;padding:5px 10px;border-radius:999px;background:${meta.colour}18;color:${meta.colour};font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase">${escapeHtml(meta.label)}</div>
                ${input.userName ? `<p style="margin:18px 0 0;color:#101828;font-size:15px;font-weight:700">Hello ${escapeHtml(input.userName)},</p>` : ""}
                <div style="margin-top:16px">${paragraphs(input.body)}</div>
                ${button}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 30px 26px;border-top:1px solid #e5e7eb">
                <p style="margin:0;color:#6b7280;font-size:12px;line-height:1.6">This is an automated message from Ronalds Africa CRM. Please do not reply directly to this email.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    input.userName ? `Hello ${input.userName},` : "",
    input.title,
    "",
    input.body,
    "",
    "Ronalds Africa CRM",
    "This is an automated message. Please do not reply directly to this email.",
  ].filter(Boolean).join("\n");

  return {
    subject: `${input.title} | Ronalds Africa CRM`,
    html,
    text,
  };
}
