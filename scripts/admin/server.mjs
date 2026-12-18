#!/usr/bin/env node
/**
 * Subtrak's admin page, on this computer only: `npm run admin`.
 *
 * - Payments to check (from Supabase, or the practice server until then),
 *   keys, the sales list, and the app's prices, launch offer and receipt link.
 * - The practice server's API at /mock-api, which the app uses in development.
 *
 * Safety:
 * - Listens on 127.0.0.1 only: other devices on the Wi-Fi can't open it.
 * - Answers only Host 127.0.0.1/localhost, so a web page can't reach it by
 *   pointing its own domain name at this computer.
 * - The admin side needs a token made fresh each run and handed to the browser
 *   in the address it opens; other sites can't read or guess it.
 * - The signing secret is read from its file to sign keys and is never sent.
 */
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACCOUNTS_PUBLIC,
  SUPABASE_ON,
  ownerRequestCode,
  ownerSignOut,
  ownerVerify,
  supabaseDecide,
  supabaseOverview,
  supabaseSetPrices,
} from './owner.mjs';
import {
  CONFIG_FILE,
  DIR,
  ROOT,
  SALES_FILE,
  UserError,
  getPublicKey,
  hasSecret,
  issueKey,
  localToday,
  readPaymentConfig,
  readSales,
  renewKey,
  revokeSerial,
  updatePaymentConfig,
  validateSettings,
  describeKey,
} from '../lib/keys.mjs';
import { TRAK_CONFIG_FILE, readTrakVoice, setTrakVoice, soundPath } from '../lib/trakVoice.mjs';
import * as practice from './practice.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.SUBTRAK_ADMIN_PORT || 4000);
const TOKEN = crypto.randomBytes(24).toString('hex');
const MAX_BODY = 3_000_000;
const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const SELF_ORIGINS = new Set([`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`]);
// The app in development (Expo's web server on this computer, any port).
const APP_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

const STATIC = {
  '/': ['page.html', 'text/html; charset=utf-8'],
  '/page.css': ['page.css', 'text/css; charset=utf-8'],
  '/page.js': ['page.js', 'text/javascript; charset=utf-8'],
};
// The app's own price and order-code code, so the page can't disagree with it.
const SHARED = {
  '/shared/pricing.js': path.join(ROOT, 'src', 'lib', 'pricing.ts'),
  '/shared/orderCode.js': path.join(ROOT, 'src', 'lib', 'orderCode.ts'),
};

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

function send(res, status, body, headers = {}) {
  const json = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    ...(json ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
    ...headers,
  });
  res.end(json);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new practice.PracticeError(413, 'That request is too big.'));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new practice.PracticeError(400, 'That request couldn’t be read.'));
      }
    });
    req.on('error', reject);
  });
}

