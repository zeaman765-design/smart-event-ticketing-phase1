import { prisma, withReadReconnect } from "../config/prisma.js";
import { sendEventNotificationEmail } from "../services/email.service.js";

export async function listPublishedEvents(req, res) {
  try {
    const { search = "", category = "", date = "" } = req.query;

    const where = {
      status: { in: ["PUBLISHED", "COMPLETED"] },
    };

    if (search.trim()) {
      where.OR = [
        { title: { contains: search.trim(), mode: "insensitive" } },
        { description: { contains: search.trim(), mode: "insensitive" } },
        { venue: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    if (category.trim() && category !== "ALL") {
      where.category = { equals: category.trim(), mode: "insensitive" };
    }

    if (date.trim()) {
      const start = new Date(`${date.trim()}T00:00:00.000Z`);
      const end = new Date(`${date.trim()}T23:59:59.999Z`);
      if (!Number.isNaN(start.getTime())) {
        where.startsAt = { gte: start, lte: end };
      }
    }

    const events = await withReadReconnect(() =>
      prisma.event.findMany({
        where,
        orderBy: { startsAt: "asc" },
        include: {
          organizer: { select: { id: true, fullName: true } },
          ticketTypes: {
            orderBy: { price: "asc" },
            select: {
              id: true,
              name: true,
              description: true,
              price: true,
              quantity: true,
              sold: true,
              salesEnd: true,
            },
          },
        },
      })
    );

    return res.json({ events });
  } catch (error) {
    console.error("listPublishedEvents error:", error);
    return res.status(500).json({ message: "Failed to load events." });
  }
}

export async function getEventDetails(req, res) {
  try {
    const { id } = req.params;
    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        organizer: { select: { id: true, fullName: true } },
        ticketTypes: { orderBy: { price: "asc" } },
        feedbackForm: {
          include: {
            questions: { orderBy: { sortOrder: "asc" } },
          },
        },
      },
    });

    if (!event || event.status !== "PUBLISHED") {
      return res.status(404).json({ message: "Event not found." });
    }

    return res.json({ event });
  } catch (error) {
    console.error("getEventDetails error:", error);
    return res.status(500).json({ message: "Failed to load event details." });
  }
}

export async function listMyEvents(req, res) {
  try {
    const events = await prisma.event.findMany({
      where: { organizerId: req.user.id },
      orderBy: { createdAt: "desc" },
      include: {
        ticketTypes: { orderBy: { price: "asc" } },
        promoCodes: { orderBy: { createdAt: "desc" } },
        staff: {
          include: {
            user: { select: { id: true, fullName: true, email: true } },
          },
        },
        _count: {
          select: { tickets: true },
        },
      },
    });

    // Attach check-in counts per event
    const eventIds = events.map((e) => e.id);
    const checkInCounts = await prisma.ticket.groupBy({
      by: ["eventId"],
      where: { eventId: { in: eventIds }, status: "CHECKED_IN" },
      _count: { _all: true },
    });

    const checkInMap = new Map(checkInCounts.map((c) => [c.eventId, c._count._all]));
    const enriched = events.map((e) => ({
      ...e,
      checkedInCount: checkInMap.get(e.id) || 0,
    }));

    return res.json({ events: enriched });
  } catch (error) {
    console.error("listMyEvents error:", error);
    return res.status(500).json({ message: "Failed to load your events." });
  }
}

export async function createEvent(req, res) {
  try {
    const { title, description, category, venue, startsAt, endsAt, bannerUrl, currency = "ETB" } = req.body;

    if (!title || !description || !category || !venue || !startsAt || !endsAt) {
      return res.status(400).json({ message: "All event fields (title, description, category, venue, start, end) are required." });
    }

    const startDate = new Date(startsAt);
    const endDate = new Date(endsAt);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
      return res.status(400).json({ message: "End time must be after start time." });
    }

    const event = await prisma.event.create({
      data: {
        organizerId: req.user.id,
        title: title.trim(),
        description: description.trim(),
        category: category.trim(),
        venue: venue.trim(),
        startsAt: startDate,
        endsAt: endDate,
        bannerUrl: bannerUrl ? bannerUrl.trim() : null,
        currency: currency.trim() || "ETB",
        status: "DRAFT",
      },
      include: { ticketTypes: true },
    });

    return res.status(201).json({ event });
  } catch (error) {
    console.error("createEvent error:", error);
    return res.status(500).json({ message: "Failed to create event." });
  }
}

