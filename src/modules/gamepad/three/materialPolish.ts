import * as THREE from 'three';

/**
 * Name heuristics used to lift drop-in `.glb` hardware materials to showroom quality.
 * Mesh names are never touched, so raycast / button bindings keep working.
 */
const GLOSSY_SURFACE = /(glass|screen|display|oled|lcd|lens|sensor|cover|window|bezel|visor)/i;
const METAL_SURFACE = /(metal|chrome|steel|aluminum|aluminium|alloy|trim|ring|silver|brass|copper|gunmetal)/i;
const SOFT_SURFACE = /(rubber|grip|matte|silicone|foam|fabric|cloth)/i;
const EMISSIVE_SURFACE = /(led|rgb|light|lightbar|glow|emissive|neon|backlight|screen|display|hole)/i;

export interface MaterialPolishOptions {
  /** Base IBL contribution for every surface in the hierarchy. */
  envMapIntensity?: number;
  /** Promote glossy standard materials to clear-coated physical materials. */
  promoteGlossy?: boolean;
  /** Minimum emissive intensity for self-lit parts so they bloom in the composer. */
  emissiveIntensity?: number;
}

function promoteToPhysical(
  material: THREE.MeshStandardMaterial,
): THREE.MeshPhysicalMaterial {
  const physical = new THREE.MeshPhysicalMaterial();
  physical.copy(material as unknown as THREE.MeshPhysicalMaterial);
  physical.clearcoat = Math.max(physical.clearcoat, 1);
  physical.clearcoatRoughness = Math.min(physical.clearcoatRoughness, 0.04);
  physical.needsUpdate = true;
  return physical;
}

function polishMaterial(
  material: THREE.Material,
  label: string,
  options: Required<MaterialPolishOptions>,
  converted: Map<string, THREE.Material>,
): THREE.Material {
  if (!(material instanceof THREE.MeshStandardMaterial)) {
    material.toneMapped = true;
    return material;
  }

  let working: THREE.MeshStandardMaterial = material;
  const isGlossy = GLOSSY_SURFACE.test(label);
  const isMetal = METAL_SURFACE.test(label);
  const isSoft = SOFT_SURFACE.test(label);
  const isSelfLit = EMISSIVE_SURFACE.test(label);

  if (
    options.promoteGlossy &&
    isGlossy &&
    !(working instanceof THREE.MeshPhysicalMaterial)
  ) {
    const cached = converted.get(working.uuid);
    if (cached instanceof THREE.MeshPhysicalMaterial) {
      return cached;
    }
    try {
      working = promoteToPhysical(working);
      converted.set(material.uuid, working);
    } catch {
      working = material;
    }
  }

  working.envMapIntensity = options.envMapIntensity;

  if (isGlossy) {
    working.roughness = THREE.MathUtils.clamp(working.roughness, 0.02, 0.1);
    working.metalness = Math.min(working.metalness, 0.2);
    if (working instanceof THREE.MeshPhysicalMaterial) {
      working.clearcoat = 1;
      working.clearcoatRoughness = Math.min(working.clearcoatRoughness, 0.03);
    }
  } else if (isMetal) {
    working.metalness = Math.max(working.metalness, 0.9);
    working.roughness = THREE.MathUtils.clamp(working.roughness, 0.08, 0.3);
    if (working instanceof THREE.MeshPhysicalMaterial) {
      working.clearcoat = Math.max(working.clearcoat, 0.7);
      working.clearcoatRoughness = Math.min(working.clearcoatRoughness, 0.08);
    }
  } else if (isSoft) {
    working.roughness = Math.max(working.roughness, 0.58);
    if (working instanceof THREE.MeshPhysicalMaterial) {
      working.clearcoat = Math.min(working.clearcoat, 0.25);
    }
  } else {
    working.roughness = THREE.MathUtils.clamp(working.roughness, 0.12, 0.62);
  }

  // Self-lit parts: screen emissive maps, light bars, RGB diffusers.
  const emissiveLuma =
    working.emissive.r * 0.2126 + working.emissive.g * 0.7152 + working.emissive.b * 0.0722;

  if (working.emissiveMap && emissiveLuma < 0.002) {
    working.emissive = new THREE.Color(0xffffff);
  }

  const wantsGlow = isSelfLit || emissiveLuma > 0.01 || Boolean(working.emissiveMap);
  if (wantsGlow) {
    working.emissiveIntensity = Math.max(
      working.emissiveIntensity,
      isSelfLit ? options.emissiveIntensity * 1.25 : options.emissiveIntensity,
    );
  }

  if (working.transparent && working.opacity >= 0.99 && !working.alphaMap) {
    working.transparent = false;
    working.depthWrite = true;
  }

  return working;
}

/**
 * Traverses a loaded GLB (foreground hardware or background monument) and raises its
 * PBR surface quality: IBL response, gloss, metal trims, clearcoat, emissive punch and
 * clean shadow casting. Mesh names and userData are preserved.
 */
export function upgradeGlbMaterials(
  root: THREE.Object3D,
  options: MaterialPolishOptions = {},
): void {
  const resolved: Required<MaterialPolishOptions> = {
    envMapIntensity: options.envMapIntensity ?? 1.35,
    promoteGlossy: options.promoteGlossy ?? true,
    emissiveIntensity: options.emissiveIntensity ?? 1.3,
  };
  const converted = new Map<string, THREE.Material>();

  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;

    child.castShadow = true;
    child.receiveShadow = true;

    if (child.geometry && !child.geometry.attributes.normal) {
      try {
        child.geometry.computeVertexNormals();
      } catch {
        // Non-triangulated or morph-only geometry — leave untouched
      }
    }

    const materials = Array.isArray(child.material) ? child.material : [child.material];
    const upgraded = materials.map((material) => {
      if (!material) return material;
      const label = `${child.name} ${material.name ?? ''}`;
      try {
        return polishMaterial(material, label, resolved, converted);
      } catch {
        return material;
      }
    });

    child.material = Array.isArray(child.material)
      ? (upgraded as THREE.Material[])
      : (upgraded[0] as THREE.Material);
  });
}
