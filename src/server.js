import express from "express";
import dotenv from "dotenv";
import sendTelegramMessage from "./telegram.js";
import { checkEmails, getEmailDetails } from "./gmail.js";
import { startScheduler } from "./scheduler.js";

dotenv.config();

const app = express();
app.use(express.json());

const seenEmails = new Set();

// Health route
app.get("/", (req, res) => {
  res.send("Email Guardian is running 🚀");
});

// Test Telegram
app.get("/test-alert", async (req, res) => {
  await sendTelegramMessage("🚨 Test Alert: System working!");
  res.send("Alert sent!");
});

const escapeHTML = (text) => {
  if (!text) return "";
  return text.replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
};

// 🔥 Gmail Check Route (Manual Trigger)
app.get("/check-email", async (req, res) => {
  const messages = await checkEmails();

  for (let msg of messages) {
    if (seenEmails.has(msg.id)) continue;

    const email = await getEmailDetails(msg.id);

    const labels = email.labelIds || [];
    if (labels.includes("CATEGORY_PROMOTIONS") || labels.includes("CATEGORY_SOCIAL") || !labels.includes("UNREAD")) {
      seenEmails.add(msg.id);
      continue;
    }

    const headers = email.payload.headers;
    const from = escapeHTML(headers.find(h => h.name === "From")?.value);
    const subject = escapeHTML(headers.find(h => h.name === "Subject")?.value);
    const gmailLink = `https://mail.google.com/mail/u/0/#inbox/${email.threadId}`;

    const formattedMessage = `
<b>📩 Manual Check: Priority Email</b>
<b>From:</b> ${from}
<b>Subject:</b> ${subject}

<a href="${gmailLink}">👉 Open in Gmail</a>
    `.trim();

    await sendTelegramMessage(formattedMessage);

    seenEmails.add(msg.id);
  }

  res.send("Checked new priority emails.");
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log("🚀 Starting Email Guardian Scheduler...");
  startScheduler();
});