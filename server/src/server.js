require('dotenv').config({ quiet: true });

const app = require('./app');
const { connectDB } = require('./config/db');

const PORT = Number(process.env.PORT) || 4000;

async function start() {
  try {
    await connectDB(process.env.MONGODB_URI);
    console.log('MongoDB connected');
  } catch (err) {
    console.error('Could not connect to MongoDB:', err.message);
    process.exit(1);
  }
  app.listen(PORT, () => console.log(`ShowOps API on http://localhost:${PORT}/api`));
}

start();
