require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const connectDB = require('./config/db');
const assertNoPlaintextLinkUrls = connectDB.assertNoPlaintextLinkUrls;
const { initRedis, getRedis } = require('./config/redis');
const { rateLimit } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/error');
const { redirect } = require('./controllers/redirectController');
const cache = require('./utils/cache');

if (!process.env.JWT_SECRET) {
  if (process.env.NODE_ENV === 'production') {
    console.error('JWT_SECRET is required in production');
    process.exit(1);
  } else {
    process.env.JWT_SECRET = 'dev-only-secret';
    console.warn('JWT_SECRET not set: using an insecure development secret');
  }
} else if (
  process.env.NODE_ENV === 'production' &&
  Buffer.byteLength(process.env.JWT_SECRET, 'utf8') < 32
) {
  console.error('JWT_SECRET must be at least 32 bytes in production');
  process.exit(1);
}

const proxyHopsValue = process.env.TRUST_PROXY_HOPS;
const proxyHops = proxyHopsValue ? Number(proxyHopsValue) : 0;
if (!Number.isInteger(proxyHops) || proxyHops < 0) {
  console.error('TRUST_PROXY_HOPS must be a non-negative integer');
  process.exit(1);
}

const app = express();
app.set('trust proxy', proxyHops);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  exposedHeaders: [
    'X-Cache',
    'X-RateLimit-Limit',
    'X-RateLimit-Remaining',
    'X-RateLimit-Reset',
    'Retry-After',
  ],
}));
app.use(express.json({ limit: '10kb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.get('/health', (req, res) => res.json({ status: 'ok', redis: !!getRedis(), uptime: process.uptime() }));

app.use('/api', rateLimit({ keyPrefix: 'api', windowSec: 60, max: 120 }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/links', require('./routes/links'));

// Public short-link redirect, with its own (more generous) limit per IP.
app.get('/:code', rateLimit({ keyPrefix: 'redirect', windowSec: 60, max: 300 }), redirect);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

(async () => {
  try {
    await connectDB();
    await assertNoPlaintextLinkUrls();
    await initRedis();
    await cache.clearLegacyLinkEntries();
    app.listen(PORT, () => console.log(`Linkly API listening on http://localhost:${PORT}`));
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
})();
