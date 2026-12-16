import * as THREE from 'three';

export const SPOILER_OPTIONS = [
  { id: 'none', cost: 0 },
  { id: 'lip', cost: 220 },
  { id: 'gt', cost: 480 },
];

export const RIM_OPTIONS = [
  { id: 'stock', cost: 0, color: 0xcbd5e1, metalness: 0.72, roughness: 0.25 },
  { id: 'sport', cost: 250, color: 0x1e293b, metalness: 0.82, roughness: 0.2, accent: 0xef4444 },
  { id: 'gold', cost: 420, color: 0xeab308, metalness: 0.88, roughness: 0.18, accent: 0xfef08a },
  { id: 'offroad', cost: 380, color: 0x475569, metalness: 0.45, roughness: 0.5, accent: 0xf97316 },
];

export const HEADLIGHT_OPTIONS = [
  { id: 'warm', cost: 0, hex: 0xfff4d6, css: '#fff4d6' },
  { id: 'xenon', cost: 180, hex: 0xe0f2fe, css: '#e0f2fe' },
  { id: 'ice', cost: 260, hex: 0x38bdf8, css: '#38bdf8' },
  { id: 'amber', cost: 240, hex: 0xfbbf24, css: '#fbbf24' },
];

// Standalone modular 3D Spoiler builder attached to vehicle rear
export function buildSpoilerMesh(preset, style) {
  const grp = new THREE.Group();
  if (!style || style === 'none') return grp;

  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.28, metalness: 0.55 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.4 });

  const chassisH = preset.height * 0.48;
  const baseY = preset.rideHeight + chassisH;
  const isHighRoof = preset.style === 'gklasse' || preset.style === 'suv' || preset.style === 'mklasse' || preset.style === 'aklasse';
  const mountY = isHighRoof ? baseY + preset.height * 0.46 + 0.08 : baseY + 0.06;
  const mountZ = isHighRoof ? -preset.length * 0.42 : -preset.length * 0.46;

  if (style === 'lip') {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(preset.width * 0.86, 0.12, 0.28), carbonMat);
    lip.position.set(0, mountY + 0.08, mountZ);
    lip.rotation.x = 0.2;
    lip.castShadow = true;
    grp.add(lip);
  } else if (style === 'gt') {
    const strutH = isHighRoof ? 0.28 : 0.46;
    for (const sx of [-preset.width * 0.32, preset.width * 0.32]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, strutH, 0.24), carbonMat);
      strut.position.set(sx, mountY + strutH * 0.5, mountZ);
      strut.castShadow = true;
      grp.add(strut);
    }
    const wing = new THREE.Mesh(new THREE.BoxGeometry(preset.width * 1.02, 0.09, 0.38), carbonMat);
    wing.position.set(0, mountY + strutH + 0.04, mountZ - 0.04);
    wing.rotation.x = 0.14;
    wing.castShadow = true;
    grp.add(wing);

    for (const sx of [-preset.width * 0.51, preset.width * 0.51]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.46), accentMat);
      plate.position.set(sx, mountY + strutH + 0.04, mountZ - 0.04);
      grp.add(plate);
    }
  }
  return grp;
}

// Applies visible rim variant (material + spoke/beadlock ring) to all 4 wheels
export function applyRimVariantToWheels(wheelEntries, rimStyle) {
  const opt = RIM_OPTIONS.find((r) => r.id === rimStyle) || RIM_OPTIONS[0];
  for (const we of wheelEntries) {
    if (we.rimMat) {
      we.rimMat.color.setHex(opt.color);
      we.rimMat.metalness = opt.metalness;
      we.rimMat.roughness = opt.roughness;
    }
    if (we.rimAccentMesh) {
      we.rimAccentMesh.visible = opt.id !== 'stock';
      if (opt.accent) {
        we.rimAccentMesh.material.color.setHex(opt.accent);
      }
      we.rimAccentMesh.scale.setScalar(opt.id === 'offroad' ? 1.15 : 0.92);
    }
  }
}

// Applies visible headlight lens & SpotLight beam color
export function applyHeadlightColorOption(headlightMat, spotLights, colorId) {
  const opt = HEADLIGHT_OPTIONS.find((h) => h.id === colorId) || HEADLIGHT_OPTIONS[0];
  if (headlightMat) {
    headlightMat.color.setHex(opt.hex);
    headlightMat.emissive.setHex(opt.hex);
  }
  if (spotLights) {
    for (const s of spotLights) {
      s.color.setHex(opt.hex);
    }
  }
}