export async function updateEvent(req, res) {
  try {
    const { id } = req.params;
    const existing = await prisma.event.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ message: "Event not found." });
    }
    if (existing.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    const { title, description, category, venue, startsAt, endsAt, bannerUrl } = req.body;
    const updated = await prisma.event.update({
      where: { id },
      data: {
        title: title !== undefined ? title.trim() : existing.title,
        description: description !== undefined ? description.trim() : existing.description,
        category: category !== undefined ? category.trim() : existing.category,
        venue: venue !== undefined ? venue.trim() : existing.venue,
        startsAt: startsAt ? new Date(startsAt) : existing.startsAt,
        endsAt: endsAt ? new Date(endsAt) : existing.endsAt,
        bannerUrl: bannerUrl !== undefined ? (bannerUrl ? bannerUrl.trim() : null) : existing.bannerUrl,
      },
      include: { ticketTypes: true },
    });

    notifyTicketHolders(updated, "UPDATED").catch((err) =>
      console.error("Event update notification error:", err.message)
    );

    return res.json({ event: updated });
  } catch (error) {
    console.error("updateEvent error:", error);
    return res.status(500).json({ message: "Failed to update event." });
  }
}

export async function publishEvent(req, res) {
  try {
    const { id } = req.params;
    const event = await prisma.event.findUnique({
      where: { id },
      include: { ticketTypes: true },
    });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }
    if (event.ticketTypes.length === 0) {
      return res.status(400).json({ message: "Add at least one ticket type before publishing." });
    }

    const updated = await prisma.event.update({
      where: { id },
      data: { status: "PUBLISHED" },
      include: { ticketTypes: true },
    });

    return res.json({ event: updated });
  } catch (error) {
    console.error("publishEvent error:", error);
    return res.status(500).json({ message: "Failed to publish event." });
  }
}

export async function cancelEvent(req, res) {
  try {
    const { id } = req.params;
    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    const updated = await prisma.event.update({
      where: { id },
      data: { status: "CANCELLED" },
      include: { ticketTypes: true },
    });

    notifyTicketHolders(updated, "CANCELLED").catch((err) =>
      console.error("Event cancel notification error:", err.message)
    );

    return res.json({ event: updated });
  } catch (error) {
    console.error("cancelEvent error:", error);
    return res.status(500).json({ message: "Failed to cancel event." });
  }
}

export async function addTicketType(req, res) {
  try {
    const { id } = req.params;
    const { name, description, price, quantity, salesEnd } = req.body;

    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    if (!name || price === undefined || quantity === undefined) {
      return res.status(400).json({ message: "Ticket name, price, and quantity are required." });
    }

    const numericPrice = Number(price);
    const numericQty = Number(quantity);
    if (Number.isNaN(numericPrice) || numericPrice < 0 || !Number.isInteger(numericQty) || numericQty < 1) {
      return res.status(400).json({ message: "Price must be >= 0 and quantity must be a positive integer." });
    }

    const ticketType = await prisma.ticketType.create({
      data: {
        eventId: id,
        name: name.trim(),
        description: description ? description.trim() : null,
        price: numericPrice,
        quantity: numericQty,
        salesEnd: salesEnd ? new Date(salesEnd) : null,
      },
    });

    return res.status(201).json({ ticketType });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({ message: "A ticket type with this name already exists for this event." });
    }
    console.error("addTicketType error:", error);
    return res.status(500).json({ message: "Failed to add ticket type." });
  }
}

export async function listGateStaffUsers(_req, res) {
  try {
    const staffUsers = await prisma.user.findMany({
      where: { role: "GATE_STAFF", isActive: true },
      select: { id: true, fullName: true, email: true },
      orderBy: { fullName: "asc" },
    });
    return res.json({ staffUsers });
  } catch (error) {
    console.error("listGateStaffUsers error:", error);
    return res.status(500).json({ message: "Failed to load gate staff accounts." });
  }
}

export async function assignGateStaff(req, res) {
  try {
    const { id } = req.params;
    const { userId, gateName } = req.body;

    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    const staffUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!staffUser || staffUser.role !== "GATE_STAFF") {
      return res.status(400).json({ message: "Selected user is not a Gate Staff account." });
    }

    const assignment = await prisma.eventStaff.upsert({
      where: { eventId_userId: { eventId: id, userId } },
      create: { eventId: id, userId, gateName: gateName ? gateName.trim() : "Main Gate" },
      update: { gateName: gateName ? gateName.trim() : "Main Gate" },
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });

    return res.status(201).json({ assignment });
  } catch (error) {
    console.error("assignGateStaff error:", error);
    return res.status(500).json({ message: "Failed to assign gate staff." });
  }
}

