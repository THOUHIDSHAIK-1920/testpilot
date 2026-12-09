import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import { ensureDirs, ENV_DEFAULTS, PATHS } from './config';
import { initDatabase } from './db/init';
import { apiRouter } from './routes/apiRouter';

ensureDirs();
initDatabase();

const app = express();

app.use(
  cors({
    origin: ENV_DEFAULTS.corsOrigin === '*' ? true : ENV_DEFAULTS.corsOrigin.split(','),
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));

// Serve captured visual screenshots, diff PNGs, and run failure artifacts
app.use('/artifacts', express.static(PATHS.artifactsDir));

// Mount framework REST APIs
app.use('/api', apiRouter);

// Global JSON error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Backend Error]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

const server = app.listen(ENV_DEFAULTS.port, () => {
  console.log(`[Backend] CineTest AI Platform API listening on http://127.0.0.1:${ENV_DEFAULTS.port}`);
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

process.on('SIGINT', () => server.close(() => process.exit(0)));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
