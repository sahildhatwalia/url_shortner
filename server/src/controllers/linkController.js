const QRCode = require('qrcode');
const mongoose = require('mongoose');
const Link = require('../models/Link');
const Click = require('../models/Click');
const cache = require('../utils/cache');
const { buildAnalytics } = require('./analytics');
const { HttpError, asyncHandler } = require('../utils/http');
const { generateCode, validateAlias, parseDestination } = require('../utils/code');
const { encryptUrl, decryptUrl } = require('../utils/encryption');

const baseUrl = () => (process.env.BASE_URL || 'http://localhost:5000').replace(/\/$/, '');
const LINK_RESPONSE_FIELDS = 'code title utm clicks isActive expiresAt lastClickedAt createdAt +originalUrlEncrypted';
const UTM_KEYS = ['source', 'medium', 'campaign', 'term', 'content'];

function normalizeUtm(value) {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'UTM parameters must be an object');
  }
  const utm = {};
  for (const key of UTM_KEYS) {
    const raw = value[key];
    if (raw !== undefined && typeof raw !== 'string') {
      throw new HttpError(400, `utm_${key} must be a string`);
    }
    const clean = (raw || '').trim();
    if (clean.length > 200) throw new HttpError(400, `utm_${key} must be 200 characters or fewer`);
    utm[key] = clean;
  }
  return utm;
}

function stripUtm(rawUrl) {
  const url = new URL(rawUrl);
  for (const key of UTM_KEYS) url.searchParams.delete(`utm_${key}`);
  return url.toString();
}

function applyUtm(rawUrl, utm) {
  const url = new URL(rawUrl);
  for (const key of UTM_KEYS) url.searchParams.delete(`utm_${key}`);
  for (const key of UTM_KEYS) {
    if (utm[key]) url.searchParams.set(`utm_${key}`, utm[key]);
  }
  return url.toString();
}

function serialize(link) {
  const l = link.toObject ? link.toObject() : link;
  const expired = l.expiresAt && new Date(l.expiresAt).getTime() <= Date.now();
  return {
    id: l._id,
    code: l.code,
    shortUrl: `${baseUrl()}/${l.code}`,
    originalUrl: decryptUrl(l.originalUrlEncrypted),
    title: l.title || '',
    utm: UTM_KEYS.reduce((out, key) => ({ ...out, [key]: l.utm?.[key] || '' }), {}),
    clicks: l.clicks,
    isActive: l.isActive,
    expiresAt: l.expiresAt,
    lastClickedAt: l.lastClickedAt,
    createdAt: l.createdAt,
    status: !l.isActive ? 'disabled' : expired ? 'expired' : 'active',
  };
}

function parseExpiry(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, 'Expiry date is not valid');
  if (d.getTime() <= Date.now()) throw new HttpError(400, 'Expiry date must be in the future');
  return d;
}

async function findOwned(req) {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Link not found');
  const link = await Link.findOne({ _id: id, user: req.user._id }).select('+originalUrlEncrypted');
  if (!link) throw new HttpError(404, 'Link not found');
  return link;
}

exports.create = asyncHandler(async (req, res) => {
  const { url, alias, title, expiresAt, utm: utmInput } = req.body || {};
  if (title !== undefined && typeof title !== 'string') {
    throw new HttpError(400, 'Title must be a string');
  }
  const originalUrl = parseDestination(url);
  const utm = normalizeUtm(utmInput) || UTM_KEYS.reduce((out, key) => ({ ...out, [key]: '' }), {});
  const destinationUrl = applyUtm(originalUrl, utm);
  const expiry = parseExpiry(expiresAt);

  let code = typeof alias === 'string' ? alias.trim() : '';
  if (code) {
    validateAlias(code);
    if (await Link.exists({ code })) throw new HttpError(409, 'That alias is already taken');
  }

  let link;
  for (let attempt = 0; attempt < 5 && !link; attempt++) {
    const candidate = code || generateCode(7);
    try {
      link = await Link.create({
        user: req.user._id,
        code: candidate,
        originalUrlEncrypted: encryptUrl(destinationUrl),
        title: title || '',
        utm,
        expiresAt: expiry || null,
      });
    } catch (e) {
      if (e.code !== 11000) throw e;
      if (code) throw new HttpError(409, 'That alias is already taken');
    }
  }
  if (!link) throw new HttpError(500, 'Could not generate a unique code');
  res.status(201).json(serialize(link));
});