export async function removeGateStaff(req, res) {
  try {
    const { id, userId } = req.params;
    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    await prisma.eventStaff.deleteMany({
      where: { eventId: id, userId },
    });

    return res.json({ removed: true });
  } catch (error) {
    console.error("removeGateStaff error:", error);
    return res.status(500).json({ message: "Failed to remove gate staff." });
  }
}

export async function getOrganizerDashboard(req, res) {
  try {
    const events = await prisma.event.findMany({
      where: { organizerId: req.user.id },
      orderBy: { startsAt: "desc" },
      include: {
        ticketTypes: true,
        orders: {
          where: { status: "PAID" },
          select: { totalAmount: true },
        },
        tickets: {
          select: {
            id: true,
            status: true,
            feedback: {
              include: {
                answers: {
                  include: { question: true },
                },
              },
            },
          },
        },
      },
    });

    let totalTicketsSold = 0;
    let totalRevenue = 0;
    let totalCheckedIn = 0;
    let totalFeedbackResponses = 0;
    let ratingSum = 0;
    let ratingCount = 0;

    const eventSummaries = events.map((ev) => {
      const ticketsSold = ev.tickets.length;
      const checkedIn = ev.tickets.filter((t) => t.status === "CHECKED_IN").length;
      const revenue = ev.orders.reduce((sum, o) => sum + Number(o.totalAmount), 0);
      const feedbackList = ev.tickets.filter((t) => t.feedback).map((t) => t.feedback);

      let evRatingSum = 0;
      let evRatingCount = 0;
      for (const fb of feedbackList) {
        for (const ans of fb.answers) {
          if (ans.question.type === "RATING") {
            const val = Number(ans.value);
            if (!Number.isNaN(val)) {
              evRatingSum += val;
              evRatingCount += 1;
            }
          }
        }
      }

      totalTicketsSold += ticketsSold;
      totalRevenue += revenue;
      totalCheckedIn += checkedIn;
      totalFeedbackResponses += feedbackList.length;
      ratingSum += evRatingSum;
      ratingCount += evRatingCount;

      return {
        id: ev.id,
        title: ev.title,
        status: ev.status,
        startsAt: ev.startsAt,
        currency: ev.currency,
        ticketsSold,
        checkedIn,
        attendanceRate: ticketsSold > 0 ? Math.round((checkedIn / ticketsSold) * 100) : 0,
        revenue,
        feedbackCount: feedbackList.length,
        averageRating: evRatingCount > 0 ? Number((evRatingSum / evRatingCount).toFixed(2)) : null,
      };
    });

    return res.json({
      summary: {
        totalEvents: events.length,
        totalTicketsSold,
        totalRevenue,
        totalCheckedIn,
        attendancePercentage:
          totalTicketsSold > 0 ? Math.round((totalCheckedIn / totalTicketsSold) * 100) : 0,
        totalFeedbackResponses,
        averageRating: ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(2)) : null,
      },
      events: eventSummaries,
    });
  } catch (error) {
    console.error("getOrganizerDashboard error:", error);
    return res.status(500).json({ message: "Failed to load organizer dashboard." });
  }
}

