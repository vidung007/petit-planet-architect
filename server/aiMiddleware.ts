import https from 'node:https';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { PETIT_PLANET_PACK } from '../src/data/petitPlanetPack';
import { isWorldBeachChunk, validateBlueprint } from '../src/engine/validator';
import type {
  BlueprintPlan,
  CatalogItem,
  CreatorAttribution,
  CritiqueReport,
  GamePack,
  GeminiThinkingLevel,
  PlanetDistrict,
  PlanetMasterPlan,
  PlanetRegionPlacement,
  ProTrick,
  ProgressionTier,
} from '../src/types/blueprint';

interface YoutubeClipInput {
  url: string;
  startSec?: number;
  endSec?: number;
  fps?: number;
}

function normalizeYoutubeUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = u.pathname.replace(/^\//, '').split('/')[0];
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (u.pathname === '/watch') {
        videoId = u.searchParams.get('v') ?? '';
      } else if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/')) {
        videoId = u.pathname.split('/')[2] ?? '';
      }
    }
    if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;
    return `https://www.youtube.com/watch?v=${videoId}`;
  } catch {
    return null;
  }
}

interface JsonBody {
  [key: string]: unknown;
}

async function readJsonBody(req: IncomingMessage): Promise<JsonBody> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? (JSON.parse(raw) as JsonBody) : {});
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
  res.end(JSON.stringify(payload));
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('Model response did not contain a valid JSON object.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

function computeRegionGridSize(region: PlanetRegionPlacement | undefined, chunkSize: number): {
  gridWidth: number;
  gridHeight: number;
  includesCenterPlaza: boolean;
  beachRectsText: string;
} {
  if (!region) {
    return {
      gridWidth: chunkSize * 2,
      gridHeight: chunkSize * 2,
      includesCenterPlaza: true,
      beachRectsText: 'None (100% Inland)',
    };
  }
  const gridWidth = region.chunksW * chunkSize;
  const gridHeight =
    region.startChunkY === 0
      ? 8 + Math.max(0, region.chunksH - 1) * chunkSize
      : region.chunksH * chunkSize;

  const includesCenterPlaza =
    region.startChunkX <= 5 &&
    region.startChunkX + region.chunksW - 1 >= 4 &&
    region.startChunkY <= 5 &&
    region.startChunkY + region.chunksH - 1 >= 4 &&
    gridWidth >= 32 &&
    gridHeight >= 32;

  const beachCoords: string[] = [];
  for (let dy = 0; dy < region.chunksH; dy++) {
    const y0 = region.startChunkY === 0 ? (dy === 0 ? 0 : 8 + (dy - 1) * chunkSize) : dy * chunkSize;
    const h = region.startChunkY === 0 && dy === 0 ? 8 : chunkSize;
    for (let dx = 0; dx < region.chunksW; dx++) {
      const worldCx = region.startChunkX + dx;
      const worldCy = region.startChunkY + dy;
      if (isWorldBeachChunk(worldCx, worldCy)) {
        beachCoords.push(`x:${dx * chunkSize}..${dx * chunkSize + chunkSize - 1}, y:${y0}..${y0 + h - 1} [Chunk W(${worldCx},${worldCy})]`);
      }
    }
  }

  return {
    gridWidth,
    gridHeight,
    includesCenterPlaza,
    beachRectsText: beachCoords.length > 0 ? beachCoords.join('; ') : 'None (100% Inland)',
  };
}

function buildArchitectSystemPrompt(
  tier: ProgressionTier,
  chunkSize: number,
  safeLoadTarget: number,
  catalogOverride?: CatalogItem[],
  extraInstructions?: string,
  planetRegion?: PlanetRegionPlacement,
  proTricks?: ProTrick[],
  neighborHouseTarget?: number,
  gamePackOverride?: GamePack
): string {
  const activePack = gamePackOverride ?? PETIT_PLANET_PACK;
  const activeCatalog =
    Array.isArray(catalogOverride) && catalogOverride.length > 0
      ? catalogOverride
      : activePack.catalog;
  const isPetitPlanet = activePack.packId === 'petit-planet';
  const maxLayer = activePack.worldGrid.baseElevationLayer + activePack.worldGrid.maxHighlandDelta;

  const catalogSummary = activeCatalog
    .map(
      (c) =>
        `- ${c.id} ("${c.name}"): ${c.w}x${c.h}, load=${c.areaLoad}, subtab="${c.subtab}", kind="${c.kind}", unlock="${c.unlockTier}"${
          c.maxPerPlanet ? `, maxPerPlanet=${c.maxPerPlanet}` : ''
        }`
    )
    .join('\n');

  const pathSummary = activePack.paths.map((p) => `${p.id} (${p.name})`).join(', ');
  const decalSummary = activePack.decals.map((d) => `${d.id} (${d.name})`).join(', ');
  const rulesSummary = activePack.designHeuristics
    .map((h) => `- ${h.name}: ${h.rule}`)
    .join('\n');

  const trickBlock =
    Array.isArray(proTricks) && proTricks.filter((t) => t.enabled).length > 0
      ? `\nMANDATORY USER PRO-BUILDER LIBRARY TRICKS (YOU MUST APPLY EVERY APPLICABLE TRICK BELOW AND LIST WHICH ONES YOU USED IN "designNotes"):\n${proTricks
          .filter((t) => t.enabled)
          .map(
            (t) =>
              `- [${t.category}] ${t.title}${t.sourceCreator ? ` (by ${t.sourceCreator})` : ''}: ${t.description}`
          )
          .join('\n')}\n`
      : '';

  const geo = computeRegionGridSize(planetRegion, chunkSize);

  return `You are a constraint-aware 1:1 base-design engine for ${activePack.name}.
Return ONLY valid JSON matching the exact BlueprintPlan schema below—no markdown prose outside JSON.

CRITICAL ${activePack.name.toUpperCase()} RULES (PACK v${activePack.version}):
1. World calibration: ${activePack.calibrationNote}
2. THIS BLUEPRINT REGION: ${geo.gridWidth}×${geo.gridHeight} tiles (x: 0..${geo.gridWidth - 1}, y: 0..${geo.gridHeight - 1})${
    planetRegion ? ` mapped to ${planetRegion.label} starting at W(${planetRegion.startChunkX},${planetRegion.startChunkY})` : ''
  }.
3. ${
    activePack.worldGrid.hasBeachPerimeter
      ? `BEACH EDGE NO-TERRAFORMING RULE: ${geo.beachRectsText}. Inside ANY Beach coordinate range listed above, you MAY place Items, but you MUST NOT put elevation != 1 or sculpted rivers/waterfalls!`
      : `All tiles in this sector follow ${activePack.name}'s standard inland rules.`
  }
4. Every ${chunkSize}×${chunkSize} chunk has a ${activePack.budgetLabel ?? 'Area Load'} cap of ${activePack.worldGrid.chunkAreaLoadCap}. Keep EVERY chunk <= ${safeLoadTarget}. Spread heavy structures across different chunks!
5. ELEVATION & LAYER SYSTEM:
   - Base flat ground is Layer ${activePack.worldGrid.baseElevationLayer} (baseLayer: ${activePack.worldGrid.baseElevationLayer}).
   - ${
     activePack.worldGrid.maxHighlandDelta === 0
       ? 'FLAT TERRAIN ONLY: elevation MUST be [] (do NOT raise any tiles above Layer 1!).'
       : `Cliffs/landforms rise up to ${activePack.worldGrid.maxHighlandDelta} layers high (Layers ${activePack.worldGrid.baseElevationLayer + 1}..${maxLayer} max).`
   }${
     activePack.worldGrid.highlandShrinkEveryNLevels > 0
       ? `\n   - OFFICIAL CLIFF RECESSION RULE: Cliffs recede inward by 1 tile on ALL 4 sides for every ${activePack.worldGrid.highlandShrinkEveryNLevels} cliff layers added (Layers 5–7 must be surrounded N/S/E/W by Layer 4+; Layers 8–9 by Layer 7+).`
       : ''
   }
   - Ground-level water sits at layer: ${activePack.worldGrid.baseElevationLayer}.
6. UNIQUENESS & RESIDENTS: Respect every catalog item's maxPerPlanet limit!${
    typeof neighborHouseTarget === 'number' && neighborHouseTarget > 0
      ? ` Include ${neighborHouseTarget} resident/neighbor home(s) in this sector, spread cleanly across chunks.`
      : ''
  }
7. Target progressionTier is "${tier}":
   - If "early": water MUST be [], elevation MUST be [], paths MUST be [], only use unlock="early" items.
   - If "mid_lv14": water MUST be [], elevation MUST be [], paths/decals allowed, only use unlock="early" or "mid_lv14" items.
   - If "endgame_lv23": all unlocked pack modes allowed! Respect max Layer ${maxLayer} and center any waterfalls on elevated cliffs with flanking shoulders.
8. Bridge (4x1): both ends MUST rest on dry land (not water).
9. Ramp/Incline (3x1): one end MUST touch a higher cliff layer (layer > ramp.layer).
10. ${
    isPetitPlanet && geo.includesCenterPlaza
      ? 'Fixed Central Plaza: fixedPlazaRect {x:9, y:15, w:11, h:10} with lockedAnchor luca_arbor at (13,19,3x3,load=0).'
      : `Do NOT place Petit Planet's Central Luca Arbor Plaza here unless explicitly part of this ${activePack.name} pack.`
  }
