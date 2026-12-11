import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PETIT_PLANET_PACK } from '../data/petitPlanetPack';
import { expandBotanicalZone, isWorldBeachChunk } from '../engine/validator';
import type {
  BlueprintPlan,
  ManualStep,
  PlacedObject,
  ValidationReport,
} from '../types/blueprint';
import type { LayerVisibility } from './BlueprintMap2D';
import type { SeasonTheme } from './ObjectSprites2D';

export type LightingMood = 'day' | 'twilight';
export type CameraPreset = 'planetmaker' | 'hero' | 'topdown';

interface BlueprintDiorama3DProps {
  plan: BlueprintPlan;
  validation: ValidationReport;
  layers: LayerVisibility;
  season: SeasonTheme;
  lightingMood: LightingMood;
  cameraPreset: CameraPreset;
  cameraPresetTrigger: number;
  activeStep: ManualStep | null;
  selectedObjectId: string | null;
  onHoverTile: (tile: { x: number; y: number } | null) => void;
  onSelectObject: (obj: PlacedObject | null) => void;
}

const PATH_COLOR_MAP = new Map(PETIT_PLANET_PACK.paths.map((p) => [p.id, p.color]));
const ELEV_STEP = 0.92;

function tileToWorld(tx: number, ty: number, gw: number, gh: number): [number, number] {
  return [tx - gw / 2 + 0.5, ty - gh / 2 + 0.5];
}

