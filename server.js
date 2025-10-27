require("dotenv").config();
const express = require("express");
const { google } = require("googleapis");
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(__dirname));

// Google Sheets setup
const auth = new google.auth.GoogleAuth({
  credentials: {
    client_email: process.env.GOOGLE_CLIENT_EMAIL,
    private_key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
  },
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});

const SPREADSHEET_ID = process.env.GOOGLE_SHEET_ID;
const SHEET_NAME = "Sheet1";

let lastQuestion = null;
let winnersSet = new Set(); // Keeps track of departments that have won

async function getScores() {
  const client = await auth.getClient();
  const sheets = google.sheets({ version: "v4", auth: client });

  // Read department, bid, balance, score
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${SHEET_NAME}!A2:D`,
  });

  // Read dropdown (current question)
  const dropdownRes = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${SHEET_NAME}!F2`,
  });

  const rows = res.data.values;
  const questionValue = dropdownRes.data.values?.[0]?.[0];
  const currentQuestion = parseInt(questionValue);

  if (!rows || rows.length === 0) return [];

  let scores = rows.map(([department, bidding, balance, score]) => ({
    department: department || "",
    bidding: parseFloat(bidding) || 0,
    balance: parseFloat(balance) || 5000,
    score: parseFloat(score) || 0,
  }));

  // ✅ Always sort for live updates
  scores.sort((a, b) => b.score - a.score);

  // ✅ Update balances/scores when a new question starts
  if (currentQuestion && currentQuestion !== lastQuestion) {
    console.log(`🧮 New Question Detected: ${currentQuestion}`);

    if (currentQuestion === 1) {
      // Reset for new game
      winnersSet.clear();
      scores = scores.map((team) => ({
        ...team,
        balance: 5000,
        bidding: 0,
        score: 0,
      }));
      console.log("🔄 Game Reset: All balances = 5000, scores = 0");
    } else {
      // Find team with highest bid
      const winner = scores.reduce((prev, curr) =>
        curr.bidding > prev.bidding ? curr : prev
      );

      console.log(`🏆 Winner: ${winner.department} (Bid: ${winner.bidding})`);

      // Add to winners list
      winnersSet.add(winner.department);

      // Update balances and scores
      scores = scores.map((team) => {
        if (team.department === winner.department) {
          return {
            ...team,
            balance: Math.max(0, team.balance - team.bidding),
            bidding: 0,
            score: team.score + 100,
          };
        } else {
          const hasWonBefore = winnersSet.has(team.department);
          return {
            ...team,
            balance: hasWonBefore ? team.balance : 5000,
            bidding: 0,
          };
        }
      });
    }

    // Write updates back to sheet
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!B2:D`,
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: scores.map((team) => [team.bidding, team.balance, team.score]),
      },
    });

    lastQuestion = currentQuestion;
  }

  // ✅ Return live updated scores for UI
  return scores;
}

app.get("/leaderboard", async (req, res) => {
  try {
    const data = await getScores();
    res.json(data);
  } catch (error) {
    console.error("❌ Error fetching leaderboard:", error);
    res.status(500).send("Error fetching leaderboard.");
  }
});

app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
});
