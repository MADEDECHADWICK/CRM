import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { requireAuth, AuthedRequest } from "../../middleware/authorize";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

const idParam = z.object({ id: z.string().uuid() });

notificationsRouter.get("/", async (req: AuthedRequest, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit ?? 50), 1), 100);
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        entityType: true,
        entityId: true,
        status: true,
        readAt: true,
        emailSentAt: true,
        createdAt: true,
      },
    }),
    prisma.notification.count({ where: { userId: req.user!.id, readAt: null } }),
  ]);
  res.json({ success: true, data: { items, unreadCount } });
});

notificationsRouter.patch("/read-all", async (req: AuthedRequest, res) => {
  const result = await prisma.notification.updateMany({
    where: { userId: req.user!.id, readAt: null },
    data: { readAt: new Date() },
  });
  res.json({ success: true, data: { updated: result.count } });
});

notificationsRouter.patch("/:id/read", async (req: AuthedRequest, res) => {
  const params = idParam.safeParse(req.params);
  if (!params.success) {
    return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: params.error.message } });
  }
  const notification = await prisma.notification.findFirst({
    where: { id: params.data.id, userId: req.user!.id },
    select: { id: true },
  });
  if (!notification) {
    return res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Notification not found." } });
  }
  const updated = await prisma.notification.update({
    where: { id: notification.id },
    data: { readAt: new Date() },
    select: { id: true, readAt: true },
  });
  res.json({ success: true, data: updated });
});