export async function deleteDraftEvent(req, res) {
  try {
    const { id } = req.params;

    const event = await prisma.event.findUnique({
      where: { id },
      select: { id: true, title: true, organizerId: true, status: true },
    });

    if (!event) {
      return res.status(404).json({ message: "Event not found." });
    }

    if (req.user.role === "ORGANIZER") {
      if (req.user.organizerStatus !== "APPROVED") {
        return res.status(403).json({
          message: "Your organizer account must be approved to delete draft events.",
        });
      }
      if (event.organizerId !== req.user.id) {
        return res.status(403).json({ message: "You do not own this event." });
      }
    } else if (req.user.role !== "ADMIN") {
      return res.status(403).json({ message: "You do not have permission to delete this event." });
    }

    if (event.status !== "DRAFT") {
      return res.status(400).json({
        message: "Only DRAFT events can be deleted. Published, cancelled, or completed events cannot be deleted.",
      });
    }

    await prisma.$transaction(async (tx) => {
      const [orderCount, paymentCount, ticketCount, checkInCount, feedbackCount] = await Promise.all([
        tx.order.count({ where: { eventId: id } }),
        tx.payment.count({ where: { order: { eventId: id } } }),
        tx.ticket.count({ where: { eventId: id } }),
        tx.checkIn.count({ where: { ticket: { eventId: id } } }),
        tx.feedbackResponse.count({ where: { ticket: { eventId: id } } }),
      ]);

      if (orderCount > 0 || paymentCount > 0 || ticketCount > 0 || checkInCount > 0 || feedbackCount > 0) {
        const err = new Error(
          "Cannot delete this event because it already has orders, payments, tickets, check-ins, or feedback responses."
        );
        err.status = 400;
        throw err;
      }

      // Explicitly remove draft configuration records before deleting the event
      await tx.feedbackQuestion.deleteMany({ where: { form: { eventId: id } } });
      await tx.feedbackForm.deleteMany({ where: { eventId: id } });
      await tx.eventStaff.deleteMany({ where: { eventId: id } });
      await tx.promoCode.deleteMany({ where: { eventId: id } });
      await tx.ticketType.deleteMany({ where: { eventId: id } });

      const deleted = await tx.event.deleteMany({
        where: { id, status: "DRAFT" },
      });

      if (deleted.count === 0) {
        const err = new Error("Only DRAFT events can be deleted.");
        err.status = 400;
        throw err;
      }
    });

    return res.json({ deleted: true, message: "Draft event deleted." });
  } catch (error) {
    console.error("deleteDraftEvent error:", error);
    return res.status(error.status || 500).json({
      message: error.status ? error.message : "Failed to delete draft event.",
    });
  }
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportEventCsv(req, res) {
  try {
    const { id } = req.params;
    const event = await prisma.event.findUnique({
      where: { id },
      select: { id: true, title: true, organizerId: true, currency: true },
    });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    const tickets = await prisma.ticket.findMany({
      where: { eventId: id },
      orderBy: { issuedAt: "desc" },
      include: {
        attendee: { select: { fullName: true, email: true } },
        ticketType: { select: { name: true, price: true } },
        checkIn: { select: { checkedInAt: true, gateName: true } },
      },
    });

    const headers = [
      "Ticket Code",
      "Attendee Name",
      "Attendee Email",
      "Ticket Type",
      `Price (${event.currency})`,
      "Status",
      "Issued At",
      "Checked In At",
      "Gate",
    ];

    const rows = tickets.map((t) => [
      t.ticketCode,
      t.attendee.fullName,
      t.attendee.email,
      t.ticketType.name,
      Number(t.ticketType.price),
      t.status,
      t.issuedAt.toISOString(),
      t.checkIn?.checkedInAt ? t.checkIn.checkedInAt.toISOString() : "",
      t.checkIn?.gateName || "",
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(","))
      .join("\r\n");

    const safeSlug = event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "event";
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${safeSlug}-attendees.csv"`);
    return res.send(csv);
  } catch (error) {
    console.error("exportEventCsv error:", error);
    return res.status(500).json({ message: "Failed to export CSV." });
  }
}

export async function listEventTicketsForOrganizer(req, res) {
  try {
    const { id } = req.params;
    const event = await prisma.event.findUnique({
      where: { id },
      select: { id: true, organizerId: true },
    });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    const tickets = await prisma.ticket.findMany({
      where: { eventId: id },
      orderBy: { issuedAt: "desc" },
      include: {
        attendee: { select: { fullName: true, email: true } },
        ticketType: { select: { name: true, price: true } },
      },
    });

    return res.json({ tickets });
  } catch (error) {
    console.error("listEventTicketsForOrganizer error:", error);
    return res.status(500).json({ message: "Failed to load event tickets." });
  }
}

export async function refundEventTicket(req, res) {
  try {
    const { id, ticketId } = req.params;
    const event = await prisma.event.findUnique({
      where: { id },
      select: { id: true, organizerId: true },
    });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    const refunded = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({ where: { id: ticketId } });
      if (!ticket || ticket.eventId !== id) {
        const err = new Error("Ticket not found for this event.");
        err.status = 404;
        throw err;
      }
      if (ticket.status !== "VALID") {
        const err = new Error(`Only VALID tickets can be refunded (current status: ${ticket.status}).`);
        err.status = 400;
        throw err;
      }

      const updated = await tx.ticket.updateMany({
        where: { id: ticket.id, status: "VALID" },
        data: { status: "REFUNDED" },
      });
      if (updated.count === 0) {
        const err = new Error("Ticket could not be refunded because its status changed.");
        err.status = 409;
        throw err;
      }

      await tx.ticketType.updateMany({
        where: { id: ticket.ticketTypeId, sold: { gte: 1 } },
        data: { sold: { decrement: 1 } },
      });

      return tx.ticket.findUnique({
        where: { id: ticket.id },
        include: {
          attendee: { select: { fullName: true, email: true } },
          ticketType: { select: { name: true, price: true } },
        },
      });
    });

    return res.json({ ticket: refunded, message: "Ticket cancelled and marked as refunded." });
  } catch (error) {
    console.error("refundEventTicket error:", error);
    return res.status(error.status || 500).json({
      message: error.status ? error.message : "Failed to refund ticket.",
    });
  }
}

