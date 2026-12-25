/**
 * Materials and generated textures for the held sidearm. Game-owned.
 *
 * Every texture is generated from code with a fixed seed, not loaded from a file, so the weapon
 * looks the same in the browser build and the packaged app and needs no asset pipeline. Lettering
 * uses a system monospace face, which can differ slightly between operating systems.
 *
 * Finish: dark machined gunmetal slide, graphite polymer frame and grip, muted brass for one dot.
 * Roughness and albedo vary subtly across the surface so flat areas do not read as plastic.
 */
import type { Scene } from '@babylonjs/core/scene';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { seededRandom } from '../random';

export interface SidearmMaterials {
  /** Gunmetal slide, barrel, and muzzle. Metallic, with a subtle roughness variation. */
  readonly steel: PBRMaterial;
  /** Darker steel: trigger, hammer, sight blades, base plate. */
  readonly steelDark: PBRMaterial;
  /** Graphite polymer frame. */
  readonly polymer: PBRMaterial;
  /** The same polymer with checkering on the grip. */
  readonly polymerGrip: PBRMaterial;
  /** Muted brass: the front-sight dot only. Gold is an accent, not a surface. */
  readonly brass: PBRMaterial;
  /** Near-black for bores, the ejection port, serrations, and grooves. */
  readonly bore: PBRMaterial;
  /** Slide lettering, left side. Alpha-tested. */
  readonly markingsLeft: PBRMaterial;
  /** Slide lettering, right side. Alpha-tested. */
  readonly markingsRight: PBRMaterial;
  /** Muzzle flash: additive, unlit, short-lived. */
  readonly flash: StandardMaterial;
  dispose(): void;
}

const MONO = "'Cascadia Mono', Consolas, 'Courier New', monospace";
const SEED = 1945;

/** Canvas 2D context from a Babylon dynamic texture. Babylon's type is narrower than the DOM's. */
function context2d(texture: DynamicTexture): CanvasRenderingContext2D {
  return texture.getContext() as unknown as CanvasRenderingContext2D;
}

/** Grayscale noise, used as a fine surface variation on metal and polymer. */
function noiseTexture(name: string, scene: Scene, size: number, seed: number, low: number, high: number): DynamicTexture {
  const texture = new DynamicTexture(name, { width: size, height: size }, scene, false);
  const ctx = context2d(texture);
  const image = ctx.createImageData(size, size);
  const random = seededRandom(seed);
  for (let i = 0; i < size * size; i++) {
    const v = Math.round(low + (high - low) * random());
    image.data[i * 4] = v;
    image.data[i * 4 + 1] = v;
    image.data[i * 4 + 2] = v;
    image.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  texture.update();
  return texture;
}

/** Checkering on the grip: fine diagonal grooves on a transparent-free albedo. */
function checkerTexture(scene: Scene): DynamicTexture {
  const size = 256;
  const texture = new DynamicTexture('viewmodel-grip', { width: size, height: size }, scene, false);
  const ctx = context2d(texture);
  ctx.fillStyle = '#2b2f35';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#17191d';
  ctx.lineWidth = 5;
  for (let i = -size; i < size * 2; i += 26) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }
  texture.update();
  return texture;
}

