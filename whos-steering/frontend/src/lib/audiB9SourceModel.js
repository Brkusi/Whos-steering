import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import PARTS from './audiB9Parts.json';
import { audiB9Parts } from './audiB9Configuration';
import { createB9Extras } from './audiB9Extras';

export const B9_ASSETS = `${process.env.PUBLIC_URL || ''}/models/audi-b9/v4`;
export const B9_TARGET = new THREE.Vector3(-.012138549, .374767253, .027438419);
const B9_MODEL_PARTS = 14;

async function fetchWheelBuffer(signal) {
  const chunks = await Promise.all(Array.from({length: B9_MODEL_PARTS}, async (_, index) => {
    const name = String(index).padStart(2, '0');
    const response = await fetch(`${B9_ASSETS}/wheel.glb.part-${name}`, {signal});
    if (!response.ok) throw new Error('Wheel asset could not be loaded');
    return new Uint8Array(await response.arrayBuffer());
  }));
  const size = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  const joined = new Uint8Array(size);
  let offset = 0;
  chunks.forEach(chunk => { joined.set(chunk, offset); offset += chunk.byteLength; });
  return joined.buffer;
}

function disposeTree(root, additionalMaterials = []) {
  const geometries = new Set(), materials = new Set(additionalMaterials), textures = new Set();
  root.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach(m => materials.add(m));
  });
  materials.forEach(m => Object.values(m).forEach(v => { if (v?.isTexture) textures.add(v); }));
  geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose());
}

