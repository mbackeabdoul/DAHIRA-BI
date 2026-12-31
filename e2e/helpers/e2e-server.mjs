import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const BACKEND_DIR = path.join(ROOT_DIR, 'backend');
const FRONTEND_DIST = path.join(ROOT_DIR, 'frontend', 'dist');

const BACKEND_HOST = '127.0.0.1';
const BACKEND_PORT = 3199;
const FRONTEND_HOST = '127.0.0.1';
const FRONTEND_PORT = 4199;

function parseEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

function resolveTestDatabaseUrl() {
  const backendEnv = parseEnvFile(path.join(BACKEND_DIR, '.env'));
  const testDbUrl = process.env.TEST_DATABASE_URL || backendEnv.TEST_DATABASE_URL;
  const devDbUrl = backendEnv.DATABASE_URL;

  if (!testDbUrl) {
    throw new Error('TEST_DATABASE_URL is required for E2E tests (dev DATABASE_URL is forbidden).');
  }
  if (devDbUrl && testDbUrl === devDbUrl) {
    throw new Error('Refusing to run E2E against dev DATABASE_URL; TEST_DATABASE_URL must be distinct.');
  }
  if (!testDbUrl.includes('test')) {
    throw new Error('Safety guard: TEST_DATABASE_URL must point to a dedicated test database.');
  }
  return testDbUrl;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

if (!fs.existsSync(path.join(FRONTEND_DIST, 'index.html'))) {
  console.error(`Frontend build not found at ${FRONTEND_DIST}. Run frontend build first.`);
  process.exit(1);
}

const testDatabaseUrl = resolveTestDatabaseUrl();
const tsxBin = path.join(BACKEND_DIR, 'node_modules', '.bin', 'tsx');

const backendProc = spawn(tsxBin, [path.join(BACKEND_DIR, 'src', 'server.ts')], {
  cwd: BACKEND_DIR,
  env: {
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: testDatabaseUrl,
    TEST_DATABASE_URL: testDatabaseUrl,
    PORT: String(BACKEND_PORT),
    FRONTEND_ORIGIN: `http://${FRONTEND_HOST}:${FRONTEND_PORT}`,
    COOKIE_SECURE: 'false',
    COOKIE_SAME_SITE: 'lax',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

backendProc.stdout.on('data', (chunk) => {
  process.stdout.write(`[e2e-backend] ${chunk}`);
});
backendProc.stderr.on('data', (chunk) => {
  process.stderr.write(`[e2e-backend] ${chunk}`);
});

let shuttingDown = false;
let httpServer = null;

function cleanup(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (httpServer) {
    try {
      httpServer.close();
    } catch {
      // ignore
    }
  }
  if (backendProc && !backendProc.killed) {
    try {
      backendProc.kill('SIGTERM');
    } catch {
      // ignore
    }
    setTimeout(() => {
      if (!backendProc.killed) {
        try {
          backendProc.kill('SIGKILL');
        } catch {
          // ignore
        }
      }
      process.exit(exitCode);
    }, 1500).unref();
  } else {
    process.exit(exitCode);
  }
}

process.on('SIGINT', () => cleanup(0));
process.on('SIGTERM', () => cleanup(0));
process.on('exit', () => {
  if (backendProc && !backendProc.killed) {
    try {
      backendProc.kill('SIGKILL');
    } catch {
      // ignore
    }
  }
});

backendProc.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[e2e-server] Backend exited unexpectedly with code ${code}`);
    cleanup(code ?? 1);
  }
});

async function waitForBackend(timeoutMs = 45_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const ok = await new Promise((resolve) => {
        const req = http.get(
          { host: BACKEND_HOST, port: BACKEND_PORT, path: '/api/v1/health', timeout: 1000 },
          (res) => {
            res.resume();
            resolve(res.statusCode === 200);
          },
        );
        req.on('error', () => resolve(false));
        req.on('timeout', () => {
          req.destroy();
          resolve(false);
        });
      });
      if (ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Timed out waiting for E2E backend health check.');
}

function proxyApiRequest(req, res) {
  const headers = { ...req.headers, host: `${BACKEND_HOST}:${BACKEND_PORT}` };
  const proxyReq = http.request(
    {
      hostname: BACKEND_HOST,
      port: BACKEND_PORT,
      path: req.url,
      method: req.method,
      headers,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    },
  );

  proxyReq.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: 'BAD_GATEWAY', message: err.message }));
    }
  });

  req.pipe(proxyReq, { end: true });
}

function serveStaticFile(req, res) {
  const urlPath = (req.url || '/').split('?')[0];
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(FRONTEND_DIST, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(FRONTEND_DIST) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(FRONTEND_DIST, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(filePath).pipe(res);
}

waitForBackend()
  .then(() => {
    httpServer = http.createServer((req, res) => {
      if ((req.url || '').startsWith('/api/')) {
        proxyApiRequest(req, res);
        return;
      }
      serveStaticFile(req, res);
    });

    httpServer.listen(FRONTEND_PORT, FRONTEND_HOST, () => {
      console.log(
        `[e2e-server] Ready on http://${FRONTEND_HOST}:${FRONTEND_PORT} -> API http://${BACKEND_HOST}:${BACKEND_PORT}`,
      );
    });
  })
  .catch((err) => {
    console.error(`[e2e-server] Failed to start: ${err.message}`);
    cleanup(1);
  });
