import * as THREE from 'three';
import {
  CharacterCustomization,
  CityBuilding,
  VehicleSpec,
} from './types';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  windowMap: THREE.CanvasTexture;
  windowEmissiveMap: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
}

export function createProceduralTextures(
  maxAnisotropy: number,
): ProceduralTextureSet {
  // 1. Asphalt Road Texture (dark aggregate + double yellow center + crosswalk edges)
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 256;
  roadCanvas.height = 256;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = '#1b1f29';
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const v = 22 + Math.floor(Math.random() * 20);
    rctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    rctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Lane edges
  rctx.fillStyle = '#cbd5e1';
  rctx.fillRect(8, 0, 4, 256);
  rctx.fillRect(244, 0, 4, 256);
  // Dashed lane divider
  rctx.fillStyle = '#facc15';
  for (let y = 12; y < 256; y += 44) {
    rctx.fillRect(126, y, 4, 24);
  }
  const asphaltMap = new THREE.CanvasTexture(roadCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.anisotropy = maxAnisotropy;

  // 2. Sidewalk Concrete Grid Texture
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = 256;
  sideCanvas.height = 256;
  const sctx = sideCanvas.getContext('2d')!;
  sctx.fillStyle = '#475569';
  sctx.fillRect(0, 0, 256, 256);
  sctx.strokeStyle = '#334155';
  sctx.lineWidth = 3;
  for (let g = 0; g <= 256; g += 64) {
    sctx.beginPath();
    sctx.moveTo(g, 0);
    sctx.lineTo(g, 256);
    sctx.stroke();
    sctx.beginPath();
    sctx.moveTo(0, g);
    sctx.lineTo(256, g);
    sctx.stroke();
  }
  for (let i = 0; i < 900; i++) {
    const v = 65 + Math.floor(Math.random() * 25);
    sctx.fillStyle = `rgba(${v},${v + 5},${v + 12},0.35)`;
    sctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sidewalkMap = new THREE.CanvasTexture(sideCanvas);
  sidewalkMap.colorSpace = THREE.SRGBColorSpace;
  sidewalkMap.wrapS = THREE.RepeatWrapping;
  sidewalkMap.wrapT = THREE.RepeatWrapping;
  sidewalkMap.repeat.set(16, 16);
  sidewalkMap.anisotropy = maxAnisotropy;

  // 3. Building Facade Window Grid + Night Emissive Map
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 256;
  winCanvas.height = 256;
  const wctx = winCanvas.getContext('2d')!;
  wctx.fillStyle = '#1e293b';
  wctx.fillRect(0, 0, 256, 256);

  const emCanvas = document.createElement('canvas');
  emCanvas.width = 256;
  emCanvas.height = 256;
  const ectx = emCanvas.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const wx = col * 32 + 5;
      const wy = row * 32 + 6;
      const lit = Math.random() > 0.36;
      wctx.fillStyle = lit ? '#93c5fd' : '#0f172a';
      wctx.fillRect(wx, wy, 22, 20);
      if (lit) {
        ectx.fillStyle =
          Math.random() > 0.3 ? '#fde68a' : '#7dd3fc';
        ectx.fillRect(wx, wy, 22, 20);
      }
    }
  }
  const windowMap = new THREE.CanvasTexture(winCanvas);
  windowMap.colorSpace = THREE.SRGBColorSpace;
  windowMap.wrapS = THREE.RepeatWrapping;
  windowMap.wrapT = THREE.RepeatWrapping;
  windowMap.anisotropy = maxAnisotropy;

  const windowEmissiveMap = new THREE.CanvasTexture(emCanvas);
  windowEmissiveMap.colorSpace = THREE.SRGBColorSpace;
  windowEmissiveMap.wrapS = THREE.RepeatWrapping;
  windowEmissiveMap.wrapT = THREE.RepeatWrapping;

  // 4. Radial Soft Contact Shadow Texture
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 128;
  csCanvas.height = 128;
  const cctx = csCanvas.getContext('2d')!;
  const grad = cctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  cctx.fillStyle = grad;
  cctx.fillRect(0, 0, 128, 128);
  const contactShadowTex = new THREE.CanvasTexture(csCanvas);

  return {
    asphaltMap,
    sidewalkMap,
    windowMap,
    windowEmissiveMap,
    contactShadowTex,
  };
}

