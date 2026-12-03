import { Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "../../lib/prisma";
import { queueNotification, recordAudit } from "../../lib/audit";
import { formatNairobiDateTime } from "../../lib/format";
import { requireAuth, AuthedRequest, organizationScope } from "../../middleware/authorize";
import { canManageStaff } from "@crm/core";
import { prospectDirectoryWhere } from "../../lib/organizationViews";
import { publicUserSelect, updateUser, UserUpdateError } from "./userActions";

export const usersRouter = Router();
usersRouter.use(requireAuth);

// Marketing & BD administers the team — it creates staff, assigns them to
// departments, and reassigns them between departments. Partners and Managers
// never create or edit staff, only BD does (the Team screen is BD-only).
// canManageStaff is the shared definition, so a role added later is covered
// here without revisiting every screen that gates on it.
function isBD(user: AuthedRequest["user"]): boolean {
  return user ? canManageStaff(user.role, user.isAdmin) : false;
}


const listQuerySchema = z.object({
  role: z.enum(["MARKETING_BD", "PARTNER", "MANAGER", "PROPOSAL_COORDINATOR", "TECHNICAL_REVIEWER", "COUNTRY_LEAD", "IT_ADMIN"]).optional(),
});

const createSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(["MARKETING_BD", "PARTNER", "MANAGER", "PROPOSAL_COORDINATOR", "TECHNICAL_REVIEWER", "COUNTRY_LEAD", "IT_ADMIN"]),
  isAdmin: z.boolean().optional(),
  // Required, with a length floor. A shared hardcoded default password made
  // every new account login-able with a publicly known secret; the admin
  // setting the first password is the only safe default.
  password: z.string().min(8, "Password must be at least 8 characters"),
  departmentId: z.string().uuid().optional(),
  supervisorPartnerId: z.string().uuid().optional(),
});

const SELECT_FIELDS = {
  ...publicUserSelect,
  _count: { select: { assignedProspects: { where: prospectDirectoryWhere() } } },
} as const;
const toUserPayload = (user: Awaited<ReturnType<typeof prisma.user.findMany<{ select: typeof SELECT_FIELDS }>>>[number]) => {
  const { _count, ...details } = user;
  return { ...details, assignedProspectCount: _count.assignedProspects };
};

usersRouter.get("/me", async (req: AuthedRequest, res) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id }, select: publicUserSelect });
  res.json({ success: true, data: user });
});

async function handleUpdate(req: AuthedRequest, res: import("express").Response, self: boolean) {
  const id = self ? req.user!.id : String(req.params.id);
  if (!z.string().uuid().safeParse(id).success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid member ID." } });
  try {
    const user = await prisma.$transaction(tx => updateUser(tx, req.user!, id, req.body, self), { isolationLevel: "Serializable" });
    return res.json({ success: true, data: user });
  } catch (error) {
    if (error instanceof UserUpdateError) return res.status(error.status).json({ success: false, error: { code: error.code, message: error.message } });
    if (error instanceof z.ZodError) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: error.issues.map(i => i.message).join(" ") } });
    if ((error as { code?: string }).code === "P2002") return res.status(409).json({ success: false, error: { code: "EMAIL_IN_USE", message: "A member with that email already exists." } });
    throw error;
  }
}
usersRouter.patch("/me", (req: AuthedRequest, res) => handleUpdate(req, res, true));

// Staff list — powers owner pickers across the app and the Team screen's
// member list. Never exposes passwordHash (BR: hashes stay server-side).
usersRouter.get("/", async (req: AuthedRequest, res) => {
  const query = listQuerySchema.safeParse(req.query);
  const role = query.success ? query.data.role : undefined;

  const users = await prisma.user.findMany({
    where: role ? { role } : {},
    select: { ...SELECT_FIELDS, _count: { select: { assignedProspects: { where: { AND: [prospectDirectoryWhere(), organizationScope(req.user)] } } } } },
    orderBy: { name: "asc" },
  });

  res.json({ success: true, data: users.map(toUserPayload) });
});

