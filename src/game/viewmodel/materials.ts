/**
 * Materials and generated textures for the held sidearm. Game-owned.
 *
 * Every texture is generated from code with a fixed seed, not loaded from a file, so the weapon
 * looks the same in the browser build and the packaged app and needs no asset pipeline.
 * Lettering uses a system monospace face; that face can differ slightly between operating systems.
 */
import type { Scene } from '@babylonjs/core/scene';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Engine } from '@babylonjs/core/Engines/engine';

export interface SidearmMaterials {
  /** Gunmetal slide, barrel, and dust-cover rail. */
  readonly steel: PBRMaterial;
  /** Dark steel for the trigger guard, trigger, hammer, sight base, and base plate. */
  readonly steelDark: PBRMaterial;
  /** Graphite polymer frame. */
  readonly polymer: PBRMaterial;
  /** The same polymer with checkering on the grip. */
  readonly polymerGrip: PBRMaterial;
  /** Muted brass: front-sight dot only. Gold is an accent, not a surface. */
  readonly brass: PBRMaterial;
  /** Near-black for the bore, ejection port, serrations, and machining grooves. */
  readonly bore: PBRMaterial;
  /** Slide lettering, alpha-tested. */
  readonly markings: PBRMaterial;
  /** Muzzle flash: additive, unlit, short-lived. */
  readonly flash: StandardMaterial;
  dispose(): void;
}

/** Deterministic pseudo-random numbers (mulberry32), so generated textures are identical on every run. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MONO = "'Cascadia Mono', Consolas, 'Courier New', monospace";

function grayscaleTexture(name: string, scene: Scene, size: number, shade: (x: number, y: number) => number): DynamicTexture {
  const texture = new DynamicTexture(name, { width: size, height: size }, scene, false);
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = Math.max(0, Math.min(255, Math.round(shade(x, y))));
      const i = (y * size + x) * 4;
      image.data[i] = v;
      image.data[i + 1] = v;
      image.data[i + 2] = v;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  texture.update();
  return texture;
}

/** Fine, seeded surface grain for steel: a bump map, not a colour change. */
function grainTexture(scene: Scene, seed: number): DynamicTexture {
  const random = seededRandom(seed);
  const size = 128;
  const cells = new Float32Array(16 * 16).map(() => random());
  return grayscaleTexture('viewmodel-grain', scene, size, (x, y) => {
    // Blend of a coarse cell lattice and per-pixel noise, so it reads as machining rather than static.
    const cx = (x / size) * 16;
    const cy = (y / size) * 16;
    const coarse = cells[Math.floor(cy) * 16 + Math.floor(cx)];
    return 128 + (coarse - 0.5) * 36 + (random() - 0.5) * 22;
  });
}

/** Diamond checkering for the grip: raised ridges separated by thin grooves. */
function checkeringTexture(scene: Scene): DynamicTexture {
  const period = 22;
  const groove = 3;
  return grayscaleTexture('viewmodel-checkering', scene, 128, (x, y) => {
    const a = ((x + y) % period + period) % period;
    const b = ((x - y) % period + period) % period;
    const inGroove = a < groove || b < groove;
    return inGroove ? 40 : 205;
  });
}

/** Slide lettering on a transparent background. Text is white; the material tints it. */
function markingsTexture(scene: Scene): DynamicTexture {
  const width = 512;
  const height = 128;
  const texture = new DynamicTexture('viewmodel-markings', { width, height }, scene, false, DynamicTexture.TRILINEAR_SAMPLINGMODE);
  texture.hasAlpha = true;
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `700 50px ${MONO}`;
  ctx.fillText('HUERFANO .45', 22, 52);
  ctx.font = `600 26px ${MONO}`;
  ctx.globalAlpha = 0.85;
  ctx.fillText('MK I  CAL .45', 24, 100);
  ctx.textAlign = 'right';
  ctx.fillText('No. 0001', width - 22, 100);
  texture.update(true);
  return texture;
}

/** Radial gradient for the muzzle flash: bright core, soft edge. */
function flashTexture(scene: Scene): DynamicTexture {
  const size = 128;
  const texture = new DynamicTexture('viewmodel-flash', { width: size, height: size }, scene, false);
  texture.hasAlpha = true;
  const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, size, size);
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.8)');
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.18)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  texture.update(true);
  return texture;
}

export function createSidearmMaterials(scene: Scene): SidearmMaterials {
  const textures: Texture[] = [];
  const materials: (PBRMaterial | StandardMaterial)[] = [];
  const track = <T extends PBRMaterial | StandardMaterial>(material: T): T => {
    materials.push(material);
    return material;
  };

  const grain = grainTexture(scene, 1945);
  grain.uScale = 3;
  grain.vScale = 3;
  textures.push(grain);

  const checker = checkeringTexture(scene);
  checker.uScale = 1 / 0.012;
  checker.vScale = 1 / 0.012;
  textures.push(checker);

  const lettering = markingsTexture(scene);
  textures.push(lettering);

  const flash = flashTexture(scene);
  textures.push(flash);

  const steel = track(new PBRMaterial('viewmodel-steel', scene));
  steel.albedoColor = Color3.FromHexString('#7a848f');
  steel.metallic = 0.9;
  steel.roughness = 0.34;
  steel.bumpTexture = grain;
  steel.bumpTexture.level = 0.25;

  const steelDark = track(new PBRMaterial('viewmodel-steel-dark', scene));
  steelDark.albedoColor = Color3.FromHexString('#3f4852');
  steelDark.metallic = 0.9;
  steelDark.roughness = 0.5;

  const polymer = track(new PBRMaterial('viewmodel-polymer', scene));
  polymer.albedoColor = Color3.FromHexString('#2b3036');
  polymer.metallic = 0;
  polymer.roughness = 0.7;

  const polymerGrip = track(new PBRMaterial('viewmodel-polymer-grip', scene));
  polymerGrip.albedoColor = Color3.FromHexString('#2b3036');
  polymerGrip.metallic = 0;
  polymerGrip.roughness = 0.62;
  polymerGrip.bumpTexture = checker;
  polymerGrip.bumpTexture.level = 0.6;

  const brass = track(new PBRMaterial('viewmodel-brass', scene));
  brass.albedoColor = Color3.FromHexString('#b48d45');
  brass.metallic = 1;
  brass.roughness = 0.32;

  const bore = track(new PBRMaterial('viewmodel-bore', scene));
  bore.albedoColor = Color3.FromHexString('#050607');
  bore.metallic = 0;
  bore.roughness = 0.9;

  const markings = track(new PBRMaterial('viewmodel-markings', scene));
  markings.albedoTexture = lettering;
  markings.albedoColor = Color3.FromHexString('#dcc27e');
  markings.useAlphaFromAlbedoTexture = true;
  markings.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  markings.alphaCutOff = 0.4;
  markings.metallic = 0.4;
  markings.roughness = 0.5;

  const flashMaterial = track(new StandardMaterial('viewmodel-flash', scene));
  flashMaterial.diffuseTexture = flash;
  flashMaterial.useAlphaFromDiffuseTexture = true;
  flashMaterial.emissiveColor = Color3.FromHexString('#ffd58a');
  flashMaterial.disableLighting = true;
  flashMaterial.backFaceCulling = false;
  flashMaterial.alphaMode = Engine.ALPHA_ADD;

  return {
    steel,
    steelDark,
    polymer,
    polymerGrip,
    brass,
    bore,
    markings,
    flash: flashMaterial,
    dispose() {
      for (const material of materials) material.dispose(false, false);
      for (const texture of textures) texture.dispose();
    },
  };
}
