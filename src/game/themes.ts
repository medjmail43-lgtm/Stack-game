import * as THREE from 'three';

export interface LevelPalette {
  name: string;
  baseHex: string;
  accentHex: string;
  edgeHex: string;
  hueStart: number;
  hueEnd: number;
  saturation: number;
  lightness: number;
}

export interface SkyEnvironment {
  id: string;
  name: string;
  zenithHex: string;
  horizonHex: string;
  midHex: string;
  fogHex: string;
  cloudTintHex: string;
  islandGlowHex: string;
  keyLightHex: string;
  hemiSkyHex: string;
  hemiGroundHex: string;
  rimLightHex: string;
  starTintHex: string;
}

export type SkinId =
  | 'neon_core'
  | 'obsidian_gold'
  | 'cryo_glass'
  | 'prism_slate'
  | 'void_amethyst'
  | 'solar_edge';

export interface BlockSkin {
  id: SkinId;
  name: string;
  subtitle: string;
  swatchTop: string;
  swatchSide: string;
  swatchEdge: string;
  roughness: number;
  metalness: number;
  emissiveStrength: number;
  edgeOpacity: number;
  pattern: 'grid' | 'circuit' | 'crystal' | 'brushed' | 'rune' | 'chevron';
  unlockType: 'default' | 'best_score' | 'total_perfects' | 'daily_claims' | 'total_stacks';
  unlockValue: number;
  unlockLabel: string;
  fixedTint?: string;
  fixedEdge?: string;
}

export const LEVEL_PALETTES: LevelPalette[] = [
  {
    name: 'Cyan Drift',
    baseHex: '#183b6b',
    accentHex: '#22d3ee',
    edgeHex: '#67e8f9',
    hueStart: 0.54,
    hueEnd: 0.64,
    saturation: 0.66,
    lightness: 0.42,
  },
  {
    name: 'Indigo Pulse',
    baseHex: '#27266b',
    accentHex: '#818cf8',
    edgeHex: '#a5b4fc',
    hueStart: 0.64,
    hueEnd: 0.74,
    saturation: 0.6,
    lightness: 0.44,
  },
  {
    name: 'Violet Echo',
    baseHex: '#432070',
    accentHex: '#c084fc',
    edgeHex: '#e879f9',
    hueStart: 0.74,
    hueEnd: 0.83,
    saturation: 0.58,
    lightness: 0.44,
  },
  {
    name: 'Electric Dusk',
    baseHex: '#1b3a5f',
    accentHex: '#38bdf8',
    edgeHex: '#c084fc',
    hueStart: 0.52,
    hueEnd: 0.6,
    saturation: 0.72,
    lightness: 0.46,
  },
  {
    name: 'Amethyst Veil',
    baseHex: '#4e1d5c',
    accentHex: '#f472b6',
    edgeHex: '#a78bfa',
    hueStart: 0.82,
    hueEnd: 0.9,
    saturation: 0.56,
    lightness: 0.45,
  },
  {
    name: 'Abyssal Azure',
    baseHex: '#123d52',
    accentHex: '#2dd4bf',
    edgeHex: '#7dd3fc',
    hueStart: 0.49,
    hueEnd: 0.57,
    saturation: 0.65,
    lightness: 0.4,
  },
];

export const SKY_ENVIRONMENTS: SkyEnvironment[] = [
  {
    id: 'astral_dusk',
    name: 'Astral Dusk',
    zenithHex: '#040614',
    midHex: '#0e1435',
    horizonHex: '#241a52',
    fogHex: '#171540',
    cloudTintHex: '#2c255e',
    islandGlowHex: '#38bdf8',
    keyLightHex: '#e0f2fe',
    hemiSkyHex: '#7c8df5',
    hemiGroundHex: '#1e163d',
    rimLightHex: '#c084fc',
    starTintHex: '#e0f2fe',
  },
  {
    id: 'violet_nebula',
    name: 'Violet Nebula',
    zenithHex: '#080417',
    midHex: '#1d103d',
    horizonHex: '#3b1c5f',
    fogHex: '#261447',
    cloudTintHex: '#3e2366',
    islandGlowHex: '#d946ef',
    keyLightHex: '#fae8ff',
    hemiSkyHex: '#a78bfa',
    hemiGroundHex: '#241038',
    rimLightHex: '#38bdf8',
    starTintHex: '#f5d0fe',
  },
  {
    id: 'midnight_aurora',
    name: 'Midnight Aurora',
    zenithHex: '#030816',
    midHex: '#0a1f36',
    horizonHex: '#173654',
    fogHex: '#0e263f',
    cloudTintHex: '#1c3e5e',
    islandGlowHex: '#2dd4bf',
    keyLightHex: '#cffafe',
    hemiSkyHex: '#67e8f9',
    hemiGroundHex: '#111d3a',
    rimLightHex: '#818cf8',
    starTintHex: '#ccfbf1',
  },
  {
    id: 'obsidian_zenith',
    name: 'Obsidian Zenith',
    zenithHex: '#05040d',
    midHex: '#14122a',
    horizonHex: '#2b1e4a',
    fogHex: '#1a1434',
    cloudTintHex: '#2a224d',
    islandGlowHex: '#f472b6',
    keyLightHex: '#ede9fe',
    hemiSkyHex: '#818cf8',
    hemiGroundHex: '#130f26',
    rimLightHex: '#22d3ee',
    starTintHex: '#fde68a',
  },
];

