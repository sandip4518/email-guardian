import cron from "node-cron";
import { checkEmails, getEmailDetails } from "./gmail.js";
import sendTelegramMessage from "./telegram.js";

const seenEmails = new Set();
const activeAlerts = new Map();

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

export const startScheduler = () => {

  // 🔥 Check new emails every 1 min
  cron.schedule("* * * * *", async () => {
    console.log("⏱ Checking emails...");

    const messages = await checkEmails();

    for (let msg of messages) {
      if (seenEmails.has(msg.id)) continue;

      const email = await getEmailDetails(msg.id);

      const labels = email.labelIds || [];

      // 🚫 Skip Promotional or Social emails
      if (labels.includes("CATEGORY_PROMOTIONS") || labels.includes("CATEGORY_SOCIAL")) {
        console.log(`⏩ Skipping promotional/social email: ${msg.id}`);
        seenEmails.add(msg.id); // Mark as seen so we don't check again
        continue;
      }

      // 🚫 Skip emails that are ALREADY READ (don't have UNREAD label)
      if (!labels.includes("UNREAD")) {
        console.log(`✅ Skipping already-read email: ${msg.id}`);
        seenEmails.add(msg.id);
        continue;
      }

      const headers = email.payload.headers;
      const from = escapeHTML(headers.find(h => h.name === "From")?.value);
      const subject = escapeHTML(headers.find(h => h.name === "Subject")?.value);
      const snippet = escapeHTML(email.snippet || "No preview available.");
      const gmailLink = `https://mail.google.com/mail/u/0/#inbox/${email.threadId}`;

      console.log(`📩 New Priority Email from ${from}`);
      
      const formattedMessage = `
<b>📩 New Priority Email</b>
<b>From:</b> ${from}
<b>Subject:</b> ${subject}

<i>${snippet}</i>

<a href="${gmailLink}">👉 Open in Gmail</a>
      `.trim();

      const sent = await sendTelegramMessage(formattedMessage);

      if (sent) {
        seenEmails.add(msg.id);
      } else {
        console.warn(`⚠️ Failed to send notification for email ${msg.id}. Will try again next minute.`);
      }

      // 🧠 Add to active alerts tracker for the 15-min nag loop
      activeAlerts.set(msg.id, {
        lastAlertTime: Date.now(),
        subject,
        gmailLink
      });
    }
  });

  // 🔁 Reminder Loop: Every 1 minute, check for unread emails older than 15 mins
  cron.schedule("* * * * *", async () => {
    for (let [id, alert] of activeAlerts.entries()) {
      const now = Date.now();

      // 15 min = 900,000 ms
      if (now - alert.lastAlertTime >= 900000) {

        try {
          const email = await getEmailDetails(id);

          // 🔥 Only remind if it's still UNREAD
          if (email.labelIds.includes("UNREAD")) {
            console.log(`⏰ Nagging for unread email: ${alert.subject}`);
            
            const reminderMsg = `
<b>⏰ REMINDER: Unread Email</b>
<b>Subject:</b> ${alert.subject}

<a href="${alert.gmailLink}">👉 Open in Gmail</a>
            `.trim();

            const sent = await sendTelegramMessage(reminderMsg);

            if (sent) {
              alert.lastAlertTime = now; // Reset timer for next 15-min nag
            } else {
              console.warn(`⚠️ Failed to send reminder for email ${id}. Will retry shortly.`);
            }
          } else {
            // ✅ Email was read! Stop nagging.
            console.log(`✅ Email ${id} marked as read. Stopping alerts.`);
            activeAlerts.delete(id);
          }
        } catch (error) {
          console.error(`Error checking email ${id} status:`, error.message);
          // If message is deleted or inaccessible, stop alerts
          activeAlerts.delete(id);
        }
      }
    }
  });
};