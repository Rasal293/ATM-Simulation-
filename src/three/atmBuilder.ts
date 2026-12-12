import * as THREE from 'three';
import { ATM_COMPONENTS } from '../data/atmComponents';
import { AtmComponentId } from '../types/atm';
import {
  createBanknoteTexture,
  createBrushedMetalTexture,
  createCardTexture,
  createDisplayScreenTexture,
  createKeypadTexture,
  createNfcTexture,
  createPcbTexture,
  createReceiptTexture,
  drawScreenCanvas,
  ScreenVisualState,
} from './atmTextures';

export interface AtmPartHandle {
  id: AtmComponentId;
  group: THREE.Group;
  basePosition: THREE.Vector3;
  explodedOffset: THREE.Vector3;
  outlineMeshes: THREE.LineSegments[];
  highlightMaterials: THREE.MeshStandardMaterial[];
  anchorLocal: THREE.Vector3;
}

export interface AtmRig {
  root: THREE.Group;
  parts: Map<AtmComponentId, AtmPartHandle>;
  raycastTargets: THREE.Object3D[];
  // Dynamic animated props & updaters
  screenCanvas: HTMLCanvasElement;
  screenTexture: THREE.CanvasTexture;
  setScreenState: (state: ScreenVisualState) => void;
  cabinetShellMat: THREE.MeshPhysicalMaterial;
  cabinetFasciaMat: THREE.MeshPhysicalMaterial;
  cabinetXrayLines: THREE.LineSegments[];
  cabinetDoorGroup: THREE.Group;
  // Animated elements
  emvCardMesh: THREE.Mesh;
  dispenserShutter: THREE.Mesh;
  cashStackGroup: THREE.Group;
  depositNoteMesh: THREE.Mesh;
  receiptStripMesh: THREE.Mesh;
  nfcPulseRing: THREE.Mesh;
  speakerWaves: THREE.Mesh[];
  biometricBeam: THREE.Mesh;
  sensorLasers: THREE.Mesh[];
  keypadButtons: THREE.Mesh[];
  emergencyLed: THREE.Mesh;
  cameraRing: THREE.Mesh;
  cassettePickRollers: THREE.Mesh[];
  disposables: Array<{ dispose: () => void }>;
}

