import "dotenv/config";

const required = ["DATABASE_URL"];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || "development",
  clientUrl: process.env.CLIENT_URL || "http://localhost:5173",
  jwtSecret: process.env.JWT_SECRET || "dev-jwt-secret-change-in-production",
  qrSecret: process.env.QR_SECRET || "dev-qr-signing-secret-change-in-production",
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.SMTP_FROM || "Evently <noreply@evently.local>",
  },
  daraja: {
    baseUrl: process.env.DARAJA_BASE_URL || "https://sandbox.safaricom.co.ke",
    consumerKey: process.env.DARAJA_CONSUMER_KEY || "",
    consumerSecret: process.env.DARAJA_CONSUMER_SECRET || "",
    shortcode: process.env.DARAJA_SHORTCODE || "",
    passkey: process.env.DARAJA_PASSKEY || "",
    callbackUrl: process.env.DARAJA_CALLBACK_URL || "",
  },
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || "",
};
