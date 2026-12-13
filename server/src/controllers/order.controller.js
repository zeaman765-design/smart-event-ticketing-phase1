import { prisma } from "../config/prisma.js";
import {
  handleMpesaCallback,
  initiateMpesaStkPush,
  processDemoPayment,
} from "../services/payment.service.js";
import { generateQrDataUrl, generateTicketCode, signQrToken } from "../services/qr.service.js";

export function calculateDiscountedTotal(subtotal, promo) {
  if (!promo) return subtotal;
  const val = Number(promo.discountValue);
  let discount = 0;
  if (promo.discountType === "PERCENTAGE") {
    discount = subtotal * (val / 100);
  } else if (promo.discountType === "FIXED") {
    discount = val;
  }
  return Math.max(0, Number((subtotal - discount).toFixed(2)));
}

export async function createOrder(req, res) {
  try {
    const { eventId, items, promoCode } = req.body;

    if (!eventId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "Select at least one ticket type and quantity." });
    }

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: { ticketTypes: true },
    });

    if (!event) {
      return res.status(404).json({ message: "Event not found." });
    }
    if (event.status !== "PUBLISHED") {
      return res.status(400).json({ message: "Tickets can only be purchased for published events." });
    }

    const ticketTypeMap = new Map(event.ticketTypes.map((t) => [t.id, t]));
    const mergedQuantities = new Map();

    for (const item of items) {
      if (!item || typeof item !== "object" || typeof item.ticketTypeId !== "string" || !item.ticketTypeId.trim()) {
        return res.status(400).json({ message: "Each ticket item must include a valid ticketTypeId." });
      }
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty < 1) {
        return res.status(400).json({ message: "Each ticket item must have a valid positive integer quantity." });
      }
      const ticketTypeId = item.ticketTypeId.trim();
      mergedQuantities.set(ticketTypeId, (mergedQuantities.get(ticketTypeId) || 0) + qty);
    }

    const normalizedItems = [];
    let totalAmount = 0;

    for (const [ticketTypeId, qty] of mergedQuantities.entries()) {
      const tt = ticketTypeMap.get(ticketTypeId);
      if (!tt) {
        return res.status(400).json({ message: "Invalid ticket type selected for this event." });
      }

      if (tt.salesEnd && new Date(tt.salesEnd) < new Date()) {
        return res.status(400).json({ message: `Ticket sales have ended for "${tt.name}".` });
      }

      const remaining = tt.quantity - tt.sold;
      if (qty > remaining) {
        return res.status(409).json({
          message: `Only ${remaining} "${tt.name}" ticket(s) remaining.`,
        });
      }

      totalAmount += Number(tt.price) * qty;
      normalizedItems.push({
        ticketTypeId: tt.id,
        quantity: qty,
        unitPrice: tt.price,
      });
    }

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const normalizedPromo = promoCode ? String(promoCode).trim().toUpperCase() : "";

    const order = await prisma.$transaction(async (tx) => {
      let finalTotal = totalAmount;

      if (normalizedPromo) {
        const promo = await tx.promoCode.findUnique({
          where: { eventId_code: { eventId: event.id, code: normalizedPromo } },
        });
        if (!promo || !promo.isActive) {
          const err = new Error("Invalid or inactive promo code.");
          err.status = 400;
          throw err;
        }
        if (promo.expiresAt && promo.expiresAt < new Date()) {
          const err = new Error("This promo code has expired.");
          err.status = 400;
          throw err;
        }
        if (promo.usageLimit !== null) {
          const claimedPromo = await tx.promoCode.updateMany({
            where: { id: promo.id, usedCount: { lt: promo.usageLimit } },
            data: { usedCount: { increment: 1 } },
          });
          if (claimedPromo.count === 0) {
            const err = new Error("This promo code has reached its usage limit.");
            err.status = 400;
            throw err;
          }
        } else {
          await tx.promoCode.update({
            where: { id: promo.id },
            data: { usedCount: { increment: 1 } },
          });
        }

        finalTotal = calculateDiscountedTotal(totalAmount, promo);
      }

      return tx.order.create({
        data: {
          attendeeId: req.user.id,
          eventId: event.id,
          totalAmount: finalTotal,
          currency: event.currency,
          status: "PENDING",
          expiresAt,
          items: {
            create: normalizedItems,
          },
        },
        include: {
          items: { include: { ticketType: true } },
          event: { select: { id: true, title: true, venue: true, startsAt: true, currency: true } },
        },
      });
    });

    return res.status(201).json({ order });
  } catch (error) {
    console.error("createOrder error:", error);
    return res.status(error.status || 500).json({
      message: error.status ? error.message : "Failed to create order.",
    });
  }
}

