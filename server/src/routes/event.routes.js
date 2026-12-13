import { Router } from "express";
import {
  addTicketType,
  assignGateStaff,
  cancelEvent,
  createEvent,
  createPromoCode,
  deleteDraftEvent,
  exportEventCsv,
  getEventDetails,
  getOrganizerDashboard,
  listEventTicketsForOrganizer,
  listGateStaffUsers,
  listMyEvents,
  listPublishedEvents,
  publishEvent,
  refundEventTicket,
  removeGateStaff,
  togglePromoCode,
  updateEvent,
  validatePromoCode,
} from "../controllers/event.controller.js";
import { authenticate, requireApprovedOrganizer, requireRole } from "../middleware/auth.js";

const router = Router();

// Public event browsing
router.get("/", listPublishedEvents);

// Organizer routes (must be before /:id)
router.get("/organizer/mine", authenticate, requireApprovedOrganizer, listMyEvents);
router.get("/organizer/dashboard", authenticate, requireApprovedOrganizer, getOrganizerDashboard);
router.get("/organizer/gate-staff", authenticate, requireApprovedOrganizer, listGateStaffUsers);
router.post("/", authenticate, requireApprovedOrganizer, createEvent);
router.put("/:id", authenticate, requireApprovedOrganizer, updateEvent);
router.post("/:id/publish", authenticate, requireApprovedOrganizer, publishEvent);
router.post("/:id/cancel", authenticate, requireApprovedOrganizer, cancelEvent);
router.post("/:id/ticket-types", authenticate, requireApprovedOrganizer, addTicketType);
router.post("/:id/staff", authenticate, requireApprovedOrganizer, assignGateStaff);
router.delete("/:id/staff/:userId", authenticate, requireApprovedOrganizer, removeGateStaff);
router.get("/:id/export-csv", authenticate, requireApprovedOrganizer, exportEventCsv);
router.get("/:id/tickets", authenticate, requireApprovedOrganizer, listEventTicketsForOrganizer);
router.post("/:id/tickets/:ticketId/refund", authenticate, requireApprovedOrganizer, refundEventTicket);
router.post("/:id/promo-codes", authenticate, requireApprovedOrganizer, createPromoCode);
router.post("/:id/promo-codes/:promoId/toggle", authenticate, requireApprovedOrganizer, togglePromoCode);
router.post("/:id/validate-promo", validatePromoCode);
router.delete("/:id", authenticate, requireRole("ORGANIZER", "ADMIN"), deleteDraftEvent);

// Public event details
router.get("/:id", getEventDetails);

export default router;