function createBeveledPanelGeometry(w: number, h: number, depth: number, radius = 0.03): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(radius, hw * 0.4, hh * 0.4);
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export function buildAtmRig(maxAnisotropy: number, isSoftwareGl: boolean): AtmRig {
  const root = new THREE.Group();
  root.name = 'SmartAtmRoot';

  const parts = new Map<AtmComponentId, AtmPartHandle>();
  const raycastTargets: THREE.Object3D[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Procedural textures
  const brushedMap = track(createBrushedMetalTexture());
  const { canvas: screenCanvas, texture: screenTexture } = createDisplayScreenTexture(maxAnisotropy);
  track(screenTexture);
  const keypadTex = track(createKeypadTexture(maxAnisotropy));
  const nfcTex = track(createNfcTexture(maxAnisotropy));
  const receiptTex = track(createReceiptTexture(maxAnisotropy));
  const noteTex = track(createBanknoteTexture(maxAnisotropy));
  const cardTex = track(createCardTexture(maxAnisotropy));
  const pcbTex = track(createPcbTexture(maxAnisotropy));

  // Shared calibrated PBR materials (distinct roughness/metalness deltas >= 0.25)
  const cabinetShellMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x18253d,
      metalness: 0.65,
      roughness: 0.36,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
      transparent: true,
      opacity: 1,
    })
  );

  const brushedSteelMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xb8c5d6,
      map: brushedMap,
      metalness: 0.88,
      roughness: 0.24,
      anisotropy: isSoftwareGl ? 0 : 0.75,
    })
  );

  const cabinetFasciaMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xb8c5d6,
      map: brushedMap,
      metalness: 0.88,
      roughness: 0.24,
      anisotropy: isSoftwareGl ? 0 : 0.75,
      transparent: true,
      opacity: 1,
    })
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b1322,
      metalness: 0.25,
      roughness: 0.65,
    })
  );

  const cyanGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.2,
    })
  );

  const registerPart = (
    id: AtmComponentId,
    group: THREE.Group,
    basePos: [number, number, number],
    anchorLocal: [number, number, number] = [0, 0, 0]
  ) => {
    const spec = ATM_COMPONENTS.find((c) => c.id === id)!;
    group.name = id;
    group.position.set(basePos[0], basePos[1], basePos[2]);

    const outlineMeshes: THREE.LineSegments[] = [];
    const highlightMaterials: THREE.MeshStandardMaterial[] = [];

    group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.userData.componentId = id;
        mesh.castShadow = !isSoftwareGl;
        mesh.receiveShadow = !isSoftwareGl;
        raycastTargets.push(mesh);

        // Clone material per component mesh if standard so selection glow never bleeds to unrelated parts
        if (mesh.material instanceof THREE.MeshStandardMaterial) {
          const cloned = track(mesh.material.clone());
          cloned.userData.baseColor = cloned.color.getHex();
          cloned.userData.baseEmissive = cloned.emissive.getHex();
          cloned.userData.baseEmissiveIntensity = cloned.emissiveIntensity;
          mesh.material = cloned;
          highlightMaterials.push(cloned);
        }

        // Subtle selection wireframe edge for crisp glowing outline when selected
        if (!mesh.userData.skipOutline) {
          const edges = track(new THREE.EdgesGeometry(mesh.geometry, 28));
          const lineMat = track(
            new THREE.LineBasicMaterial({
              color: 0x38bdf8,
              transparent: true,
              opacity: 0,
              depthTest: true,
            })
          );
          const line = new THREE.LineSegments(edges, lineMat);
          line.visible = false;
          line.raycast = () => {};
          mesh.add(line);
          outlineMeshes.push(line);
        }
      }
    });

    root.add(group);
    parts.set(id, {
      id,
      group,
      basePosition: new THREE.Vector3(...basePos),
      explodedOffset: new THREE.Vector3(...spec.explodedOffset),
      outlineMeshes,
      highlightMaterials,
      anchorLocal: new THREE.Vector3(...anchorLocal),
    });
  };

  // ==========================================================
  // 12. ATM CABINET (Primary armored chassis + lower vault + service hood)
  // ==========================================================
  const cabinetGroup = new THREE.Group();

  // Lower Vault Safe Body (0.04 to 0.92 height, base plinth at y=0)
  const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(0.96, 0.06, 0.86)), darkTrimMat);
  plinth.position.set(0, 0.03, 0);
  cabinetGroup.add(plinth);

  // Back + Side + Top/Bottom vault walls so internal components are visible when cutaway/exploded
  const vaultBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.86, 0.06)), cabinetShellMat);
  vaultBack.position.set(0, 0.49, -0.37);
  cabinetGroup.add(vaultBack);

  const vaultLeft = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.86, 0.74)), cabinetShellMat);
  vaultLeft.position.set(-0.43, 0.49, -0.02);
  cabinetGroup.add(vaultLeft);

  const vaultRight = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.86, 0.74)), cabinetShellMat);
  vaultRight.position.set(0.43, 0.49, -0.02);
  cabinetGroup.add(vaultRight);

  const midShelf = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.06, 0.82)), darkTrimMat);
  midShelf.position.set(0, 0.92, 0);
  cabinetGroup.add(midShelf);

  // Vault front hinged steel door (opens smoothly in Internal / Exploded views!)
  const cabinetDoorGroup = new THREE.Group();
  cabinetDoorGroup.position.set(-0.43, 0.49, 0.36);
  const vaultDoorPanel = new THREE.Mesh(track(createBeveledPanelGeometry(0.84, 0.8, 0.045, 0.025)), cabinetShellMat);
  vaultDoorPanel.position.set(0.43, 0, 0);
  cabinetDoorGroup.add(vaultDoorPanel);
  // Vault handle & keypad lock cylinder
  const vaultHandle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 16)), brushedSteelMat);
  vaultHandle.position.set(0.76, 0.04, 0.04);
  cabinetDoorGroup.add(vaultHandle);
  cabinetGroup.add(cabinetDoorGroup);

  // Upper Service Head Enclosure (y = 0.95 to 2.02)
  const upperBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 1.06, 0.06)), cabinetShellMat);
  upperBack.position.set(0, 1.48, -0.37);
  cabinetGroup.add(upperBack);

  const upperLeft = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 1.06, 0.74)), cabinetShellMat);
  upperLeft.position.set(-0.43, 1.48, -0.02);
  cabinetGroup.add(upperLeft);

  const upperRight = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 1.06, 0.74)), cabinetShellMat);
  upperRight.position.set(0.43, 1.48, -0.02);
  cabinetGroup.add(upperRight);

  const topperCanopy = new THREE.Mesh(track(createBeveledPanelGeometry(0.96, 0.16, 0.84, 0.03)), cabinetShellMat);
  topperCanopy.position.set(0, 2.05, 0.02);
  cabinetGroup.add(topperCanopy);

  // Top glowing Meridian illuminated sign strip
  const headerBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.78, 0.055, 0.03)), cyanGlowMat);
  headerBar.position.set(0, 2.05, 0.43);
  cabinetGroup.add(headerBar);

  // Side accent vertical trim strips
  const leftLedStrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.016, 0.95, 0.02)), cyanGlowMat);
  leftLedStrip.position.set(-0.44, 1.48, 0.36);
  cabinetGroup.add(leftLedStrip);

  const rightLedStrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.016, 0.95, 0.02)), cyanGlowMat);
  rightLedStrip.position.set(0.44, 1.48, 0.36);
  cabinetGroup.add(rightLedStrip);

  // Front fascia surround backing (uses cabinetFasciaMat so X-Ray Mode cleanly reveals internal controller & cassettes)
  const fasciaPlate = new THREE.Mesh(track(createBeveledPanelGeometry(0.84, 0.98, 0.04, 0.03)), cabinetFasciaMat);
  fasciaPlate.position.set(0, 1.45, 0.34);
  cabinetGroup.add(fasciaPlate);

  // Slanted desk shelf housing keypad
  const deskShelf = new THREE.Mesh(track(createBeveledPanelGeometry(0.86, 0.08, 0.32, 0.02)), darkTrimMat);
  deskShelf.position.set(0, 0.96, 0.44);
  deskShelf.rotation.x = 0.16;
  cabinetGroup.add(deskShelf);

  // X-Ray architectural wireframe lines on outer cabinet panels
  const cabinetXrayLines: THREE.LineSegments[] = [];
  for (const shellMesh of [vaultBack, vaultLeft, vaultRight, vaultDoorPanel, upperBack, upperLeft, upperRight, topperCanopy, fasciaPlate]) {
    const xrayGeo = track(new THREE.EdgesGeometry(shellMesh.geometry, 25));
    const xrayMat = track(
      new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
      })
    );
    const xrayLine = new THREE.LineSegments(xrayGeo, xrayMat);
    xrayLine.visible = false;
    xrayLine.raycast = () => {};
    shellMesh.add(xrayLine);
    cabinetXrayLines.push(xrayLine);
  }

  registerPart('atm_cabinet', cabinetGroup, [0, 0, 0], [0, 1.1, 0]);

  // ==========================================================
  // 1. DISPLAY SCREEN
  // ==========================================================
  const screenGroup = new THREE.Group();
  const bezel = new THREE.Mesh(track(createBeveledPanelGeometry(0.54, 0.36, 0.04, 0.02)), darkTrimMat);
  screenGroup.add(bezel);

  const screenGlassMat = track(
    new THREE.MeshStandardMaterial({
      map: screenTexture,
      emissiveMap: screenTexture,
      emissive: 0xffffff,
      emissiveIntensity: 0.72,
      roughness: 0.12,
      metalness: 0.05,
    })
  );
  const screenPane = new THREE.Mesh(track(new THREE.PlaneGeometry(0.48, 0.295)), screenGlassMat);
  screenPane.position.set(0, 0, 0.023);
  screenGroup.add(screenPane);

  // Softkey side buttons (4 left, 4 right tactile bezels)
  for (let i = 0; i < 4; i++) {
    const y = 0.095 - i * 0.064;
    const lk = new THREE.Mesh(track(new THREE.BoxGeometry(0.024, 0.02, 0.015)), brushedSteelMat);
    lk.position.set(-0.295, y, 0.015);
    screenGroup.add(lk);
    const rk = new THREE.Mesh(track(new THREE.BoxGeometry(0.024, 0.02, 0.015)), brushedSteelMat);
    rk.position.set(0.295, y, 0.015);
    screenGroup.add(rk);
  }
  registerPart('display_screen', screenGroup, [0, 1.5, 0.37], [0, 0, 0.04]);

  // ==========================================================
  // 2. CARD READER (+ animated EMV card)
  // ==========================================================
  const cardReaderGroup = new THREE.Group();
  const crHousing = new THREE.Mesh(track(createBeveledPanelGeometry(0.14, 0.09, 0.14, 0.015)), darkTrimMat);
  cardReaderGroup.add(crHousing);

  const crThroat = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.098, 0.016, 0.04)),
    track(new THREE.MeshStandardMaterial({ color: 0x050811, roughness: 0.8 }))
  );
  crThroat.position.set(0, 0, 0.068);
  cardReaderGroup.add(crThroat);

  const crLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  const crLedBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.106, 0.01, 0.015)), crLedMat);
  crLedBar.position.set(0, 0.024, 0.075);
  cardReaderGroup.add(crLedBar);

  // Animated EMV Card (slides into throat during CARD_AUTH)
  const emvCardMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.086, 0.004, 0.056)),
    track(new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.25, metalness: 0.35 }))
  );
  emvCardMesh.position.set(0, 0, 0.15);
  emvCardMesh.visible = false;
  emvCardMesh.userData.skipOutline = true;
  cardReaderGroup.add(emvCardMesh);

  registerPart('card_reader', cardReaderGroup, [0.33, 1.18, 0.36], [0, 0, 0.08]);

  // ==========================================================
  // 3. NUMERIC KEYPAD (EPP + animated keys)
  // ==========================================================
  const keypadGroup = new THREE.Group();
  const eppTray = new THREE.Mesh(track(createBeveledPanelGeometry(0.28, 0.035, 0.24, 0.015)), brushedSteelMat);
  keypadGroup.add(eppTray);

  // Privacy hood sides
  const hoodL = new THREE.Mesh(track(new THREE.BoxGeometry(0.015, 0.065, 0.22)), darkTrimMat);
  hoodL.position.set(-0.145, 0.03, 0);
  keypadGroup.add(hoodL);
  const hoodR = new THREE.Mesh(track(new THREE.BoxGeometry(0.015, 0.065, 0.22)), darkTrimMat);
  hoodR.position.set(0.145, 0.03, 0);
  keypadGroup.add(hoodR);

  const keypadFace = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.24, 0.2)),
    track(new THREE.MeshStandardMaterial({ map: keypadTex, roughness: 0.35, metalness: 0.45 }))
  );
  keypadFace.rotation.x = -Math.PI / 2;
  keypadFace.position.set(0, 0.022, 0);
  keypadGroup.add(keypadFace);

  // Tactile raised 3D keycaps for animated pressing
  const keypadButtons: THREE.Mesh[] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const btn = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.044, 0.008, 0.036)),
        track(
          new THREE.MeshStandardMaterial({
            color: c === 3 ? (r === 0 ? 0xdc2626 : r === 1 ? 0xeab308 : r === 3 ? 0x16a34a : 0x475569) : 0xe2e8f0,
            metalness: 0.4,
            roughness: 0.3,
          })
        )
      );
      btn.position.set(-0.082 + c * 0.055, 0.025, -0.066 + r * 0.044);
      btn.userData.baseY = 0.025;
      btn.userData.skipOutline = true;
      keypadGroup.add(btn);
      keypadButtons.push(btn);
    }
  }
  keypadGroup.rotation.x = 0.2;
  registerPart('numeric_keypad', keypadGroup, [-0.04, 0.99, 0.47], [0, 0.05, 0]);

  // ==========================================================
  // 4. CASH DISPENSER (+ opening shutter & emerging bills)
  // ==========================================================
  const dispenserGroup = new THREE.Group();
  const dispFrame = new THREE.Mesh(track(createBeveledPanelGeometry(0.32, 0.11, 0.14, 0.015)), darkTrimMat);
  dispenserGroup.add(dispFrame);

  const dispCavity = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.25, 0.042, 0.05)),
    track(new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.9 }))
  );
  dispCavity.position.set(0, -0.008, 0.058);
  dispenserGroup.add(dispCavity);

  const dispenserShutter = new THREE.Mesh(track(new THREE.BoxGeometry(0.25, 0.038, 0.012)), brushedSteelMat);
  dispenserShutter.position.set(0, -0.008, 0.078);
  dispenserGroup.add(dispenserShutter);

  const dispLed = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.008, 0.01)), cyanGlowMat);
  dispLed.position.set(0, 0.028, 0.075);
  dispenserGroup.add(dispLed);

  // Stack of emerging bills
  const cashStackGroup = new THREE.Group();
  const noteMat = track(new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.65, metalness: 0.05 }));
  for (let i = 0; i < 4; i++) {
    const bill = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.003, 0.08)), noteMat);
    bill.position.set(0, -0.01 + i * 0.004, 0);
    bill.userData.skipOutline = true;
    cashStackGroup.add(bill);
  }
  cashStackGroup.position.set(0, -0.01, 0.04);
  cashStackGroup.visible = false;
  dispenserGroup.add(cashStackGroup);

  registerPart('cash_dispenser', dispenserGroup, [-0.14, 0.72, 0.36], [0, 0, 0.08]);

  // ==========================================================
  // 5. CASH DEPOSIT SLOT (+ animated bill feed)
  // ==========================================================
  const depositGroup = new THREE.Group();
  const depFrame = new THREE.Mesh(track(createBeveledPanelGeometry(0.24, 0.11, 0.14, 0.015)), darkTrimMat);
  depositGroup.add(depFrame);

  const depTray = new THREE.Mesh(track(new THREE.BoxGeometry(0.19, 0.018, 0.09)), brushedSteelMat);
  depTray.position.set(0, -0.016, 0.065);
  depositGroup.add(depTray);

  const depLedBar = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.18, 0.008, 0.01)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 1.2,
        roughness: 0.2,
      })
    )
  );
  depLedBar.position.set(0, 0.025, 0.074);
  depositGroup.add(depLedBar);

  const depositNoteMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.15, 0.004, 0.075)), noteMat);
  depositNoteMesh.position.set(0, -0.004, 0.13);
  depositNoteMesh.visible = false;
  depositNoteMesh.userData.skipOutline = true;
  depositGroup.add(depositNoteMesh);

  registerPart('cash_deposit_slot', depositGroup, [0.22, 0.72, 0.36], [0, 0, 0.08]);

  // ==========================================================
  // 6. RECEIPT PRINTER (+ internal roll & animated receipt strip)
  // ==========================================================
  const printerGroup = new THREE.Group();
  const prHousing = new THREE.Mesh(track(createBeveledPanelGeometry(0.13, 0.095, 0.18, 0.015)), darkTrimMat);
  printerGroup.add(prHousing);

  const prSlot = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.085, 0.012, 0.02)),
    track(new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.9 }))
  );
  prSlot.position.set(0, 0.004, 0.088);
  printerGroup.add(prSlot);

  // Internal paper roll (visible in exploded view)
  const paperRoll = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.032, 0.032, 0.076, 20)),
    track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }))
  );
  paperRoll.rotation.z = Math.PI / 2;
  paperRoll.position.set(0, 0, -0.04);
  printerGroup.add(paperRoll);

  // Animated emerging receipt
  const receiptStripMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.072, 0.14)),
    track(
      new THREE.MeshStandardMaterial({
        map: receiptTex,
        side: THREE.DoubleSide,
        roughness: 0.75,
      })
    )
  );
  receiptStripMesh.rotation.x = -Math.PI / 2.6;
  receiptStripMesh.position.set(0, -0.012, 0.12);
  receiptStripMesh.visible = false;
  receiptStripMesh.userData.skipOutline = true;
  printerGroup.add(receiptStripMesh);

  registerPart('receipt_printer', printerGroup, [-0.33, 1.18, 0.33], [0, 0, 0.09]);

  // ==========================================================
  // 7. SPEAKER (+ acoustic wave ring animation)
  // ==========================================================
  const speakerGroup = new THREE.Group();
  const spkFrame = new THREE.Mesh(track(new THREE.CylinderGeometry(0.048, 0.048, 0.024, 24)), brushedSteelMat);
  spkFrame.rotation.x = Math.PI / 2;
  speakerGroup.add(spkFrame);

  const spkMesh = new THREE.Mesh(track(new THREE.CircleGeometry(0.038, 24)), darkTrimMat);
  spkMesh.position.set(0, 0, 0.014);
  speakerGroup.add(spkMesh);

  const speakerWaves: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const wave = new THREE.Mesh(
      track(new THREE.RingGeometry(0.048 + i * 0.022, 0.054 + i * 0.022, 32)),
      track(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
        })
      )
    );
    wave.position.set(0, 0, 0.025 + i * 0.01);
    wave.userData.skipOutline = true;
    speakerGroup.add(wave);
    speakerWaves.push(wave);
  }
  registerPart('speaker', speakerGroup, [-0.34, 1.76, 0.365], [0, 0, 0.03]);

  // ==========================================================
  // 8. CONTACTLESS NFC READER (+ glowing wave ring)
  // ==========================================================
  const nfcGroup = new THREE.Group();
  const nfcPad = new THREE.Mesh(track(createBeveledPanelGeometry(0.11, 0.11, 0.03, 0.015)), darkTrimMat);
  nfcGroup.add(nfcPad);

  const nfcFace = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.088, 0.088)),
    track(new THREE.MeshStandardMaterial({ map: nfcTex, roughness: 0.25, metalness: 0.1, emissive: 0x0284c7, emissiveIntensity: 0.35 }))
  );
  nfcFace.position.set(0, 0, 0.018);
  nfcGroup.add(nfcFace);

  const nfcPulseRing = new THREE.Mesh(
    track(new THREE.RingGeometry(0.045, 0.058, 32)),
    track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, side: THREE.DoubleSide }))
  );
  nfcPulseRing.position.set(0, 0, 0.028);
  nfcPulseRing.userData.skipOutline = true;
  nfcGroup.add(nfcPulseRing);

  registerPart('nfc_reader', nfcGroup, [0.33, 1.38, 0.368], [0, 0, 0.03]);

  // ==========================================================
  // 9. SECURITY CAMERA
  // ==========================================================
  const camGroup = new THREE.Group();
  const camHousing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.048, 0.045, 24)), darkTrimMat);
  camHousing.rotation.x = Math.PI / 2;
  camGroup.add(camHousing);

  const camLens = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.024, 20, 20)),
    track(new THREE.MeshPhysicalMaterial({ color: 0x020617, metalness: 0.2, roughness: 0.05, clearcoat: 1 }))
  );
  camLens.position.set(0, 0, 0.018);
  camGroup.add(camLens);

  const cameraRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.036, 0.004, 12, 28)),
    track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9 }))
  );
  cameraRing.position.set(0, 0, 0.022);
  camGroup.add(cameraRing);

  registerPart('security_camera', camGroup, [0, 1.88, 0.37], [0, 0, 0.04]);

  // ==========================================================
  // 10. FINGERPRINT SCANNER (+ animated laser scan bar)
  // ==========================================================
  const fpGroup = new THREE.Group();
  const fpBase = new THREE.Mesh(track(createBeveledPanelGeometry(0.095, 0.032, 0.095, 0.015)), darkTrimMat);
  fpGroup.add(fpBase);

  const fpPrism = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.055, 0.012, 0.068)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.85,
        roughness: 0.1,
      })
    )
  );
  fpPrism.position.set(0, 0.018, 0);
  fpGroup.add(fpPrism);

  const biometricBeam = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.052, 0.005, 0.008)),
    track(new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0 }))
  );
  biometricBeam.position.set(0, 0.027, 0);
  biometricBeam.userData.skipOutline = true;
  fpGroup.add(biometricBeam);

  fpGroup.rotation.x = 0.2;
  registerPart('fingerprint_scanner', fpGroup, [-0.31, 0.99, 0.48], [0, 0.04, 0]);

  // ==========================================================
  // 11. EMERGENCY BUTTON
  // ==========================================================
  const sosGroup = new THREE.Group();
  const sosGuard = new THREE.Mesh(track(createBeveledPanelGeometry(0.085, 0.03, 0.085, 0.012)), brushedSteelMat);
  sosGroup.add(sosGuard);

  const emergencyLed = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.024, 0.026, 0.018, 24)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0xef4444,
        emissiveIntensity: 0.8,
        roughness: 0.25,
      })
    )
  );
  emergencyLed.position.set(0, 0.018, 0);
  sosGroup.add(emergencyLed);
  sosGroup.rotation.x = 0.2;
  registerPart('emergency_button', sosGroup, [0.31, 0.99, 0.48], [0, 0.04, 0]);

  // ==========================================================
  // 13. POWER SUPPLY UNIT (Internal Upper Left)
  // ==========================================================
  const psuGroup = new THREE.Group();
  const psuChassis = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.24, 0.22, 0.34)),
    track(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.35 }))
  );
  psuGroup.add(psuChassis);

  const psuFan = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 24)),
    darkTrimMat
  );
  psuFan.rotation.z = Math.PI / 2;
  psuFan.position.set(-0.125, 0, 0);
  psuGroup.add(psuFan);

  const psuBattery = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.22, 0.1, 0.32)),
    track(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.3, roughness: 0.5 }))
  );
  psuBattery.position.set(0, -0.17, 0);
  psuGroup.add(psuBattery);

  registerPart('power_supply', psuGroup, [-0.25, 1.32, -0.05], [0, 0, 0]);

  // ==========================================================
  // 14. INTERNAL COMPUTER / CONTROLLER (Internal Upper Center)
  // ==========================================================
  const ctrlGroup = new THREE.Group();
  const pcbBoard = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.34, 0.32, 0.025)),
    track(new THREE.MeshStandardMaterial({ map: pcbTex, roughness: 0.35, metalness: 0.35 }))
  );
  ctrlGroup.add(pcbBoard);

  const heatsink = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.11, 0.11, 0.05)),
    brushedSteelMat
  );
  heatsink.position.set(-0.04, 0.03, 0.035);
  ctrlGroup.add(heatsink);

  const hsmShield = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.12, 0.08, 0.035)),
    track(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.6, roughness: 0.25 }))
  );
  hsmShield.position.set(0.09, -0.07, 0.028);
  ctrlGroup.add(hsmShield);

  registerPart('internal_controller', ctrlGroup, [0.02, 1.48, -0.08], [0, 0, 0.05]);

  // ==========================================================
  // 15. NETWORK COMMUNICATION MODULE (Internal Upper Right)
  // ==========================================================
  const netGroup = new THREE.Group();
  const netBox = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.16, 0.2, 0.24)),
    track(new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.65, roughness: 0.3 }))
  );
  netGroup.add(netBox);

  const ant1 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.01, 0.18, 12)), darkTrimMat);
  ant1.position.set(-0.04, 0.18, -0.06);
  netGroup.add(ant1);

  const ant2 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.01, 0.18, 12)), darkTrimMat);
  ant2.position.set(0.04, 0.18, -0.06);
  netGroup.add(ant2);

  const netStatusLed = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.014, 0.01)), cyanGlowMat);
  netStatusLed.position.set(0, 0.06, 0.122);
  netGroup.add(netStatusLed);

  registerPart('network_module', netGroup, [0.28, 1.44, -0.06], [0, 0.06, 0.05]);

  // ==========================================================
  // 16. CASH STORAGE CASSETTES (4 color-coded locked cassettes in lower vault)
  // ==========================================================
  const cassettesGroup = new THREE.Group();
  const cassetteColors = [0x1e3a8a, 0x0f766e, 0x334155, 0x475569];
  const cassettePickRollers: THREE.Mesh[] = [];

  for (let i = 0; i < 4; i++) {
    const y = -0.22 + i * 0.15;
    const cass = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.56, 0.12, 0.52)),
      track(
        new THREE.MeshStandardMaterial({
          color: cassetteColors[i],
          metalness: 0.45,
          roughness: 0.45,
        })
      )
    );
    cass.position.set(0, y, 0);
    cassettesGroup.add(cass);

    const handle = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.025, 0.03)), brushedSteelMat);
    handle.position.set(0, y, 0.27);
    cassettesGroup.add(handle);

    const roller = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 16)), darkTrimMat);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(0, y + 0.04, 0.22);
    cassettesGroup.add(roller);
    cassettePickRollers.push(roller);
  }

  registerPart('cash_cassettes', cassettesGroup, [0, 0.46, -0.02], [0, 0, 0.2]);

  // ==========================================================
  // 17. SENSORS (Optical bill sensors + vault tamper rail)
  // ==========================================================
  const sensorsGroup = new THREE.Group();
  const sensorRail = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.62, 0.045, 0.12)),
    track(new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.7, roughness: 0.28 }))
  );
  sensorsGroup.add(sensorRail);

  const sensorLasers: THREE.Mesh[] = [];
  for (let i = -1; i <= 1; i++) {
    const emitter = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.015, 0.03, 12)), darkTrimMat);
    emitter.position.set(i * 0.18, 0.03, 0.02);
    sensorsGroup.add(emitter);

    const beam = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 8)),
      track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 }))
    );
    beam.position.set(i * 0.18, -0.09, 0.02);
    beam.userData.skipOutline = true;
    sensorsGroup.add(beam);
    sensorLasers.push(beam);
  }

  registerPart('sensors', sensorsGroup, [0, 0.8, 0.18], [0, 0, 0.06]);

  const setScreenState = (state: ScreenVisualState) => {
    drawScreenCanvas(screenCanvas, state);
    screenTexture.needsUpdate = true;
  };

  return {
    root,
    parts,
    raycastTargets,
    screenCanvas,
    screenTexture,
    setScreenState,
    cabinetShellMat,
    cabinetFasciaMat,
    cabinetXrayLines,
    cabinetDoorGroup,
    emvCardMesh,
    dispenserShutter,
    cashStackGroup,
    depositNoteMesh,
    receiptStripMesh,
    nfcPulseRing,
    speakerWaves,
    biometricBeam,
    sensorLasers,
    keypadButtons,
    emergencyLed,
    cameraRing,
    cassettePickRollers,
    disposables,
  };
}