exports.list = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const filter = { user: req.user._id };
  const q = String(req.query.q || '').trim();
  const rx = q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;
  const status = String(req.query.status || 'all');
  if (status === 'active') {
    filter.isActive = true;
    filter.$and = [{ $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }];
  } else if (status === 'expired') {
    filter.isActive = true;
    filter.expiresAt = { $lte: new Date() };
  } else if (status === 'disabled') {
    filter.isActive = false;
  }

  const sort = String(req.query.sort || 'recent');
  const sortBy = sort === 'clicks' ? { clicks: -1, createdAt: -1 } :
    sort === 'oldest' ? { createdAt: 1 } : { createdAt: -1 };
  let links;
  let total;
  if (q) {
    const allLinks = await Link.find(filter).select(LINK_RESPONSE_FIELDS).lean();
    const matching = allLinks.filter((link) =>
      rx.test(link.code) ||
      rx.test(link.title || '') ||
      rx.test(decryptUrl(link.originalUrlEncrypted))
    );
    matching.sort((a, b) => {
      if (sort === 'clicks') return (b.clicks || 0) - (a.clicks || 0) || b.createdAt - a.createdAt;
      return sort === 'oldest' ? a.createdAt - b.createdAt : b.createdAt - a.createdAt;
    });
    total = matching.length;
    links = matching.slice((page - 1) * limit, page * limit);
  } else {
    [links, total] = await Promise.all([
      Link.find(filter).select(LINK_RESPONSE_FIELDS).sort(sortBy)
        .skip((page - 1) * limit).limit(limit).lean(),
      Link.countDocuments(filter),
    ]);
  }
  res.json({ links: links.map(serialize), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

exports.get = asyncHandler(async (req, res) => {
  res.json(serialize(await findOwned(req)));
});

exports.update = asyncHandler(async (req, res) => {
  const link = await findOwned(req);
  const { url, title, isActive, expiresAt, utm: utmInput } = req.body || {};
  if (url !== undefined || utmInput !== undefined) {
    const baseUrl = url !== undefined ? parseDestination(url) : stripUtm(decryptUrl(link.originalUrlEncrypted));
    const utm = normalizeUtm(utmInput) || UTM_KEYS.reduce((out, key) => ({ ...out, [key]: link.utm?.[key] || '' }), {});
    link.originalUrlEncrypted = encryptUrl(applyUtm(baseUrl, utm));
    link.utm = utm;
  }
  if (title !== undefined) {
    if (typeof title !== 'string') throw new HttpError(400, 'Title must be a string');
    link.title = title;
  }
  if (isActive !== undefined) {
    if (typeof isActive !== 'boolean') throw new HttpError(400, 'isActive must be a boolean');
    link.isActive = isActive;
  }
  const expiry = parseExpiry(expiresAt);
  if (expiry !== undefined) link.expiresAt = expiry;
  await link.save();
  await cache.del(link.code); // invalidate so the next redirect sees the change
  res.json(serialize(link));
});

exports.remove = asyncHandler(async (req, res) => {
  const link = await findOwned(req);
  await Promise.all([Click.deleteMany({ link: link._id }), link.deleteOne(), cache.del(link.code)]);
  res.json({ message: 'Link deleted' });
});

exports.qr = asyncHandler(async (req, res) => {
  const link = await findOwned(req);
  const dataUrl = await QRCode.toDataURL(`${baseUrl()}/${link.code}`, {
    width: 512,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#0E1B2E', light: '#FFFFFF' },
  });
  res.json({ dataUrl });
});

exports.analytics = asyncHandler(async (req, res) => {
  const link = await findOwned(req);
  const days = Math.min(365, Math.max(1, parseInt(req.query.days, 10) || 30));
  res.json(await buildAnalytics({ link: link._id }, days));
});

exports.overview = asyncHandler(async (req, res) => {
  const days = Math.min(365, Math.max(1, parseInt(req.query.days, 10) || 30));
  const ids = await Link.find({ user: req.user._id }).distinct('_id');
  const [analytics, totals, top] = await Promise.all([
    buildAnalytics({ link: { $in: ids } }, days),
    Link.aggregate([
      { $match: { user: req.user._id } },
      {
        $group: {
          _id: null,
          links: { $sum: 1 },
          clicks: { $sum: '$clicks' },
          active: {
            $sum: {
              $cond: [
                { $and: ['$isActive', { $or: [{ $eq: ['$expiresAt', null] }, { $gt: ['$expiresAt', new Date()] }] }] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    Link.find({ user: req.user._id }).select(LINK_RESPONSE_FIELDS).sort({ clicks: -1 }).limit(5),
  ]);
  const t = totals[0] || { links: 0, clicks: 0, active: 0 };
  res.json({
    totals: { links: t.links, activeLinks: t.active, allTimeClicks: t.clicks },
    analytics,
    topLinks: top.map(serialize),
  });
});
