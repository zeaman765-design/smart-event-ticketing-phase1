import { Router } from "express";
import {
  getOfflineCache,
  listAssignedEvents,
  scanOrLookupTicket,
  searchEventTickets,
  syncOfflineScans,
} from "../controllers/gate.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate, requireRole("GATE_STAFF"));

router.get("/events", listAssignedEvents);
router.get("/events/:eventId/search", searchEventTickets);
router.get("/events/:eventId/offline-cache", getOfflineCache);
router.post("/events/:eventId/sync-offline", syncOfflineScans);
router.post("/events/:eventId/scan", scanOrLookupTicket);

export default router;
