import { prisma } from "../config/prisma.js";
import { dispatchFeedbackLinks } from "../services/scheduler.service.js";

export async function upsertFeedbackForm(req, res) {
  try {
    const { eventId } = req.params;
    const { questions } = req.body;

    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    if (!Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({ message: "Add at least one feedback question." });
    }

    const validTypes = ["RATING", "MULTIPLE_CHOICE", "COMMENT"];
    const normalizedQuestions = [];
    for (const q of questions) {
      if (!q.prompt || !q.prompt.trim() || !validTypes.includes(q.type)) {
        return res.status(400).json({ message: "Each question needs a prompt and valid type." });
      }

      let cleanedOptions = null;
      if (q.type === "MULTIPLE_CHOICE") {
        const rawOptions = Array.isArray(q.options) ? q.options : [];
        cleanedOptions = Array.from(
          new Set(rawOptions.map((opt) => String(opt || "").trim()).filter(Boolean))
        );
        if (cleanedOptions.length < 2) {
          return res.status(400).json({
            message: `Multiple-choice question "${q.prompt.trim()}" requires at least 2 unique options.`,
          });
        }
      }

      normalizedQuestions.push({
        prompt: q.prompt.trim(),
        type: q.type,
        isRequired: Boolean(q.isRequired),
        options: cleanedOptions,
      });
    }

    const form = await prisma.$transaction(async (tx) => {
      const existing = await tx.feedbackForm.findUnique({ where: { eventId } });
      if (existing) {
        const existingAnswerCount = await tx.feedbackAnswer.count({
          where: { question: { formId: existing.id } },
        });
        if (existingAnswerCount > 0) {
          const err = new Error(
            "This feedback form cannot be edited because attendees have already submitted responses."
          );
          err.status = 400;
          throw err;
        }

        await tx.feedbackQuestion.deleteMany({ where: { formId: existing.id } });
        return tx.feedbackForm.update({
          where: { id: existing.id },
          data: {
            isActive: true,
            questions: {
              create: normalizedQuestions.map((q, idx) => ({
                prompt: q.prompt,
                type: q.type,
                isRequired: q.isRequired,
                options: q.options,
                sortOrder: idx,
              })),
            },
          },
          include: { questions: { orderBy: { sortOrder: "asc" } } },
        });
      }

      return tx.feedbackForm.create({
        data: {
          eventId,
          isActive: true,
          questions: {
            create: normalizedQuestions.map((q, idx) => ({
              prompt: q.prompt,
              type: q.type,
              isRequired: q.isRequired,
              options: q.options,
              sortOrder: idx,
            })),
          },
        },
        include: { questions: { orderBy: { sortOrder: "asc" } } },
      });
    });

    return res.status(201).json({ form });
  } catch (error) {
    console.error("upsertFeedbackForm error:", error);
    return res.status(error.status || 500).json({
      message: error.status ? error.message : "Failed to save feedback form.",
    });
  }
}

export async function getEventFeedbackSummary(req, res) {
  try {
    const { eventId } = req.params;
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: {
        feedbackForm: {
          include: { questions: { orderBy: { sortOrder: "asc" } } },
        },
        tickets: {
          where: { status: "CHECKED_IN" },
          include: {
            feedback: {
              include: {
                attendee: { select: { fullName: true } },
                answers: true,
              },
            },
          },
        },
      },
    });

    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }

    const checkedInCount = event.tickets.length;
    const responses = event.tickets.filter((t) => t.feedback).map((t) => t.feedback);

    const questionSummaries = (event.feedbackForm?.questions || []).map((q) => {
      const qAnswers = responses
        .map((r) => r.answers.find((a) => a.questionId === q.id))
        .filter(Boolean);

      if (q.type === "RATING") {
        const nums = qAnswers.map((a) => Number(a.value)).filter((n) => !Number.isNaN(n));
        const avg = nums.length > 0 ? Number((nums.reduce((s, n) => s + n, 0) / nums.length).toFixed(2)) : null;
        return { ...q, averageRating: avg, count: nums.length };
      }

      if (q.type === "MULTIPLE_CHOICE") {
        const counts = {};
        for (const a of qAnswers) {
          counts[a.value] = (counts[a.value] || 0) + 1;
        }
        return { ...q, optionCounts: counts, count: qAnswers.length };
      }

      return {
        ...q,
        comments: qAnswers.map((a) => a.value),
        count: qAnswers.length,
      };
    });

    return res.json({
      eventTitle: event.title,
      hasForm: Boolean(event.feedbackForm),
      checkedInCount,
      responseCount: responses.length,
      responseRate: checkedInCount > 0 ? Math.round((responses.length / checkedInCount) * 100) : 0,
      questions: questionSummaries,
    });
  } catch (error) {
    console.error("getEventFeedbackSummary error:", error);
    return res.status(500).json({ message: "Failed to load feedback summary." });
  }
}

export function validateFeedbackTicketAccess(ticket, userId) {
  if (!ticket) {
    return { status: 404, message: "Ticket not found." };
  }
  if (ticket.attendeeId !== userId) {
    return {
      status: 403,
      message:
        "This feedback link belongs to a different account. Please log in with the attendee account that owns this ticket.",
    };
  }
  if (ticket.status !== "CHECKED_IN") {
    return { status: 403, message: "Only checked-in attendees can submit feedback." };
  }
  if (ticket.feedback) {
    return { status: 409, message: "Feedback has already been submitted for this ticket." };
  }
  return null;
}

