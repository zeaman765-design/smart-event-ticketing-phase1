import { Router } from "express";
import {
  listAllEvents,
  listUsers,
  testSmtpEmail,
  toggleUserActive,
  updateOrganizerStatus,
} from "../controllers/admin.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(authenticate, requireRole("ADMIN"));

router.get("/users", listUsers);
router.patch("/users/:id/organizer-status", updateOrganizerStatus);
router.patch("/users/:id/active", toggleUserActive);
router.get("/events", listAllEvents);
router.post("/test-email", testSmtpEmail);

export default router;
