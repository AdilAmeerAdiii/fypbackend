const { config, configProblems } = require('./config');
const { createApp } = require('./app');
const { connectDatabase, disconnectDatabase, explainDatabaseError } = require('./db');

const RETRY_SECONDS = 15;

const problems = configProblems();
if (problems.length) {
  console.error('Cannot start, backend/.env needs fixing:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

const server = createApp().listen(config.port, () => {
  console.log(`Pathivox API listening on http://localhost:${config.port}`);
});
server.on('error', (err) => {
  console.error(
    err.code === 'EADDRINUSE'
      ? `Port ${config.port} is already in use: is the backend already running in another window?`
      : err.message,
  );
  process.exit(1);
});

// Keeps trying, so fixing Atlas (e.g. allowing this IP) needs no restart.
// Until connected, sign-up and login answer 503 DATABASE_UNAVAILABLE.
async function connectUntilConnected() {
  for (;;) {
    try {
      console.log('Connecting to MongoDB...');
      await connectDatabase(config.mongoUri, config.mongoDbName);
      console.log(`Connected to database "${config.mongoDbName}". Ready.`);
      return;
    } catch (err) {
      console.error(`MongoDB: ${explainDatabaseError(err)}`);
      console.error(`Trying again in ${RETRY_SECONDS} seconds...`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_SECONDS * 1000));
    }
  }
}
connectUntilConnected();

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.log('Shutting down...');
    server.close();
    disconnectDatabase().finally(() => process.exit(0));
  });
}
