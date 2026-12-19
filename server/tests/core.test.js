import test from "node:test";
import assert from "node:assert/strict";
import { generateTicketCode, signQrToken, verifyQrToken } from "../src/services/qr.service.js";
import { calculateDiscountedTotal } from "../src/controllers/order.controller.js";
import { validateFeedbackTicketAccess } from "../src/controllers/feedback.controller.js";
import { isTransientDbError, prisma, withReadReconnect } from "../src/config/prisma.js";

test("QR service generates unique ticket codes and signs/verifies tokens without PII", () => {
  const code1 = generateTicketCode();
  const code2 = generateTicketCode();

  assert.match(code1, /^EVT-[A-F0-9]{8}$/);
  assert.notEqual(code1, code2);

  const token = signQrToken(code1);
  assert.equal(token.includes("@"), false);
  assert.deepEqual(verifyQrToken(token), { valid: true, ticketCode: code1 });
});

test("QR service rejects tampered, malformed, or empty tokens", () => {
  const code = generateTicketCode();
  const token = signQrToken(code);
  const tampered = token.slice(0, -1) + (token.endsWith("0") ? "1" : "0");

  assert.deepEqual(verifyQrToken(tampered), { valid: false, ticketCode: null });
  assert.deepEqual(verifyQrToken("not-a-valid-token"), { valid: false, ticketCode: null });
  assert.deepEqual(verifyQrToken(""), { valid: false, ticketCode: null });
  assert.deepEqual(verifyQrToken(null), { valid: false, ticketCode: null });
});

test("Promo discount calculation handles PERCENTAGE, FIXED, and zero floor", () => {
  assert.equal(calculateDiscountedTotal(1000, null), 1000);
  assert.equal(
    calculateDiscountedTotal(1000, { discountType: "PERCENTAGE", discountValue: 20 }),
    800
  );
  assert.equal(
    calculateDiscountedTotal(1000, { discountType: "FIXED", discountValue: 250 }),
    750
  );
  assert.equal(
    calculateDiscountedTotal(100, { discountType: "FIXED", discountValue: 500 }),
    0
  );
});

test("Feedback rating regex accepts 1-5 integers and rejects invalid values", () => {
  const isValidRating = (val) => /^[1-5]$/.test(String(val));
  assert.equal(isValidRating("1"), true);
  assert.equal(isValidRating("5"), true);
  assert.equal(isValidRating("0"), false);
  assert.equal(isValidRating("6"), false);
  assert.equal(isValidRating("2.5"), false);
  assert.equal(isValidRating("abc"), false);
});

test("Feedback ticket access distinguishes missing ticket (404) from wrong account (403)", () => {
  assert.deepEqual(validateFeedbackTicketAccess(null, "user-1"), {
    status: 404,
    message: "Ticket not found.",
  });

  const wrongOwner = validateFeedbackTicketAccess(
    { id: "t-1", attendeeId: "attendee-1", status: "CHECKED_IN", feedback: null },
    "organizer-1"
  );
  assert.equal(wrongOwner?.status, 403);
  assert.match(wrongOwner?.message || "", /different account/i);

  const notCheckedIn = validateFeedbackTicketAccess(
    { id: "t-1", attendeeId: "attendee-1", status: "VALID", feedback: null },
    "attendee-1"
  );
  assert.equal(notCheckedIn?.status, 403);

  const alreadySubmitted = validateFeedbackTicketAccess(
    { id: "t-1", attendeeId: "attendee-1", status: "CHECKED_IN", feedback: { id: "fb-1" } },
    "attendee-1"
  );
  assert.equal(alreadySubmitted?.status, 409);

  assert.equal(
    validateFeedbackTicketAccess(
      { id: "t-1", attendeeId: "attendee-1", status: "CHECKED_IN", feedback: null },
      "attendee-1"
    ),
    null
  );
});

test("Feedback ticket routes allow any authenticated user so ownership check handles GATE_STAFF", async () => {
  const { default: feedbackRouter } = await import("../src/routes/feedback.routes.js");
  const ticketLayers = feedbackRouter.stack.filter(
    (layer) => layer.route && layer.route.path === "/tickets/:ticketId"
  );
  assert.equal(ticketLayers.length, 2);
  for (const layer of ticketLayers) {
    const middlewareNames = layer.route.stack.map((s) => s.name);
    assert.equal(middlewareNames.includes("authenticate"), true);
    assert.equal(middlewareNames.some((n) => n === "" || n === "requireRole"), false);
  }
});

test("BUG-01/BUG-05 regression: withReadReconnect recovers once on transient P1017 and does not mask real errors", async () => {
  assert.equal(isTransientDbError({ code: "P1017", message: "Server has closed the connection." }), true);
  assert.equal(isTransientDbError({ code: "P2002", message: "Unique constraint failed" }), false);

  const originalConnect = prisma.$connect;
  let connectCalls = 0;
  prisma.$connect = async () => {
    connectCalls += 1;
  };

  try {
    let attempts = 0;
    const recovered = await withReadReconnect(async () => {
      attempts += 1;
      if (attempts === 1) {
        const err = new Error("Server has closed the connection.");
        err.code = "P1017";
        throw err;
      }
      return "ok";
    });
    assert.equal(recovered, "ok");
    assert.equal(attempts, 2);
    assert.equal(connectCalls, 1);

    // Non-transient error must not be retried or hidden
    let realAttempts = 0;
    await assert.rejects(
      () =>
        withReadReconnect(async () => {
          realAttempts += 1;
          const err = new Error("Constraint error");
          err.code = "P2002";
          throw err;
        }),
      /Constraint error/
    );
    assert.equal(realAttempts, 1);
  } finally {
    prisma.$connect = originalConnect;
  }
});