function buildObjectMesh3D(
  obj: PlacedObject,
  season: SeasonTheme,
  isTwilight: boolean
): THREE.Group {
  const g = new THREE.Group();
  const isWinter = season === 'winter';
  const emissiveWin = isTwilight ? 0xffb347 : 0xffe4a0;
  const emissiveIntensity = isTwilight ? 1.4 : 0.25;

  const mat = (color: number | string, roughness = 0.78, metalness = 0.05) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });

  const enableShadow = (m: THREE.Object3D) => {
    m.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  };

  switch (obj.catalogId) {
    case 'luca_arbor': {
      // Ornate circular stone planter pedestal
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.48, 0.28, 24),
        mat(0x94a3b8, 0.8)
      );
      base.position.y = 0.14;
      g.add(base);

      const soil = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.05, 0.3, 20),
        mat(0x334155, 0.9)
      );
      soil.position.y = 0.16;
      g.add(soil);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: isTwilight ? 1.35 : 0.65,
        roughness: 0.25,
        metalness: 0.15,
      });

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 1.85, 10), crystalMat);
      trunk.position.y = 1.1;
      g.add(trunk);

      const tipMat = new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x7dd3fc,
        emissiveIntensity: isTwilight ? 1.8 : 0.9,
        roughness: 0.15,
      });

      // Radiating glowing branches
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2;
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.35, 8), crystalMat);
        branch.position.set(Math.cos(angle) * 0.48, 2.05 + (i % 2) * 0.22, Math.sin(angle) * 0.48);
        branch.rotation.z = -Math.cos(angle) * 0.65;
        branch.rotation.x = Math.sin(angle) * 0.65;
        g.add(branch);

        const blossomTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), tipMat);
        blossomTip.position.set(
          Math.cos(angle) * 0.92,
          2.55 + (i % 2) * 0.35,
          Math.sin(angle) * 0.92
        );
        g.add(blossomTip);
      }

      const crownTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), tipMat);
      crownTip.position.y = 2.95;
      g.add(crownTip);

      const glowLight = new THREE.PointLight(0x38bdf8, isTwilight ? 6.5 : 1.8, 12);
      glowLight.position.set(0, 2.6, 0);
      g.add(glowLight);
      break;
    }

    case 'player_cottage':
    case 'neighbor_house': {
      const bw = obj.w - 0.35;
      const bd = obj.h - 0.35;
      const bh = obj.catalogId === 'player_cottage' ? 1.75 : 1.5;

      // Cozy cream stucco cottage body
      const walls = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat(0xf6ead6, 0.85));
      walls.position.y = bh / 2;
      g.add(walls);

      // Timber foundation trim
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.12, 0.24, bd + 0.12),
        mat(0x7c5338, 0.85)
      );
      plinth.position.y = 0.12;
      g.add(plinth);

      // Pitched gabled roof (triangular prism via 4-sided cone rotated 45°)
      const roofColor = isWinter
        ? 0xeaf4fc
        : obj.catalogId === 'player_cottage'
          ? 0xc46845
          : 0xb06852;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(bw, bd) * 0.78, 1.35, 4),
        mat(roofColor, 0.75)
      );
      roof.position.y = bh + 0.64;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(bw / Math.max(bw, bd), 1, bd / Math.max(bw, bd));
      g.add(roof);

      // Cozy stone chimney
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.42), mat(0x64748b, 0.88));
      chimney.position.set(bw * 0.26, bh + 0.72, -bd * 0.18);
      g.add(chimney);

      // Front wooden door
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.08), mat(0x7c4a21, 0.8));
      door.position.set(0, 0.56, bd / 2 + 0.02);
      g.add(door);

      // Warm glowing windows
      const winMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: emissiveWin,
        emissiveIntensity,
        roughness: 0.3,
      });
      for (const side of [-1, 1]) {
        const frontWin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 0.08), winMat);
        frontWin.position.set(side * (bw * 0.3), bh * 0.55, bd / 2 + 0.02);
        g.add(frontWin);

        const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.65), winMat);
        sideWin.position.set(side * (bw / 2 + 0.02), bh * 0.55, 0);
        g.add(sideWin);
      }

      if (isTwilight) {
        const houseLight = new THREE.PointLight(0xffb347, 3.2, 8);
        houseLight.position.set(0, 1.1, bd / 2 + 0.7);
        g.add(houseLight);
      }
      break;
    }

    case 'gazebo_pavilion': {
      // Wooden deck platform
      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 2.6), mat(0xa66a3c, 0.8));
      deck.position.y = 0.11;
      g.add(deck);

      // 4 dark cedar pillars
      for (const px of [-1.02, 1.02]) {
        for (const pz of [-1.02, 1.02]) {
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.09, 0.1, 1.55, 8),
            mat(0x5c361e, 0.8)
          );
          post.position.set(px, 0.95, pz);
          g.add(post);
        }
      }

      // Flared Japanese double-tier pagoda roof
      const roofCol = isWinter ? 0xdbeafe : 0x7c3aed;
      const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 0.85, 8), mat(roofCol, 0.7));
      lowerRoof.position.y = 2.02;
      g.add(lowerRoof);

      const upperRoof = new THREE.Mesh(
        new THREE.ConeGeometry(1.18, 0.65, 8),
        mat(isWinter ? 0x93c5fd : 0x9333ea, 0.7)
      );
      upperRoof.position.y = 2.62;
      g.add(upperRoof);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), mat(0xfbbf24, 0.3, 0.6));
      finial.position.y = 3.04;
      g.add(finial);

      // Hanging warm paper lantern inside pavilion
      const innerLantern = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 10, 10),
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xf59e0b,
          emissiveIntensity: isTwilight ? 1.8 : 0.4,
        })
      );
      innerLantern.position.y = 1.42;
      g.add(innerLantern);
      break;
    }

    case 'simple_wooden_bridge': {
      const horiz = obj.w >= obj.h;
      const span = horiz ? obj.w : obj.h;
      const width = horiz ? obj.h : obj.w;
      const deckGroup = new THREE.Group();

      // Subtle arched plank deck
      const planks = 10;
      for (let i = 0; i < planks; i++) {
        const t = i / (planks - 1) - 0.5;
        const archY = Math.cos(t * Math.PI) * 0.24 + 0.14;
        const plank = new THREE.Mesh(
          new THREE.BoxGeometry(span / planks - 0.04, 0.12, width * 0.9),
          mat(0xc0824a, 0.82)
        );
        plank.position.set(t * (span - 0.3), archY, 0);
        deckGroup.add(plank);
      }

      // Bridge railings & posts
      for (const rz of [-width * 0.44, width * 0.44]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.08, 0.08), mat(0x7c4a21, 0.8));
        rail.position.set(0, 0.62, rz);
        deckGroup.add(rail);
        for (const px of [-span * 0.45, 0, span * 0.45]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 0.12), mat(0x6b3e1b, 0.8));
          post.position.set(px, 0.38, rz);
          deckGroup.add(post);
        }
      }
      if (!horiz) deckGroup.rotation.y = Math.PI / 2;
      g.add(deckGroup);
      break;
    }

    case 'simple_wooden_ramp': {
      // Sloped wooden incline rising smoothly toward +X cliff (height = ELEV_STEP)
      const steps = 7;
      for (let i = 0; i < steps; i++) {
        const frac = (i + 0.5) / steps;
        const stepH = frac * ELEV_STEP;
        const tread = new THREE.Mesh(
          new THREE.BoxGeometry(obj.w / steps + 0.04, stepH, obj.h * 0.9),
          mat(i % 2 === 0 ? 0xc88d55 : 0xb57b45, 0.85)
        );
        tread.position.set((frac - 0.5) * obj.w, stepH / 2, 0);
        g.add(tread);
      }
      break;
    }

    case 'pine_tree': {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.22, 0.85, 8),
        mat(0x6b4423, 0.9)
      );
      trunk.position.y = 0.42;
      g.add(trunk);

      const leafColor = isWinter ? 0x26634f : 0x267340;
      const tiers = [
        { y: 1.05, r: 0.88, h: 1.05 },
        { y: 1.72, r: 0.72, h: 0.95 },
        { y: 2.32, r: 0.5, h: 0.82 },
      ];
      for (const t of tiers) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 9), mat(leafColor, 0.8));
        cone.position.y = t.y;
        g.add(cone);
        if (isWinter) {
          const snowCap = new THREE.Mesh(
            new THREE.ConeGeometry(t.r * 0.68, t.h * 0.48, 9),
            mat(0xf1f7fe, 0.7)
          );
          snowCap.position.y = t.y + t.h * 0.25;
          g.add(snowCap);
        }
      }
      break;
    }

    case 'blossom_tree': {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.24, 1.15, 8),
        mat(0x6e4736, 0.88)
      );
      trunk.position.y = 0.58;
      g.add(trunk);

      const puffs: [number, number, number, number, number][] = [
        [0, 1.85, 0, 0.72, 0xf472b6],
        [-0.45, 1.58, 0.3, 0.52, 0xf9a8d4],
        [0.45, 1.62, -0.25, 0.55, 0xec4899],
        [0.25, 1.52, 0.42, 0.48, 0xf9a8d4],
        [-0.3, 1.68, -0.38, 0.5, isWinter ? 0xfce7f3 : 0xf472b6],
      ];
      for (const [px, py, pz, pr, col] of puffs) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(pr, 12, 10), mat(col, 0.78));
        s.position.set(px, py, pz);
        g.add(s);
      }
      break;
    }

    case 'fruit_tree': {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.22, 1.05, 8),
        mat(0x734a2c, 0.88)
      );
      trunk.position.y = 0.52;
      g.add(trunk);

      const foliage = new THREE.Mesh(
        new THREE.SphereGeometry(0.84, 12, 10),
        mat(isWinter ? 0x6ea662 : 0x56a345, 0.8)
      );
      foliage.position.y = 1.68;
      foliage.scale.set(1.05, 0.9, 1.05);
      g.add(foliage);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mat(0xfacc15, 0.45));
        fruit.position.set(Math.cos(a) * 0.74, 1.55 + (i % 2) * 0.3, Math.sin(a) * 0.74);
        g.add(fruit);
      }
      break;
    }

    case 'crop_patch_3x3': {
      const soil = new THREE.Mesh(
        new THREE.BoxGeometry(obj.w - 0.16, 0.16, obj.h - 0.16),
        mat(0x6b4326, 0.95)
      );
      soil.position.y = 0.08;
      g.add(soil);

      for (let r = -1; r <= 1; r++) {
        for (let c = -1; c <= 1; c++) {
          const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 6), mat(0x22c55e, 0.75));
          sprout.position.set(c * 0.82, 0.3, r * 0.82);
          g.add(sprout);
        }
      }
      break;
    }

    case 'market_stall': {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.65, 1.05), mat(0xb87b48, 0.82));
      counter.position.y = 0.33;
      g.add(counter);

      for (const px of [-0.75, 0.75]) {
        for (const pz of [-0.45, 0.45]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.45, 0.1), mat(0x6b3e1b, 0.8));
          p.position.set(px, 0.72, pz);
          g.add(p);
        }
      }

      // Striped sloped awning
      for (let i = 0; i < 5; i++) {
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.09, 1.48),
          mat(i % 2 === 0 ? 0xea580c : 0xfff7ed, 0.75)
        );
        stripe.position.set(-0.72 + i * 0.36, 1.52, 0);
        stripe.rotation.x = 0.22;
        g.add(stripe);
      }
      break;
    }

    case 'campfire_hearth': {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), mat(0x7c8a99, 0.9));
        stone.position.set(Math.cos(a) * 0.65, 0.12, Math.sin(a) * 0.65);
        g.add(stone);
      }
      const flameMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xf97316,
        emissiveIntensity: isTwilight ? 2.2 : 1.1,
      });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 7), flameMat);
      flame.position.y = 0.42;
      flame.userData.isFlame = true;
      g.add(flame);

      const core = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.45, 6),
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfde047,
          emissiveIntensity: 2,
        })
      );
      core.position.y = 0.34;
      g.add(core);

      const fireLight = new THREE.PointLight(0xff8c24, isTwilight ? 5.2 : 1.4, 9);
      fireLight.position.y = 0.85;
      g.add(fireLight);
      break;
    }

    case 'stone_lantern': {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.62, 6), mat(0x94a3b8, 0.88));
      ped.position.y = 0.31;
      g.add(ped);

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.32, 0.28),
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfbbf24,
          emissiveIntensity: isTwilight ? 2.1 : 0.7,
        })
      );
      box.position.y = 0.78;
      g.add(box);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.22, 4), mat(0x64748b, 0.85));
      cap.position.y = 1.04;
      cap.rotation.y = Math.PI / 4;
      g.add(cap);

      if (isTwilight) {
        const lgt = new THREE.PointLight(0xfbbf24, 2.5, 6);
        lgt.position.y = 0.9;
        g.add(lgt);
      }
      break;
    }

    case 'cafe_round_table': {
      const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.76, 0.62, 16), mat(0xfef3c7, 0.8));
      cloth.position.y = 0.31;
      g.add(cloth);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.08, 16), mat(0xfde68a, 0.75));
      top.position.y = 0.64;
      g.add(top);
      break;
    }

    case 'garden_sofa': {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(obj.w - 0.2, 0.4, 0.78), mat(0x2dd4bf, 0.8));
      seat.position.y = 0.22;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(obj.w - 0.2, 0.42, 0.2), mat(0x0f766e, 0.8));
      back.position.set(0, 0.56, -0.28);
      g.add(back);
      break;
    }

    case 'outdoor_stove': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(obj.w - 0.22, 0.72, 0.74), mat(0x60a5fa, 0.6));
      body.position.y = 0.36;
      g.add(body);
      const top = new THREE.Mesh(new THREE.BoxGeometry(obj.w - 0.16, 0.08, 0.8), mat(0xe2e8f0, 0.5));
      top.position.y = 0.75;
      g.add(top);
      break;
    }

    case 'crafting_workbench': {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(obj.w - 0.18, 0.7, obj.h - 0.18), mat(0xb47b48, 0.82));
      bench.position.y = 0.35;
      g.add(bench);
      const matTop = new THREE.Mesh(
        new THREE.BoxGeometry(obj.w - 0.34, 0.05, obj.h - 0.34),
        mat(0x16a34a, 0.7)
      );
      matTop.position.y = 0.72;
      g.add(matTop);
      break;
    }

    case 'vending_kiosk': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(obj.w - 0.25, 1.45, 0.72), mat(0x2563eb, 0.45));
      body.position.y = 0.72;
      g.add(body);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(obj.w * 0.58, 0.82, 0.06),
        new THREE.MeshStandardMaterial({
          color: 0xbae6fd,
          emissive: 0x7dd3fc,
          emissiveIntensity: isTwilight ? 1.1 : 0.25,
        })
      );
      glass.position.set(0, 0.85, 0.36);
      g.add(glass);
      break;
    }

    case 'vintage_mailbox': {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.82, 10), mat(0xdc2626, 0.55));
      post.position.y = 0.41;
      g.add(post);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mat(isWinter ? 0xf8fafc : 0xb91c1c, 0.55));
      dome.position.y = 0.84;
      g.add(dome);
      break;
    }

    case 'wooden_stool': {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.42, 10), mat(0xd97706, 0.82));
      s.position.y = 0.21;
      g.add(s);
      break;
    }

    case 'potted_fern': {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.34, 10), mat(0x334155, 0.85));
      pot.position.y = 0.17;
      g.add(pot);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), mat(0x22c55e, 0.75));
      bush.position.y = 0.5;
      g.add(bush);
      break;
    }

    case 'flower_bed': {
      const colors = [0x818cf8, 0x38bdf8, 0xf472b6, 0xfacc15];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 7), mat(colors[i], 0.7));
        fl.position.set(Math.cos(a) * 0.24, 0.14, Math.sin(a) * 0.24);
        g.add(fl);
      }
      break;
    }

    case 'mossy_boulder': {
      const rockMain = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), mat(0x7c8a99, 0.92));
      rockMain.position.set(0, 0.28, 0);
      rockMain.scale.set(1.15, 0.78, 1.0);
      g.add(rockMain);
      const rockSide = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mat(0x64748b, 0.92));
      rockSide.position.set(0.26, 0.16, 0.18);
      g.add(rockSide);
      const mossCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 8, 6),
        mat(isWinter ? 0xf1f5f9 : 0x4ade80, 0.85)
      );
      mossCap.position.set(-0.06, 0.48, -0.04);
      mossCap.scale.set(1.0, 0.42, 0.9);
      g.add(mossCap);
      break;
    }

    case 'cliff_shrub': {
      const col1 = isWinter ? 0x2c6b54 : 0x16a34a;
      const col2 = isWinter ? 0xe2f0fa : 0x4ade80;
      const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), mat(col1, 0.82));
      b1.position.set(-0.14, 0.28, 0.08);
      g.add(b1);
      const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), mat(col1, 0.82));
      b2.position.set(0.18, 0.25, -0.1);
      g.add(b2);
      const top = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), mat(col2, 0.8));
      top.position.set(0, 0.48, 0);
      g.add(top);
      break;
    }

    case 'palm_beach_tree': {
      // Gently curved tropical palm trunk
      for (let i = 0; i < 4; i++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14 - i * 0.015, 0.18 - i * 0.015, 0.62, 8),
          mat(0x9a6b42, 0.88)
        );
        seg.position.set(i * 0.08, 0.3 + i * 0.54, i * 0.04);
        seg.rotation.z = -0.12;
        g.add(seg);
      }
      // Radiating palm fronds
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.34), mat(0x22c55e, 0.72));
        frond.position.set(0.26 + Math.cos(a) * 0.52, 2.25, 0.12 + Math.sin(a) * 0.52);
        frond.rotation.y = -a;
        frond.rotation.z = -0.35;
        g.add(frond);
      }
      break;
    }

    case 'glenn_shop': {
      const bw = obj.w - 0.35;
      const bd = obj.h - 0.35;
      const body = new THREE.Mesh(new THREE.BoxGeometry(bw, 1.55, bd), mat(0xfef3c7, 0.85));
      body.position.y = 0.78;
      g.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.3, 0.45, bd + 0.3), mat(0xd97706, 0.75));
      roof.position.y = 1.72;
      g.add(roof);
      break;
    }

    default: {
      const fallback = new THREE.Mesh(
        new THREE.BoxGeometry(obj.w * 0.8, 0.6, obj.h * 0.8),
        mat(obj.color ?? '#94a3b8')
      );
      fallback.position.y = 0.3;
      g.add(fallback);
    }
  }

  enableShadow(g);
  return g;
}

