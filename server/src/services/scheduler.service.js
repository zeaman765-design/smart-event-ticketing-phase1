import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { sendFeedbackLinkEmail } from "./email.service.js";

export async function dispatchFeedbackLinks({ eventId = null, allowBeforeEnd = false } = {}) {
  const now = new Date();
  const where = {
    status: "CHECKED_IN",
    feedbackLinkSentAt: null,
    feedback: null,
    event: {
      ...(allowBeforeEnd ? {} : { endsAt: { lte: now } }),
      status: { in: ["PUBLISHED", "COMPLETED"] },
      feedbackForm: { isActive: true },
      ...(eventId ? { id: eventId } : {}),
    },
  };

  const eligibleTickets = await prisma.ticket.findMany({
    where,
    take: 50,
    include: {
      attendee: { select: { fullName: true, email: true } },
      event: { select: { id: true, title: true } },
    },
  });

  let sentCount = 0;
  for (const ticket of eligibleTickets) {
    const feedbackUrl = `${env.clientUrl}/feedback/${ticket.id}`;
    const res = await sendFeedbackLinkEmail({
      to: ticket.attendee.email,
      fullName: ticket.attendee.fullName,
      event: ticket.event,
      feedbackUrl,
    });

    if (res.sent || res.mode === "demo-console") {
      await prisma.ticket.update({
        where: { id: ticket.id },
        data: { feedbackLinkSentAt: new Date() },
      });
      sentCount += 1;
    }
  }

  return { checked: eligibleTickets.length, sentCount };
}

export function startFeedbackScheduler() {
  const FIVE_MINUTES_MS = 5 * 60 * 1000;
  const timer = setInterval(() => {
    dispatchFeedbackLinks().catch((err) => {
      console.error("Feedback scheduler error:", err.message);
    });
  }, FIVE_MINUTES_MS);

  if (typeof timer.unref === "function") {
    timer.unref();
  }
  return timer;
}
