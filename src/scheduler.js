import cron from "node-cron";
import { checkEmails, getEmailDetails } from "./gmail.js";
import sendTelegramMessage from "./telegram.js";

const seenEmails = new Set();
const activeAlerts = new Map();

export const startScheduler = () => {

  // 🔥 Check new emails every 1 min
  cron.schedule("* * * * *", async () => {
    console.log("⏱ Checking emails...");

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

      // 🧠 Add to active alerts
      activeAlerts.set(msg.id, {
        lastAlertTime: Date.now()
      });
    }
  });

  // 🔁 Repeat alerts every 15 min
  cron.schedule("*/1 * * * *", async () => {
    for (let [id, alert] of activeAlerts.entries()) {
      const now = Date.now();

      // 15 min = 900000 ms
      if (now - alert.lastAlertTime >= 900000) {

        const email = await getEmailDetails(id);

        // 🔥 Check if email is read
        if (email.labelIds.includes("UNREAD")) {

          const headers = email.payload.headers;
          const subject = headers.find(h => h.name === "Subject")?.value;

          await sendTelegramMessage(
            `⏰ REMINDER: Unread Email\nSubject: ${subject}`
          );

          alert.lastAlertTime = now;

        } else {
          // ✅ Stop alerts if read
          activeAlerts.delete(id);
        }
      }
    }
  });
};