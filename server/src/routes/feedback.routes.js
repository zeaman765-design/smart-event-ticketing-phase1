import { Router } from "express";
import {
  getEventFeedbackSummary,
  getFeedbackFormForTicket,
  sendFeedbackLinksNow,
  submitFeedback,
  upsertFeedbackForm,
} from "../controllers/feedback.controller.js";
import { authenticate, requireApprovedOrganizer } from "../middleware/auth.js";

const router = Router();

// Organizer feedback form & summary
router.post("/events/:eventId/form", authenticate, requireApprovedOrganizer, upsertFeedbackForm);
router.get("/events/:eventId/summary", authenticate, requireApprovedOrganizer, getEventFeedbackSummary);
router.post("/events/:eventId/send-links", authenticate, requireApprovedOrganizer, sendFeedbackLinksNow);

// Ticket owner feedback submission (ownership & check-in enforced in controller)
router.get("/tickets/:ticketId", authenticate, getFeedbackFormForTicket);
router.post("/tickets/:ticketId", authenticate, submitFeedback);

export default router;