// Add a staff member (Partner or Manager). BD only. The admin sets the initial
// password; the email is the login identity.
usersRouter.post("/", async (req: AuthedRequest, res) => {
  if (!isBD(req.user)) {
    return res.status(403).json({
      success: false,
      error: {
        code: "FORBIDDEN",
        message: "Only Marketing & BD can manage staff.",
      },
    });
  }

  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: { code: "VALIDATION_ERROR", message: parsed.error.message },
    });
  }

  const email = parsed.data.email.toLowerCase().trim();

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({
      success: false,
      error: { code: "EMAIL_IN_USE", message: "A user with that email already exists." },
    });
  }

  let departmentId = parsed.data.departmentId;
  if (parsed.data.role === "PROPOSAL_COORDINATOR" || (parsed.data.role === "MARKETING_BD" && !departmentId)) {
    const businessDevelopment = await prisma.department.upsert({
      where: { name: "Business Development" },
      update: {},
      create: { name: "Business Development", description: "Business development, marketing and proposal support." },
    });
    departmentId = parsed.data.role === "PROPOSAL_COORDINATOR" ? businessDevelopment.id : departmentId ?? businessDevelopment.id;
  }

  if (departmentId) {
    const department = await prisma.department.findUnique({
      where: { id: departmentId },
    });
    if (!department) {
      return res.status(400).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Department not found." },
      });
    }
  }

  if (parsed.data.role === "MANAGER" && !parsed.data.supervisorPartnerId) {
    return res.status(400).json({ success: false, error: { code: "SUPERVISOR_REQUIRED", message: "Choose the Partner this team lead reports to." } });
  }
  if (parsed.data.supervisorPartnerId) {
    const supervisor = await prisma.user.findUnique({ where: { id: parsed.data.supervisorPartnerId }, select: { role: true, isActive: true } });
    if (!supervisor || !supervisor.isActive || supervisor.role !== "PARTNER") {
      return res.status(400).json({ success: false, error: { code: "INVALID_SUPERVISOR", message: "A team lead must report to an active Partner." } });
    }
  }

  const user = await prisma.user.create({
    data: {
      name: parsed.data.name,
      email,
      role: parsed.data.role,
      isAdmin: parsed.data.isAdmin ?? false,
      passwordHash: bcrypt.hashSync(parsed.data.password, 10),
      departmentId,
      supervisorPartnerId: parsed.data.supervisorPartnerId,
    },
    select: SELECT_FIELDS,
  });

  res.status(201).json({ success: true, data: toUserPayload(user) });
});

// Send a five-day password invite to an existing member. The raw token only
// travels in the email link; the database stores a hash.
usersRouter.post("/:id/invite", async (req: AuthedRequest, res) => {
  if (!isBD(req.user)) {
    return res.status(403).json({ success: false, error: { code: "FORBIDDEN", message: "Only Marketing & BD can send invites." } });
  }
  const params = z.object({ id: z.string().uuid() }).safeParse(req.params);
  if (!params.success) {
    return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Invalid member ID." } });
  }
  const appBaseUrl = (process.env.APP_BASE_URL ?? req.get("origin") ?? "").trim().replace(/\/$/, "");
  if (!appBaseUrl) {
    return res.status(500).json({ success: false, error: { code: "APP_URL_MISSING", message: "APP_BASE_URL is not configured on the server." } });
  }

  const member = await prisma.user.findUnique({
    where: { id: params.data.id },
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });
  if (!member) return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Member not found." } });
  if (!member.isActive) return res.status(409).json({ success: false, error: { code: "MEMBER_DISABLED", message: "Enable this member before sending an invite." } });

  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  const inviteUrl = `${appBaseUrl}/?invite=${encodeURIComponent(rawToken)}`;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: member.id },
      data: { inviteTokenHash: tokenHash, inviteExpiresAt: expiresAt, inviteSentAt: new Date() },
    });
    await queueNotification(tx, {
      userId: member.id,
      type: "USER_INVITE",
      title: "Set your Ronalds Africa CRM password",
      body: `Hello ${member.name},\n\nYou have been invited to Ronalds Africa CRM. Set your password using this link:\n\n${inviteUrl}\n\nThis link expires on ${formatNairobiDateTime(expiresAt)}.`,
      entityType: "User",
      entityId: member.id,
    });
    await recordAudit(tx, {
      actorId: req.user!.id,
      action: "UPDATE",
      entityType: "User",
      entityId: member.id,
      summary: `Invite sent to ${member.email}`,
    });
  });

  res.json({ success: true, data: { email: member.email, expiresAt } });
});

// Admin updates never clear a Partner's independent department appointments.
usersRouter.patch("/:id", (req: AuthedRequest, res) => handleUpdate(req, res, false));