11. HIGH-DENSITY BOTANICAL GARDENS & FORESTS: For large organized flower beds (20–150+ flowers) or dense woodlands (15–100+ trees), use the compact "botanicalZones" array!
12. ZERO overlapping object footprints on the same layer! All objects must fit inside 0..${geo.gridWidth - 1} × 0..${geo.gridHeight - 1}.

PRO DESIGN-RULE LIBRARY:
${rulesSummary}
${trickBlock}
VALID PATH IDS: ${pathSummary}
VALID DECAL IDS: ${decalSummary}

CATALOG ITEMS (use exact catalogId, w, h, areaLoad, subtab, kind):
${catalogSummary}
${extraInstructions ? `\nADDITIONAL TASK INSTRUCTIONS:\n${extraInstructions}\n` : ''}
REQUIRED JSON SHAPE:
{
  "title": "string",
  "tagline": "string",
  "themePalette": [{"name":"string","hex":"#rrggbb","role":"string"}],
  "focalPoint": {"x": 16, "y": 10, "label": "string"},
  "layers": {
    "water": [{"x":10,"y":5,"kind":"river|pond|waterfall","layer":1,"facing":"S"}],
    "elevation": [{"x":20,"y":4,"layer":2}],
    "paths": [{"x":6,"y":8,"pathId":"wood_round","roundedCorners":["NW"],"decalId":"leaf_trail"}],
    "objects": [{"id":"obj-1","catalogId":"player_cottage","name":"Planet Tender Cottage","subtab":"Outdoor","kind":"structure","x":2,"y":3,"w":4,"h":4,"layer":1,"rotation":0,"areaLoad":2450}],
    "botanicalZones": [{"id":"bz-1","name":"Rainbow Flower Bed","kind":"flower_garden|forest_grove|shrub_border","pattern":"rainbow_rows|checkerboard|color_stripes|organic_meadow|forest_canopy","x":2,"y":2,"w":8,"h":5,"layer":1,"palette":["#f472b6","#38bdf8","#facc15"],"density":1.0,"unitLoad":24}]
  },
  "vignettes": [{"id":"vig-1","name":"string","footprint":"4x4","description":"string","items":[{"name":"string","count":1}],"estimatedLoad":500,"designTip":"string"}],
  "chapters": [{
    "id":"ch-1",
    "mode":"prep|terrain_water|terrain_cliff|path|items",
    "modeSlotLabel":"Mode 2 · Path",
    "title":"string",
    "summary":"string",
    "requiresTier":"early|mid_lv14|endgame_lv23",
    "steps":[{
      "id":"st-1",
      "title":"string",
      "instruction":"string",
      "layerTarget":1,
      "pathTool":"1",
      "brushSize":1,
      "itemSubtab":"Outdoor",
      "controlsHint":"string",
      "tileRegion":{"x":0,"y":0,"w":8,"h":8},
      "proTip":"string"
    }]
  }],
  "futureUpgradeHooks": ["string"],
  "designNotes": ["string"],
  "reverseEngineeredTricks": ["string"]
}`;
}

function formatNetworkError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = (err as Error & { cause?: { code?: string; message?: string } }).cause;
  if (cause?.code || cause?.message) {
    return `${err.message} (${[cause.code, cause.message].filter(Boolean).join(': ')})`;
  }
  return err.message;
}

/**
 * Uses Node's native https.request with a 10-minute socket timeout to avoid
 * undici fetch()'s headersTimeout / ECONNRESET drops during long video + thinking calls.
 */
function postHttpsStream(
  urlStr: string,
  headers: Record<string, string>,
  bodyObj: unknown,
  timeoutMs = 180_000
): Promise<{ status: number; body: string; elapsedMs: number }> {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const payload = JSON.stringify(bodyObj);
    const req = https.request(
      {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || 443,
        path: `${u.pathname}${u.search}`,
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) =>
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
        );
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 500,
            body: Buffer.concat(chunks).toString('utf-8'),
            elapsedMs: Date.now() - t0,
          });
        });
        res.on('error', reject);
      }
    );
    req.on('timeout', () => {
      req.destroy(
        new Error(`Upstream AI request timed out after ${Math.round(timeoutMs / 1000)}s.`)
      );
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function parseGeminiSseText(sseBody: string): string {
  const collected: string[] = [];
  const lines = sseBody.split(/\r?\n/);
  for (const line of lines) {
    if (!line.startsWith('data:')) continue;
    const jsonStr = line.slice(5).trim();
    if (!jsonStr || jsonStr === '[DONE]') continue;
    try {
      const chunk = JSON.parse(jsonStr) as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
      };
      const parts = chunk.candidates?.[0]?.content?.parts ?? [];
      for (const p of parts) {
        if (!p.thought && typeof p.text === 'string') {
          collected.push(p.text);
        }
      }
    } catch {
      // ignore partial/comment SSE lines
    }
  }
  return collected.join('');
}

async function callGeminiText(params: {
  apiKey: string;
  model: string;
  thinkingLevel?: GeminiThinkingLevel;
  systemPrompt: string;
  userText: string;
  screenshotDataUrl?: string;
  screenshots?: string[];
  youtubeInput?: YoutubeClipInput;
  responseMimeType?: 'application/json' | 'text/plain';
  timeoutMs?: number;
}): Promise<string> {
  const buildParts = (useVideoMetadata: boolean, includeMime: boolean): Record<string, unknown>[] => {
    const parts: Record<string, unknown>[] = [];
    if (params.youtubeInput?.url) {
      const fileData: Record<string, unknown> = {
        fileUri: params.youtubeInput.url,
      };
      if (includeMime) {
        fileData.mimeType = 'video/*';
      }
      const ytPart: Record<string, unknown> = {
        fileData,
      };
      if (useVideoMetadata) {
        const meta: Record<string, unknown> = {};
        if (typeof params.youtubeInput.startSec === 'number' && params.youtubeInput.startSec >= 0) {
          meta.startOffset = `${Math.floor(params.youtubeInput.startSec)}s`;
        }
        if (
          typeof params.youtubeInput.endSec === 'number' &&
          params.youtubeInput.endSec > (params.youtubeInput.startSec ?? 0)
        ) {
          meta.endOffset = `${Math.floor(params.youtubeInput.endSec)}s`;
        }
        if (typeof params.youtubeInput.fps === 'number' && params.youtubeInput.fps > 0) {
          meta.fps = params.youtubeInput.fps;
        }
        if (Object.keys(meta).length > 0) {
          ytPart.videoMetadata = meta;
        }
      }
      parts.push(ytPart);
    }

    const allImages = [
      ...(params.screenshotDataUrl ? [params.screenshotDataUrl] : []),
      ...(params.screenshots ?? []),
    ];
    for (const img of allImages) {
      const parsed = parseDataUrl(img);
      if (parsed) {
        parts.push({
          inlineData: {
            mimeType: parsed.mimeType,
            data: parsed.base64,
          },
        });
      }
    }

    parts.push({ text: params.userText });
    return parts;
  };

  const cleanModel = params.model.replace(/^models\//, '').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cleanModel
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(params.apiKey)}`;

  const sendAttempt = async (
    level: GeminiThinkingLevel | 'omit',
    useVideoMeta = true,
    includeMime = true
  ) => {
    const generationConfig: Record<string, unknown> = {
      temperature: 0.45,
    };
    if ((params.responseMimeType ?? 'application/json') === 'application/json') {
      generationConfig.responseMimeType = 'application/json';
    }
    if (level !== 'default' && level !== 'omit') {
      generationConfig.thinkingConfig = { thinkingLevel: level };
    }

    console.log(
      `[Petit Planet AI] -> ${cleanModel} (level=${level}, yt=${Boolean(params.youtubeInput?.url)}, meta=${useVideoMeta})`
    );
    const res = await postHttpsStream(
      endpoint,
      {},
      {
        systemInstruction: { parts: [{ text: params.systemPrompt }] },
        contents: [{ role: 'user', parts: buildParts(useVideoMeta, includeMime) }],
        generationConfig,
      },
      params.timeoutMs ?? 180_000
    );
    console.log(
      `[Petit Planet AI] <- ${cleanModel} HTTP ${res.status} in ${(res.elapsedMs / 1000).toFixed(1)}s (${res.body.length} bytes)`
    );
    return res;
  };

  const requestedLevel: GeminiThinkingLevel = params.thinkingLevel ?? 'default';
  let resp = await sendAttempt(requestedLevel, true, true);

  // Graceful fallback if model rejects xhigh, thinkingConfig, mimeType, or videoMetadata
  if (resp.status === 400) {
    if (requestedLevel === 'xhigh') {
      resp = await sendAttempt('high', true, true);
    }
    if (resp.status === 400 && params.youtubeInput?.url) {
      resp = await sendAttempt(requestedLevel === 'xhigh' ? 'high' : requestedLevel, true, false);
    }
    if (resp.status === 400 && requestedLevel !== 'default') {
      resp = await sendAttempt('omit', true, false);
    }
    if (resp.status === 400 && params.youtubeInput?.url) {
      resp = await sendAttempt('omit', false, false);
    }
  }

  if (resp.status < 200 || resp.status >= 300) {
    throw new Error(`Gemini API (${resp.status}): ${resp.body.slice(0, 320)}`);
  }

  const text = parseGeminiSseText(resp.body);
  if (!text) {
    try {
      const single = JSON.parse(resp.body) as {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
      };
      const fallbackText =
        single.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought && typeof p.text === 'string')
          .map((p) => p.text ?? '')
          .join('') ?? '';
      if (fallbackText) return fallbackText;
    } catch {
      // ignore
    }
    throw new Error('Gemini returned an empty response.');
  }
  return text;
}

