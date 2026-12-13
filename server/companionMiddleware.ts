import os from 'node:os';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import QRCode from 'qrcode';
import {
  applyCompanionAction,
  type CompanionAction,
  type CompanionSnapshot,
} from '../src/engine/companionSync';

interface SseClient {
  id: number;
  role: 'studio' | 'companion';
  res: ServerResponse;
}

interface LanInterfaceInfo {
  name: string;
  address: string;
}

function listLocalIpv4Addresses(): LanInterfaceInfo[] {
  const nets = os.networkInterfaces();
  const list: LanInterfaceInfo[] = [];
  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const info of addrs) {
      if (info.family === 'IPv4' && !info.internal) {
        list.push({ name, address: info.address });
      }
    }
  }
  // Prefer typical Wi-Fi / LAN adapters (en0, en1, wlan0, 192.168.*, 10.*) first
  list.sort((a, b) => {
    const score = (x: LanInterfaceInfo) => {
      let s = 0;
      if (/^(en0|en1|wlan|wi-fi)/i.test(x.name)) s += 20;
      if (x.address.startsWith('192.168.')) s += 10;
      else if (x.address.startsWith('10.')) s += 8;
      else if (x.address.startsWith('172.')) s += 5;
      return s;
    };
    return score(b) - score(a);
  });
  return list;
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function petitPlanetCompanionPlugin(): Plugin {
  let currentSnapshot: CompanionSnapshot | null = null;
  const clients = new Map<number, SseClient>();
  let nextClientId = 1;

  const getClientCounts = () => {
    let companionClients = 0;
    let studioClients = 0;
    for (const c of clients.values()) {
      if (c.role === 'companion') companionClients++;
      else studioClients++;
    }
    return {
      connectedClients: clients.size,
      companionClients,
      studioClients,
    };
  };

  const broadcast = (event: Record<string, unknown>) => {
    const wire = `data: ${JSON.stringify(event)}\n\n`;
    for (const [id, client] of clients.entries()) {
      try {
        client.res.write(wire);
      } catch {
        clients.delete(id);
      }
    }
  };

  return {
    name: 'petit-planet-companion-sync',
    configureServer(server) {
      // Keepalive heartbeat every 20s so iPhone Safari never closes the SSE stream
      const heartbeat = setInterval(() => {
        for (const [id, client] of clients.entries()) {
          try {
            client.res.write(': keepalive\n\n');
          } catch {
            clients.delete(id);
          }
        }
      }, 20_000);
      heartbeat.unref();
      server.httpServer?.on('close', () => clearInterval(heartbeat));

      server.middlewares.use(async (req, res, next) => {
        if (!req.url) {
          next();
          return;
        }

        const parsedUrl = new URL(req.url, 'http://localhost');
        // Accept both /api/companion/* and /companion/api/companion/* so passing
        // http://<ip>:5173/companion works even from already-copied overlay scripts!
        const pathname = parsedUrl.pathname.replace(/^\/companion(?=\/api\/companion\/)/i, '');
        if (!pathname.startsWith('/api/companion/')) {
          next();
          return;
        }

        try {
          if (pathname === '/api/companion/info' && req.method === 'GET') {
            const addr = server.httpServer?.address();
            const port =
              addr && typeof addr === 'object' && 'port' in addr ? addr.port : 5173;
            const interfaces = listLocalIpv4Addresses();
            const requestedIp = parsedUrl.searchParams.get('ip')?.trim();
            const selectedIp =
              (requestedIp && interfaces.some((i) => i.address === requestedIp)
                ? requestedIp
                : interfaces[0]?.address) ?? '127.0.0.1';

            const companionUrl = `http://${selectedIp}:${port}/companion`;
            const hudUrl = `http://${selectedIp}:${port}/companion?hud=1`;
            const qrSvg = await QRCode.toString(companionUrl, {
              type: 'svg',
              margin: 2,
              width: 240,
              color: {
                dark: '#0f172a',
                light: '#ffffff',
              },
            });

            sendJson(res, 200, {
              port,
              interfaces,
              selectedIp,
              companionUrl,
              hudUrl,
              qrSvg,
              hasLiveState: Boolean(currentSnapshot),
              ...getClientCounts(),
            });
            return;
          }

          if (pathname === '/api/companion/state' && req.method === 'GET') {
            sendJson(res, 200, {
              snapshot: currentSnapshot,
              ...getClientCounts(),
            });
            return;
          }

          if (pathname === '/api/companion/state' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const incoming = body.snapshot as CompanionSnapshot | undefined;
            if (!incoming || !incoming.plan) {
              sendJson(res, 400, { error: 'snapshot with plan is required.' });
              return;
            }
            currentSnapshot = {
              ...incoming,
              updatedAt: Date.now(),
              source: 'studio',
            };
            broadcast({ type: 'snapshot', snapshot: currentSnapshot });
            sendJson(res, 200, { ok: true, ...getClientCounts() });
            return;
          }

          if (pathname === '/api/companion/action' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const action = body.action as CompanionAction | undefined;
            if (!currentSnapshot) {
              sendJson(res, 409, {
                error: 'No active studio blueprint synced yet. Keep Petit Planet Architect open on your computer.',
              });
              return;
            }
            if (!action || typeof action.type !== 'string') {
              sendJson(res, 400, { error: 'Valid companion action required.' });
              return;
            }
            if (action.type === 'switch_plan') {
              broadcast({ type: 'switch_plan', planId: action.planId });
              sendJson(res, 200, { ok: true, switchingTo: action.planId });
              return;
            }
            currentSnapshot = applyCompanionAction(currentSnapshot, action);
            broadcast({ type: 'snapshot', snapshot: currentSnapshot });
            sendJson(res, 200, { ok: true, snapshot: currentSnapshot });
            return;
          }

          if (pathname === '/api/companion/events' && req.method === 'GET') {
            const roleParam = parsedUrl.searchParams.get('role');
            const role: 'studio' | 'companion' =
              roleParam === 'studio' ? 'studio' : 'companion';

            req.setTimeout(0);
            res.setTimeout(0);
            res.writeHead(200, {
              'Content-Type': 'text/event-stream',
              'Cache-Control': 'no-cache, no-transform',
              Connection: 'keep-alive',
              'X-Accel-Buffering': 'no',
            });

            const id = nextClientId++;
            clients.set(id, { id, role, res });

            // Send initial state + updated client counts immediately
            const counts = getClientCounts();
            res.write(
              `data: ${JSON.stringify({
                type: 'init',
                snapshot: currentSnapshot,
                ...counts,
              })}\n\n`
            );
            broadcast({ type: 'clients', ...counts });

            req.on('close', () => {
              clients.delete(id);
              broadcast({ type: 'clients', ...getClientCounts() });
            });
            return;
          }

          sendJson(res, 404, { error: 'Unknown companion route.' });
        } catch (err) {
          sendJson(res, 500, { error: (err as Error).message || 'Companion sync error.' });
        }
      });
    },
  };
}