export const BLOCK_SKINS: BlockSkin[] = [
  {
    id: 'neon_core',
    name: 'Neon Core',
    subtitle: 'Architectural grid with glowing trim',
    swatchTop: '#1e3a6e',
    swatchSide: '#111f42',
    swatchEdge: '#22d3ee',
    roughness: 0.36,
    metalness: 0.45,
    emissiveStrength: 0.28,
    edgeOpacity: 0.92,
    pattern: 'grid',
    unlockType: 'default',
    unlockValue: 0,
    unlockLabel: 'Unlocked',
  },
  {
    id: 'cryo_glass',
    name: 'Cryo Slate',
    subtitle: 'Frosted faceted crystal finish',
    swatchTop: '#164e63',
    swatchSide: '#0f2f46',
    swatchEdge: '#67e8f9',
    roughness: 0.16,
    metalness: 0.65,
    emissiveStrength: 0.34,
    edgeOpacity: 0.98,
    pattern: 'crystal',
    unlockType: 'best_score',
    unlockValue: 15,
    unlockLabel: 'Score 15',
  },
  {
    id: 'prism_slate',
    name: 'Circuit Loom',
    subtitle: 'Precision-etched geometric conduits',
    swatchTop: '#312e81',
    swatchSide: '#1b1a4a',
    swatchEdge: '#818cf8',
    roughness: 0.28,
    metalness: 0.72,
    emissiveStrength: 0.38,
    edgeOpacity: 0.95,
    pattern: 'circuit',
    unlockType: 'total_perfects',
    unlockValue: 12,
    unlockLabel: '12 Perfects',
  },
  {
    id: 'void_amethyst',
    name: 'Void Rune',
    subtitle: 'Dark monoliths etched with violet glyphs',
    swatchTop: '#3b1557',
    swatchSide: '#1d0d30',
    swatchEdge: '#e879f9',
    roughness: 0.42,
    metalness: 0.38,
    emissiveStrength: 0.42,
    edgeOpacity: 0.95,
    pattern: 'rune',
    unlockType: 'best_score',
    unlockValue: 30,
    unlockLabel: 'Score 30',
    fixedTint: '#361654',
    fixedEdge: '#e879f9',
  },
  {
    id: 'obsidian_gold',
    name: 'Obsidian Gold',
    subtitle: 'Brushed basalt inlaid with starlight brass',
    swatchTop: '#1e1b29',
    swatchSide: '#110f1a',
    swatchEdge: '#fbbf24',
    roughness: 0.22,
    metalness: 0.86,
    emissiveStrength: 0.3,
    edgeOpacity: 0.95,
    pattern: 'brushed',
    unlockType: 'daily_claims',
    unlockValue: 2,
    unlockLabel: '2 Daily Claims',
    fixedTint: '#262138',
    fixedEdge: '#fbbf24',
  },
  {
    id: 'solar_edge',
    name: 'Aurora Chevron',
    subtitle: 'Iridescent angled light plating',
    swatchTop: '#134e4a',
    swatchSide: '#0f1f3d',
    swatchEdge: '#2dd4bf',
    roughness: 0.2,
    metalness: 0.78,
    emissiveStrength: 0.45,
    edgeOpacity: 1.0,
    pattern: 'chevron',
    unlockType: 'total_stacks',
    unlockValue: 120,
    unlockLabel: '120 Stacks',
  },
];

const _color = new THREE.Color();

export function getPaletteForLevel(level: number): LevelPalette {
  const index = Math.floor(Math.max(0, level) / 10) % LEVEL_PALETTES.length;
  return LEVEL_PALETTES[index];
}

export function getEnvironmentForLevel(level: number): SkyEnvironment {
  const index = Math.floor(Math.max(0, level) / 25) % SKY_ENVIRONMENTS.length;
  return SKY_ENVIRONMENTS[index];
}