export async function getFeedbackFormForTicket(req, res) {
  try {
    const ticketId = String(req.params.ticketId || "").trim();
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      include: {
        event: {
          include: {
            feedbackForm: {
              include: { questions: { orderBy: { sortOrder: "asc" } } },
            },
          },
        },
        feedback: true,
      },
    });

    const accessError = validateFeedbackTicketAccess(ticket, req.user.id);
    if (accessError) {
      return res.status(accessError.status).json({ message: accessError.message });
    }
    if (!ticket.event.feedbackForm || !ticket.event.feedbackForm.isActive) {
      return res.status(404).json({ message: "No feedback form is available for this event yet." });
    }

    return res.json({
      eventTitle: ticket.event.title,
      form: ticket.event.feedbackForm,
    });
  } catch (error) {
    console.error("getFeedbackFormForTicket error:", error);
    return res.status(500).json({ message: "Failed to load feedback form." });
  }
}

export async function submitFeedback(req, res) {
  try {
    const ticketId = String(req.params.ticketId || "").trim();
    const { answers } = req.body;

    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      include: {
        event: {
          include: {
            feedbackForm: { include: { questions: true } },
          },
        },
        feedback: true,
      },
    });

    const accessError = validateFeedbackTicketAccess(ticket, req.user.id);
    if (accessError) {
      return res.status(accessError.status).json({ message: accessError.message });
    }
    if (!ticket.event.feedbackForm) {
      return res.status(404).json({ message: "Feedback form not found for this event." });
    }

    const answerMap = new Map((answers || []).map((a) => [a.questionId, String(a.value || "").trim()]));

    for (const q of ticket.event.feedbackForm.questions) {
      const val = answerMap.get(q.id);
      if (q.isRequired && !val) {
        return res.status(400).json({ message: `Please answer required question: "${q.prompt}"` });
      }
      if (val && q.type === "RATING" && !/^[1-5]$/.test(val)) {
        return res.status(400).json({
          message: `Rating for "${q.prompt}" must be an integer between 1 and 5.`,
        });
      }
      if (val && q.type === "MULTIPLE_CHOICE") {
        const allowedOptions = Array.isArray(q.options) ? q.options : [];
        if (!allowedOptions.includes(val)) {
          return res.status(400).json({
            message: `Invalid option selected for "${q.prompt}".`,
          });
        }
      }
    }

    const validAnswers = ticket.event.feedbackForm.questions
      .filter((q) => answerMap.get(q.id))
      .map((q) => ({
        questionId: q.id,
        value: answerMap.get(q.id),
      }));

    if (validAnswers.length === 0) {
      return res.status(400).json({ message: "Please provide at least one answer." });
    }

    const response = await prisma.feedbackResponse.create({
      data: {
        ticketId: ticket.id,
        attendeeId: req.user.id,
        answers: {
          create: validAnswers,
        },
      },
      include: { answers: true },
    });

    return res.status(201).json({ response });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({ message: "Feedback has already been submitted for this ticket." });
    }
    console.error("submitFeedback error:", error);
    return res.status(500).json({ message: "Failed to submit feedback." });
  }
}

export async function sendFeedbackLinksNow(req, res) {
  try {
    const { eventId } = req.params;
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: { feedbackForm: { select: { id: true, isActive: true } } },
    });
    if (!event) return res.status(404).json({ message: "Event not found." });
    if (event.organizerId !== req.user.id) {
      return res.status(403).json({ message: "You do not own this event." });
    }
    if (!["PUBLISHED", "COMPLETED"].includes(event.status)) {
      return res.status(400).json({ message: "Only published or completed events can send feedback links." });
    }
    if (!event.feedbackForm || !event.feedbackForm.isActive) {
      return res.status(400).json({ message: "Create and save a feedback form for this event first." });
    }

    const result = await dispatchFeedbackLinks({ eventId, allowBeforeEnd: true });

    const [totalTickets, checkedInCount, alreadySentCount, alreadySubmittedCount] =
      await Promise.all([
        prisma.ticket.count({ where: { eventId } }),
        prisma.ticket.count({ where: { eventId, status: "CHECKED_IN" } }),
        prisma.ticket.count({ where: { eventId, status: "CHECKED_IN", feedbackLinkSentAt: { not: null } } }),
        prisma.ticket.count({ where: { eventId, status: "CHECKED_IN", feedback: { isNot: null } } }),
      ]);

    const message =
      result.sentCount > 0
        ? `Dispatched ${result.sentCount} feedback link(s) to checked-in attendees.`
        : `Dispatched 0 feedback link(s). (Total tickets: ${totalTickets}, Checked-in: ${checkedInCount}, Already sent: ${alreadySentCount}, Feedback submitted: ${alreadySubmittedCount})`;

    return res.json({
      message,
      diagnostics: {
        totalTickets,
        checkedInCount,
        alreadySentCount,
        alreadySubmittedCount,
      },
      ...result,
    });
  } catch (error) {
    console.error("sendFeedbackLinksNow error:", error);
    return res.status(500).json({ message: "Failed to dispatch feedback links." });
  }
}
