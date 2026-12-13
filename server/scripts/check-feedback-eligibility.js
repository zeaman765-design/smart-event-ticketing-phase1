import { prisma } from "../src/config/prisma.js";

async function main() {
  const events = await prisma.event.findMany({
    orderBy: { startsAt: "asc" },
    select: {
      id: true,
      title: true,
      status: true,
      startsAt: true,
      endsAt: true,
      feedbackForm: { select: { id: true, isActive: true } },
    },
  });

  const report = [];
  for (const ev of events) {
    const [
      totalTickets,
      checkedInCount,
      checkedInSentNull,
      checkedInSentNotNull,
      feedbackSubmitted,
      eligibleForManualDispatch,
    ] = await Promise.all([
      prisma.ticket.count({ where: { eventId: ev.id } }),
      prisma.ticket.count({ where: { eventId: ev.id, status: "CHECKED_IN" } }),
      prisma.ticket.count({ where: { eventId: ev.id, status: "CHECKED_IN", feedbackLinkSentAt: null } }),
      prisma.ticket.count({ where: { eventId: ev.id, status: "CHECKED_IN", feedbackLinkSentAt: { not: null } } }),
      prisma.ticket.count({ where: { eventId: ev.id, feedback: { isNot: null } } }),
      prisma.ticket.count({
        where: {
          eventId: ev.id,
          status: "CHECKED_IN",
          feedbackLinkSentAt: null,
          feedback: null,
          event: {
            status: { in: ["PUBLISHED", "COMPLETED"] },
            feedbackForm: { isActive: true },
          },
        },
      }),
    ]);

    report.push({
      title: ev.title,
      status: ev.status,
      startsAt: ev.startsAt,
      endsAt: ev.endsAt,
      feedbackFormActive: Boolean(ev.feedbackForm?.isActive),
      tickets: {
        totalTickets,
        checkedInCount,
        checkedInSentNull,
        checkedInSentNotNull,
        feedbackSubmitted,
        eligibleForManualDispatch,
      },
    });
  }

  console.log(JSON.stringify({ now: new Date().toISOString(), events: report }, null, 2));
}

main()
  .catch((err) => {
    console.error("Diagnostic error:", err.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
