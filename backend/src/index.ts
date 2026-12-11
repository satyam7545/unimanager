import { loadRuntimeEnv, resolveFrontendDist, setDbConnected } from './config/runtime';

loadRuntimeEnv();

import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import apiRouter from './routes/api';
import { errorHandler } from './middleware/error.middleware';
import { prisma } from './utils/prisma';

const app = express();
const PORT = process.env.PORT || 5000;

// Compress all HTTP responses
app.use(compression());

// Security Middlewares with relaxed CSP for desktop/local assets
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

import { findUploadedFile, getPrimaryUploadDir } from './utils/uploads';

// Serve uploads with dynamic candidate resolution
app.get('/uploads/:filename', (req, res, next) => {
  const filename = req.params.filename;
  const filePath = findUploadedFile(filename);

  if (filePath) {
    if (filename.toLowerCase().endsWith('.pdf')) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline');
    }
    return res.sendFile(filePath);
  }
  return next();
});

const primaryUploadDir = getPrimaryUploadDir();
app.use(
  '/uploads',
  express.static(primaryUploadDir, {
    setHeaders: (res, filePath) => {
      if (filePath.toLowerCase().endsWith('.pdf')) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'inline');
      }
    },
  })
);

// CORS configuration supporting cookies, headers, and electron/localhost clients
const allowedOrigin = process.env.CLIENT_URL || 'http://localhost:5173';
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1') || origin === allowedOrigin) {
        return callback(null, true);
      }
      callback(new Error('Blocked by CORS policy'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Cookie'],
  })
);

// Body Parser — increased limit for backup imports with embedded files/PDFs
app.use(express.json({ limit: '250mb' }));
app.use(express.urlencoded({ extended: true, limit: '250mb' }));

// API Routes
app.use('/api/v1', apiRouter);

// Serve frontend build if available (production / desktop mode)
const frontendDist = resolveFrontendDist();

if (frontendDist) {
  console.log(`[Backend] Serving frontend static assets from: ${frontendDist}`);
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.originalUrl.startsWith('/api') || req.originalUrl.startsWith('/uploads')) {
      return next();
    }
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
} else {
  // Basic route fallback for unmatched endpoints
  app.use('*', (req, res, _next) => {
    res.status(404).json({
      status: 'fail',
      message: `Can't find ${req.originalUrl} on this server.`,
    });
  });
}

// Centralized Error Middleware (Must be attached last)
app.use(errorHandler);

export const connectWithRetry = async (retries = 3, delay = 2000): Promise<boolean> => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await prisma.$connect();
      setDbConnected(true);
      console.log('🔌 Connected to MySQL Database successfully via Prisma ORM.');
      return true;
    } catch (err: any) {
      console.warn(`⚠️ Database connection attempt ${attempt}/${retries} failed: ${err.message}`);
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, delay * attempt));
      }
    }
  }
  setDbConnected(false);
  console.error('⚠️ Could not connect to database after retries. Backend running in degraded/offline mode.');
  return false;
};

// Database connection verification and startup
const startServer = async () => {
  // Start HTTP server first so local desktop window or health checks don't fail immediately
  const server = app.listen(PORT, () => {
    console.log(`🚀 UniManager Backend running in [${process.env.NODE_ENV || 'development'}] mode on port ${PORT}`);
  });

  // Attempt database connection with retry
  connectWithRetry();

  // Graceful shutdown handlers
  const shutdown = async (signal: string) => {
    console.log(`\n🛑 ${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      try {
        await prisma.$disconnect();
        console.log('📴 Database connections closed. Process exiting.');
      } catch {}
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
};

startServer();
