import crypto from "crypto";
import QRCode from "qrcode";
import { env } from "../config/env.js";

export function generateTicketCode() {
  const random = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `EVT-${random}`;
}

export function signQrToken(ticketCode) {
  const hmac = crypto
    .createHmac("sha256", env.qrSecret)
    .update(ticketCode)
    .digest("hex")
    .slice(0, 24);
  return `${ticketCode}.${hmac}`;
}

export function verifyQrToken(qrToken) {
  if (!qrToken || typeof qrToken !== "string") {
    return { valid: false, ticketCode: null };
  }

  const parts = qrToken.trim().split(".");
  if (parts.length !== 2) {
    return { valid: false, ticketCode: null };
  }

  const [ticketCode, providedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", env.qrSecret)
    .update(ticketCode)
    .digest("hex")
    .slice(0, 24);

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, ticketCode: null };
  }

  return { valid: true, ticketCode };
}

export async function generateQrDataUrl(qrToken) {
  return QRCode.toDataURL(qrToken, {
    width: 240,
    margin: 2,
    color: {
      dark: "#111111",
      light: "#ffffff",
    },
  });
}