export async function createPromoCode(req, res) {
  try {
    const { id } = req.params;
    const { code, discountType, discountValue, usageLimit, expiresAt } = req.body;

    const event = await prisma.event.findUnique({ where: { id }, select: { id: true, organizerId: true } });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    const normalizedCode = String(code || "").trim().toUpperCase();
    if (!normalizedCode || normalizedCode.length < 3) {
      return res.status(400).json({ message: "Promo code must be at least 3 characters." });
    }
    if (!["PERCENTAGE", "FIXED"].includes(discountType)) {
      return res.status(400).json({ message: "Discount type must be PERCENTAGE or FIXED." });
    }

    const numericValue = Number(discountValue);
    if (Number.isNaN(numericValue) || numericValue <= 0) {
      return res.status(400).json({ message: "Discount value must be greater than 0." });
    }
    if (discountType === "PERCENTAGE" && numericValue > 100) {
      return res.status(400).json({ message: "Percentage discount cannot exceed 100%." });
    }

    let parsedLimit = null;
    if (usageLimit !== undefined && usageLimit !== null && usageLimit !== "") {
      parsedLimit = Number(usageLimit);
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
        return res.status(400).json({ message: "Usage limit must be a positive integer." });
      }
    }

    let parsedExpiry = null;
    if (expiresAt) {
      parsedExpiry = new Date(expiresAt);
      if (Number.isNaN(parsedExpiry.getTime())) {
        return res.status(400).json({ message: "Invalid expiry date." });
      }
    }

    const promo = await prisma.promoCode.create({
      data: {
        eventId: id,
        code: normalizedCode,
        discountType,
        discountValue: numericValue,
        usageLimit: parsedLimit,
        expiresAt: parsedExpiry,
      },
    });

    return res.status(201).json({ promo });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({ message: "This promo code already exists for this event." });
    }
    console.error("createPromoCode error:", error);
    return res.status(500).json({ message: "Failed to create promo code." });
  }
}

export async function togglePromoCode(req, res) {
  try {
    const { id, promoId } = req.params;
    const event = await prisma.event.findUnique({ where: { id }, select: { id: true, organizerId: true } });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    const promo = await prisma.promoCode.findUnique({ where: { id: promoId } });
    if (!promo || promo.eventId !== id) {
      return res.status(404).json({ message: "Promo code not found." });
    }

    const updated = await prisma.promoCode.update({
      where: { id: promoId },
      data: { isActive: !promo.isActive },
    });

    return res.json({ promo: updated });
  } catch (error) {
    console.error("togglePromoCode error:", error);
    return res.status(500).json({ message: "Failed to update promo code." });
  }
}

export async function validatePromoCode(req, res) {
  try {
    const { id } = req.params;
    const normalizedCode = String(req.body.code || "").trim().toUpperCase();
    if (!normalizedCode) {
      return res.status(400).json({ message: "Enter a promo code." });
    }

    const promo = await prisma.promoCode.findUnique({
      where: { eventId_code: { eventId: id, code: normalizedCode } },
    });

    if (!promo || !promo.isActive) {
      return res.status(404).json({ message: "Invalid or inactive promo code." });
    }
    if (promo.expiresAt && promo.expiresAt < new Date()) {
      return res.status(400).json({ message: "This promo code has expired." });
    }
    if (promo.usageLimit !== null && promo.usedCount >= promo.usageLimit) {
      return res.status(400).json({ message: "This promo code has reached its usage limit." });
    }

    return res.json({
      valid: true,
      code: promo.code,
      discountType: promo.discountType,
      discountValue: Number(promo.discountValue),
    });
  } catch (error) {
    console.error("validatePromoCode error:", error);
    return res.status(500).json({ message: "Failed to validate promo code." });
  }
}

async function notifyTicketHolders(event, changeType) {
  const tickets = await prisma.ticket.findMany({
    where: { eventId: event.id, status: { in: ["VALID", "CHECKED_IN"] } },
    select: {
      attendee: { select: { id: true, fullName: true, email: true } },
    },
  });

  const uniqueAttendees = new Map();
  for (const t of tickets) {
    if (t.attendee?.email) {
      uniqueAttendees.set(t.attendee.id, t.attendee);
    }
  }

  await Promise.allSettled(
    Array.from(uniqueAttendees.values()).map((attendee) =>
      sendEventNotificationEmail({
        to: attendee.email,
        fullName: attendee.fullName,
        event,
        changeType,
      })
    )
  );
}