export const BlueprintDiorama3D: React.FC<BlueprintDiorama3DProps> = ({
  plan,
  validation,
  layers,
  season,
  lightingMood,
  cameraPreset,
  cameraPresetTrigger,
  activeStep,
  selectedObjectId,
  onHoverTile,
  onSelectObject,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  // Preserve user's exact 3D orbit angle across season/twilight/layer/step toggles
  const savedCamPosRef = useRef(new THREE.Vector3(0, 27, 25));
  const savedTargetRef = useRef(new THREE.Vector3(0, 0.5, 0));

  // Keep latest callbacks fresh inside event listeners without recreating WebGL context
  const callbacksRef = useRef({ onHoverTile, onSelectObject });
  callbacksRef.current = { onHoverTile, onSelectObject };

  // Apply 1-click camera preset smoothly
  useEffect(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    if (cameraPreset === 'planetmaker') {
      // Matches Petit Planet's ~48° oblique Planet Maker camera
      cam.position.set(0, 27, 25);
      ctrl.target.set(0, 0.5, 0);
    } else if (cameraPreset === 'hero') {
      // Scenic angle gazing across the Luca Arbor Plaza toward the NE terraced waterfall
      cam.position.set(-18, 17, 23);
      ctrl.target.set(3, 1.2, -3);
    } else {
      // Crisp overhead bird's-eye
      cam.position.set(0, 39, 7);
      ctrl.target.set(0, 0, 0);
    }
    savedCamPosRef.current.copy(cam.position);
    savedTargetRef.current.copy(ctrl.target);
    ctrl.update();
  }, [cameraPreset, cameraPresetTrigger]);

  // Build & manage Three.js scene
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const width = el.clientWidth || 720;
    const height = el.clientHeight || 560;
    const isWinter = season === 'winter';
    const isTwilight = lightingMood === 'twilight';

    const scene = new THREE.Scene();
    const skyHex = isTwilight ? 0x131d36 : isWinter ? 0xd9ebf8 : 0xcbe8f6;
    scene.background = new THREE.Color(skyHex);
    scene.fog = new THREE.FogExp2(skyHex, isTwilight ? 0.008 : 0.0055);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 160);
    camera.position.copy(savedCamPosRef.current);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isTwilight ? 1.05 : 1.08;

    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.minDistance = 12;
    controls.maxDistance = 62;
    controls.target.copy(savedTargetRef.current);
    controls.update();
    controls.addEventListener('change', () => {
      savedCamPosRef.current.copy(camera.position);
      savedTargetRef.current.copy(controls.target);
    });
    controlsRef.current = controls;

    // Cozy Lighting Rig
    const hemiLight = new THREE.HemisphereLight(
      isTwilight ? 0x6b8cce : 0xeef8ff,
      isTwilight ? 0x1e293b : isWinter ? 0xa9c3db : 0x6ca358,
      isTwilight ? 0.55 : 1.05
    );
    scene.add(hemiLight);

    const sun = new THREE.DirectionalLight(
      isTwilight ? 0x9bc4ff : isWinter ? 0xf5faff : 0xfff5dc,
      isTwilight ? 0.75 : 1.55
    );
    sun.position.set(18, 32, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 85;
    sun.shadow.camera.left = -24;
    sun.shadow.camera.right = 24;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const gw = plan.gridWidth;
    const gh = plan.gridHeight;

    // Diorama Island Base Slab (Earthy/Slate Skirt + Bright Grass/Snow Top)
    const skirtMat = new THREE.MeshStandardMaterial({
      color: isWinter ? 0x647a94 : 0x8a694c,
      roughness: 0.92,
    });
    const turfMat = new THREE.MeshStandardMaterial({
      color: isWinter ? 0xe5f1fb : 0x91c874,
      roughness: 0.9,
    });

    const baseSkirt = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.6, 1.4, gh + 0.6), skirtMat);
    baseSkirt.position.y = -0.85;
    baseSkirt.receiveShadow = true;
    scene.add(baseSkirt);

    const baseTop = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.28, gh), turfMat);
    baseTop.position.y = -0.14;
    baseTop.receiveShadow = true;
    baseTop.userData.isGroundPlane = true;
    scene.add(baseTop);

    // REAL 1:1 OUTER BEACH EDGE CHUNKS (Sandy shore deck on edge boxes)
    if (plan.planetRegion) {
      const beachMat = new THREE.MeshStandardMaterial({
        color: isWinter ? 0xdbe6f0 : 0xe9d399,
        roughness: 0.92,
      });
      for (const c of validation.chunks) {
        const worldCx = plan.planetRegion.startChunkX + c.chunkX;
        const worldCy = plan.planetRegion.startChunkY + c.chunkY;
        if (!isWorldBeachChunk(worldCx, worldCy)) continue;
        const [bx, bz] = tileToWorld(
          c.tileBounds.x + c.tileBounds.w / 2 - 0.5,
          c.tileBounds.y + c.tileBounds.h / 2 - 0.5,
          gw,
          gh
        );
        const sandSlab = new THREE.Mesh(
          new THREE.BoxGeometry(c.tileBounds.w, 0.08, c.tileBounds.h),
          beachMat
        );
        sandSlab.position.set(bx, 0.015, bz);
        sandSlab.receiveShadow = true;
        scene.add(sandSlab);
      }
    }

    // Fixed Concrete Central Luca Arbor Plaza
    if (plan.fixedPlazaRect) {
      const pr = plan.fixedPlazaRect;
      const plazaW = pr.w;
      const plazaH = pr.h;
      const [px, pz] = tileToWorld(pr.x + pr.w / 2 - 0.5, pr.y + pr.h / 2 - 0.5, gw, gh);
      const plazaMesh = new THREE.Mesh(
        new THREE.BoxGeometry(plazaW, 0.14, plazaH),
        new THREE.MeshStandardMaterial({
          color: isWinter ? 0xc2cfe0 : 0xd0d9e6,
          roughness: 0.82,
        })
      );
      plazaMesh.position.set(px, 0.04, pz);
      plazaMesh.receiveShadow = true;
      scene.add(plazaMesh);
    }

    // Build elevation map for fast lookup
    const elevMap = new Map<string, number>();
    for (const e of plan.layers.elevation) elevMap.set(`${e.x},${e.y}`, e.layer);

    // SCULPTED 3D HIGHLAND PLATEAUS (Mode 3)
    if (layers.elevation && plan.layers.elevation.length > 0) {
      const cliffWallMat = new THREE.MeshStandardMaterial({
        color: isWinter ? 0x7b93ad : 0x9f7b5b,
        roughness: 0.92,
      });
      const tierMats = (
        isWinter ? [0xebf4fc, 0xf2f8fe, 0xf9fcff, 0xffffff] : [0x9fd482, 0xb0df94, 0xc3eba8, 0xd4f4bc]
      ).map((col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.88 }));

      for (const e of plan.layers.elevation) {
        const delta = e.layer - plan.baseLayer;
        if (delta <= 0) continue;
        const totalH = delta * ELEV_STEP;
        const [wx, wz] = tileToWorld(e.x, e.y, gw, gh);

        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.0, totalH - 0.14, 1.0), cliffWallMat);
        wall.position.set(wx, (totalH - 0.14) / 2, wz);
        wall.castShadow = true;
        wall.receiveShadow = true;
        scene.add(wall);

        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(1.0, 0.14, 1.0),
          tierMats[Math.min(delta - 1, tierMats.length - 1)]
        );
        cap.position.set(wx, totalH - 0.07, wz);
        cap.castShadow = true;
        cap.receiveShadow = true;
        scene.add(cap);
      }
    }

    // SHIMMERING RIVER & ANIMATED CASCADING WATERFALLS (Mode 4)
    const waterfallRibbons: THREE.Mesh[] = [];
    let waterSurfaceMat: THREE.MeshStandardMaterial | null = null;
    if (layers.water && plan.layers.water.length > 0) {
      waterSurfaceMat = new THREE.MeshStandardMaterial({
        color: isWinter ? 0x268eb5 : 0x2cb7dc,
        emissive: 0x0ea5e9,
        emissiveIntensity: isTwilight ? 0.25 : 0.08,
        roughness: 0.2,
        metalness: 0.15,
        transparent: true,
        opacity: 0.88,
      });
      const foamMat = new THREE.MeshStandardMaterial({
        color: 0xe0f7ff,
        emissive: 0xbae6fd,
        emissiveIntensity: 0.35,
        roughness: 0.3,
        transparent: true,
        opacity: 0.85,
      });

      for (const w of plan.layers.water) {
        const [wx, wz] = tileToWorld(w.x, w.y, gw, gh);
        if (w.kind === 'waterfall') {
          const topElev = Math.max(1, (elevMap.get(`${w.x},${w.y}`) ?? w.layer) - plan.baseLayer);
          const topY = topElev * ELEV_STEP;

          // Glowing turquoise top lip
          const lip = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 1.02), waterSurfaceMat);
          lip.position.set(wx, topY + 0.02, wz);
          scene.add(lip);

          // Vertical cascading waterfall curtain down south cliff face
          const curtain = new THREE.Mesh(
            new THREE.BoxGeometry(0.84, ELEV_STEP + 0.16, 0.16),
            waterSurfaceMat
          );
          curtain.position.set(wx, topY - ELEV_STEP / 2, wz + 0.52);
          scene.add(curtain);

          // Animated foam mist streaks
          const streak = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, ELEV_STEP * 0.72, 0.18),
            foamMat
          );
          streak.position.set(wx, topY - ELEV_STEP / 2, wz + 0.56);
          streak.userData.baseY = topY - ELEV_STEP / 2;
          waterfallRibbons.push(streak);
          scene.add(streak);

          // Splash foam ring at bottom of drop
          const splash = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.08, 12), foamMat);
          splash.position.set(wx, topY - ELEV_STEP + 0.05, wz + 0.65);
          scene.add(splash);
        } else {
          // Support both ground-level rivers (Layer 1) and elevated Layer 2+ mountain streams!
          const streamElev = Math.max(0, (elevMap.get(`${w.x},${w.y}`) ?? plan.baseLayer) - plan.baseLayer);
          const streamY = streamElev * ELEV_STEP + 0.03;
          const waterTile = new THREE.Mesh(
            new THREE.BoxGeometry(1.0, 0.06, 1.0),
            waterSurfaceMat
          );
          waterTile.position.set(wx, streamY, wz);
          waterTile.receiveShadow = true;
          scene.add(waterTile);
        }
      }
    }

    // CURVED PATHS & DECALS (Mode 2)
    if (layers.paths && plan.layers.paths.length > 0) {
      for (const p of plan.layers.paths) {
        const elev = Math.max(0, (elevMap.get(`${p.x},${p.y}`) ?? plan.baseLayer) - plan.baseLayer);
        const [wx, wz] = tileToWorld(p.x, p.y, gw, gh);
        const col = PATH_COLOR_MAP.get(p.pathId) ?? '#c88c5c';
        const hasRound = p.roundedCorners && p.roundedCorners.length > 0;
        const geom = hasRound
          ? new THREE.CylinderGeometry(0.47, 0.48, 0.06, 12)
          : new THREE.BoxGeometry(0.92, 0.06, 0.92);
        const tile = new THREE.Mesh(
          geom,
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.92 })
        );
        tile.position.set(wx, elev * ELEV_STEP + 0.04, wz);
        tile.receiveShadow = true;
        scene.add(tile);
      }
    }

    // SUBTLE OPTIONAL GROUND GRID
    if (layers.grid) {
      const gridHelper = new THREE.GridHelper(
        gw,
        gw,
        isTwilight ? 0x334155 : 0x64748b,
        isTwilight ? 0x1e293b : 0x94a3b8
      );
      gridHelper.position.y = 0.03;
      const mats = Array.isArray(gridHelper.material) ? gridHelper.material : [gridHelper.material];
      for (const m of mats) {
        m.transparent = true;
        m.opacity = isTwilight ? 0.24 : 0.18;
      }
      scene.add(gridHelper);
    }

    // AREA LOAD CHUNK SEAMS (Green / Orange / Red glowing perimeter lines)
    if (layers.chunks) {
      for (const c of validation.chunks) {
        const x1 = Math.max(0, c.tileBounds.x) - gw / 2;
        const z1 = Math.max(0, c.tileBounds.y) - gh / 2;
        const x2 = Math.min(gw, c.tileBounds.x + c.tileBounds.w) - gw / 2;
        const z2 = Math.min(gh, c.tileBounds.y + c.tileBounds.h) - gh / 2;
        const pts = [
          new THREE.Vector3(x1, 0.12, z1),
          new THREE.Vector3(x2, 0.12, z1),
          new THREE.Vector3(x2, 0.12, z2),
          new THREE.Vector3(x1, 0.12, z2),
          new THREE.Vector3(x1, 0.12, z1),
        ];
        const lineCol =
          c.status === 'exceeded' ? 0xef4444 : c.status === 'warning' ? 0xf97316 : 0x22c55e;
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: lineCol })
        );
        scene.add(line);
      }
    }

    // STYLIZED 3D OBJECTS (Mode 1)
    const clickableMeshes: THREE.Object3D[] = [];
    const highlightIds = new Set(activeStep?.highlightObjectIds ?? []);

    if (layers.objects) {
      for (const obj of plan.layers.objects) {
        const group = buildObjectMesh3D(obj, season, isTwilight);
        const [wx, wz] = tileToWorld(obj.x + obj.w / 2 - 0.5, obj.y + obj.h / 2 - 0.5, gw, gh);
        const elevDelta = Math.max(0, obj.layer - plan.baseLayer);
        group.position.set(wx, elevDelta * ELEV_STEP, wz);
        if (obj.rotation) {
          group.rotation.y = (-obj.rotation * Math.PI) / 180;
        }
        group.userData.placedObject = obj;

        // Golden selection / active-step spotlight ring
        if (selectedObjectId === obj.id || highlightIds.has(obj.id)) {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(Math.max(obj.w, obj.h) * 0.52, Math.max(obj.w, obj.h) * 0.65, 24),
            new THREE.MeshBasicMaterial({
              color: 0xfacc15,
              side: THREE.DoubleSide,
            })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.08;
          group.add(ring);
        }

        group.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            child.userData.placedObject = obj;
            clickableMeshes.push(child);
          }
        });
        scene.add(group);
      }

      // GPU INSTANCED MESH RENDERER FOR HIGH-DENSITY BOTANICAL GARDENS & 50-300+ TREE GROVES!
      const allFlowerPts: { x: number; y: number; layer: number; color: string }[] = [];
      const allGroveTreePts: { x: number; y: number; layer: number; color: string }[] = [];

      for (const bz of plan.layers.botanicalZones ?? []) {
        const pts = expandBotanicalZone(bz);
        for (const p of pts) {
          if (bz.kind === 'forest_grove') allGroveTreePts.push(p);
          else allFlowerPts.push(p);
        }
      }

      const dummy = new THREE.Object3D();
      const tmpColor = new THREE.Color();

      if (allFlowerPts.length > 0) {
        const stemGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.24, 5);
        const stemMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 });
        const stems = new THREE.InstancedMesh(stemGeo, stemMat, allFlowerPts.length);

        const bloomGeo = new THREE.DodecahedronGeometry(0.24, 0);
        const bloomMat = new THREE.MeshStandardMaterial({ roughness: 0.65 });
        const blooms = new THREE.InstancedMesh(bloomGeo, bloomMat, allFlowerPts.length);
        blooms.castShadow = true;
        blooms.receiveShadow = true;

        allFlowerPts.forEach((pt, idx) => {
          const [wx, wz] = tileToWorld(pt.x, pt.y, gw, gh);
          const baseY = Math.max(0, pt.layer - plan.baseLayer) * ELEV_STEP;

          dummy.position.set(wx, baseY + 0.12, wz);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          stems.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(wx, baseY + 0.3, wz);
          dummy.scale.set(1.15, 0.65, 1.15);
          dummy.updateMatrix();
          blooms.setMatrixAt(idx, dummy.matrix);
          blooms.setColorAt(idx, tmpColor.set(pt.color));
        });
        stems.instanceMatrix.needsUpdate = true;
        blooms.instanceMatrix.needsUpdate = true;
        if (blooms.instanceColor) blooms.instanceColor.needsUpdate = true;
        scene.add(stems);
        scene.add(blooms);
      }

      if (allGroveTreePts.length > 0) {
        const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 0.95, 7);
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
        const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, allGroveTreePts.length);
        trunks.castShadow = true;

        const crownGeo = new THREE.DodecahedronGeometry(0.78, 1);
        const crownMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
        const crowns = new THREE.InstancedMesh(crownGeo, crownMat, allGroveTreePts.length);
        crowns.castShadow = true;
        crowns.receiveShadow = true;

        allGroveTreePts.forEach((pt, idx) => {
          const [wx, wz] = tileToWorld(pt.x, pt.y, gw, gh);
          const baseY = Math.max(0, pt.layer - plan.baseLayer) * ELEV_STEP;
          const heightVar = 0.88 + ((pt.x * 17 + pt.y * 31) % 5) * 0.08;

          dummy.position.set(wx, baseY + 0.48 * heightVar, wz);
          dummy.scale.set(1, heightVar, 1);
          dummy.updateMatrix();
          trunks.setMatrixAt(idx, dummy.matrix);

          dummy.position.set(wx, baseY + 1.48 * heightVar, wz);
          dummy.scale.set(1.05, 1.15 * heightVar, 1.05);
          dummy.updateMatrix();
          crowns.setMatrixAt(idx, dummy.matrix);
          crowns.setColorAt(idx, tmpColor.set(pt.color));
        });
        trunks.instanceMatrix.needsUpdate = true;
        crowns.instanceMatrix.needsUpdate = true;
        if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
        scene.add(trunks);
        scene.add(crowns);
      }
    }

    // 3D ACTIVE LEGO STEP CALLOUT BOX
    if (activeStep?.tileRegion) {
      const r = activeStep.tileRegion;
      const [rx, rz] = tileToWorld(r.x + r.w / 2 - 0.5, r.y + r.h / 2 - 0.5, gw, gh);
      const stepElev = Math.max(0, (activeStep.layerTarget ?? plan.baseLayer) - plan.baseLayer);
      const yBase = stepElev * ELEV_STEP;

      const glowBox = new THREE.Mesh(
        new THREE.BoxGeometry(r.w, 0.25, r.h),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.22,
        })
      );
      glowBox.position.set(rx, yBase + 0.14, rz);
      scene.add(glowBox);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(r.w + 0.08, 0.45, r.h + 0.08)),
        new THREE.LineBasicMaterial({ color: 0x38bdf8 })
      );
      edges.position.set(rx, yBase + 0.24, rz);
      scene.add(edges);
    }

    // Raycaster for hover tile & click object inspection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragDist = 0;
    let downPos = { x: 0, y: 0 };

    const getPointerCoords = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (ev: PointerEvent) => {
      dragDist = 0;
      downPos = { x: ev.clientX, y: ev.clientY };
    };

    const handlePointerMove = (ev: PointerEvent) => {
      dragDist = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
      getPointerCoords(ev);
      raycaster.setFromCamera(pointer, camera);

      const objHits = raycaster.intersectObjects(clickableMeshes, false);
      if (objHits.length > 0) {
        const hitObj = objHits[0].object.userData.placedObject as PlacedObject | undefined;
        if (hitObj) {
          callbacksRef.current.onHoverTile({ x: hitObj.x, y: hitObj.y });
          renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }

      const groundHits = raycaster.intersectObject(baseTop, false);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        const tx = Math.floor(pt.x + gw / 2);
        const ty = Math.floor(pt.z + gh / 2);
        if (tx >= 0 && tx < gw && ty >= 0 && ty < gh) {
          callbacksRef.current.onHoverTile({ x: tx, y: ty });
          renderer.domElement.style.cursor = 'grab';
          return;
        }
      }
      callbacksRef.current.onHoverTile(null);
      renderer.domElement.style.cursor = 'grab';
    };

    const handlePointerUp = (ev: PointerEvent) => {
      if (dragDist > 6) return; // User was orbiting, not clicking
      getPointerCoords(ev);
      raycaster.setFromCamera(pointer, camera);
      const objHits = raycaster.intersectObjects(clickableMeshes, false);
      if (objHits.length > 0) {
        const hitObj = objHits[0].object.userData.placedObject as PlacedObject | undefined;
        if (hitObj) {
          callbacksRef.current.onSelectObject(hitObj);
          return;
        }
      }
      callbacksRef.current.onSelectObject(null);
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // ResizeObserver for crisp responsive sizing
    const resizeObs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cw = Math.max(100, entry.contentRect.width);
        const ch = Math.max(100, entry.contentRect.height);
        camera.aspect = cw / ch;
        camera.updateProjectionMatrix();
        renderer.setSize(cw, ch);
      }
    });
    resizeObs.observe(el);

    // Subtle live animation loop (flowing waterfall foam + gentle water shimmer)
    let animId = 0;
    const startMs = performance.now();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const t = (performance.now() - startMs) / 1000;

      for (let i = 0; i < waterfallRibbons.length; i++) {
        const r = waterfallRibbons[i];
        const baseY = (r.userData.baseY as number) ?? 0;
        r.position.y = baseY - ((t * 1.1 + i * 0.3) % 0.25) + 0.12;
      }

      if (waterSurfaceMat) {
        waterSurfaceMat.opacity = 0.84 + Math.sin(t * 2.1) * 0.04;
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      renderer.dispose();
    };
  }, [plan, validation, layers, season, lightingMood, activeStep, selectedObjectId]);

  return <div ref={containerRef} className="w-full h-full min-h-[540px]" />;
};
