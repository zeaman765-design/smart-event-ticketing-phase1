import crypto from "crypto";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { generateTicketCode, signQrToken } from "./qr.service.js";
import { sendTicketConfirmationEmail } from "./email.service.js";

/**
 * Modular payment processor.
 * Currently implements a clearly labelled DEMO PAYMENT flow.
 * To integrate M-Pesa Daraja STK Push or a card gateway later,
 * replace/extend `confirmDemoPayment` with real gateway callbacks.
 */
export async function processDemoPayment({
  orderId,
  attendeeId,
  provider = "MANUAL_DEMO",
  phoneNumber = "",
  outcome = "SUCCESS",
}) {
  const validProviders = ["MPESA", "CARD", "MANUAL_DEMO"];
  const selectedProvider = validProviders.includes(provider) ? provider : "MANUAL_DEMO";

  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        items: { include: { ticketType: true } },
        payment: true,
        tickets: { include: { ticketType: true } },
        event: true,
        attendee: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!order) {
      const err = new Error("Order not found.");
      err.status = 404;
      throw err;
    }

    if (order.attendeeId !== attendeeId) {
      const err = new Error("You do not have permission to pay for this order.");
      err.status = 403;
      throw err;
    }

    // Prevent duplicate ticket issuance if already paid
    if (order.status === "PAID") {
      return {
        alreadyPaid: true,
        order,
        payment: order.payment,
        tickets: order.tickets,
      };
    }

    if (order.status !== "PENDING") {
      const err = new Error(`Order cannot be paid because its status is ${order.status}.`);
      err.status = 400;
      throw err;
    }

    if (order.expiresAt < new Date()) {
      await tx.order.update({ where: { id: order.id }, data: { status: "EXPIRED" } });
      const err = new Error("Order reservation has expired. Please start a new order.");
      err.status = 400;
      throw err;
    }

    const demoReference = `DEMO-${selectedProvider}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    if (outcome === "FAIL") {
      const failedClaim = await tx.order.updateMany({
        where: { id: order.id, status: "PENDING" },
        data: { status: "FAILED" },
      });

      if (failedClaim.count === 0) {
        const latestOrder = await tx.order.findUnique({
          where: { id: order.id },
          include: { payment: true, tickets: { include: { ticketType: true } } },
        });
        if (latestOrder?.status === "PAID") {
          return {
            alreadyPaid: true,
            order: latestOrder,
            payment: latestOrder.payment,
            tickets: latestOrder.tickets,
          };
        }
        const err = new Error(
          `Order cannot be updated because its status is ${latestOrder?.status || "UNKNOWN"}.`
        );
        err.status = 400;
        throw err;
      }

      const payment = await tx.payment.upsert({
        where: { orderId: order.id },
        create: {
          orderId: order.id,
          provider: selectedProvider,
          providerReference: demoReference,
          amount: order.totalAmount,
          currency: order.currency,
          status: "FAILED",
          rawCallback: { demo: true, simulatedOutcome: "FAIL", phoneNumber: phoneNumber || null },
        },
        update: {
          provider: selectedProvider,
          providerReference: demoReference,
          status: "FAILED",
          rawCallback: { demo: true, simulatedOutcome: "FAIL", phoneNumber: phoneNumber || null },
        },
      });

      const updatedOrder = await tx.order.findUnique({ where: { id: order.id } });

      return { failed: true, order: updatedOrder, payment, tickets: [] };
    }

    // Atomically claim the PENDING order so only one concurrent request can issue tickets
    const claimed = await tx.order.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { status: "PAID" },
    });

    if (claimed.count === 0) {
      const latestOrder = await tx.order.findUnique({
        where: { id: order.id },
        include: { payment: true, tickets: { include: { ticketType: true } } },
      });

      if (latestOrder?.status === "PAID") {
        return {
          alreadyPaid: true,
          order: latestOrder,
          payment: latestOrder.payment,
          tickets: latestOrder.tickets,
        };
      }

      const err = new Error(
        `Order cannot be paid because its status is ${latestOrder?.status || "UNKNOWN"}.`
      );
      err.status = 400;
      throw err;
    }

    // Verify and atomically reserve ticket inventory before issuing tickets
    for (const item of order.items) {
      const maxAllowedSold = item.ticketType.quantity - item.quantity;
      const updatedCount = await tx.ticketType.updateMany({
        where: {
          id: item.ticketTypeId,
          sold: { lte: maxAllowedSold },
        },
        data: {
          sold: { increment: item.quantity },
        },
      });

      if (updatedCount.count === 0) {
        const err = new Error(
          `Not enough "${item.ticketType.name}" tickets remaining.`
        );
        err.status = 409;
        throw err;
      }
    }

    const payment = await tx.payment.upsert({
      where: { orderId: order.id },
      create: {
        orderId: order.id,
        provider: selectedProvider,
        providerReference: demoReference,
        amount: order.totalAmount,
        currency: order.currency,
        status: "CONFIRMED",
        confirmedAt: new Date(),
        rawCallback: {
          demo: true,
          simulatedOutcome: "SUCCESS",
          note: "DEMO PAYMENT ONLY - No real gateway charge occurred",
          phoneNumber: phoneNumber || null,
        },
      },
      update: {
        provider: selectedProvider,
        providerReference: demoReference,
        status: "CONFIRMED",
        confirmedAt: new Date(),
        rawCallback: {
          demo: true,
          simulatedOutcome: "SUCCESS",
          note: "DEMO PAYMENT ONLY - No real gateway charge occurred",
          phoneNumber: phoneNumber || null,
        },
      },
    });

    const updatedOrder = await tx.order.findUnique({
      where: { id: order.id },
    });

    // Issue unique signed QR tickets only after payment is confirmed
    const createdTickets = [];
    for (const item of order.items) {
      for (let i = 0; i < item.quantity; i++) {
        const ticketCode = generateTicketCode();
        const qrToken = signQrToken(ticketCode);
        const ticket = await tx.ticket.create({
          data: {
            orderId: order.id,
            eventId: order.eventId,
            ticketTypeId: item.ticketTypeId,
            attendeeId: order.attendeeId,
            ticketCode,
            qrToken,
            status: "VALID",
          },
          include: {
            ticketType: { select: { name: true, price: true } },
          },
        });
        createdTickets.push(ticket);
      }
    }

    return {
      alreadyPaid: false,
      failed: false,
      order: updatedOrder,
      payment,
      tickets: createdTickets,
      event: order.event,
      attendee: order.attendee,
    };
  });

  let emailStatus = null;
  if (!result.alreadyPaid && !result.failed && result.tickets.length > 0) {
    try {
      emailStatus = await sendTicketConfirmationEmail({
        to: result.attendee.email,
        fullName: result.attendee.fullName,
        event: result.event,
        tickets: result.tickets,
      });
    } catch (emailErr) {
      console.error("Non-fatal email error after payment confirmation:", emailErr.message);
      emailStatus = { sent: false, mode: "error", error: emailErr.message };
    }
  }

  return { ...result, emailStatus };
}

export function isDarajaConfigured() {
  return Boolean(
    env.daraja.consumerKey &&
      env.daraja.consumerSecret &&
      env.daraja.shortcode &&
      env.daraja.passkey &&
      env.daraja.callbackUrl
  );
}

export async function initiateMpesaStkPush({ orderId, attendeeId, phoneNumber }) {
  if (!isDarajaConfigured()) {
    const err = new Error(
      "M-Pesa Daraja credentials are not configured in server/.env. Use the Demo Payment flow for demonstration."
    );
    err.status = 503;
    throw err;
  }

  const normalizedPhone = String(phoneNumber || "").replace(/\D/g, "");
  const msisdn = normalizedPhone.startsWith("0")
    ? `254${normalizedPhone.slice(1)}`
    : normalizedPhone.startsWith("254")
    ? normalizedPhone
    : "";

  if (!/^254[17]\d{8}$/.test(msisdn)) {
    const err = new Error("Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678 or 254712345678).");
    err.status = 400;
    throw err;
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { event: { select: { title: true } } },
  });

  if (!order) {
    const err = new Error("Order not found.");
    err.status = 404;
    throw err;
  }
  if (order.attendeeId !== attendeeId) {
    const err = new Error("You do not have permission to pay for this order.");
    err.status = 403;
    throw err;
  }
  if (order.status !== "PENDING" || order.expiresAt < new Date()) {
    const err = new Error("Order is no longer pending or has expired.");
    err.status = 400;
    throw err;
  }

  const authHeader = Buffer.from(`${env.daraja.consumerKey}:${env.daraja.consumerSecret}`).toString("base64");
  const tokenRes = await fetch(`${env.daraja.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${authHeader}` },
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error("Failed to authenticate with M-Pesa Daraja OAuth.");
  }

  const timestamp = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
  const password = Buffer.from(`${env.daraja.shortcode}${env.daraja.passkey}${timestamp}`).toString("base64");

  const stkRes = await fetch(`${env.daraja.baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: env.daraja.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerPayBillOnline",
      Amount: Math.ceil(Number(order.totalAmount)),
      PartyA: msisdn,
      PartyB: env.daraja.shortcode,
      PhoneNumber: msisdn,
      CallBackURL: env.daraja.callbackUrl,
      AccountReference: order.id.slice(0, 12),
      TransactionDesc: `Tickets for ${order.event.title}`.slice(0, 20),
    }),
  });

  const stkData = await stkRes.json();
  if (!stkRes.ok || stkData.ResponseCode !== "0") {
    throw new Error(stkData.errorMessage || stkData.ResponseDescription || "Daraja STK Push failed.");
  }

  await prisma.payment.upsert({
    where: { orderId: order.id },
    create: {
      orderId: order.id,
      provider: "MPESA",
      providerReference: stkData.CheckoutRequestID,
      amount: order.totalAmount,
      currency: order.currency,
      status: "PENDING",
      rawCallback: stkData,
    },
    update: {
      provider: "MPESA",
      providerReference: stkData.CheckoutRequestID,
      status: "PENDING",
      rawCallback: stkData,
    },
  });

  return {
    initiated: true,
    checkoutRequestId: stkData.CheckoutRequestID,
    customerMessage: stkData.CustomerMessage,
  };
}

export async function handleMpesaCallback({ body, providedSecret }) {
  if (env.paymentWebhookSecret && providedSecret !== env.paymentWebhookSecret) {
    const err = new Error("Invalid payment webhook secret.");
    err.status = 403;
    throw err;
  }

  const stkCallback = body?.Body?.stkCallback;
  const checkoutRequestId = stkCallback?.CheckoutRequestID;
  const resultCode = stkCallback?.ResultCode;

  if (!checkoutRequestId) {
    const err = new Error("Missing CheckoutRequestID in Daraja callback.");
    err.status = 400;
    throw err;
  }

  const payment = await prisma.payment.findUnique({
    where: { providerReference: checkoutRequestId },
    include: { order: { select: { id: true, attendeeId: true } } },
  });

  if (!payment || !payment.order) {
    return { ignored: true, reason: "Unknown CheckoutRequestID" };
  }

  return processDemoPayment({
    orderId: payment.order.id,
    attendeeId: payment.order.attendeeId,
    provider: "MPESA",
    outcome: resultCode === 0 ? "SUCCESS" : "FAIL",
  });
}
