import express from "express";
import dotenv from "dotenv";
import sendTelegramMessage from "./telegram.js";
import { checkEmails, getEmailDetails } from "./gmail.js";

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

// 🔥 Gmail Check Route
app.get("/check-email", async (req, res) => {
  const messages = await checkEmails();

  for (let msg of messages) {
    if (seenEmails.has(msg.id)) continue;

    const email = await getEmailDetails(msg.id);

    const headers = email.payload.headers;
    const from = headers.find(h => h.name === "From")?.value;
    const subject = headers.find(h => h.name === "Subject")?.value;

    await sendTelegramMessage(
      `📩 New Email\nFrom: ${from}\nSubject: ${subject}`
    );

    seenEmails.add(msg.id);
  }

  res.send("Checked new emails only");
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});