/** Slide lettering on a transparent background. `side` decides which text the decal carries. */
function markingsTexture(name: string, scene: Scene, lines: readonly { text: string; size: number; x: number; y: number; weight: string }[]): DynamicTexture {
  const width = 1024;
  const height = 192;
  const texture = new DynamicTexture(name, { width, height }, scene, false, DynamicTexture.TRILINEAR_SAMPLINGMODE);
  const ctx = context2d(texture);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#c4c9d0';
  ctx.textBaseline = 'middle';
  for (const line of lines) {
    ctx.font = `${line.weight} ${line.size}px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText(line.text, line.x, line.y);
  }
  texture.hasAlpha = true;
  texture.update();
  return texture;
}

export function createSidearmMaterials(scene: Scene): SidearmMaterials {
  const steelNoise = noiseTexture('viewmodel-steel-noise', scene, 256, SEED, 210, 255);
  const polymerNoise = noiseTexture('viewmodel-polymer-noise', scene, 256, SEED + 1, 228, 255);
  const grip = checkerTexture(scene);
  const left = markingsTexture('viewmodel-markings-left', scene, [
    { text: 'HUERFANO .45', size: 118, x: 40, y: 96, weight: 'bold' },
    { text: 'CAL .45 ACP', size: 60, x: 46, y: 170, weight: 'normal' },
  ]);
  const right = markingsTexture('viewmodel-markings-right', scene, [
    { text: 'SN 00451', size: 92, x: 40, y: 96, weight: 'normal' },
    { text: 'PLACEHOLDER MARK', size: 52, x: 46, y: 166, weight: 'normal' },
  ]);

  const steel = new PBRMaterial('viewmodel-steel', scene);
  steel.albedoColor = new Color3(0.2, 0.22, 0.25);
  steel.metallic = 0.85;
  steel.roughness = 0.38;
  steel.microSurface = 0.62;
  steel.bumpTexture = steelNoise;
  steel.bumpTexture.level = 0.08;

  const steelDark = new PBRMaterial('viewmodel-steel-dark', scene);
  steelDark.albedoColor = new Color3(0.1, 0.11, 0.13);
  steelDark.metallic = 0.75;
  steelDark.roughness = 0.5;

  const polymer = new PBRMaterial('viewmodel-polymer', scene);
  polymer.albedoColor = new Color3(0.17, 0.18, 0.2);
  polymer.metallic = 0;
  polymer.roughness = 0.72;
  polymer.bumpTexture = polymerNoise;
  polymer.bumpTexture.level = 0.06;

  const polymerGrip = new PBRMaterial('viewmodel-polymer-grip', scene);
  polymerGrip.albedoTexture = grip;
  polymerGrip.albedoColor = new Color3(1, 1, 1);
  polymerGrip.metallic = 0;
  polymerGrip.roughness = 0.8;

  const brass = new PBRMaterial('viewmodel-brass', scene);
  brass.albedoColor = new Color3(0.66, 0.53, 0.3);
  brass.metallic = 0.9;
  brass.roughness = 0.32;

  const bore = new PBRMaterial('viewmodel-bore', scene);
  bore.albedoColor = new Color3(0.02, 0.02, 0.025);
  bore.metallic = 0;
  bore.roughness = 0.9;

  const markingsLeft = new PBRMaterial('viewmodel-marks-left', scene);
  markingsLeft.albedoTexture = left;
  markingsLeft.albedoColor = new Color3(0.8, 0.82, 0.85);
  markingsLeft.useAlphaFromAlbedoTexture = true;
  markingsLeft.metallic = 0;
  markingsLeft.roughness = 0.6;
  markingsLeft.backFaceCulling = false;

  const markingsRight = new PBRMaterial('viewmodel-marks-right', scene);
  markingsRight.albedoTexture = right;
  markingsRight.albedoColor = new Color3(0.8, 0.82, 0.85);
  markingsRight.useAlphaFromAlbedoTexture = true;
  markingsRight.metallic = 0;
  markingsRight.roughness = 0.6;
  markingsRight.backFaceCulling = false;

  const flashTexture = new DynamicTexture('viewmodel-flash', { width: 128, height: 128 }, scene, false);
  const fc = context2d(flashTexture);
  const glow = fc.createRadialGradient(64, 64, 2, 64, 64, 62);
  glow.addColorStop(0, 'rgba(255,246,214,1)');
  glow.addColorStop(0.35, 'rgba(255,186,96,0.85)');
  glow.addColorStop(1, 'rgba(255,120,40,0)');
  fc.fillStyle = glow;
  fc.fillRect(0, 0, 128, 128);
  flashTexture.hasAlpha = true;
  flashTexture.update();

  const flash = new StandardMaterial('viewmodel-flash-mat', scene);
  flash.disableLighting = true;
  flash.emissiveColor = new Color3(1, 1, 1);
  flash.diffuseTexture = flashTexture;
  flash.opacityTexture = flashTexture;
  flash.backFaceCulling = false;
  flash.disableDepthWrite = true;

  const all = [steel, steelDark, polymer, polymerGrip, brass, bore, markingsLeft, markingsRight, flash];
  const textures = [steelNoise, polymerNoise, grip, left, right, flashTexture];
  return {
    steel,
    steelDark,
    polymer,
    polymerGrip,
    brass,
    bore,
    markingsLeft,
    markingsRight,
    flash,
    dispose() {
      for (const m of all) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