function tokenMatches(value) {
  const given = Buffer.from(String(value ?? ''));
  const expected = Buffer.from(TOKEN);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/* ---------- Admin API ---------- */

async function overview() {
  const config = await readPaymentConfig();
  const revoked = new Set(config.revokedSerials);
  const today = localToday();
  const secret = hasSecret();
  return {
    today,
    secret,
    publicKeyMatches: secret ? getPublicKey() === config.licensePublicKey : false,
    licenseDir: DIR,
    salesFile: SALES_FILE,
    configFile: path.relative(ROOT, CONFIG_FILE),
    config,
    accountsPublic: ACCOUNTS_PUBLIC,
    trakVoice: readTrakVoice(),
    trakConfigFile: path.relative(ROOT, TRAK_CONFIG_FILE),
    sales: readSales().map((sale) => ({
      ...sale,
      state: revoked.has(sale.serial) ? 'off' : sale.validUntil && sale.validUntil < today ? 'ended' : 'works',
    })),
    backend: SUPABASE_ON
      ? await supabaseOverview()
      : { kind: 'practice', signedIn: true, problem: null, ...practice.adminOverview() },
  };
}

async function adminRoute(method, pathname, body) {
  if (method === 'GET' && pathname === '/admin-api/overview') return overview();
  if (method !== 'POST') throw new practice.PracticeError(405, 'Not allowed.');
  if (pathname === '/admin-api/config') {
    const result = validateSettings(body);
    if (result.errors) return { errors: result.errors };
    await updatePaymentConfig(result.values);
    const serverPrices = SUPABASE_ON ? await supabaseSetPrices(result.values) : null;
    return { saved: true, serverPrices, overview: await overview() };
  }
  if (pathname === '/admin-api/keys/make') {
    return issueKey({ plan: body.plan, from: body.from || undefined, months: Number(body.months || 1), note: body.note });
  }
  if (pathname === '/admin-api/keys/renew') {
    return renewKey({ oldKey: body.oldKey, plan: body.plan || undefined, months: Number(body.months || 1), note: body.note });
  }
  if (pathname === '/admin-api/keys/check') return describeKey(body.key);
  if (pathname === '/admin-api/trak-voice') return setTrakVoice(body.voice);
  if (pathname === '/admin-api/keys/revoke') return revokeSerial(body.serial);
  if (pathname === '/admin-api/practice/reset') {
    if (SUPABASE_ON) throw new practice.PracticeError(400, 'Real accounts can’t be cleared from here.');
    practice.resetPractice();
    return { reset: true };
  }
  if (pathname === '/admin-api/owner/code') {
    await ownerRequestCode(body.email);
    return { sent: true };
  }
  if (pathname === '/admin-api/owner/verify') return ownerVerify(body.email, body.code);
  if (pathname === '/admin-api/owner/signout') return ownerSignOut();
  const decision = /^\/admin-api\/payments\/([0-9a-f-]{36})\/(approve|reject)$/.exec(pathname);
  if (decision) {
    return SUPABASE_ON
      ? supabaseDecide(decision[1], decision[2], body.reason)
      : practice.decidePayment(decision[1], decision[2], body.reason);
  }
  throw new practice.PracticeError(404, 'Not found.');
}

/* ---------- Practice server API (the app, in development) ---------- */

async function mockRoute(method, pathname, req) {
  const auth = req.headers.authorization;
  const body = method === 'POST' || method === 'PUT' ? await readBody(req) : {};
  if (method === 'POST' && pathname === '/mock-api/auth/code') return [200, practice.requestCode(body.email)];
  if (method === 'POST' && pathname === '/mock-api/auth/verify') {
    return [200, practice.verifyCode(body.email, body.code)];
  }
  if (method === 'POST' && pathname === '/mock-api/auth/signout') {
    practice.signOut(auth);
    return [204];
  }
  if (method === 'GET' && pathname === '/mock-api/account') return [200, await practice.getAccount(auth)];
  if (method === 'DELETE' && pathname === '/mock-api/account') {
    practice.deleteAccount(auth);
    return [204];
  }
  if (method === 'POST' && pathname === '/mock-api/payments') return [200, await practice.submitPayment(auth, body)];
  if (method === 'GET' && pathname === '/mock-api/list') return [200, { list: practice.getList(auth) }];
  if (method === 'PUT' && pathname === '/mock-api/list') return [200, practice.putList(auth, body)];
  throw new practice.PracticeError(404, 'Not found.');
}

/* ---------- Server ---------- */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const { pathname } = url;
  const method = req.method || 'GET';
  const origin = req.headers.origin;

  if (!ALLOWED_HOSTS.has(String(req.headers.host))) return send(res, 421, { error: 'Wrong host.' });

  try {
    if (pathname.startsWith('/mock-api/')) {
      if (origin && !APP_ORIGIN.test(origin)) return send(res, 403, { error: 'Only the app on this computer can use this.' });
      const cors = origin
        ? {
            'Access-Control-Allow-Origin': origin,
            'Access-Control-Allow-Headers': 'Authorization, Content-Type',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            Vary: 'Origin',
          }
        : {};
      if (method === 'OPTIONS') return send(res, 204, undefined, cors);
      try {
        const [status, body] = await mockRoute(method, pathname, req);
        return send(res, status, body, cors);
      } catch (error) {
        if (error instanceof UserError) return send(res, error.status || 400, { error: error.message }, cors);
        throw error;
      }
    }

    if (pathname.startsWith('/admin-api/')) {
      if (origin && !SELF_ORIGINS.has(origin)) return send(res, 403, { error: 'Wrong origin.' });
      if (!tokenMatches(req.headers['x-admin-token'])) {
        return send(res, 401, { error: 'This page is out of date. Close it and run npm run admin again.' });
      }
      const body = method === 'POST' ? await readBody(req) : {};
      return send(res, 200, await adminRoute(method, pathname, body));
    }

    if (method === 'GET' && STATIC[pathname]) {
      const [file, type] = STATIC[pathname];
      res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': type });
      return res.end(fs.readFileSync(path.join(HERE, file)));
    }
    if (pathname === '/favicon.ico') return send(res, 204);
    const sound = method === 'GET' ? soundPath(pathname) : null;
    if (sound) {
      res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'audio/wav' });
      return res.end(fs.readFileSync(sound));
    }
    if (method === 'GET' && SHARED[pathname]) {
      res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': 'text/javascript; charset=utf-8' });
      return res.end(stripTypeScriptTypes(fs.readFileSync(SHARED[pathname], 'utf8')));
    }
    return send(res, 404, { error: 'Not found.' });
  } catch (error) {
    if (error instanceof UserError) return send(res, error.status || 400, { error: error.message });
    console.error(error);
    return send(res, 500, { error: 'Something went wrong. The terminal shows what.' });
  }
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is busy. Is the admin page already running in another terminal?`);
  } else console.error(error);
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', () => {
  const address = `http://127.0.0.1:${PORT}/#t=${TOKEN}`;
  console.log('Subtrak admin is running on this computer only.');
  console.log(`Open: ${address}`);
  console.log('Press Ctrl+C to stop it.');
  if (!process.argv.includes('--no-open')) {
    const [cmd, args] =
      process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', address]]
        : [process.platform === 'darwin' ? 'open' : 'xdg-open', [address]];
    spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  }
});
