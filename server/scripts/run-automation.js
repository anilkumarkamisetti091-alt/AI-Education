// Run the automation once, right now (great for the live demo):
//   npm run send-reports            -> weekly AI reports to parents
//   npm run send-alerts             -> falling scores / low activity / weak topic alerts
// Add  -- --force  to send again even if it was already sent this week.
require('dotenv').config({ quiet: true });
const { runWeeklyReports, runAlerts } = require('../services/automation');

const job = process.argv[2];
const force = process.argv.includes('--force');
const fn = job === 'alerts' ? runAlerts : runWeeklyReports;
fn({ force }).then((r) => { console.log(JSON.stringify(r, null, 2)); process.exit(0); })
  .catch((e) => { console.error(e); process.exit(1); });