export function createNeonSignTexture(text: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = accent;
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface ArticulatedHumanRig {
  group: THREE.Group;
  head: THREE.Mesh;
  hair: THREE.Mesh;
  torso: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  weaponMesh: THREE.Group;
  skinMat: THREE.MeshStandardMaterial;
  jacketMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
}

export function createHumanModel(
  cust: CharacterCustomization,
  contactShadowTex: THREE.CanvasTexture,
  isOfficer = false,
): ArticulatedHumanRig {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: cust.skinTone,
    roughness: 0.68,
    metalness: 0.04,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: isOfficer ? '#1e3a8a' : cust.jacketColor,
    roughness: 0.45,
    metalness: 0.1,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isOfficer ? '#0f172a' : cust.pantsColor,
    roughness: 0.78,
    metalness: 0.05,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: cust.hairColor,
    roughness: 0.85,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.35,
    metalness: 0.15,
  });

  // Contact shadow disc grounded at y=0.02
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  group.add(shadowDisc);

  // Legs (pivoted near hip y=0.82)
  const legGeo = new THREE.BoxGeometry(0.18, 0.72, 0.2);
  legGeo.translate(0, -0.36, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.13, 0.82, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.13, 0.82, 0);
  rightLeg.castShadow = true;

  // Shoes
  const shoeGeo = new THREE.BoxGeometry(0.19, 0.12, 0.28);
  const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
  lShoe.position.set(0, -0.7, 0.03);
  leftLeg.add(lShoe);
  const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
  rShoe.position.set(0, -0.7, 0.03);
  rightLeg.add(rShoe);

  // Torso (jacket)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.26), jacketMat);
  torso.position.set(0, 1.13, 0);
  torso.castShadow = true;

  // Collar / Shirt accent (front chest only)
  const shirtAccent = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.36, 0.08),
    new THREE.MeshStandardMaterial({
      color: isOfficer ? '#facc15' : '#f8fafc',
      roughness: 0.6,
      metalness: 0.2,
    }),
  );
  shirtAccent.position.set(0, 0.08, -0.11);
  torso.add(shirtAccent);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.15, 0.56, 0.16);
  armGeo.translate(0, -0.24, 0);
  const leftArm = new THREE.Mesh(armGeo, jacketMat);
  leftArm.position.set(-0.33, 1.38, 0);
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(armGeo, jacketMat);
  rightArm.position.set(0.33, 1.38, 0);
  rightArm.castShadow = true;

  // Hands
  const handGeo = new THREE.SphereGeometry(0.075, 8, 8);
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.set(0, -0.52, 0);
  leftArm.add(lHand);
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.set(0, -0.52, 0);
  rightArm.add(rHand);

  // Weapon mount on right hand
  const weaponMesh = new THREE.Group();
  const gunBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.1, 0.34),
    new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.85, roughness: 0.25 }),
  );
  gunBody.position.set(0, -0.48, -0.15);
  weaponMesh.add(gunBody);
  weaponMesh.visible = false;
  rightArm.add(weaponMesh);

  // Head + Facial details (eyes + sunglasses)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.3), skinMat);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;

  const shades = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.07, 0.06),
    new THREE.MeshPhysicalMaterial({
      color: '#09090b',
      roughness: 0.12,
      metalness: 0.8,
      clearcoat: 1.0,
    }),
  );
  shades.position.set(0, 0.03, -0.15);
  head.add(shades);

  // Hair / Cap
  const hairGeo =
    cust.hairStyle === 'afro'
      ? new THREE.SphereGeometry(0.22, 12, 10)
      : cust.hairStyle === 'bob'
        ? new THREE.BoxGeometry(0.35, 0.26, 0.34)
        : new THREE.BoxGeometry(0.32, 0.13, 0.32);
  const hair = new THREE.Mesh(
    hairGeo,
    isOfficer
      ? new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.5 })
      : hairMat,
  );
  hair.position.set(0, cust.hairStyle === 'afro' ? 0.12 : 0.13, 0);
  head.add(hair);

  group.add(leftLeg, rightLeg, torso, leftArm, rightArm, head);

  return {
    group,
    head,
    hair,
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponMesh,
    skinMat,
    jacketMat,
    pantsMat,
    hairMat,
  };
}

