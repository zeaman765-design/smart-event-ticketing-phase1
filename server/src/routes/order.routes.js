import { Router } from "express";
import {
  confirmDemoPayment,
  createOrder,
  listMyTickets,
  mpesaCallbackWebhook,
  startMpesaStkPush,
  transferTicket,
} from "../controllers/order.controller.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

// Public webhook endpoint for Daraja STK Push callback (verified via PAYMENT_WEBHOOK_SECRET)
router.post("/mpesa/callback", mpesaCallbackWebhook);

router.use(authenticate, requireRole("ATTENDEE", "ORGANIZER", "ADMIN"));

router.post("/", createOrder);
router.post("/:id/demo-pay", confirmDemoPayment);
router.post("/:id/mpesa-stk", startMpesaStkPush);
router.get("/my-tickets", listMyTickets);
router.post("/tickets/:ticketId/transfer", transferTicket);

export default router;
