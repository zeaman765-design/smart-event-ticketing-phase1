import { prisma } from "../config/prisma.js";
import { sendTestEmail } from "../services/email.service.js";

export async function listUsers(_req, res) {
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        organizerStatus: true,
        isActive: true,
        createdAt: true,
      },
    });
    return res.json({ users });
  } catch (error) {
    console.error("Admin listUsers error:", error);
    return res.status(500).json({ message: "Failed to load users." });
  }
}

export async function updateOrganizerStatus(req, res) {
  try {
    const { id } = req.params;
    const { organizerStatus } = req.body;

    if (!["APPROVED", "SUSPENDED", "PENDING"].includes(organizerStatus)) {
      return res.status(400).json({ message: "Invalid organizer status." });
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) {
      return res.status(404).json({ message: "User not found." });
    }
    if (target.role !== "ORGANIZER") {
      return res.status(400).json({ message: "Target user is not an organizer." });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { organizerStatus },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        organizerStatus: true,
        isActive: true,
      },
    });

    return res.json({ user: updated });
  } catch (error) {
    console.error("Admin updateOrganizerStatus error:", error);
    return res.status(500).json({ message: "Failed to update organizer status." });
  }
}

export async function toggleUserActive(req, res) {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (id === req.user.id) {
      return res.status(400).json({ message: "You cannot deactivate your own admin account." });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { isActive: Boolean(isActive) },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        organizerStatus: true,
        isActive: true,
      },
    });

    return res.json({ user: updated });
  } catch (error) {
    console.error("Admin toggleUserActive error:", error);
    return res.status(500).json({ message: "Failed to update user status." });
  }
}

export async function listAllEvents(_req, res) {
  try {
    const events = await prisma.event.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        organizer: { select: { id: true, fullName: true, email: true, organizerStatus: true } },
        ticketTypes: { select: { id: true, name: true, price: true, quantity: true, sold: true } },
        _count: { select: { tickets: true } },
      },
    });
    return res.json({ events });
  } catch (error) {
    console.error("Admin listAllEvents error:", error);
    return res.status(500).json({ message: "Failed to load events." });
  }
}

export async function testSmtpEmail(req, res) {
  try {
    const to = req.body?.to ? String(req.body.to).trim() : undefined;
    const result = await sendTestEmail({ to });
    if (!result.sent) {
      return res.status(400).json(result);
    }
    return res.json(result);
  } catch (error) {
    console.error("Admin testSmtpEmail error:", error.message);
    return res.status(500).json({
      sent: false,
      mode: "error",
      message: error.message || "Failed to send test email.",
    });
  }
}
