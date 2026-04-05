import { google } from "googleapis";
import fs from "fs";
import readline from "readline";

const SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"];
const TOKEN_PATH = "token.json";

// Load credentials
const credentials = JSON.parse(fs.readFileSync("credentials.json"));
const { client_id, client_secret, redirect_uris } = credentials.installed;

const oAuth2Client = new google.auth.OAuth2(
  client_id,
  client_secret,
  redirect_uris[0]
);

// Get new token
const getNewToken = () => {
  return new Promise((resolve, reject) => {
    const authUrl = oAuth2Client.generateAuthUrl({
      access_type: "offline",
      scope: SCOPES,
    });

    console.log("Authorize this app by visiting this URL:\n", authUrl);

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question("Enter the code from that page here: ", (code) => {
      rl.close();

      oAuth2Client.getToken(code, (err, token) => {
        if (err) return reject(err);

        oAuth2Client.setCredentials(token);
        fs.writeFileSync(TOKEN_PATH, JSON.stringify(token));
        resolve(oAuth2Client);
      });
    });
  });
};

// Load token or generate new one
const authorize = async () => {
  if (fs.existsSync(TOKEN_PATH)) {
    const token = JSON.parse(fs.readFileSync(TOKEN_PATH));
    oAuth2Client.setCredentials(token);
    return oAuth2Client;
  } else {
    return await getNewToken();
  }
};

// Gmail instance
const getGmail = async () => {
  const auth = await authorize();
  return google.gmail({ version: "v1", auth });
};

// Get emails
export const checkEmails = async () => {
  const gmail = await getGmail();

  const res = await gmail.users.messages.list({
    userId: "me",
    maxResults: 5,
  });

  return res.data.messages || [];
};

// Get email details
export const getEmailDetails = async (messageId) => {
  const gmail = await getGmail();

  const res = await gmail.users.messages.get({
    userId: "me",
    id: messageId,
  });

  return res.data;
};