// Reshape the lower Sport rim in the assembled wheel's coordinate system.
// All Sport materials and the seam share the same deformation.
function shapeSportRim(part) {
  const point = new THREE.Vector3();
  for (const mesh of part.primitives) {
    const inverse = mesh.matrixWorld.clone().invert();
    const geometry = mesh.geometry.clone();
    const positions = geometry.attributes.position;
    for (let index = 0; index < positions.count; index++) {
      point.fromBufferAttribute(positions, index).applyMatrix4(mesh.matrixWorld);
      const width = Math.abs(point.x - B9_TARGET.x);
      const lower = 1 - THREE.MathUtils.smoothstep(point.y, -.09, .23);
      const shoulder = THREE.MathUtils.smoothstep(width, .10, .23)
        * (1 - THREE.MathUtils.smoothstep(width, .31, .48));
      const innerLip = THREE.MathUtils.smoothstep(point.y, .012, .095);
      point.y -= .055 * lower * shoulder * innerLip;
      point.x = B9_TARGET.x + (point.x - B9_TARGET.x) * (1 + .055 * lower);
      point.applyMatrix4(inverse);
      positions.setXYZ(index, point.x, point.y, point.z);
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    mesh.geometry = geometry;
  }
}

export async function loadAudiB9(signal) {
  const decoder = new DRACOLoader().setDecoderPath(`${B9_ASSETS}/draco/`);
  let gltf;
  try {
    gltf = await new GLTFLoader().setDRACOLoader(decoder).parseAsync(await fetchWheelBuffer(signal), '');
  } finally { decoder.dispose(); }
  if (signal?.aborted) { disposeTree(gltf.scene); throw new DOMException('Aborted', 'AbortError'); }
  const root = gltf.scene, nodes = new Map(), originalMaterials = new Set();
  root.updateMatrixWorld(true);
  root.traverse(object => {
    const association = gltf.parser.associations.get(object);
    if (association?.nodes !== undefined) nodes.set(association.nodes, object);
  });
  const parts = PARTS.map(part => {
    const object = nodes.get(part.node);
    if (!object) throw new Error(`Missing source part ${part.name}`);
    const primitives = object.isMesh ? [object] : object.children.filter(child => child.isMesh);
    const originals = primitives.map(mesh => {
      originalMaterials.add(mesh.material);
      const original = mesh.material.clone(); original.emissiveIntensity = 1;
      // Match the approved preview: the source viewer ignores emissive strength.
      mesh.material = original.clone();
      return original;
    });
    return {...part, object, primitives, originals};
  });
  const byNode = new Map(parts.map(part => [part.node, part]));
  const originals = new Set();
  for (const id of [14,15,16,17,18,33,34,36,37]) {
    const part = byNode.get(id);
    part.primitives.forEach(mesh => originals.add(mesh.geometry));
    shapeSportRim(part);
  }
  root.traverse(mesh => originals.delete(mesh.geometry));
  originals.forEach(geometry => geometry.dispose());

  let extras;
  try { extras = await createB9Extras(root, byNode); }
  catch(error) { disposeTree(root, [...originalMaterials, ...parts.flatMap(part => part.originals)]); throw error; }
  // The blue option swatch contains isolated blue flakes in otherwise neutral
  // carbon. Keep those flakes small and aligned to the wheel's forged UVs.
  const blueSwatch = await new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = `${process.env.PUBLIC_URL || ''}/forged/forged-blue.jpeg`;
  });
  // Color the highlights in the model's photographed forged fibers, rather
  // than projecting the enlarged option swatch over the wheel. The black
  // resin and small flake detail stay anchored to the original UV map.
  const forgedAccents = new Map([
    ['#1a0a2e', [145, 72, 165]],
    ['#0a2e10', [55, 140, 76]],
    ['#0a1428', [35, 100, 205]],
  ]);
  const forgedTextures = new Map();
  function coloredForgedTexture(source, color) {
    const key = `${source.uuid}:${color}`;
    if (forgedTextures.has(key)) return forgedTextures.get(key);
    const image = source.image, canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d', {willReadFrequently:true});
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const accent = forgedAccents.get(color), data = pixels.data;
    let bluePixels;
    if (color === '#0a1428' && blueSwatch) {
      const swatchCanvas = document.createElement('canvas');
      swatchCanvas.width = canvas.width; swatchCanvas.height = canvas.height;
      const swatchContext = swatchCanvas.getContext('2d', {willReadFrequently:true});
      const tileWidth = canvas.width / 4, tileHeight = canvas.height / 4;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++)
        swatchContext.drawImage(blueSwatch, x * tileWidth, y * tileHeight, tileWidth, tileHeight);
      bluePixels = swatchContext.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    for (let i = 0; i < data.length; i += 4) {
      const light = data[i] * .2126 + data[i + 1] * .7152 + data[i + 2] * .0722;
      const flake = Math.pow(Math.max(0, Math.min(1, (light - 18) / 210)), 1.15);
      if (bluePixels) {
        const blue = Math.max(0, Math.min(1, (bluePixels[i + 2] - bluePixels[i] - 15) / 90))
          * Math.max(0, Math.min(1, (bluePixels[i + 2] - bluePixels[i + 1] - 5) / 80));
        const blueFlake = blue * Math.pow(Math.max(0, Math.min(1, (light - 10) / 95)), .75);
        const carbonBase = light * .62;
        for (let channel = 0; channel < 3; channel++)
          data[i + channel] = Math.min(255,
            carbonBase * (1 - blueFlake * .8) + accent[channel] * (flake * .28 + blueFlake * .95));
      } else {
        for (let channel = 0; channel < 3; channel++)
          data[i + channel] = Math.min(255, light * .38 + accent[channel] * flake * .68);
      }
    }
    context.putImageData(pixels, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = source.colorSpace;
    texture.flipY = source.flipY;
    texture.wrapS = source.wrapS; texture.wrapT = source.wrapT;
    texture.repeat.copy(source.repeat); texture.offset.copy(source.offset);
    texture.center.copy(source.center); texture.rotation = source.rotation;
    texture.anisotropy = source.anisotropy;
    texture.needsUpdate = true;
    forgedTextures.set(key, texture);
    return texture;
  }
  let lastAppearance = '';
  function paint(node, color) { byNode.get(node)?.primitives.forEach(mesh => mesh.material.color.set(color)); }
  function finish(node, appearance, selected) {
    const part = byNode.get(node);
    if (appearance.material === 'Honeycomb Carbon') {
      part.primitives.forEach(mesh => { mesh.material.map = extras.honeycomb; mesh.material.needsUpdate = true; });
    }
    if (appearance.material === 'Matte Carbon') {
      part.primitives.forEach(mesh => {
        mesh.material.map=extras.matteCarbon;mesh.material.color.set('#ffffff');
        mesh.material.roughness=.9;mesh.material.metalness=0;mesh.material.envMapIntensity=.25;
        mesh.material.clearcoat=0;mesh.material.needsUpdate=true;
      });
      return;
    }
    if (!selected) return;
    if (appearance.material.includes('Carbon')) {
      const accent = appearance.material === 'Forged Carbon' && forgedAccents.get(appearance.color.toLowerCase());
      if (accent) {
        part.primitives.forEach((mesh, index) => {
          const originalMap = part.originals[index].map;
          if (originalMap?.image) {
            mesh.material.map = coloredForgedTexture(originalMap, appearance.color.toLowerCase());
            mesh.material.color.set('#ffffff');
            mesh.material.metalness = .18;
            mesh.material.roughness = .26;
            mesh.material.envMapIntensity = .55;
            mesh.material.needsUpdate = true;
          } else mesh.material.color.set(appearance.color);
        });
        return;
      }
      const color = new THREE.Color(appearance.color), max = Math.max(color.r, color.g, color.b);
      // Black/classic is the original fiber map, not a black multiplier that
      // obscures it. Colored fiber keeps the source's black weave underneath.
      if (max - Math.min(color.r, color.g, color.b) < .035 || max < .005) color.setRGB(1,1,1);
      else color.multiplyScalar(1 / max);
      part.primitives.forEach(mesh => mesh.material.color.copy(color));
    } else paint(node, appearance.color);
  }
  function update(appearance) {
    const key = JSON.stringify(appearance); if (key === lastAppearance) return; lastAppearance = key;
    const selection = audiB9Parts(appearance);
    parts.forEach(part => part.primitives.forEach((mesh, i) => {
      // A hidden material still allows independent child controls to render.
      const previousMap = mesh.material.map;
      mesh.material.copy(part.originals[i]);
      mesh.material.visible = selection.visible.has(part.node);
      if (previousMap !== mesh.material.map) mesh.material.needsUpdate = true;
    }));
    finish(selection.top, appearance.top, appearance.topColorSelected);
    finish(selection.side, appearance.side, appearance.sideColorSelected);
    if (appearance.style === 'Sport') {
      // Sport leather scatters the studio highlights while carbon retains its clear coat.
      for (const [id, finishName] of [[selection.top, appearance.top.material], [selection.side, appearance.side.material]]) {
        byNode.get(id).primitives.forEach(({material}) => {
          if (finishName === 'Matte Carbon') return;
          if (finishName.includes('Carbon')) {
            material.roughness = .32;
            material.envMapIntensity = .72;
            return;
          }
          material.roughness = .86;
          material.specularIntensity = .26;
          material.sheen = 0;
          material.metalness = 0;
          material.clearcoat = 0;
          material.envMapIntensity = .45;
        });
      }
    }
    if (appearance.coverColorSelected) paint(selection.cover, appearance.airbag.color);
    [10,34].forEach(n => paint(n, appearance.stitchColorSelected ? appearance.stitch : '#080808'));
    [38,39].forEach(n => paint(n, appearance.coverStitchSelected ? appearance.airbagStitch : '#080808'));
    [12,26,28,41].forEach(n => paint(n, appearance.trimColorSelected ? appearance.trim : '#080808'));
    paint(40, appearance.logoColorSelected ? appearance.logo : '#080808');
    if (appearance.innerColorSelected) paint(13, appearance.innerTrim);
    if (selection.stripe !== null) byNode.get(selection.stripe).primitives.forEach((mesh,i) => mesh.material.color.set(appearance.stripes.length === 1 ? appearance.stripes[0] : appearance.stripes[i]));
    extras.update(appearance, selection.side);
  }
  function dispose() {
    extras.dispose();
    disposeTree(root, [...originalMaterials, ...parts.flatMap(part => part.originals)]);
    forgedTextures.forEach(texture => texture.dispose());
  }
  if (signal?.aborted) { dispose(); throw new DOMException('Aborted', 'AbortError'); }
  return {root, update, dispose};
}