export interface VehicleMeshRig {
  group: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  wheels: THREE.Mesh[];
  rotor?: THREE.Group;
  headlights: THREE.Mesh[];
  sirenBar?: { red: THREE.Mesh; blue: THREE.Mesh };
}

export function createVehicleModel(
  spec: VehicleSpec,
  colorOverride: string | undefined,
  contactShadowTex: THREE.CanvasTexture,
): VehicleMeshRig {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const headlights: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorOverride || spec.defaultColor,
    metalness: spec.category === 'supercar' || spec.category === 'sports' ? 0.72 : 0.45,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.88,
    metalness: 0.05,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.2,
    metalness: 0.9,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fef08a',
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  const tailMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });

  // Ground contact shadow
  const shadowW = spec.category === 'jet' ? 8.5 : spec.category === 'boat' ? 5 : 3.2;
  const shadowL = spec.category === 'jet' ? 9.5 : spec.category === 'boat' ? 8 : 5.4;
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowW, shadowL),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.025;
  group.add(contact);

  const addWheel = (wx: number, wy: number, wz: number, radius = 0.38) => {
    const wGeo = new THREE.CylinderGeometry(radius, radius, 0.28, 16);
    wGeo.rotateZ(Math.PI / 2);
    const wheel = new THREE.Mesh(wGeo, tireMat);
    wheel.position.set(wx, wy, wz);
    wheel.castShadow = true;
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, 0.3, 12).rotateZ(Math.PI / 2),
      rimMat,
    );
    wheel.add(hub);
    group.add(wheel);
    wheels.push(wheel);
  };

  if (spec.category === 'helicopter') {
    // Fuselage + tail boom + glass bubble + skids + spinning rotor
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.35, 3.8), bodyMat);
    hull.position.set(0, 1.35, 0);
    hull.castShadow = true;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.0, 1.3), glassMat);
    nose.position.set(0, 1.3, -2.1);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 3.4), bodyMat);
    tail.position.set(0, 1.65, 3.2);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 0.65), bodyMat);
    fin.position.set(0, 2.1, 4.7);
    const skidGeo = new THREE.BoxGeometry(0.12, 0.12, 3.6);
    const lSkid = new THREE.Mesh(skidGeo, rimMat);
    lSkid.position.set(-0.9, 0.1, 0);
    const rSkid = new THREE.Mesh(skidGeo, rimMat);
    rSkid.position.set(0.9, 0.1, 0);

    const rotor = new THREE.Group();
    rotor.position.set(0, 2.25, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.4, 10), rimMat);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.05, 0.24), tireMat);
    blade1.position.y = 0.18;
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 6.8), tireMat);
    blade2.position.y = 0.18;
    rotor.add(mast, blade1, blade2);

    group.add(hull, nose, tail, fin, lSkid, rSkid, rotor);
    return { group, bodyMat, wheels, rotor, headlights };
  }

  if (spec.category === 'jet') {
    const fuselage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.85, 8.6, 16).rotateX(Math.PI / 2),
      bodyMat,
    );
    fuselage.position.set(0, 1.5, 0);
    fuselage.castShadow = true;
    const noseCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 1.9, 16).rotateX(-Math.PI / 2),
      bodyMat,
    );
    noseCone.position.set(0, 1.5, -5.2);
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 1.4), glassMat);
    cockpit.position.set(0, 1.95, -3.4);
    const wings = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.14, 1.9), bodyMat);
    wings.position.set(0, 1.3, 0.3);
    const tailWing = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 1.0), bodyMat);
    tailWing.position.set(0, 2.6, 3.9);
    const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.6, 1.3), bodyMat);
    vTail.position.set(0, 2.3, 3.7);
    const engL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 1.5, 12).rotateX(Math.PI / 2),
      rimMat,
    );
    engL.position.set(-1.1, 1.55, 2.3);
    const engR = engL.clone();
    engR.position.x = 1.1;

    addWheel(0, 0.35, -3.5, 0.32);
    addWheel(-1.1, 0.35, 0.6, 0.36);
    addWheel(1.1, 0.35, 0.6, 0.36);

    group.add(fuselage, noseCone, cockpit, wings, tailWing, vTail, engL, engR);
    return { group, bodyMat, wheels, headlights };
  }

  if (spec.category === 'boat') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.9, 6.4), bodyMat);
    hull.position.set(0, 0.45, 0);
    hull.castShadow = true;
    const bow = new THREE.Mesh(
      new THREE.ConeGeometry(1.25, 2.1, 4).rotateY(Math.PI / 4).rotateX(-Math.PI / 2),
      bodyMat,
    );
    bow.position.set(0, 0.45, -4.1);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.7, 2.4), glassMat);
    cabin.position.set(0, 1.15, -0.6);
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.14, 3.2),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.65 }),
    );
    deck.position.set(0, 0.92, 1.2);
    group.add(hull, bow, cabin, deck);
    return { group, bodyMat, wheels, headlights };
  }

  if (spec.category === 'motorcycle') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.52, 1.75), bodyMat);
    frame.position.set(0, 0.68, 0);
    frame.castShadow = true;
    const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.7), glassMat);
    fairing.position.set(0, 0.95, -0.58);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.72), tireMat);
    seat.position.set(0, 0.94, 0.24);
    const hLight = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.1), headMat);
    hLight.position.set(0, 0.85, -0.92);
    headlights.push(hLight);
    addWheel(0, 0.34, -0.78, 0.34);
    addWheel(0, 0.34, 0.78, 0.34);
    group.add(frame, fairing, seat, hLight);
    return { group, bodyMat, wheels, headlights };
  }

  // Ground cars: supercar, sports, luxury, suv, pickup, police
  const isSuv = spec.category === 'suv' || spec.category === 'pickup';
  const isLow = spec.category === 'supercar' || spec.category === 'sports';
  const bodyH = isSuv ? 0.82 : isLow ? 0.56 : 0.68;
  const bodyW = isLow ? 2.08 : 1.98;
  const bodyL = isSuv ? 4.6 : 4.45;

  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW, bodyH, bodyL),
    bodyMat,
  );
  chassis.position.set(0, 0.38 + bodyH * 0.5, 0);
  chassis.castShadow = true;

  const cabinH = isSuv ? 0.68 : isLow ? 0.44 : 0.54;
  const cabinL = spec.category === 'pickup' ? 1.85 : isLow ? 1.95 : 2.25;
  const cabinZ = spec.category === 'pickup' ? -0.35 : 0.15;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW * 0.84, cabinH, cabinL),
    glassMat,
  );
  cabin.position.set(0, 0.38 + bodyH + cabinH * 0.45, cabinZ);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW * 0.82, 0.08, cabinL * 0.92),
    bodyMat,
  );
  roof.position.set(0, 0.38 + bodyH + cabinH * 0.9, cabinZ);

  // Rear spoiler for supercar / sports
  if (isLow) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.94, 0.08, 0.32), tireMat);
    wing.position.set(0, 0.38 + bodyH + 0.22, bodyL * 0.45);
    group.add(wing);
  }

  // Headlights & Taillights
  const hlGeo = new THREE.BoxGeometry(0.42, 0.14, 0.1);
  const hlL = new THREE.Mesh(hlGeo, headMat);
  hlL.position.set(-bodyW * 0.34, 0.58, -bodyL * 0.5 - 0.02);
  const hlR = new THREE.Mesh(hlGeo, headMat);
  hlR.position.set(bodyW * 0.34, 0.58, -bodyL * 0.5 - 0.02);
  headlights.push(hlL, hlR);

  const tlL = new THREE.Mesh(hlGeo, tailMat);
  tlL.position.set(-bodyW * 0.34, 0.62, bodyL * 0.5 + 0.02);
  const tlR = new THREE.Mesh(hlGeo, tailMat);
  tlR.position.set(bodyW * 0.34, 0.62, bodyL * 0.5 + 0.02);

  // Grille & Bumpers
  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW * 0.46, 0.24, 0.08),
    rimMat,
  );
  grille.position.set(0, 0.52, -bodyL * 0.5 - 0.02);

  addWheel(-bodyW * 0.48, 0.38, -bodyL * 0.31, isSuv ? 0.44 : 0.38);
  addWheel(bodyW * 0.48, 0.38, -bodyL * 0.31, isSuv ? 0.44 : 0.38);
  addWheel(-bodyW * 0.48, 0.38, bodyL * 0.31, isSuv ? 0.44 : 0.38);
  addWheel(bodyW * 0.48, 0.38, bodyL * 0.31, isSuv ? 0.44 : 0.38);

  group.add(chassis, cabin, roof, hlL, hlR, tlL, tlR, grille);

  // Police lightbar & white doors
  if (spec.category === 'police') {
    const doorPatch = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + 0.04, bodyH * 0.85, 1.5),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
    );
    doorPatch.position.set(0, 0.38 + bodyH * 0.5, 0);
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.32), tireMat);
    barBase.position.set(0, 0.38 + bodyH + cabinH + 0.04, 0.1);
    const red = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.14, 0.28),
      new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 2.0,
      }),
    );
    red.position.set(-0.32, 0.38 + bodyH + cabinH + 0.1, 0.1);
    const blue = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.14, 0.28),
      new THREE.MeshStandardMaterial({
        color: '#3b82f6',
        emissive: '#3b82f6',
        emissiveIntensity: 2.0,
      }),
    );
    blue.position.set(0.32, 0.38 + bodyH + cabinH + 0.1, 0.1);
    group.add(doorPatch, barBase, red, blue);
    return { group, bodyMat, wheels, headlights, sirenBar: { red, blue } };
  }

  return { group, bodyMat, wheels, headlights };
}

