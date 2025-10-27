// server.js
const express = require('express');
const fs = require('fs');
const xlsx = require('xlsx');
const chokidar = require('chokidar');
const cors = require('cors');

const app = express();
app.use(cors());

let leaderboard = [];

const readExcel = () => {
  const workbook = xlsx.readFile('scores.xlsx');
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const jsonData = xlsx.utils.sheet_to_json(sheet);
  leaderboard = jsonData; // expects [{Team: 'Team A', Score: 10}, ...]
};

readExcel();

// Watch the Excel file for changes
chokidar.watch('scores.xlsx').on('change', () => {
  console.log('Excel file changed, updating leaderboard...');
  readExcel();
});

app.get('/leaderboard', (req, res) => {
  res.json(leaderboard);
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
