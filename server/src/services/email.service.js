import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { generateQrDataUrl } from "./qr.service.js";

function isSmtpConfigured() {
  return Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
}

function createTransporter() {
  return nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendTicketConfirmationEmail({ to, fullName, event, tickets }) {
  if (!isSmtpConfigured()) {
    console.log(
      `[EMAIL DEMO MODE] Would send ${tickets.length} ticket(s) for "${event.title}" to ${to} (${tickets
        .map((t) => t.ticketCode)
        .join(", ")})`
    );
    return { sent: false, mode: "demo-console" };
  }

  try {
    const transporter = createTransporter();

    const attachments = [];
    const ticketListItems = [];

    for (const t of tickets) {
      const cid = `qr-${t.ticketCode}@evently`;
      let imgTag = "";
      try {
        const dataUrl = await generateQrDataUrl(t.qrToken);
        const base64 = dataUrl.split(",")[1];
        if (base64) {
          attachments.push({
            filename: `${t.ticketCode}.png`,
            content: Buffer.from(base64, "base64"),
            cid,
          });
          imgTag = `<div style="margin-top:8px;"><img src="cid:${cid}" alt="QR code for ${escapeHtml(t.ticketCode)}" width="160" height="160" /></div>`;
        }
      } catch (qrErr) {
        console.error(`Failed to generate QR attachment for ${t.ticketCode}:`, qrErr.message);
      }

      ticketListItems.push(
        `<li style="margin-bottom:14px;"><strong>${escapeHtml(t.ticketCode)}</strong> (${escapeHtml(
          t.ticketType?.name || "Ticket"
        )})${imgTag}</li>`
      );
    }

    const info = await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject: `Your tickets for ${event.title}`,
      html: `
        <p>Hi ${escapeHtml(fullName)},</p>
        <p>Your payment is confirmed! Here are your tickets for <strong>${escapeHtml(
          event.title
        )}</strong> at ${escapeHtml(event.venue)}:</p>
        <ul style="list-style:none;padding-left:0;">${ticketListItems.join("")}</ul>
        <p>You can also log in to your Evently dashboard ("My Tickets") to view your QR codes for gate entry.</p>
      `,
      attachments,
    });

    return { sent: true, mode: "smtp", messageId: info.messageId };
  } catch (error) {
    console.error("Failed to send confirmation email:", error.message);
    return { sent: false, mode: "error", error: error.message };
  }
}

export async function sendTestEmail({ to }) {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      mode: "demo-console",
      message: "SMTP is not configured in server/.env.",
    };
  }

  const recipient = String(to || env.smtp.user).trim();
  const transporter = createTransporter();
  await transporter.verify();

  const info = await transporter.sendMail({
    from: env.smtp.from,
    to: recipient,
    subject: "Evently — SMTP Delivery Test",
    html: `
      <p>Hello,</p>
      <p>This is a test email from your <strong>Smart Event Ticketing Portal (Evently)</strong> confirming that Gmail SMTP delivery is working.</p>
      <p>Timestamp: ${new Date().toISOString()}</p>
    `,
  });

  return {
    sent: true,
    mode: "smtp",
    to: recipient,
    messageId: info.messageId,
  };
}

export async function sendPasswordResetEmail({ to, fullName, resetUrl }) {
  if (!isSmtpConfigured()) {
    console.log(`[EMAIL DEMO MODE] Password reset requested for ${to}.`);
    return { sent: false, mode: "demo-console" };
  }

  try {
    const transporter = createTransporter();
    const info = await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject: "Evently — Password Reset Request",
      html: `
        <p>Hi ${escapeHtml(fullName)},</p>
        <p>We received a request to reset your Evently password. Click the link below to set a new password (valid for 30 minutes):</p>
        <p><a href="${escapeHtml(resetUrl)}">${escapeHtml(resetUrl)}</a></p>
        <p>If you did not request this, you can safely ignore this email.</p>
      `,
    });

    return { sent: true, mode: "smtp", messageId: info.messageId };
  } catch (error) {
    console.error("Failed to send password reset email:", error.message);
    return { sent: false, mode: "error", error: error.message };
  }
}

export async function sendEventNotificationEmail({ to, fullName, event, changeType }) {
  if (!isSmtpConfigured()) {
    console.log(`[EMAIL DEMO MODE] Event ${changeType} alert for "${event.title}" to ${to}.`);
    return { sent: false, mode: "demo-console" };
  }

  try {
    const transporter = createTransporter();
    const isCancelled = changeType === "CANCELLED";
    const subject = isCancelled
      ? `Event Cancelled: ${event.title}`
      : `Event Updated: ${event.title}`;

    const info = await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject,
      html: `
        <p>Hi ${escapeHtml(fullName)},</p>
        <p>This is an update regarding <strong>${escapeHtml(event.title)}</strong>.</p>
        ${
          isCancelled
            ? `<p style="color:#b91c1c;"><strong>Status: CANCELLED.</strong> The organizer has cancelled this event.</p>`
            : `<p>The event details have been updated:</p>
               <ul>
                 <li><strong>Venue:</strong> ${escapeHtml(event.venue)}</li>
                 <li><strong>Starts:</strong> ${new Date(event.startsAt).toLocaleString()}</li>
                 <li><strong>Ends:</strong> ${new Date(event.endsAt).toLocaleString()}</li>
               </ul>`
        }
        <p>You can view your tickets anytime in your Evently dashboard ("My Tickets").</p>
      `,
    });

    return { sent: true, mode: "smtp", messageId: info.messageId };
  } catch (error) {
    console.error("Failed to send event notification email:", error.message);
    return { sent: false, mode: "error", error: error.message };
  }
}

export async function sendFeedbackLinkEmail({ to, fullName, event, feedbackUrl }) {
  if (!isSmtpConfigured()) {
    console.log(`[EMAIL DEMO MODE] Feedback link for "${event.title}" to ${to}: ${feedbackUrl}`);
    return { sent: false, mode: "demo-console" };
  }

  try {
    const transporter = createTransporter();
    const info = await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject: `Share your feedback: ${event.title}`,
      html: `
        <p>Hi ${escapeHtml(fullName)},</p>
        <p>Thank you for attending <strong>${escapeHtml(event.title)}</strong>!</p>
        <p>Please take a moment to share your feedback using your one-time link below:</p>
        <p><a href="${escapeHtml(feedbackUrl)}">${escapeHtml(feedbackUrl)}</a></p>
      `,
    });

    return { sent: true, mode: "smtp", messageId: info.messageId };
  } catch (error) {
    console.error("Failed to send feedback link email:", error.message);
    return { sent: false, mode: "error", error: error.message };
  }
}