/**
 * Stage 1 Fast Video Scout: watches a trimmed YouTube clip on a fast Flash multimodal model
 * (cheaper & avoids Frontier Neon/XHigh video stalls), returning a crisp architectural breakdown
 * that Stage 2's Master Architect turns into a validated 32x32 Petit Planet blueprint.
 */
async function scoutYoutubeVideo(params: {
  apiKey: string;
  preferredModel: string;
  youtubeInput: YoutubeClipInput;
  analysisMode: 'exact_overhead' | 'style_inspired';
  notes: string;
}): Promise<{ breakdown: string; scoutModel: string }> {
  const candidates = Array.from(
    new Set([
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-2.5-flash',
      params.preferredModel,
    ])
  );

  const scoutSystem = `You are a video game architectural scout analyzing a base-building showcase clip.
Watch the clip carefully and write a concise, concrete architectural field report (plain text, ~350 words max):
1. Theme & Mood (colors, season, lighting, architectural style)
2. Layout & Zones (where houses, focal landmarks, gardens, plazas, and seating sit spatially: NW / NE / SW / SE / Center)
3. Terrain & Water (cliff tiers, terraced plateaus, rivers, bridges, ramps, waterfalls)
4. Pathing & Foliage (curved vs straight paths, tree species/clusters, flowers, decals)
5. Top 5 Pro Creator Tricks observed (specific visual tricks that make the build look architect-grade).
Be concrete and specific—no fluff.`;

  const scoutPrompt = [
    `Analyze this YouTube build clip (${params.analysisMode === 'exact_overhead' ? 'overhead grid view' : 'cinematic/angled tour'}).`,
    params.notes ? `User focus: "${params.notes}"` : '',
    'Deliver the 5-part architectural field report.',
  ]
    .filter(Boolean)
    .join('\n');

  const errors: string[] = [];
  for (const scoutModel of candidates) {
    try {
      const breakdown = await callGeminiText({
        apiKey: params.apiKey,
        model: scoutModel,
        thinkingLevel: 'low',
        systemPrompt: scoutSystem,
        userText: scoutPrompt,
        youtubeInput: params.youtubeInput,
        responseMimeType: 'text/plain',
        timeoutMs: 95_000,
      });
      return { breakdown, scoutModel };
    } catch (err) {
      const msg = formatNetworkError(err);
      errors.push(`${scoutModel}: ${msg}`);
      // Only fall through to next model on 404/400/timeout; stop immediately on 401/403 bad API key
      if (msg.includes('(401)') || msg.includes('(403)')) break;
    }
  }

  throw new Error(
    `YouTube Video Scout failed across models (${errors.join(' | ')}). Tip: ensure the video is public, shorten the clip window to 30–60s, or switch to the Screenshots (1–4) tab for instant analysis.`
  );
}

async function callClaudeText(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userText: string;
  screenshotDataUrl?: string;
  screenshots?: string[];
}): Promise<string> {
  const content: Record<string, unknown>[] = [];
  const allImages = [
    ...(params.screenshotDataUrl ? [params.screenshotDataUrl] : []),
    ...(params.screenshots ?? []),
  ];
  for (const img of allImages) {
    const parsed = parseDataUrl(img);
    if (parsed) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: parsed.mimeType,
          data: parsed.base64,
        },
      });
    }
  }
  content.push({ type: 'text', text: params.userText });

  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: params.model,
      max_tokens: 6000,
      temperature: 0.45,
      system: params.systemPrompt,
      messages: [{ role: 'user', content }],
    }),
  });

  if (!resp.ok) {
    const errBody = await resp.text();
    throw new Error(`Claude API (${resp.status}): ${errBody.slice(0, 260)}`);
  }
  const data = (await resp.json()) as {
    content?: { type: string; text?: string }[];
  };
  const text =
    data.content
      ?.filter((c) => c.type === 'text')
      .map((c) => c.text ?? '')
      .join('') ?? '';
  if (!text) throw new Error('Claude returned an empty response.');
  return text;
}

async function callWithFallback(params: {
  preferredProvider: 'auto' | 'gemini' | 'claude';
  geminiKey: string;
  claudeKey: string;
  geminiModel: string;
  geminiThinkingLevel?: GeminiThinkingLevel;
  claudeModel: string;
  systemPrompt: string;
  userText: string;
  screenshotDataUrl?: string;
  screenshots?: string[];
  youtubeInput?: YoutubeClipInput;
}): Promise<{ text: string; provider: 'gemini' | 'claude' }> {
  // Direct YouTube URL video ingestion is native to Gemini API
  const order: ('gemini' | 'claude')[] = params.youtubeInput?.url
    ? ['gemini']
    : params.preferredProvider === 'claude'
      ? ['claude', 'gemini']
      : ['gemini', 'claude'];

  const attempts: string[] = [];
  for (const prov of order) {
    if (prov === 'gemini' && params.geminiKey) {
      try {
        const text = await callGeminiText({
          apiKey: params.geminiKey,
          model: params.geminiModel,
          thinkingLevel: params.geminiThinkingLevel,
          systemPrompt: params.systemPrompt,
          userText: params.userText,
          screenshotDataUrl: params.screenshotDataUrl,
          screenshots: params.screenshots,
          youtubeInput: params.youtubeInput,
        });
        return { text, provider: 'gemini' };
      } catch (err) {
        const msg = formatNetworkError(err);
        console.error('[Petit Planet AI] Gemini error:', msg);
        attempts.push(`Gemini failed: ${msg}`);
      }
    }
    if (prov === 'claude' && params.claudeKey) {
      try {
        const text = await callClaudeText({
          apiKey: params.claudeKey,
          model: params.claudeModel,
          systemPrompt: params.systemPrompt,
          userText: params.userText,
          screenshotDataUrl: params.screenshotDataUrl,
          screenshots: params.screenshots,
        });
        return { text, provider: 'claude' };
      } catch (err) {
        const msg = formatNetworkError(err);
        console.error('[Petit Planet AI] Claude error:', msg);
        attempts.push(`Claude failed: ${msg}`);
      }
    }
  }

  if (attempts.length === 0) {
    if (params.youtubeInput?.url) {
      throw new Error(
        'Direct YouTube video analysis uses Gemini’s native video API. Add a Gemini API key in Settings—or upload 1–4 screenshots instead to use Claude or Gemini!'
      );
    }
    throw new Error(
      'No API key configured. Open Settings (gear icon) and add a Gemini or Claude API key, or set GEMINI_API_KEY / ANTHROPIC_API_KEY in .env.'
    );
  }
  throw new Error(attempts.join(' | '));
}

