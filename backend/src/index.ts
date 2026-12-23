import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import routes from './routes';
import { simulatedDelay } from './middleware/delay';
import { seedDefaultData } from './data/seedData';
import masterData from './data/masterData.json';

dotenv.config();

// ── Validate masterData at startup ─────────────────────────────────────────
// Imported (not read from disk) so a bundled build carries the data inline
// instead of shipping it as a separate, plainly readable JSON file.
let masterDataStats = { brands: 0, products: 0, dataLoaded: false };
try {
  const md: { items?: Array<{ brand: string; forecastUnit: string }> } = masterData;
  if (!md.items || !Array.isArray(md.items) || md.items.length === 0) {
    console.error('❌ FATAL: masterData.json has no items array. Check the file.');
    process.exit(1);
  }
  const brands = new Set(md.items.map((i) => i.brand));
  const products = new Set(md.items.map((i) => i.forecastUnit));
  masterDataStats = { brands: brands.size, products: products.size, dataLoaded: true };
  console.log(`✅ masterData.json loaded: ${md.items.length} items, ${brands.size} brands, ${products.size} products`);
} catch (err: any) {
  console.error('❌ FATAL: Could not read/parse masterData.json:', err.message);
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Simulated latency (300ms) for realistic UX as per spec
app.use(simulatedDelay(300));

// API routes
app.use('/api', routes);

// Health check at /health AND /api/health
const healthHandler = (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'demand-planner-backend',
    timestamp: new Date().toISOString(),
    dataLoaded: masterDataStats.dataLoaded,
    brands: masterDataStats.brands,
    products: masterDataStats.products,
  });
};
app.get('/health', healthHandler);
app.get('/api/health', healthHandler);

// Serve the production frontend
const FRONTEND_DIST = path.resolve(__dirname, '../../frontend/dist');

app.use(express.static(FRONTEND_DIST));

// Support React Router browser navigation and page refreshes
app.get('*', (req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api/')) {
    return next();
  }

  res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
});

// Error handling
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled server error:', err);
  const status = err.statusCode || 500;
  res.status(status).json({
    error: err.message || 'Internal server error',
  });
});

seedDefaultData().catch((err) => console.error('Failed to seed default data:', err));

app.listen(PORT, () => {
  console.log(`🚀 Demand Planner Backend running on http://localhost:${PORT}`);
  console.log(`   Health: http://localhost:${PORT}/api/health`);
  console.log(`   Frontend proxy: http://localhost:3000`);
});