export async function confirmDemoPayment(req, res) {
  try {
    const { id } = req.params;
    const { provider = "MANUAL_DEMO", phoneNumber = "", outcome = "SUCCESS" } = req.body;

    const result = await processDemoPayment({
      orderId: id,
      attendeeId: req.user.id,
      provider,
      phoneNumber,
      outcome,
    });

    const ticketsWithQr = await Promise.all(
      (result.tickets || []).map(async (ticket) => ({
        ...ticket,
        qrDataUrl: await generateQrDataUrl(ticket.qrToken),
      }))
    );

    return res.json({
      demoMode: true,
      alreadyPaid: result.alreadyPaid,
      failed: result.failed,
      order: result.order,
      payment: result.payment,
      tickets: ticketsWithQr,
      emailStatus: result.emailStatus,
    });
  } catch (error) {
    console.error("confirmDemoPayment error:", error);
    return res.status(error.status || 500).json({
      message: error.message || "Failed to process demo payment.",
    });
  }
}

export async function listMyTickets(req, res) {
  try {
    const tickets = await prisma.ticket.findMany({
      where: { attendeeId: req.user.id },
      orderBy: { issuedAt: "desc" },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            venue: true,
            startsAt: true,
            endsAt: true,
            status: true,
            currency: true,
            updatedAt: true,
            feedbackForm: { select: { id: true, isActive: true } },
          },
        },
        ticketType: { select: { id: true, name: true, price: true } },
        checkIn: { select: { checkedInAt: true, gateName: true } },
        feedback: { select: { id: true, submittedAt: true } },
      },
    });

    const enriched = await Promise.all(
      tickets.map(async (t) => ({
        ...t,
        qrDataUrl: await generateQrDataUrl(t.qrToken),
      }))
    );

    return res.json({ tickets: enriched });
  } catch (error) {
    console.error("listMyTickets error:", error);
    return res.status(500).json({ message: "Failed to load your tickets." });
  }
}

export async function transferTicket(req, res) {
  try {
    const { ticketId } = req.params;
    const recipientEmail = String(req.body.recipientEmail || "").trim().toLowerCase();

    if (!recipientEmail) {
      return res.status(400).json({ message: "Recipient email is required." });
    }
    if (recipientEmail === req.user.email.toLowerCase()) {
      return res.status(400).json({ message: "You already own this ticket." });
    }

    const recipient = await prisma.user.findUnique({
      where: { email: recipientEmail },
      select: { id: true, fullName: true, email: true, isActive: true },
    });

    if (!recipient || !recipient.isActive) {
      return res.status(404).json({
        message: "No active account found with that email. The recipient must register first.",
      });
    }

    const newTicket = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({
        where: { id: ticketId },
        include: { event: { select: { status: true } } },
      });

      if (!ticket || ticket.attendeeId !== req.user.id) {
        const err = new Error("Ticket not found.");
        err.status = 404;
        throw err;
      }

      if (ticket.status !== "VALID") {
        const err = new Error(`Only VALID tickets can be transferred (current status: ${ticket.status}).`);
        err.status = 400;
        throw err;
      }

      if (ticket.event.status !== "PUBLISHED") {
        const err = new Error("Tickets cannot be transferred for cancelled or unpublished events.");
        err.status = 400;
        throw err;
      }

      const invalidated = await tx.ticket.updateMany({
        where: { id: ticket.id, status: "VALID" },
        data: { status: "TRANSFERRED", transferredAt: new Date() },
      });

      if (invalidated.count === 0) {
        const err = new Error("Ticket could not be transferred because its status changed.");
        err.status = 409;
        throw err;
      }

      const ticketCode = generateTicketCode();
      const qrToken = signQrToken(ticketCode);

      return tx.ticket.create({
        data: {
          orderId: ticket.orderId,
          eventId: ticket.eventId,
          ticketTypeId: ticket.ticketTypeId,
          attendeeId: recipient.id,
          ticketCode,
          qrToken,
          status: "VALID",
        },
        include: {
          ticketType: { select: { name: true, price: true } },
        },
      });
    });

    return res.json({
      transferred: true,
      recipientEmail: recipient.email,
      newTicketCode: newTicket.ticketCode,
      message: `Ticket transferred to ${recipient.fullName}. Your old QR code is now invalid.`,
    });
  } catch (error) {
    console.error("transferTicket error:", error);
    return res.status(error.status || 500).json({
      message: error.status ? error.message : "Failed to transfer ticket.",
    });
  }
}

export async function startMpesaStkPush(req, res) {
  try {
    const { id } = req.params;
    const { phoneNumber } = req.body;
    const result = await initiateMpesaStkPush({
      orderId: id,
      attendeeId: req.user.id,
      phoneNumber,
    });
    return res.json(result);
  } catch (error) {
    console.error("startMpesaStkPush error:", error.message);
    return res.status(error.status || 500).json({
      message: error.message || "Failed to initiate M-Pesa STK Push.",
    });
  }
}

export async function mpesaCallbackWebhook(req, res) {
  try {
    const providedSecret = req.headers["x-webhook-secret"] || req.query.secret || "";
    const result = await handleMpesaCallback({
      body: req.body,
      providedSecret: String(providedSecret),
    });
    return res.json({ received: true, ...result });
  } catch (error) {
    console.error("mpesaCallbackWebhook error:", error.message);
    return res.status(error.status || 500).json({
      message: error.message || "Failed to process M-Pesa callback.",
    });
  }
}