export function getBlockColors(
  level: number,
  skin: BlockSkin,
): { body: THREE.Color; edge: THREE.Color; emissive: THREE.Color } {
  const palette = getPaletteForLevel(level);
  const nextPalette = getPaletteForLevel(level + 10);
  const stepInBand = (level % 10) / 10;

  let body: THREE.Color;
  let edge: THREE.Color;

  if (skin.fixedTint && skin.fixedEdge) {
    body = new THREE.Color(skin.fixedTint);
    _color.set(palette.accentHex);
    body.lerp(_color, 0.14 + Math.sin(level * 0.45) * 0.06);
    edge = new THREE.Color(skin.fixedEdge);
  } else {
    const hue = THREE.MathUtils.lerp(palette.hueStart, palette.hueEnd, stepInBand);
    const wave = Math.sin(level * 0.5) * 0.04;
    body = new THREE.Color().setHSL(
      (hue + 1) % 1,
      THREE.MathUtils.clamp(palette.saturation + wave, 0.4, 0.8),
      THREE.MathUtils.clamp(palette.lightness + wave * 0.7, 0.34, 0.54),
    );
    edge = new THREE.Color(palette.edgeHex).lerp(
      new THREE.Color(nextPalette.edgeHex),
      stepInBand * 0.45,
    );
  }

  const emissive = edge.clone().lerp(body, 0.55);
  return { body, edge, emissive };
}

export interface ProceduralTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const textureCache = new Map<string, ProceduralTextureSet>();

export function getSkinTextures(
  pattern: BlockSkin['pattern'],
  maxAnisotropy: number,
): ProceduralTextureSet {
  const cached = textureCache.get(pattern);
  if (cached) return cached;

  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  ctx.fillStyle = '#e5e9f5';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#8a8a8a';
  rctx.fillRect(0, 0, size, size);

  if (pattern === 'grid') {
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, size - 20, size - 20);
    ctx.strokeStyle = 'rgba(18,26,54,0.28)';
    ctx.lineWidth = 2;
    for (let i = 32; i < size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 4;
    ctx.strokeRect(22, 22, size - 44, size - 44);
    rctx.strokeStyle = '#383838';
    rctx.lineWidth = 6;
    rctx.strokeRect(22, 22, size - 44, size - 44);
  } else if (pattern === 'circuit') {
    ctx.strokeStyle = 'rgba(10,14,34,0.32)';
    ctx.lineWidth = 3;
    for (let i = 24; i < size - 16; i += 36) {
      ctx.beginPath();
      ctx.moveTo(16, i);
      ctx.lineTo(80, i);
      ctx.lineTo(104, i + 18);
      ctx.lineTo(size - 20, i + 18);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(80, i, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    rctx.strokeStyle = '#282828';
    rctx.lineWidth = 4;
    rctx.strokeRect(14, 14, size - 28, size - 28);
  } else if (pattern === 'crystal') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.5, '#cbd5e1');
    grad.addColorStop(1, '#f8fafc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, size);
    ctx.moveTo(size * 0.65, 0);
    ctx.lineTo(0, size * 0.72);
    ctx.moveTo(size, size * 0.3);
    ctx.lineTo(size * 0.25, size);
    ctx.stroke();
    rctx.fillStyle = '#404040';
    rctx.fillRect(0, 0, size, size);
    rctx.strokeStyle = '#a0a0a0';
    rctx.lineWidth = 4;
    rctx.strokeRect(8, 8, size - 16, size - 16);
  } else if (pattern === 'brushed') {
    for (let y = 0; y < size; y += 2) {
      const shade = 212 + Math.floor(Math.sin(y * 0.7) * 16 + Math.cos(y * 2.1) * 10);
      ctx.fillStyle = `rgb(${shade},${shade},${shade + 4})`;
      ctx.fillRect(0, y, size, 2);
      const r = 68 + Math.floor(Math.sin(y * 1.3) * 18);
      rctx.fillStyle = `rgb(${r},${r},${r})`;
      rctx.fillRect(0, y, size, 2);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 18, size - 36, size - 36);
  } else if (pattern === 'rune') {
    ctx.strokeStyle = 'rgba(12,8,28,0.42)';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, size - 40, size - 40);
    ctx.beginPath();
    ctx.moveTo(size / 2, 34);
    ctx.lineTo(size - 34, size / 2);
    ctx.lineTo(size / 2, size - 34);
    ctx.lineTo(34, size / 2);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 42, 0, Math.PI * 2);
    ctx.stroke();
    rctx.strokeStyle = '#303030';
    rctx.lineWidth = 5;
    rctx.beginPath();
    ctx.arc(size / 2, size / 2, 42, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // chevron
    ctx.fillStyle = '#dde6f2';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(15,23,42,0.28)';
    ctx.lineWidth = 10;
    for (let y = -48; y < size + 48; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y + 36);
      ctx.lineTo(size / 2, y);
      ctx.lineTo(size, y + 36);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, size - 20, size - 20);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  const set = { map, roughnessMap };
  textureCache.set(pattern, set);
  return set;
}

export function disposeThemeTextures(): void {
  textureCache.forEach((set) => {
    set.map.dispose();
    set.roughnessMap.dispose();
  });
  textureCache.clear();
}
