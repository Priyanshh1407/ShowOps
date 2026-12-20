const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const healthRoutes = require('./routes/health');
const showRoutes = require('./routes/shows');
const equipmentRoutes = require('./routes/equipment');
const cueRoutes = require('./routes/cues');
const runbookRoutes = require('./routes/runbooks');
const incidentRoutes = require('./routes/incidents');
const reportRoutes = require('./routes/report');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const { parseOrigins } = require('./config/cors');

// Builds the Express app without listening, so Supertest can drive it directly.
const app = express();

app.use(cors({ origin: parseOrigins(process.env.CLIENT_ORIGIN) }));
app.use(express.json({ limit: '100kb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.use('/api/health', healthRoutes);
// Each router declares its full paths (e.g. /shows/:id/equipment and /equipment/:id).
app.use(
  '/api',
  showRoutes,
  equipmentRoutes,
  cueRoutes,
  runbookRoutes,
  incidentRoutes,
  reportRoutes,
);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