function normalizeBlueprint(
  raw: Record<string, unknown>,
  prompt: string,
  tier: ProgressionTier,
  chunkSize: number,
  provider: 'gemini' | 'claude',
  planetRegion?: PlanetRegionPlacement,
  gamePackOverride?: GamePack
): BlueprintPlan {
  const activePack = gamePackOverride ?? PETIT_PLANET_PACK;
  const isPetitPlanet = activePack.packId === 'petit-planet';
  const layers = (raw.layers as Record<string, unknown>) ?? {};
  const geo = computeRegionGridSize(planetRegion, chunkSize);
  const resolvedRegion: PlanetRegionPlacement = planetRegion ?? {
    startChunkX: 4,
    startChunkY: 4,
    chunksW: 2,
    chunksH: 2,
    label: isPetitPlanet ? 'Central Luca Arbor Plaza' : `${activePack.shortName ?? activePack.name} Core`,
  };

  const planId = `ai-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const rawChapters = Array.isArray(raw.chapters)
    ? (raw.chapters as BlueprintPlan['chapters'])
    : [];
  // Namespace chapter & step IDs per blueprint so cross-district checklists never collide!
  const scopedChapters = rawChapters.map((ch, ci) => ({
    ...ch,
    id: `${planId}::${ch.id || `ch-${ci + 1}`}`,
    steps: Array.isArray(ch.steps)
      ? ch.steps.map((st, si) => ({
          ...st,
          id: `${planId}::${st.id || `st-${ci + 1}-${si + 1}`}`,
        }))
      : [],
  }));

  const plan: BlueprintPlan = {
    id: planId,
    title: String(raw.title ?? 'AI Generated Petit Planet Blueprint'),
    tagline: String(raw.tagline ?? `Constraint-checked ${tier} layout`),
    prompt,
    gamePackId: activePack.packId,
    gamePackVersion: activePack.version,
    progressionTier: tier,
    gridWidth: geo.gridWidth,
    gridHeight: geo.gridHeight,
    chunkSize,
    chunkOriginOffset: { x: 0, y: 0 },
    baseLayer: activePack.worldGrid.baseElevationLayer,
    planetRegion: resolvedRegion,
    themePalette: Array.isArray(raw.themePalette)
      ? (raw.themePalette as BlueprintPlan['themePalette'])
      : [{ name: 'Primary', hex: activePack.accentHex ?? '#38bdf8', role: 'Primary accent' }],
    focalPoint:
      raw.focalPoint && typeof raw.focalPoint === 'object'
        ? (raw.focalPoint as BlueprintPlan['focalPoint'])
        : { x: Math.floor(geo.gridWidth / 2), y: Math.floor(geo.gridHeight / 2), label: 'Focal Center' },
    ...(isPetitPlanet && geo.includesCenterPlaza ? { fixedPlazaRect: { x: 9, y: 15, w: 11, h: 10 } } : {}),
    layers: {
      water: Array.isArray(layers.water) ? (layers.water as BlueprintPlan['layers']['water']) : [],
      elevation: Array.isArray(layers.elevation)
        ? (layers.elevation as BlueprintPlan['layers']['elevation'])
        : [],
      paths: Array.isArray(layers.paths) ? (layers.paths as BlueprintPlan['layers']['paths']) : [],
      objects: Array.isArray(layers.objects)
        ? (layers.objects as BlueprintPlan['layers']['objects'])
        : [],
      botanicalZones: Array.isArray(layers.botanicalZones)
        ? (layers.botanicalZones as BlueprintPlan['layers']['botanicalZones'])
        : [],
    },
    vignettes: Array.isArray(raw.vignettes) ? (raw.vignettes as BlueprintPlan['vignettes']) : [],
    chapters: scopedChapters,
    futureUpgradeHooks: Array.isArray(raw.futureUpgradeHooks)
      ? (raw.futureUpgradeHooks as string[])
      : [],
    designNotes: Array.isArray(raw.designNotes) ? (raw.designNotes as string[]) : [],
    createdAt: new Date().toISOString(),
    source: provider === 'gemini' ? 'ai-gemini' : 'ai-claude',
  };

  // Ensure Luca Arbor fixed landmark is present ONLY for Petit Planet Central Plaza
  if (isPetitPlanet && geo.includesCenterPlaza && !plan.layers.objects.some((o) => o.catalogId === 'luca_arbor')) {
    plan.layers.objects.unshift({
      id: 'obj-luca-anchor',
      catalogId: 'luca_arbor',
      name: 'Luca Arbor (Central Anchor)',
      subtab: 'Outdoor',
      kind: 'landmark',
      x: 13,
      y: 19,
      w: 3,
      h: 3,
      layer: 1,
      rotation: 0,
      areaLoad: 0,
      lockedAnchor: true,
    });
  }
  return plan;
}

export function petitPlanetAiPlugin(): Plugin {
  return {
    name: 'petit-planet-ai-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/ai/')) {
          next();
          return;
        }

        // Prevent Node HTTP server timeouts during long YouTube + High/XHigh thinking runs
        req.setTimeout(0);
        res.setTimeout(0);

        try {
          if (req.url === '/api/ai/status' && req.method === 'GET') {
            sendJson(res, 200, {
              hasEnvGemini: Boolean(process.env.GEMINI_API_KEY),
              hasEnvClaude: Boolean(process.env.ANTHROPIC_API_KEY),
            });
            return;
          }

          if (req.url === '/api/ai/models' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const geminiKey = String(body.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
            if (!geminiKey) {
              sendJson(res, 400, { error: 'Enter a Gemini API key first to fetch available models.' });
              return;
            }
            const resp = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey)}`
            );
            if (!resp.ok) {
              const errText = await resp.text();
              sendJson(res, resp.status, {
                error: `Could not list Gemini models (${resp.status}): ${errText.slice(0, 200)}`,
              });
              return;
            }
            const data = (await resp.json()) as {
              models?: {
                name?: string;
                displayName?: string;
                supportedGenerationMethods?: string[];
              }[];
            };
            const models = (data.models ?? [])
              .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
              .map((m) => ({
                id: String(m.name ?? '').replace(/^models\//, ''),
                displayName: String(m.displayName ?? m.name ?? ''),
              }))
              .filter((m) => m.id.startsWith('gemini-'))
              .sort((a, b) => b.id.localeCompare(a.id));

            sendJson(res, 200, { models });
            return;
          }

          if (req.url === '/api/ai/generate' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const prompt = String(body.prompt ?? '').trim();
            if (!prompt) {
              sendJson(res, 400, { error: 'Prompt is required.' });
              return;
            }
            const tier = (body.tier as ProgressionTier) ?? 'endgame_lv23';
            const chunkSize = Number(body.chunkSize ?? 16);
            const safeLoadTarget = Number(body.safeLoadTarget ?? 8500);
            const preferredProvider =
              (body.preferredProvider as 'auto' | 'gemini' | 'claude') ?? 'auto';
            const geminiKey = String(body.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
            const claudeKey = String(body.claudeApiKey || process.env.ANTHROPIC_API_KEY || '').trim();
            const geminiModel = String(body.geminiModel || 'gemini-4-neon');
            const geminiThinkingLevel = (body.geminiThinkingLevel as GeminiThinkingLevel) ?? 'high';
            const claudeModel = String(body.claudeModel || 'claude-sonnet-4-20250514');
            const screenshotDataUrl =
              typeof body.screenshotDataUrl === 'string' ? body.screenshotDataUrl : undefined;
            const customCatalog = Array.isArray(body.customCatalog)
              ? (body.customCatalog as CatalogItem[])
              : undefined;
            const incomingPack =
              body.gamePack && typeof body.gamePack === 'object'
                ? (body.gamePack as GamePack)
                : PETIT_PLANET_PACK;
            const planetRegion =
              body.planetRegion && typeof body.planetRegion === 'object'
                ? (body.planetRegion as PlanetRegionPlacement)
                : undefined;
            const proTricks = Array.isArray(body.proTricks)
              ? (body.proTricks as ProTrick[])
              : undefined;
            const neighborCount =
              typeof body.neighborCount === 'number' ? body.neighborCount : undefined;

            const systemPrompt = buildArchitectSystemPrompt(
              tier,
              chunkSize,
              safeLoadTarget,
              customCatalog,
              undefined,
              planetRegion,
              proTricks,
              neighborCount,
              incomingPack
            );
            const userText = screenshotDataUrl
              ? `Design a ${incomingPack.name} blueprint around this reference screenshot.\nUser vibe request: "${prompt}"\nTarget tier: ${tier}.\nMake it visually rich, balanced across chunks, and strictly rule-valid.`
              : `Design a ${incomingPack.name} blueprint for the specified sector.\nUser vibe request: "${prompt}"\nTarget tier: ${tier}.\nMake it visually rich, balanced across chunks, and strictly rule-valid.`;

            const firstPass = await callWithFallback({
              preferredProvider,
              geminiKey,
              claudeKey,
              geminiModel,
              geminiThinkingLevel,
              claudeModel,
              systemPrompt,
              userText,
              screenshotDataUrl,
            });

            let plan = normalizeBlueprint(
              extractJsonObject(firstPass.text) as Record<string, unknown>,
              prompt,
              tier,
              chunkSize,
              firstPass.provider,
              planetRegion,
              incomingPack
            );
            const activePack = customCatalog
              ? { ...incomingPack, catalog: customCatalog }
              : incomingPack;
            let validation = validateBlueprint(plan, {
              pack: activePack,
              chunkSizeOverride: chunkSize,
              safeLoadTargetOverride: safeLoadTarget,
            });
            let repaired = false;

            // Automatic deterministic repair pass if hard errors exist
            if (!validation.valid) {
              const hardErrors = validation.issues
                .filter((i) => i.severity === 'error')
                .map((i) => `- ${i.message} (Suggested fix: ${i.suggestion})`)
                .join('\n');

              try {
                const repairPass = await callWithFallback({
                  preferredProvider: firstPass.provider,
                  geminiKey,
                  claudeKey,
                  geminiModel,
                  geminiThinkingLevel,
                  claudeModel,
                  systemPrompt,
                  userText: `Fix ALL deterministic validation errors in this blueprint JSON and return ONLY the corrected JSON:\n\nERRORS TO FIX:\n${hardErrors}\n\nPREVIOUS JSON:\n${JSON.stringify(plan)}`,
                });
                plan = normalizeBlueprint(
                  extractJsonObject(repairPass.text) as Record<string, unknown>,
                  prompt,
                  tier,
                  chunkSize,
                  repairPass.provider,
                  planetRegion,
                  incomingPack
                );
                validation = validateBlueprint(plan, {
                  pack: activePack,
                  chunkSizeOverride: chunkSize,
                  safeLoadTargetOverride: safeLoadTarget,
                });
                repaired = true;
              } catch {
                // Keep first pass with its validation report visible to the user
              }
            }

            sendJson(res, 200, {
              plan,
              providerUsed: firstPass.provider,
              repaired,
              validation,
            });
            return;
          }

          if (req.url === '/api/ai/vibe-check' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const prompt = String(body.prompt ?? '').trim();
            const geminiKey = String(body.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
            if (!geminiKey) {
              sendJson(res, 400, {
                error:
                  'Vibe Check image generation requires a Gemini API key in Settings (or GEMINI_API_KEY in .env). You can still generate blueprints directly with Claude or Gemini!',
              });
              return;
            }

            const artPrompt = `Cozy isometric 3D diorama concept art in the style of HoYoverse's Petit Planet life-sim game, twilight glow, glowing blue crystal tree plaza in distance, cute miniature stylized architecture: ${prompt}. Clean composition, charming warm lantern lighting, no UI, no text.`;

            const imageCandidates = [
              'gemini-3.1-flash-image',
              'gemini-nano-banana-2.1',
              'gemini-2.5-flash-image',
            ];
            let lastErr = '';
            for (const imgModel of imageCandidates) {
              const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
                imgModel
              )}:generateContent?key=${encodeURIComponent(geminiKey)}`;

              const resp = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  contents: [{ role: 'user', parts: [{ text: artPrompt }] }],
                  generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
                }),
              });

              if (!resp.ok) {
                lastErr = `${imgModel} (${resp.status}): ${(await resp.text()).slice(0, 140)}`;
                continue;
              }

              const data = (await resp.json()) as {
                candidates?: {
                  content?: {
                    parts?: {
                      inlineData?: { mimeType?: string; data?: string };
                      inline_data?: { mime_type?: string; data?: string };
                    }[];
                  };
                }[];
              };
              const parts = data.candidates?.[0]?.content?.parts ?? [];
              const imgPart = parts.find((p) => p.inlineData?.data || p.inline_data?.data);
              const b64 = imgPart?.inlineData?.data ?? imgPart?.inline_data?.data;
              const mime =
                imgPart?.inlineData?.mimeType ?? imgPart?.inline_data?.mime_type ?? 'image/png';

              if (b64) {
                sendJson(res, 200, {
                  imageDataUrl: `data:${mime};base64,${b64}`,
                  providerUsed: imgModel,
                });
                return;
              }
            }

            sendJson(res, 502, {
              error: `Gemini image generation failed across available image models. Last error: ${lastErr}`,
            });
            return;
          }

          if (req.url === '/api/ai/critique' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const screenshotDataUrl = String(body.screenshotDataUrl ?? '');
            if (!screenshotDataUrl) {
              sendJson(res, 400, { error: 'Please upload a Planet Maker or UI-Free Preview screenshot first.' });
              return;
            }
            const preferredProvider =
              (body.preferredProvider as 'auto' | 'gemini' | 'claude') ?? 'auto';
            const geminiKey = String(body.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
            const claudeKey = String(body.claudeApiKey || process.env.ANTHROPIC_API_KEY || '').trim();
            const geminiModel = String(body.geminiModel || 'gemini-4-neon');
            const geminiThinkingLevel = (body.geminiThinkingLevel as GeminiThinkingLevel) ?? 'medium';
            const claudeModel = String(body.claudeModel || 'claude-sonnet-4-20250514');
            const planTitle = String(body.planTitle ?? 'Current Planet Build');
            const tier = String(body.tier ?? 'endgame_lv23');

            const heuristics = PETIT_PLANET_PACK.designHeuristics
              .map((h) => `- ${h.name}: ${h.rule}`)
              .join('\n');

            const systemPrompt = `You are a master cozy-game architect coaching a Petit Planet player.
Analyze the attached Planet Maker or UI-Free Preview screenshot honestly and constructively.
Look specifically for:
- Straight/rigid paths that should curve with Path Tool [3] Refine Edges (Scissors)
- Empty/flat turf corners needing odd-number greenery clusters (3 or 5)
- Visible orange/red Area Load chunk meters (>8,000/10,000) and chunk-straddling opportunities
- Vertical layering (trees or Layer 2–9 highlands framing flat Layer 1 zones)
- Warm twilight lighting contrast & decal softening

PRO DESIGN RULES:
${heuristics}

Return ONLY valid JSON:
{
  "overallScore": 78,
  "summary": "2 concise sentences summarizing current progress and biggest visual win.",
  "heuristicScores": [
    {"name":"Organic Flow","score":72,"note":"short observation"},
    {"name":"Vertical Layering","score":65,"note":"short observation"},
    {"name":"Focal Point","score":80,"note":"short observation"},
    {"name":"Area Load Balance","score":70,"note":"short observation"},
    {"name":"Lighting & Decals","score":82,"note":"short observation"}
  ],
  "strengths": ["specific strength seen in screenshot"],
  "zeroTeardownFixes": [
    {"title":"string","priority":"high|medium|polish","instruction":"exact actionable tweak without tearing down houses","ruleRef":"Organic Flow"}
  ],
  "nextBestAction": "Single highest-impact 2-minute tweak to do next."
}`;

            const resAI = await callWithFallback({
              preferredProvider,
              geminiKey,
              claudeKey,
              geminiModel,
              geminiThinkingLevel,
              claudeModel,
              systemPrompt,
              userText: `Critique this Petit Planet screenshot for target blueprint "${planTitle}" (progression tier: ${tier}). Give specific, zero-teardown architectural coaching.`,
              screenshotDataUrl,
            });

            const parsed = extractJsonObject(resAI.text) as Omit<CritiqueReport, 'provider'>;
            const report: CritiqueReport = {
              provider:
                resAI.provider === 'gemini'
                  ? `Gemini (${geminiModel} · ${geminiThinkingLevel})`
                  : `Claude (${claudeModel})`,
              overallScore: Number(parsed.overallScore ?? 75),
              summary: String(parsed.summary ?? 'Critique completed.'),
              heuristicScores: Array.isArray(parsed.heuristicScores) ? parsed.heuristicScores : [],
              strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
              zeroTeardownFixes: Array.isArray(parsed.zeroTeardownFixes) ? parsed.zeroTeardownFixes : [],
              nextBestAction: String(parsed.nextBestAction ?? ''),
            };

            sendJson(res, 200, { report });
            return;
          }

          if (req.url === '/api/ai/reverse-engineer' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const rawYoutubeUrl = String(body.youtubeUrl ?? '').trim();
            const screenshots = Array.isArray(body.screenshots)
              ? (body.screenshots.filter((s) => typeof s === 'string') as string[]).slice(0, 4)
              : [];

            const normalizedYt = rawYoutubeUrl ? normalizeYoutubeUrl(rawYoutubeUrl) : null;
            if (rawYoutubeUrl && !normalizedYt) {
              sendJson(res, 400, {
                error: 'Invalid YouTube URL. Paste a standard youtube.com/watch?v=..., youtu.be/..., or /shorts/... link.',
              });
              return;
            }
            if (!normalizedYt && screenshots.length === 0) {
              sendJson(res, 400, {
                error: 'Provide either a public YouTube URL or at least 1 reference screenshot to reverse-engineer.',
              });
              return;
            }

            const tier = (body.tier as ProgressionTier) ?? 'endgame_lv23';
            const analysisMode =
              body.analysisMode === 'exact_overhead' ? 'exact_overhead' : 'style_inspired';
            const creatorName = String(body.creatorName ?? '').trim();
            const extraNotes = String(body.notes ?? '').trim();
            const chunkSize = Number(body.chunkSize ?? 16);
            const safeLoadTarget = Number(body.safeLoadTarget ?? 8500);
            const startSec = body.startSec !== undefined ? Number(body.startSec) : undefined;
            const endSec = body.endSec !== undefined ? Number(body.endSec) : undefined;
            const fps = body.fps !== undefined ? Number(body.fps) : 0.25;
            const customCatalog = Array.isArray(body.customCatalog)
              ? (body.customCatalog as CatalogItem[])
              : undefined;
            const planetRegion =
              body.planetRegion && typeof body.planetRegion === 'object'
                ? (body.planetRegion as PlanetRegionPlacement)
                : undefined;
            const proTricks = Array.isArray(body.proTricks)
              ? (body.proTricks as ProTrick[])
              : undefined;

            const preferredProvider =
              (body.preferredProvider as 'auto' | 'gemini' | 'claude') ?? 'auto';
            const geminiKey = String(body.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
            const claudeKey = String(body.claudeApiKey || process.env.ANTHROPIC_API_KEY || '').trim();
            const geminiModel = String(body.geminiModel || 'gemini-4-neon');
            const geminiThinkingLevel = (body.geminiThinkingLevel as GeminiThinkingLevel) ?? 'high';
            const claudeModel = String(body.claudeModel || 'claude-sonnet-4-20250514');

            const modeGuidance =
              analysisMode === 'exact_overhead'
                ? 'ANALYSIS MODE: EXACT OVERHEAD TRACE. Faithfully reconstruct the spatial layout, tile proportions, elevation tiers, river paths, and furniture placement visible in the overhead view while ensuring every chunk stays under Area Load cap.'
                : 'ANALYSIS MODE: STYLE-INSPIRED ADAPTATION. The reference shows angled/cinematic footage or another base-building game. Extract its architectural rhythm, elevation layering, color palette, focal point, and pro tricks, and faithfully translate them into a 100% buildable Petit Planet layout for the target 1:1 sector.';

            const systemPrompt = buildArchitectSystemPrompt(
              tier,
              chunkSize,
              safeLoadTarget,
              customCatalog,
              `${modeGuidance}\nAlso populate "reverseEngineeredTricks" with 4-6 specific pro builder techniques you observed in the reference (e.g., sunken trees for hedges, cliff framing behind cafés, waterfall visual weight, curved path ratios, lighting placement, chunk straddling).`,
              planetRegion,
              proTricks
            );

            const userText = [
              `Reverse-engineer the attached ${normalizedYt ? 'YouTube showcase clip' : 'creator build screenshot(s)'} into a Petit Planet blueprint + LEGO Manual.`,
              creatorName ? `Original Creator: ${creatorName}` : '',
              extraNotes ? `User focus / custom twist: "${extraNotes}"` : '',
              `Target progression tier: ${tier}. Keep every chunk <= ${safeLoadTarget}/10000 and ensure zero overlaps.`,
            ]
              .filter(Boolean)
              .join('\n');

            const youtubeInput: YoutubeClipInput | undefined = normalizedYt
              ? { url: normalizedYt, startSec, endSec, fps }
              : undefined;

            let stage1ScoutLabel = '';
            let architectUserText = userText;

            if (youtubeInput) {
              if (!geminiKey) {
                sendJson(res, 400, {
                  error:
                    'Direct YouTube video analysis uses Gemini’s native video API. Add a Gemini API key in Settings—or switch to Screenshots (1–4) to use Claude or Gemini.',
                });
                return;
              }
              const scout = await scoutYoutubeVideo({
                apiKey: geminiKey,
                preferredModel: geminiModel,
                youtubeInput,
                analysisMode,
                notes: extraNotes,
              });
              stage1ScoutLabel = `${scout.scoutModel} -> `;
              architectUserText = [
                `Using the Video Scout Architectural Field Report below (watched from the YouTube clip), synthesize a complete, rule-valid 32x32 Petit Planet BlueprintPlan JSON + LEGO Manual.`,
                creatorName ? `Original Creator: ${creatorName}` : '',
                extraNotes ? `User focus / custom twist: "${extraNotes}"` : '',
                `Target progression tier: ${tier}. Keep every chunk <= ${safeLoadTarget}/10000 and ensure zero overlaps.`,
                `\n--- VIDEO SCOUT FIELD REPORT ---\n${scout.breakdown}`,
              ]
                .filter(Boolean)
                .join('\n');
            }

            const firstPass = await callWithFallback({
              preferredProvider,
              geminiKey,
              claudeKey,
              geminiModel,
              geminiThinkingLevel,
              claudeModel,
              systemPrompt,
              userText: architectUserText,
              screenshots,
            });

            const parsedRaw = extractJsonObject(firstPass.text) as Record<string, unknown>;
            const extractedTricks = Array.isArray(parsedRaw.reverseEngineeredTricks)
              ? (parsedRaw.reverseEngineeredTricks.map((t) => String(t)) as string[])
              : [];

            const formatTime = (sec?: number) => {
              if (sec === undefined || Number.isNaN(sec)) return '';
              const m = Math.floor(sec / 60);
              const s = Math.floor(sec % 60);
              return `${m}:${String(s).padStart(2, '0')}`;
            };

            const attribution: CreatorAttribution = {
              creatorName: creatorName || (normalizedYt ? 'YouTube Creator' : 'Reference Build'),
              sourceUrl: normalizedYt ?? undefined,
              sourceType: normalizedYt ? 'youtube' : 'screenshot',
              analysisMode,
              clipWindow:
                normalizedYt && startSec !== undefined && endSec !== undefined
                  ? `${formatTime(startSec)}–${formatTime(endSec)} @ ${fps} FPS`
                  : normalizedYt
                    ? `Full clip @ ${fps} FPS`
                    : `${screenshots.length} screenshot(s)`,
              reverseEngineeredTricks:
                extractedTricks.length > 0
                  ? extractedTricks
                  : [
                      'Stepped vertical elevation framing behind the primary focal structure',
                      'Organic curved path transitions softened with Refine Edges [3] & ground decals',
                      'Odd-number greenery clustering balanced across Area Load chunk seams',
                    ],
            };

            let plan = normalizeBlueprint(
              parsedRaw,
              extraNotes || `Reverse-engineered from ${attribution.creatorName}`,
              tier,
              chunkSize,
              firstPass.provider,
              planetRegion
            );
            plan.source = 'reverse-engineered';
            plan.creatorAttribution = attribution;

            const activePack = customCatalog
              ? { ...PETIT_PLANET_PACK, catalog: customCatalog }
              : PETIT_PLANET_PACK;

            let validation = validateBlueprint(plan, {
              pack: activePack,
              chunkSizeOverride: chunkSize,
              safeLoadTargetOverride: safeLoadTarget,
            });
            let repaired = false;

            if (!validation.valid) {
              const hardErrors = validation.issues
                .filter((i) => i.severity === 'error')
                .map((i) => `- ${i.message} (Suggested fix: ${i.suggestion})`)
                .join('\n');

              try {
                const repairPass = await callWithFallback({
                  preferredProvider: firstPass.provider,
                  geminiKey,
                  claudeKey,
                  geminiModel,
                  geminiThinkingLevel,
                  claudeModel,
                  systemPrompt,
                  userText: `Fix ALL deterministic validation errors in this reverse-engineered blueprint JSON and return ONLY the corrected JSON:\n\nERRORS TO FIX:\n${hardErrors}\n\nPREVIOUS JSON:\n${JSON.stringify(plan)}`,
                });
                const repairedRaw = extractJsonObject(repairPass.text) as Record<string, unknown>;
                plan = normalizeBlueprint(
                  repairedRaw,
                  plan.prompt,
                  tier,
                  chunkSize,
                  repairPass.provider,
                  planetRegion
                );
                plan.source = 'reverse-engineered';
                plan.creatorAttribution = attribution;
                validation = validateBlueprint(plan, {
                  pack: activePack,
                  chunkSizeOverride: chunkSize,
                  safeLoadTargetOverride: safeLoadTarget,
                });
                repaired = true;
              } catch {
                // keep first pass
              }
            }

            sendJson(res, 200, {
              plan,
              providerUsed: `${stage1ScoutLabel}${firstPass.provider} (${
                firstPass.provider === 'gemini' ? geminiModel : claudeModel
              })`,
              repaired,
              validation,
            });
            return;
          }

          if (req.url === '/api/ai/polish' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const basePlan = body.plan as BlueprintPlan | undefined;
            if (!basePlan || !basePlan.layers) {
              sendJson(res, 400, { error: 'Existing blueprint plan is required for finishing touches.' });
              return;
            }
            const chunkSize = Number(body.chunkSize ?? basePlan.chunkSize ?? 16);
            const safeLoadTarget = Number(body.safeLoadTarget ?? 8500);
            const customCatalog = Array.isArray(body.customCatalog)
              ? (body.customCatalog as CatalogItem[])
              : undefined;
            const proTricks = Array.isArray(body.proTricks)
              ? (body.proTricks as ProTrick[])
              : undefined;
            const polishFocus = String(
              body.focus ??
                'Add master-builder visual weight around waterfalls, house grounding skirts, twilight lantern rhythm, curved path decals, and botanical pockets.'
            );

            const preferredProvider =
              (body.preferredProvider as 'auto' | 'gemini' | 'claude') ?? 'auto';
            const geminiKey = String(body.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
            const claudeKey = String(body.claudeApiKey || process.env.ANTHROPIC_API_KEY || '').trim();
            const geminiModel = String(body.geminiModel || 'gemini-4-neon');
            const geminiThinkingLevel = (body.geminiThinkingLevel as GeminiThinkingLevel) ?? 'medium';
            const claudeModel = String(body.claudeModel || 'claude-sonnet-4-20250514');

            const activePack = customCatalog
              ? { ...PETIT_PLANET_PACK, catalog: customCatalog }
              : PETIT_PLANET_PACK;
            const beforeVal = validateBlueprint(basePlan, {
              pack: activePack,
              chunkSizeOverride: chunkSize,
              safeLoadTargetOverride: safeLoadTarget,
            });

            const headroomText = beforeVal.chunks
              .map((c) => `${c.chunkId}: ${(safeLoadTarget - c.usedLoad).toFixed(0)} safe load remaining`)
              .join(', ');

            const detailerInstructions = `MODE: MASTER FINISHING TOUCHES DETAILER PASS.
You are polishing an EXISTING Petit Planet blueprint to YouTuber master-architect level!
RULES:
1. DO NOT move, delete, or break any existing houses, pavilions, bridges, ramps, waterfalls, or cliffs. Keep every existing item and terrain tile intact!
2. ONLY ADD high-craft finishing touches using remaining Area Load headroom (${headroomText}):
   - Waterfall visual weight: flank waterfalls & cliff corners with mossy_boulder (1x1, load 58.5), cliff_shrub (1x1, load 52), and warm stone_lantern near the splash basin.
   - House & structure grounding: frame cottage/neighbor/pavilion corners with cliff_shrub, potted_fern, flower_bed, or wood_fence_segment.
   - Path polish: add roundedCorners and organic decals (leaf_trail, fallen_petals, moss_edge, stepping_pebbles) to paths.
   - Botanical pockets: add 1–2 tasteful compact botanicalZones (flower_garden or shrub_border) in open dead turf corners if chunk load allows.
3. Add a concise summary of every finishing touch added to "designNotes" AND append one final "Master Finishing Touches" chapter to "chapters".
4. ZERO overlaps, respect Beach edge no-terrain rules, keep every chunk <= ${safeLoadTarget}!`;

            const systemPrompt = buildArchitectSystemPrompt(
              basePlan.progressionTier,
              chunkSize,
              safeLoadTarget,
              customCatalog,
              detailerInstructions,
              basePlan.planetRegion,
              proTricks
            );

            const aiRes = await callWithFallback({
              preferredProvider,
              geminiKey,
              claudeKey,
              geminiModel,
              geminiThinkingLevel,
              claudeModel,
              systemPrompt,
              userText: `Apply Master Finishing Touches to this blueprint.\nFocus: "${polishFocus}"\n\nEXISTING BLUEPRINT JSON:\n${JSON.stringify(basePlan)}`,
            });

            let polished = normalizeBlueprint(
              extractJsonObject(aiRes.text) as Record<string, unknown>,
              basePlan.prompt,
              basePlan.progressionTier,
              chunkSize,
              aiRes.provider,
              basePlan.planetRegion
            );
            polished.id = basePlan.id;
            polished.title = basePlan.title.includes('✦ Polished')
              ? basePlan.title
              : `${basePlan.title} ✦ Polished`;
            polished.creatorAttribution = basePlan.creatorAttribution;

            let validation = validateBlueprint(polished, {
              pack: activePack,
              chunkSizeOverride: chunkSize,
              safeLoadTargetOverride: safeLoadTarget,
            });
            let repaired = false;

            if (!validation.valid) {
              const hardErrors = validation.issues
                .filter((i) => i.severity === 'error')
                .map((i) => `- ${i.message} (Fix: ${i.suggestion})`)
                .join('\n');
              try {
                const repairPass = await callWithFallback({
                  preferredProvider: aiRes.provider,
                  geminiKey,
                  claudeKey,
                  geminiModel,
                  geminiThinkingLevel,
                  claudeModel,
                  systemPrompt,
                  userText: `Fix ALL deterministic validation errors in this polished blueprint JSON and return ONLY corrected JSON:\n\nERRORS:\n${hardErrors}\n\nJSON:\n${JSON.stringify(polished)}`,
                });
                polished = normalizeBlueprint(
                  extractJsonObject(repairPass.text) as Record<string, unknown>,
                  basePlan.prompt,
                  basePlan.progressionTier,
                  chunkSize,
                  repairPass.provider,
                  basePlan.planetRegion
                );
                polished.id = basePlan.id;
                polished.title = basePlan.title.includes('✦ Polished')
                  ? basePlan.title
                  : `${basePlan.title} ✦ Polished`;
                polished.creatorAttribution = basePlan.creatorAttribution;
                validation = validateBlueprint(polished, {
                  pack: activePack,
                  chunkSizeOverride: chunkSize,
                  safeLoadTargetOverride: safeLoadTarget,
                });
                repaired = true;
              } catch {
                // keep first polished pass
              }
            }

            sendJson(res, 200, {
              plan: polished,
              providerUsed: `${aiRes.provider} (${
                aiRes.provider === 'gemini' ? `${geminiModel} · ${geminiThinkingLevel}` : claudeModel
              })`,
              repaired,
              validation,
            });
            return;
          }

          if (req.url === '/api/ai/plan-planet' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const masterPrompt = String(body.prompt ?? '').trim();
            if (!masterPrompt) {
              sendJson(res, 400, { error: 'Describe your dream planet in one prompt first.' });
              return;
            }
            const tier = (body.tier as ProgressionTier) ?? 'endgame_lv23';
            const totalNeighborHouses = Math.max(
              0,
              Math.min(11, Number(body.totalNeighborHouses ?? 6))
            );
            const proTricks = Array.isArray(body.proTricks)
              ? (body.proTricks as ProTrick[]).filter((t) => t.enabled)
              : [];
            const preferredProvider =
              (body.preferredProvider as 'auto' | 'gemini' | 'claude') ?? 'auto';
            const geminiKey = String(body.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
            const claudeKey = String(body.claudeApiKey || process.env.ANTHROPIC_API_KEY || '').trim();
            const geminiModel = String(body.geminiModel || 'gemini-4-neon');
            const claudeModel = String(body.claudeModel || 'claude-sonnet-4-20250514');

            // Canonical non-overlapping 6-district real 10×8.5 planet anchor layout
            const canonicalSlots: {
              slotId: string;
              region: PlanetRegionPlacement;
              terrainNote: string;
              defaultAccent: string;
            }[] = [
              {
                slotId: 'central',
                region: { startChunkX: 4, startChunkY: 4, chunksW: 2, chunksH: 2, label: 'Central Luca Plaza' },
                terrainNote: 'Inland center with permanent glowing Luca Arbor Plaza (32×32)',
                defaultAccent: '#38bdf8',
              },
              {
                slotId: 'north',
                region: { startChunkX: 4, startChunkY: 0, chunksW: 2, chunksH: 2, label: 'North Shore & Ridge' },
                terrainNote: 'Top half-row W(4..5,0) is 16×8 Beach (items only); W(4..5,1) is inland cliffs/waterfalls (32×24)',
                defaultAccent: '#a78bfa',
              },
              {
                slotId: 'nw',
                region: { startChunkX: 2, startChunkY: 2, chunksW: 2, chunksH: 2, label: 'NW Inland Terraces' },
                terrainNote: '100% inland (32×32) — ideal for organized botanical gardens, rivers, or residential hills',
                defaultAccent: '#f472b6',
              },
              {
                slotId: 'east',
                region: { startChunkX: 6, startChunkY: 3, chunksW: 2, chunksH: 2, label: 'East Inland Quarter' },
                terrainNote: '100% inland (32×32) — ideal for neighbor village, orchards, markets, or citadel',
                defaultAccent: '#34d399',
              },
              {
                slotId: 'west_beach',
                region: { startChunkX: 0, startChunkY: 4, chunksW: 2, chunksH: 2, label: 'West Beachfront Cove' },
                terrainNote: 'Left col W(0,4..5) is Beach (items only); right col W(1,4..5) is inland (32×32)',
                defaultAccent: '#2dd4bf',
              },
              {
                slotId: 'south_beach',
                region: { startChunkX: 4, startChunkY: 7, chunksW: 2, chunksH: 2, label: 'South Beachfront Promenade' },
                terrainNote: 'Bottom row W(4..5,8) is Beach (items only); top row W(4..5,7) is inland bluff (32×32)',
                defaultAccent: '#f59e0b',
              },
            ];

            const trickGuidance =
              proTricks.length > 0
                ? `\nUSER'S ACTIVE PRO BUILDER TRICK LIBRARY (WEAVE THESE INTO RELEVANT DISTRICTS AND THEIR "districtPrompt" INSTRUCTIONS):\n${proTricks
                    .map(
                      (t) =>
                        `- [${t.category}] ${t.title}${t.sourceCreator ? ` (${t.sourceCreator})` : ''}: ${t.description}`
                    )
                    .join('\n')}\n`
                : '';

            const systemPrompt = `You are the Master World Architect for HoYoverse's Petit Planet.
The user wants their ENTIRE 10 × 8.5 chunk (160 × 136 tile) planet designed from ONE single prompt!
Partition the theme across these 6 non-overlapping canonical districts so the entire planet feels like ONE cohesive, interconnected world:
${canonicalSlots
  .map((s) => `- slotId="${s.slotId}" (${s.region.label}): ${s.terrainNote}`)
  .join('\n')}
${trickGuidance}
RULES:
1. Distribute exactly ${totalNeighborHouses} total Neighbor Houses cleanly across the districts (put most in inland districts; keep <= 4 per district so chunks never exceed 10,000 Area Load).
2. Respect target progressionTier "${tier}" (if "early" or "mid_lv14", do not promise sculpted cliffs/waterfalls).
3. Respect Beach edges (items only on Beach chunks at Layer 1, never promise cliffs/rivers on Beach edges). Official elevation is Ground = Layer 1, Cliffs = Layers 2–9 (max 8 cliff layers high, receding inward 1 tile on all 4 sides every 3 layers).
4. Write a vivid, self-contained "districtPrompt" for each district that includes the shared world theme, palette, road entry/exit connections to adjacent districts, hero landmarks, AND the relevant Pro Builder Tricks from the user's active library above so each district auto-generates at master-builder quality with 1 click!
5. Return ONLY valid JSON:
{
  "name": "Short evocative planet title",
  "tagline": "1-sentence cohesive world vision",
  "themePalette": [{"name":"string","hex":"#rrggbb","role":"string"}],
  "districts": [
    {
      "slotId": "central|north|nw|east|west_beach|south_beach",
      "name": "Evocative district name",
      "role": "Short role subtitle",
      "summary": "1 concise sentence describing this district",
      "districtPrompt": "Detailed self-contained prompt inheriting the full planet theme, shared colors, road connections, and specific hero landmarks for this sector",
      "assignedNeighbors": 1,
      "accentHex": "#38bdf8",
      "connections": ["Name of adjacent district"]
    }
  ]
}`;

            // Use fast medium thinking so the 6-district master plan generates in ~10–20s
            const plannerGeminiModel = geminiModel.includes('flash') ? geminiModel : 'gemini-3.8-flash';
            let aiRes: { text: string; provider: 'gemini' | 'claude' };
            try {
              aiRes = await callWithFallback({
                preferredProvider,
                geminiKey,
                claudeKey,
                geminiModel: plannerGeminiModel,
                geminiThinkingLevel: 'medium',
                claudeModel,
                systemPrompt,
                userText: `Design a complete, unified 6-district Petit Planet Master Plan from this single prompt:\n"${masterPrompt}"\nTotal Neighbor Houses to distribute: ${totalNeighborHouses}.\nProgression Tier: ${tier}.`,
              });
            } catch {
              // Fallback to user's primary configured Gemini model if flash unavailable
              aiRes = await callWithFallback({
                preferredProvider,
                geminiKey,
                claudeKey,
                geminiModel,
                geminiThinkingLevel: 'medium',
                claudeModel,
                systemPrompt,
                userText: `Design a complete, unified 6-district Petit Planet Master Plan from this single prompt:\n"${masterPrompt}"\nTotal Neighbor Houses to distribute: ${totalNeighborHouses}.\nProgression Tier: ${tier}.`,
              });
            }

            const parsed = extractJsonObject(aiRes.text) as {
              name?: string;
              tagline?: string;
              themePalette?: { name: string; hex: string; role: string }[];
              districts?: {
                slotId?: string;
                name?: string;
                role?: string;
                summary?: string;
                districtPrompt?: string;
                assignedNeighbors?: number;
                accentHex?: string;
                connections?: string[];
              }[];
            };

            const rawBySlot = new Map(
              (parsed.districts ?? []).map((d) => [String(d.slotId ?? '').toLowerCase(), d])
            );

            // Deterministically map onto the 6 non-overlapping real 1:1 slots
            let remainingNeighbors = totalNeighborHouses;
            const districts: PlanetDistrict[] = canonicalSlots.map((slot, idx) => {
              const matched = rawBySlot.get(slot.slotId) ?? parsed.districts?.[idx];
              const requestedN = Math.max(0, Math.min(5, Math.round(Number(matched?.assignedNeighbors ?? 0))));
              const allocated =
                idx === canonicalSlots.length - 1
                  ? Math.max(0, remainingNeighbors)
                  : Math.min(remainingNeighbors, requestedN);
              remainingNeighbors = Math.max(0, remainingNeighbors - allocated);

              return {
                id: `dist-${slot.slotId}-${Date.now()}`,
                name: String(matched?.name ?? slot.region.label),
                role: String(matched?.role ?? slot.region.label),
                summary: String(matched?.summary ?? `Themed district inspired by ${masterPrompt}`),
                districtPrompt: String(
                  matched?.districtPrompt ??
                    `${masterPrompt} — focused on ${slot.region.label}. ${slot.terrainNote}.`
                ),
                region: slot.region,
                assignedNeighbors: allocated,
                accentHex: String(matched?.accentHex ?? slot.defaultAccent),
                connections: Array.isArray(matched?.connections)
                  ? matched.connections.map(String)
                  : [],
              };
            });

            const masterPlan: PlanetMasterPlan = {
              id: `planet-${Date.now()}`,
              name: String(parsed.name ?? 'Custom Petit Planet'),
              tagline: String(parsed.tagline ?? masterPrompt.slice(0, 120)),
              masterPrompt,
              progressionTier: tier,
              totalNeighborHouses,
              themePalette:
                Array.isArray(parsed.themePalette) && parsed.themePalette.length > 0
                  ? parsed.themePalette
                  : [
                      { name: 'Primary', hex: '#38bdf8', role: 'Core accent' },
                      { name: 'Warm Wood', hex: '#c88c5c', role: 'Paths & bridges' },
                      { name: 'Lantern Glow', hex: '#fbbf24', role: 'Lighting' },
                    ],
              districts,
              createdAt: new Date().toISOString(),
            };

            sendJson(res, 200, {
              masterPlan,
              providerUsed: aiRes.provider === 'gemini' ? plannerGeminiModel : claudeModel,
            });
            return;
          }

          if (req.url === '/api/ai/extract-tricks' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const rawYoutubeUrl = String(body.youtubeUrl ?? '').trim();
            const screenshots = Array.isArray(body.screenshots)
              ? (body.screenshots.filter((s) => typeof s === 'string') as string[]).slice(0, 4)
              : [];
            const rawNotes = String(body.rawNotes ?? '').trim();
            const creatorName = String(body.creatorName ?? '').trim();
            const startSec = body.startSec !== undefined ? Number(body.startSec) : undefined;
            const endSec = body.endSec !== undefined ? Number(body.endSec) : undefined;
            const fps = body.fps !== undefined ? Number(body.fps) : 0.25;

            const normalizedYt = rawYoutubeUrl ? normalizeYoutubeUrl(rawYoutubeUrl) : null;
            if (rawYoutubeUrl && !normalizedYt) {
              sendJson(res, 400, {
                error: 'Invalid YouTube URL. Paste a youtube.com/watch?v=..., youtu.be/..., or /shorts/... link.',
              });
              return;
            }
            if (!normalizedYt && screenshots.length === 0 && !rawNotes) {
              sendJson(res, 400, {
                error: 'Provide a YouTube URL, 1–4 screenshots, or paste raw pro-builder notes to extract tricks.',
              });
              return;
            }

            const preferredProvider =
              (body.preferredProvider as 'auto' | 'gemini' | 'claude') ?? 'auto';
            const geminiKey = String(body.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
            const claudeKey = String(body.claudeApiKey || process.env.ANTHROPIC_API_KEY || '').trim();
            const geminiModel = String(body.geminiModel || 'gemini-4-neon');
            const claudeModel = String(body.claudeModel || 'claude-sonnet-4-20250514');

            const validCategories: ProTrick['category'][] = [
              'waterfall',
              'grounding',
              'botanical',
              'pathing',
              'lighting',
              'chunk_load',
            ];

            const systemPrompt = `You are a master cozy-game architectural analyst extracting reusable Pro Builder design tricks for HoYoverse's Petit Planet.
Study the provided ${normalizedYt ? 'YouTube build video' : screenshots.length > 0 ? 'build screenshot(s)' : 'pro builder notes'} and distill 4 to 7 concrete, repeatable spatial/decorating tricks that an AI planet architect can apply to ANY build.
Translate tricks into Petit Planet mechanics where applicable (Layer 1 ground, Layers 2–9 cliffs receding 1 tile on all 4 sides every 3 layers, mid-cliff waterfalls, [3] Refine Edges curved paths + decals, odd-number tree silhouettes, compact botanical zones, waterfall visual rock/shrub weight, chunk Area Load < 8,500).
Return ONLY valid JSON:
{
  "creatorDetected": "string",
  "tricks": [
    {
      "title": "Short memorable trick name (3-7 words)",
      "category": "waterfall|grounding|botanical|pathing|lighting|chunk_load",
      "description": "1-2 concrete sentences telling our AI architect exactly how to replicate this technique on tiles/layers/items."
    }
  ]
}`;

            const youtubeInput: YoutubeClipInput | undefined = normalizedYt
              ? { url: normalizedYt, startSec, endSec, fps }
              : undefined;

            const userText = [
              `Extract reusable Pro Builder tricks for my permanent Petit Planet Trick Library.`,
              creatorName ? `Creator / Source: ${creatorName}` : '',
              rawNotes ? `Creator Notes / Reference Text:\n${rawNotes}` : '',
              'Be concrete, practical, and specific (ratios, framing, materials, layer heights, visual weight).',
            ]
              .filter(Boolean)
              .join('\n\n');

            // Fast Flash model for YouTube/text extraction so harvesting takes ~10-15s
            const fastGeminiModel = geminiModel.includes('flash') ? geminiModel : 'gemini-3.8-flash';
            let aiRes: { text: string; provider: 'gemini' | 'claude' };
            try {
              aiRes = await callWithFallback({
                preferredProvider,
                geminiKey,
                claudeKey,
                geminiModel: fastGeminiModel,
                geminiThinkingLevel: 'low',
                claudeModel,
                systemPrompt,
                userText,
                screenshots,
                youtubeInput,
              });
            } catch (firstErr) {
              if (youtubeInput && !geminiKey) throw firstErr;
              aiRes = await callWithFallback({
                preferredProvider,
                geminiKey,
                claudeKey,
                geminiModel,
                geminiThinkingLevel: 'low',
                claudeModel,
                systemPrompt,
                userText,
                screenshots,
                youtubeInput,
              });
            }

            const parsed = extractJsonObject(aiRes.text) as {
              creatorDetected?: string;
              tricks?: { title?: string; category?: string; description?: string }[];
            };

            const sourceLabel =
              creatorName ||
              String(parsed.creatorDetected || '').trim() ||
              (normalizedYt ? 'YouTube Pro Build' : screenshots.length > 0 ? 'Screenshot Study' : 'Imported Notes');

            const extracted: Omit<ProTrick, 'id'>[] = (parsed.tricks ?? [])
              .filter((t) => t && t.title && t.description)
              .map((t) => {
                const rawCat = String(t.category ?? 'grounding').toLowerCase() as ProTrick['category'];
                return {
                  title: String(t.title).trim().slice(0, 72),
                  category: validCategories.includes(rawCat) ? rawCat : 'grounding',
                  description: String(t.description).trim(),
                  sourceCreator: sourceLabel,
                  enabled: true,
                };
              });

            if (extracted.length === 0) {
              throw new Error('Could not extract structured tricks from the provided source.');
            }

            sendJson(res, 200, {
              tricks: extracted,
              providerUsed: aiRes.provider === 'gemini' ? fastGeminiModel : claudeModel,
            });
            return;
          }

          sendJson(res, 404, { error: 'Unknown AI route.' });
        } catch (err) {
          sendJson(res, 500, { error: (err as Error).message || 'AI request failed.' });
        }
      });
    },
  };
}
