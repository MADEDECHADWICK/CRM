import type { Prisma } from "../../../generated/prisma/client";
import { canManageStaff } from "@crm/core";
import type { AccessUser } from "../../lib/accessScope";
import { UserUpdateError } from "../users/userActions";

export async function setDepartmentHead(tx: Prisma.TransactionClient, actor: AccessUser, departmentId: string, headId: string | null) {
  if (!canManageStaff(actor.role, actor.isAdmin)) throw new UserUpdateError(403, "FORBIDDEN", "Only administrators can appoint department heads.");
  const department = await tx.department.findUnique({ where: { id: departmentId }, select: { id: true } });
  if (!department) throw new UserUpdateError(404, "NOT_FOUND", "Department not found.");
  if (headId) {
    const person = await tx.user.findUnique({ where: { id: headId }, select: { role: true, departmentId: true } });
    if (!person || !["PARTNER", "MANAGER", "PROPOSAL_COORDINATOR", "MARKETING_BD"].includes(person.role)) {
      throw new UserUpdateError(400, "INVALID_HEAD", "Choose a Partner, Manager or BD team member.");
    }
    if (person.role !== "PARTNER" && person.departmentId !== departmentId) throw new UserUpdateError(400, "HEAD_NOT_MEMBER", "A department lead must belong to that department. Partners may head several departments.");
  }
  return tx.department.update({ where: { id: departmentId }, data: { headId }, include: { head: { select: { id: true, name: true, role: true } } } });
}
