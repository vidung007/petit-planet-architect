import type { BlueprintPlan, CatalogItem, PlacedObject } from '../types/blueprint';

function getTerrainLayer(plan: BlueprintPlan, x: number, y: number): number {
  return plan.layers.elevation.find((e) => e.x === x && e.y === y)?.layer ?? plan.baseLayer;
}

export function moveObject(
  plan: BlueprintPlan,
  objectId: string,
  targetX: number,
  targetY: number
): BlueprintPlan {
  const objects = plan.layers.objects.map((obj) => {
    if (obj.id !== objectId || obj.lockedAnchor) return obj;
    const clampedX = Math.max(0, Math.min(plan.gridWidth - obj.w, targetX));
    const clampedY = Math.max(0, Math.min(plan.gridHeight - obj.h, targetY));
    const nextLayer =
      obj.kind === 'bridge' ? plan.baseLayer : getTerrainLayer(plan, clampedX, clampedY);
    return { ...obj, x: clampedX, y: clampedY, layer: nextLayer };
  });
  return { ...plan, layers: { ...plan.layers, objects } };
}

export function nudgeObject(
  plan: BlueprintPlan,
  objectId: string,
  dx: number,
  dy: number
): BlueprintPlan {
  const target = plan.layers.objects.find((o) => o.id === objectId);
  if (!target || target.lockedAnchor) return plan;
  return moveObject(plan, objectId, target.x + dx, target.y + dy);
}

export function rotateObject(plan: BlueprintPlan, objectId: string): BlueprintPlan {
  const objects = plan.layers.objects.map((obj) => {
    if (obj.id !== objectId || obj.lockedAnchor) return obj;
    const nextRot = (((obj.rotation ?? 0) + 90) % 360) as 0 | 90 | 180 | 270;
    const nextW = obj.h;
    const nextH = obj.w;
    const clampedX = Math.max(0, Math.min(plan.gridWidth - nextW, obj.x));
    const clampedY = Math.max(0, Math.min(plan.gridHeight - nextH, obj.y));
    return { ...obj, w: nextW, h: nextH, x: clampedX, y: clampedY, rotation: nextRot };
  });
  return { ...plan, layers: { ...plan.layers, objects } };
}

export function deleteObject(plan: BlueprintPlan, objectId: string): BlueprintPlan {
  const objects = plan.layers.objects.filter((o) => o.id !== objectId || o.lockedAnchor);
  return { ...plan, layers: { ...plan.layers, objects } };
}

export function placeCatalogItem(
  plan: BlueprintPlan,
  item: CatalogItem,
  x: number,
  y: number
): { plan: BlueprintPlan; placed: PlacedObject } {
  const clampedX = Math.max(0, Math.min(plan.gridWidth - item.w, x));
  const clampedY = Math.max(0, Math.min(plan.gridHeight - item.h, y));
  const layer =
    item.kind === 'bridge' ? plan.baseLayer : getTerrainLayer(plan, clampedX, clampedY);

  const placed: PlacedObject = {
    id: `ed-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    catalogId: item.id,
    name: item.name,
    subtab: item.subtab,
    kind: item.kind,
    x: clampedX,
    y: clampedY,
    w: item.w,
    h: item.h,
    layer,
    rotation: 0,
    areaLoad: item.areaLoad,
    color: item.color,
  };

  return {
    placed,
    plan: {
      ...plan,
      layers: {
        ...plan.layers,
        objects: [...plan.layers.objects, placed],
      },
    },
  };
}

export function togglePathTile(
  plan: BlueprintPlan,
  x: number,
  y: number,
  pathId: string,
  rounded: boolean
): BlueprintPlan {
  const idx = plan.layers.paths.findIndex((p) => p.x === x && p.y === y);
  const nextPaths = [...plan.layers.paths];
  if (idx >= 0) {
    const existing = nextPaths[idx];
    if (existing.pathId === pathId && Boolean(existing.roundedCorners?.length) === rounded) {
      nextPaths.splice(idx, 1);
    } else {
      nextPaths[idx] = {
        ...existing,
        pathId,
        roundedCorners: rounded ? ['NW', 'NE', 'SW', 'SE'] : undefined,
      };
    }
  } else {
    nextPaths.push({
      x,
      y,
      pathId,
      ...(rounded ? { roundedCorners: ['NW', 'NE', 'SW', 'SE'] as ('NW' | 'NE' | 'SW' | 'SE')[] } : {}),
    });
  }
  return { ...plan, layers: { ...plan.layers, paths: nextPaths } };
}

export function adjustElevationTile(
  plan: BlueprintPlan,
  x: number,
  y: number,
  delta: 1 | -1
): BlueprintPlan {
  const maxLayer = plan.baseLayer + 8;
  const idx = plan.layers.elevation.findIndex((e) => e.x === x && e.y === y);
  const current = idx >= 0 ? plan.layers.elevation[idx].layer : plan.baseLayer;
  const nextLayer = Math.max(plan.baseLayer, Math.min(maxLayer, current + delta));

  const nextElev = [...plan.layers.elevation];
  if (nextLayer === plan.baseLayer) {
    if (idx >= 0) nextElev.splice(idx, 1);
  } else if (idx >= 0) {
    nextElev[idx] = { x, y, layer: nextLayer };
  } else {
    nextElev.push({ x, y, layer: nextLayer });
  }
  return { ...plan, layers: { ...plan.layers, elevation: nextElev } };
}

export function toggleWaterTile(
  plan: BlueprintPlan,
  x: number,
  y: number,
  kind: 'river' | 'waterfall'
): BlueprintPlan {
  const idx = plan.layers.water.findIndex((w) => w.x === x && w.y === y);
  const nextWater = [...plan.layers.water];
  if (idx >= 0 && nextWater[idx].kind === kind) {
    nextWater.splice(idx, 1);
  } else {
    const elev = getTerrainLayer(plan, x, y);
    const tile = {
      x,
      y,
      kind,
      layer: kind === 'waterfall' ? Math.max(plan.baseLayer + 1, elev) : elev,
      ...(kind === 'waterfall' ? { facing: 'S' as const } : {}),
    };
    if (idx >= 0) nextWater[idx] = tile;
    else nextWater.push(tile);
  }
  return { ...plan, layers: { ...plan.layers, water: nextWater } };
}
