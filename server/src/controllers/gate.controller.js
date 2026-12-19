import { prisma, withReadReconnect } from "../config/prisma.js";
import { verifyQrToken } from "../services/qr.service.js";

export async function listAssignedEvents(req, res) {
  try {
    const assignments = await prisma.eventStaff.findMany({
      where: { userId: req.user.id },
      include: {
        event: {
          include: {
            _count: { select: { tickets: true } },
          },
        },
      },
      orderBy: { event: { startsAt: "asc" } },
    });

    const eventIds = assignments.map((a) => a.eventId);
    const checkInCounts = await prisma.ticket.groupBy({
      by: ["eventId"],
      where: { eventId: { in: eventIds }, status: "CHECKED_IN" },
      _count: { _all: true },
    });
    const checkInMap = new Map(checkInCounts.map((c) => [c.eventId, c._count._all]));

    const events = assignments.map((a) => ({
      assignmentId: a.id,
      gateName: a.gateName || "Main Gate",
      event: {
        ...a.event,
        totalTickets: a.event._count.tickets,
        checkedInCount: checkInMap.get(a.eventId) || 0,
      },
    }));

    return res.json({ events });
  } catch (error) {
    console.error("listAssignedEvents error:", error);
    return res.status(500).json({ message: "Failed to load assigned events." });
  }
}

export async function searchEventTickets(req, res) {
  try {
    const { eventId } = req.params;
    const q = String(req.query.q || "").trim();

    const assignment = await withReadReconnect(() =>
      prisma.eventStaff.findUnique({
        where: { eventId_userId: { eventId, userId: req.user.id } },
      })
    );

    if (!assignment) {
      return res.status(403).json({
        message: "You are not assigned to search tickets for this event.",
      });
    }

    if (!q) {
      return res.json({ tickets: [] });
    }

    const matches = await prisma.ticket.findMany({
      where: {
        eventId,
        OR: [
          { ticketCode: { contains: q, mode: "insensitive" } },
          { attendee: { fullName: { contains: q, mode: "insensitive" } } },
        ],
      },
      take: 20,
      orderBy: { issuedAt: "desc" },
      select: {
        ticketCode: true,
        status: true,
        attendee: { select: { fullName: true } },
        ticketType: { select: { name: true } },
        checkIn: { select: { checkedInAt: true, gateName: true } },
      },
    });

    const tickets = matches.map((t) => ({
      ticketCode: t.ticketCode,
      attendeeName: t.attendee.fullName,
      ticketType: t.ticketType.name,
      status: t.status,
      firstCheckInAt: t.checkIn?.checkedInAt || null,
      gateName: t.checkIn?.gateName || null,
    }));

    return res.json({ tickets });
  } catch (error) {
    console.error("searchEventTickets error:", error);
    return res.status(500).json({ message: "Failed to search tickets." });
  }
}

export async function scanOrLookupTicket(req, res) {
  try {
    const { eventId } = req.params;
    const { qrToken, ticketCode } = req.body;

    const assignment = await withReadReconnect(() =>
      prisma.eventStaff.findUnique({
        where: { eventId_userId: { eventId, userId: req.user.id } },
      })
    );

    if (!assignment) {
      return res.status(403).json({
        result: "INVALID",
        message: "You are not assigned to scan tickets for this event.",
      });
    }

    if (!qrToken && !ticketCode) {
      return res.status(400).json({
        result: "INVALID",
        message: "Provide a QR code or ticket code.",
      });
    }

    let ticket = null;

    if (qrToken) {
      const verification = verifyQrToken(qrToken);
      if (!verification.valid) {
        return res.json({
          result: "INVALID",
          message: "Invalid or forged QR code.",
        });
      }
      ticket = await prisma.ticket.findUnique({
        where: { qrToken: qrToken.trim() },
        include: {
          ticketType: { select: { name: true } },
          attendee: { select: { fullName: true } },
          checkIn: true,
        },
      });
    } else {
      ticket = await prisma.ticket.findUnique({
        where: { ticketCode: ticketCode.trim().toUpperCase() },
        include: {
          ticketType: { select: { name: true } },
          attendee: { select: { fullName: true } },
          checkIn: true,
        },
      });
    }

    if (!ticket || ticket.eventId !== eventId) {
      return res.json({
        result: "INVALID",
        message: "Ticket not found for this event.",
      });
    }

    if (ticket.status === "CANCELLED" || ticket.status === "REFUNDED" || ticket.status === "TRANSFERRED") {
      return res.json({
        result: "INVALID",
        message: `Ticket is ${ticket.status.toLowerCase()} and cannot be used.`,
      });
    }

    if (ticket.status === "CHECKED_IN" || ticket.checkIn) {
      return res.json({
        result: "ALREADY_USED",
        message: "This ticket has already been checked in.",
        firstScanAt: ticket.checkIn?.checkedInAt,
        gateName: ticket.checkIn?.gateName,
        ticket: {
          ticketCode: ticket.ticketCode,
          ticketType: ticket.ticketType.name,
          attendeeName: ticket.attendee.fullName,
        },
      });
    }

    const checkInResult = await prisma.$transaction(async (tx) => {
      const updated = await tx.ticket.updateMany({
        where: { id: ticket.id, status: "VALID" },
        data: { status: "CHECKED_IN" },
      });

      if (updated.count === 0) {
        const existingCheckIn = await tx.checkIn.findUnique({
          where: { ticketId: ticket.id },
        });
        return { alreadyUsed: true, existingCheckIn };
      }

      const checkIn = await tx.checkIn.create({
        data: {
          ticketId: ticket.id,
          checkedInBy: req.user.id,
          gateName: assignment.gateName || "Main Gate",
        },
      });

      return { alreadyUsed: false, checkIn };
    });

    if (checkInResult.alreadyUsed) {
      return res.json({
        result: "ALREADY_USED",
        message: "This ticket has already been checked in.",
        firstScanAt: checkInResult.existingCheckIn?.checkedInAt,
        gateName: checkInResult.existingCheckIn?.gateName,
        ticket: {
          ticketCode: ticket.ticketCode,
          ticketType: ticket.ticketType.name,
          attendeeName: ticket.attendee.fullName,
        },
      });
    }

    return res.json({
      result: "VALID",
      message: "Valid ticket. Check-in recorded.",
      checkedInAt: checkInResult.checkIn.checkedInAt,
      gateName: checkInResult.checkIn.gateName,
      ticket: {
        ticketCode: ticket.ticketCode,
        ticketType: ticket.ticketType.name,
        attendeeName: ticket.attendee.fullName,
      },
    });
  } catch (error) {
    console.error("scanOrLookupTicket error:", error);
    return res.status(500).json({ message: "Failed to verify ticket." });
  }
}

