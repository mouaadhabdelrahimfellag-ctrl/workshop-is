import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { uploadsDir } from './db.js';
import { seedDatabase } from './seed.js';
import { authRouter } from './auth.js';
import { customersRouter } from './routes/customers.js';
import { repairsRouter } from './routes/repairs.js';
import { inventoryRouter } from './routes/inventory.js';
import { procurementRouter } from './routes/procurement.js';
import { billingRouter } from './routes/billing.js';
import { analyticsRouter } from './routes/analytics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

seedDatabase();

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(uploadsDir));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRouter);
app.use('/api', customersRouter);
app.use('/api', repairsRouter);
app.use('/api', inventoryRouter);
app.use('/api', procurementRouter);
app.use('/api', billingRouter);
app.use('/api', analyticsRouter);

// Serve built frontend in production if present
const clientDist = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDist));

app.use((err, _req, res, _next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

const PORT = Number(process.env.PORT || 3001);

if (process.argv[1] && process.argv[1].endsWith('index.js')) {
  app.listen(PORT, () => {
    console.log(`HeavyTorque Workshop API running on http://localhost:${PORT}`);
  });
}

export { app };
