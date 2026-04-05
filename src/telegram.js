const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends a message to Telegram with retry logic and exponential backoff
 * @param {string} message - The message to send
 * @param {number} retries - Number of retry attempts (default: 3)
 * @returns {Promise<boolean>} - Returns true if sent successfully, false otherwise
 */
const sendTelegramMessage = async (message, retries = 3) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    console.error("❌ Telegram configuration missing (TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID)");
    return false;
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
          parse_mode: "HTML",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(`Telegram API Error: ${data.description || response.statusText}`);
      }

      console.log("Telegram response ✅", data);
      return true; // Success
    } catch (error) {
      // Check for network errors or specific causes from undici/node fetch
      const isNetworkError = 
        error.code === 'UND_ERR_CONNECT_TIMEOUT' || 
        error.errno === -3008 || // ENOTFOUND
        error.name === 'AbortError' ||
        error.message.includes('fetch failed');

      console.error(`⚠️ Telegram Attempt ${attempt} failed: ${error.message}`);
      
      if (error.cause) {
        console.error(`   Cause: ${error.cause.code || error.cause.message || error.cause}`);
      }

      const canRetry = attempt < retries;
      if (canRetry && isNetworkError) {
        const delay = Math.pow(2, attempt) * 1000; // Exponential backoff (1s, 2s, 4s...)
        console.log(`📡 Retrying in ${delay}ms...`);
        await sleep(delay);
      } else {
        console.error("❌ Final Telegram send failure after all retries.");
        return false;
      }
    }
  }
  return false;
};

export default sendTelegramMessage;