export async function getOfflineCache(req, res) {
  try {
    const { eventId } = req.params;
    const assignment = await withReadReconnect(() =>
      prisma.eventStaff.findUnique({
        where: { eventId_userId: { eventId, userId: req.user.id } },
      })
    );
    if (!assignment) {
      return res.status(403).json({ message: "You are not assigned to this event." });
    }

    const tickets = await prisma.ticket.findMany({
      where: { eventId },
      select: {
        ticketCode: true,
        qrToken: true,
        status: true,
        attendee: { select: { fullName: true } },
        ticketType: { select: { name: true } },
        checkIn: { select: { checkedInAt: true, gateName: true } },
      },
    });

    return res.json({
      eventId,
      gateName: assignment.gateName || "Main Gate",
      cachedAt: new Date().toISOString(),
      tickets: tickets.map((t) => ({
        ticketCode: t.ticketCode,
        qrToken: t.qrToken,
        status: t.status,
        attendeeName: t.attendee.fullName,
        ticketType: t.ticketType.name,
        firstCheckInAt: t.checkIn?.checkedInAt || null,
        gateName: t.checkIn?.gateName || null,
      })),
    });
  } catch (error) {
    console.error("getOfflineCache error:", error);
    return res.status(500).json({ message: "Failed to download offline ticket cache." });
  }
}

export async function syncOfflineScans(req, res) {
  try {
    const { eventId } = req.params;
    const { scans } = req.body;

    const assignment = await withReadReconnect(() =>
      prisma.eventStaff.findUnique({
        where: { eventId_userId: { eventId, userId: req.user.id } },
      })
    );
    if (!assignment) {
      return res.status(403).json({ message: "You are not assigned to this event." });
    }

    if (!Array.isArray(scans) || scans.length === 0) {
      return res.json({ syncedCount: 0, conflicts: [], results: [] });
    }

    let syncedCount = 0;
    const conflicts = [];
    const results = [];

    for (const item of scans) {
      const code = String(item?.ticketCode || "").trim().toUpperCase();
      if (!code) continue;

      const scannedAt = item.scannedAt ? new Date(item.scannedAt) : new Date();
      const validScannedAt = Number.isNaN(scannedAt.getTime()) ? new Date() : scannedAt;

      const ticket = await prisma.ticket.findUnique({
        where: { ticketCode: code },
        include: { checkIn: true },
      });

      if (!ticket || ticket.eventId !== eventId) {
        conflicts.push({ ticketCode: code, reason: "INVALID" });
        results.push({ ticketCode: code, status: "INVALID" });
        continue;
      }

      if (ticket.status !== "VALID" || ticket.checkIn) {
        conflicts.push({
          ticketCode: code,
          reason: ticket.status === "CHECKED_IN" ? "ALREADY_USED" : ticket.status,
          firstScanAt: ticket.checkIn?.checkedInAt || null,
        });
        results.push({ ticketCode: code, status: "CONFLICT" });
        continue;
      }

      const outcome = await prisma.$transaction(async (tx) => {
        const updated = await tx.ticket.updateMany({
          where: { id: ticket.id, status: "VALID" },
          data: { status: "CHECKED_IN" },
        });
        if (updated.count === 0) return { synced: false };

        await tx.checkIn.create({
          data: {
            ticketId: ticket.id,
            checkedInBy: req.user.id,
            gateName: `${assignment.gateName || "Main Gate"} (Offline Sync)`,
            checkedInAt: validScannedAt,
          },
        });
        return { synced: true };
      });

      if (outcome.synced) {
        syncedCount += 1;
        results.push({ ticketCode: code, status: "SYNCED" });
      } else {
        conflicts.push({ ticketCode: code, reason: "ALREADY_USED" });
        results.push({ ticketCode: code, status: "CONFLICT" });
      }
    }

    return res.json({ syncedCount, conflicts, results });
  } catch (error) {
    console.error("syncOfflineScans error:", error);
    return res.status(500).json({ message: "Failed to sync offline scans." });
  }
}