export function createBuildingGroup(
  b: CityBuilding,
  textures: ProceduralTextureSet,
  emissiveMaterials: THREE.MeshStandardMaterial[],
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(b.x, 0, b.z);

  const isTower = b.height >= 28;
  const facadeMat = new THREE.MeshStandardMaterial(
    isTower
      ? {
          color: b.color,
          map: textures.windowMap,
          emissive: new THREE.Color('#ffffff'),
          emissiveMap: textures.windowEmissiveMap,
          emissiveIntensity: 0.5,
          roughness: 0.22,
          metalness: 0.65,
        }
      : {
          color: b.color,
          roughness: 0.72,
          metalness: 0.12,
        },
  );
  if (isTower) emissiveMaterials.push(facadeMat);

  // 1. Podium / Base Plinth (bottom-center grounded)
  const plinthH = Math.min(4.2, b.height * 0.22);
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(b.width + 0.8, plinthH, b.depth + 0.8),
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.78,
      metalness: 0.18,
    }),
  );
  plinth.position.y = plinthH * 0.5;
  plinth.receiveShadow = true;
  plinth.castShadow = true;

  // 2. Main Tower / Structure Body
  const mainH = b.height - plinthH;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(b.width, mainH, b.depth),
    facadeMat,
  );
  body.position.y = plinthH + mainH * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;

  // 3. Rooftop Crown / Trim / Helipad / Spire
  const crown = new THREE.Mesh(
    new THREE.BoxGeometry(b.width * 0.86, 1.4, b.depth * 0.86),
    new THREE.MeshStandardMaterial({
      color: b.accentColor,
      emissive: b.accentColor,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.6,
    }),
  );
  crown.position.y = b.height + 0.7;
  emissiveMaterials.push(crown.material);

  group.add(plinth, body, crown);

  if (b.height > 40) {
    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.5, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.2 }),
    );
    spire.position.y = b.height + 6;
    group.add(spire);
  }

  // 4. Neon Signboard on front face (+Z and -Z visibility)
  if (b.neonSign) {
    const signTex = createNeonSignTexture(b.neonSign, b.accentColor);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(b.width * 0.85, 14), 3.2),
      signMat,
    );
    sign.position.set(0, plinthH + 2.2, b.depth * 0.5 + 0.45);
    const signBack = sign.clone();
    signBack.rotation.y = Math.PI;
    signBack.position.z = -b.depth * 0.5 - 0.45;
    group.add(sign, signBack);
  }

  return group;
}

export function createPalmTreeGroup(): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#15803d',
    roughness: 0.62,
    side: THREE.DoubleSide,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 7.5, 7), trunkMat);
  trunk.position.y = 3.75;
  trunk.rotation.z = 0.06;
  trunk.castShadow = true;
  g.add(trunk);

  for (let i = 0; i < 6; i++) {
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 3.2), leafMat);
    const angle = (i / 6) * Math.PI * 2;
    frond.position.set(Math.sin(angle) * 1.4, 7.3, Math.cos(angle) * 1.4);
    frond.rotation.y = angle;
    frond.rotation.x = 0.35;
    frond.castShadow = true;
    g.add(frond);
  }
  return g;
}
