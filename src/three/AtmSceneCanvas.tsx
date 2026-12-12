import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ATM_COMPONENT_MAP } from '../data/atmComponents';
import { AtmAnimationMode, AtmComponentHealthStatus, AtmComponentId, CameraPreset } from '../types/atm';
import { buildAtmRig, AtmRig } from './atmBuilder';
import { ScreenVisualState } from './atmTextures';

interface AtmSceneCanvasProps {
  selectedId: AtmComponentId | null;
  highlightedIds?: AtmComponentId[];
  animationMode: AtmAnimationMode;
  explodedAmount: number; // 0..1
  xrayMode?: boolean;
  componentHealthMap?: Partial<Record<AtmComponentId, AtmComponentHealthStatus>>;
  cameraPreset: CameraPreset;
  cameraRequestNonce: number;
  showLabels: boolean;
  compact?: boolean;
  onSelectComponent?: (id: AtmComponentId) => void;
}

interface ProjectedLabel {
  id: AtmComponentId;
  name: string;
  x: number;
  y: number;
  originX: number;
  originY: number;
  visible: boolean;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  ANGLE: { pos: [1.95, 1.55, 2.55], target: [0, 1.08, 0.05] },
  FRONT: { pos: [0, 1.25, 2.85], target: [0, 1.12, 0.15] },
  BACK: { pos: [0, 1.35, -2.75], target: [0, 1.12, -0.05] },
  INTERNAL: { pos: [1.75, 1.45, 2.05], target: [0, 1.05, 0] },
  EXPLODED: { pos: [2.45, 1.75, 3.15], target: [0, 1.05, 0.12] },
};

// Reusable math objects outside render loop (zero GC)
const _v3 = new THREE.Vector3();
const _originV3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _colorTarget = new THREE.Color();

export const AtmSceneCanvas: React.FC<AtmSceneCanvasProps> = ({
  selectedId,
  highlightedIds = [],
  animationMode,
  explodedAmount,
  xrayMode = false,
  componentHealthMap,
  cameraPreset,
  cameraRequestNonce,
  showLabels,
  compact = false,
  onSelectComponent,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hoveredName, setHoveredName] = useState<{ name: string; x: number; y: number } | null>(null);
  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);

  // Mutable state refs so WebGL lifecycle never re-mounts on React state changes
  const stateRef = useRef({
    selectedId,
    highlightedIds,
    animationMode,
    explodedAmount,
    xrayMode,
    componentHealthMap,
    showLabels,
    onSelectComponent,
  });
  stateRef.current = {
    selectedId,
    highlightedIds,
    animationMode,
    explodedAmount,
    xrayMode,
    componentHealthMap,
    showLabels,
    onSelectComponent,
  };

  const cameraFlightRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS.ANGLE.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.ANGLE.target),
  });

  const rigRef = useRef<AtmRig | null>(null);

  // Trigger smooth camera flight on preset change or specific component click
  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraPreset] || CAMERA_PRESETS.ANGLE;
    cameraFlightRef.current = {
      active: true,
      pos: new THREE.Vector3(...preset.pos),
      target: new THREE.Vector3(...preset.target),
    };
  }, [cameraPreset, cameraRequestNonce]);

  // Update 3D ATM screen display state based on current animation mode
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    const screenMap: Record<AtmAnimationMode, ScreenVisualState> = {
      IDLE: 'WELCOME',
      CARD_AUTH: 'AUTH',
      NFC_TAP: 'AUTH',
      KEYPAD_INPUT: 'AUTH',
      BALANCE_ENQUIRY: 'BALANCE',
      CASH_WITHDRAW: 'WITHDRAW',
      CASH_DEPOSIT: 'DEPOSIT',
      RECEIPT_PRINT: 'RECEIPT',
      SPEAKER_AUDIO: 'MENU',
      BIOMETRIC_SCAN: 'AUTH',
      EMERGENCY_ALERT: 'ALERT',
    };
    rig.setScreenState(screenMap[animationMode] || 'WELCOME');
  }, [animationMode]);

  useEffect(() => {
    const host = canvasHostRef.current;
    const container = containerRef.current;
    if (!host || !container) return;

    // Detect software WebGL cleanly without touching layout/content
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL rendering is unavailable in this browser context.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    host.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D graphics context paused. Restoring...');
    };
    const handleContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b18);
    scene.fog = new THREE.FogExp2(0x060b18, 0.085);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(compact ? 42 : 40, width / height, 0.1, 40);
    camera.position.set(...CAMERA_PRESETS.ANGLE.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.target.set(...CAMERA_PRESETS.ANGLE.target);
    controls.minDistance = 1.15;
    controls.maxDistance = 5.5;
    controls.maxPolarAngle = Math.PI * 0.54;
    controls.enablePan = !compact;

    const cancelFlight = () => {
      cameraFlightRef.current.active = false;
    };
    controls.addEventListener('start', cancelFlight);

    // Three-point studio lighting + cybernetic banking accents
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.9);
    keyLight.position.set(3.2, 4.5, 3.6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 12;
      keyLight.shadow.camera.left = -2;
      keyLight.shadow.camera.right = 2;
      keyLight.shadow.camera.top = 2.6;
      keyLight.shadow.camera.bottom = -0.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rimLight.position.set(-2.6, 2.8, -2.8);
    scene.add(rimLight);

    const frontFill = new THREE.PointLight(0x60a5fa, 1.1, 8, 1.5);
    frontFill.position.set(0, 1.4, 2.2);
    scene.add(frontFill);

    // Grounded architectural stage floor + subtle grid ring
    const floorGeo = new THREE.CircleGeometry(4.5, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x091224,
      metalness: 0.35,
      roughness: 0.65,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.002;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const grid = new THREE.GridHelper(6, 24, 0x1e3a8a, 0x0f2144);
    grid.position.y = 0.001;
    scene.add(grid);

    // Build 17-part ATM Rig
    const maxAnisotropy = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const rig = buildAtmRig(maxAnisotropy, isSoftwareGl);
    rigRef.current = rig;
    scene.add(rig.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for Click & Hover inspection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastHoverCheck = 0;
    let currentHoveredId: AtmComponentId | null = null;

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return rect;
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return; // Dragging orbit, not a click
      updatePointer(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(rig.raycastTargets, false);
      if (hits.length > 0) {
        const compId = hits[0].object.userData.componentId as AtmComponentId | undefined;
        if (compId && stateRef.current.onSelectComponent) {
          stateRef.current.onSelectComponent(compId);
          const spec = ATM_COMPONENT_MAP[compId];
          if (spec && !compact) {
            cameraFlightRef.current = {
              active: true,
              pos: new THREE.Vector3(...spec.cameraFocus.position),
              target: new THREE.Vector3(...spec.cameraFocus.target),
            };
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;
      const rect = updatePointer(e.clientX, e.clientY);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(rig.raycastTargets, false);
      if (hits.length > 0) {
        const compId = hits[0].object.userData.componentId as AtmComponentId | undefined;
        if (compId) {
          currentHoveredId = compId;
          renderer.domElement.style.cursor = 'pointer';
          setHoveredName({
            name: ATM_COMPONENT_MAP[compId].name,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          });
          return;
        }
      }
      if (currentHoveredId !== null) {
        currentHoveredId = null;
        renderer.domElement.style.cursor = 'grab';
        setHoveredName(null);
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 260);
      const h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop (paced properly on Software WebGL)
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let labelTimer = 0;
    let currentExplode = 0;
    let currentOpacity = 1;
    let doorAngle = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = now * 0.001;

      const {
        selectedId: curSel,
        highlightedIds: curHighlights,
        animationMode: curAnim,
        explodedAmount: targetExplode,
        xrayMode: curXray,
        componentHealthMap: curHealthMap,
        showLabels: curLabels,
      } = stateRef.current;

      // Smooth damped exploded view
      currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 6, dt);
      const isInternalOpen =
        curXray ||
        targetExplode > 0.15 ||
        curHighlights.some((id) =>
          ['power_supply', 'internal_controller', 'network_module', 'cash_cassettes', 'sensors'].includes(id)
        );

      // Smooth cutaway / X-Ray opacity & vault door swing for internal visibility
      const targetOpacity = curXray ? 0.14 : targetExplode > 0.25 ? 0.34 : isInternalOpen ? 0.42 : 1;
      currentOpacity = THREE.MathUtils.damp(currentOpacity, targetOpacity, 5, dt);
      rig.cabinetShellMat.opacity = currentOpacity;
      rig.cabinetShellMat.depthWrite = currentOpacity > 0.92;
      rig.cabinetFasciaMat.opacity = curXray ? Math.max(0.12, currentOpacity) : 1;
      rig.cabinetFasciaMat.depthWrite = !curXray;

      rig.cabinetXrayLines.forEach((line) => {
        const showXrayEdges = curXray || currentOpacity < 0.5;
        line.visible = showXrayEdges;
        (line.material as THREE.LineBasicMaterial).opacity = curXray ? 0.38 : showXrayEdges ? 0.18 : 0;
      });

      const targetDoorAngle = isInternalOpen && !curXray ? -Math.PI * 0.55 : 0;
      doorAngle = THREE.MathUtils.damp(doorAngle, targetDoorAngle, 5, dt);
      rig.cabinetDoorGroup.rotation.y = doorAngle;

      // Update each component position, health state & selection/pipeline highlight
      rig.parts.forEach((part, id) => {
        // Position interpolation
        _v3.copy(part.basePosition).addScaledVector(part.explodedOffset, currentExplode);
        part.group.position.copy(_v3);

        const isSelected = curSel === id;
        const isPipelineActive = curHighlights.includes(id);
        const isHovered = currentHoveredId === id;
        const healthStatus = curHealthMap?.[id] ?? 'Operational';
        const isOffline = healthStatus === 'Offline';
        const isWarning = healthStatus === 'Warning';

        // Glowing outline visibility (health faults remain visible even when unselected)
        const outlineOpacity = isSelected
          ? 0.95
          : isOffline
            ? 0.85
            : isWarning
              ? 0.72
              : isPipelineActive
                ? 0.72
                : isHovered
                  ? 0.45
                  : 0;
        const outlineHex = isOffline
          ? 0xef4444
          : isWarning
            ? 0xf59e0b
            : isSelected
              ? 0x38bdf8
              : isPipelineActive
                ? 0x22d3ee
                : 0x7dd3fc;

        part.outlineMeshes.forEach((line) => {
          line.visible = outlineOpacity > 0.02;
          const mat = line.material as THREE.LineBasicMaterial;
          mat.opacity = outlineOpacity;
          mat.color.setHex(outlineHex);
        });

        // Subtle emissive highlight tint on selected/active/faulted part
        part.highlightMaterials.forEach((mat) => {
          const baseEmissive = mat.userData.baseEmissive as number;
          const baseIntensity = mat.userData.baseEmissiveIntensity as number;
          if (isOffline) {
            _colorTarget.setHex(0xdc2626);
            mat.emissive.lerp(_colorTarget, 0.35);
            mat.emissiveIntensity = Math.max(baseIntensity, 0.55 + Math.sin(elapsed * 6) * 0.18);
          } else if (isWarning) {
            _colorTarget.setHex(0xd97706);
            mat.emissive.lerp(_colorTarget, 0.28);
            mat.emissiveIntensity = Math.max(baseIntensity, 0.45);
          } else if (isSelected) {
            _colorTarget.setHex(0x0284c7);
            mat.emissive.lerp(_colorTarget, 0.35);
            mat.emissiveIntensity = Math.max(baseIntensity, 0.55 + Math.sin(elapsed * 4) * 0.12);
          } else if (isPipelineActive) {
            _colorTarget.setHex(0x06b6d4);
            mat.emissive.lerp(_colorTarget, 0.25);
            mat.emissiveIntensity = Math.max(baseIntensity, 0.42 + Math.sin(elapsed * 5) * 0.1);
          } else if (isHovered) {
            _colorTarget.setHex(0x38bdf8);
            mat.emissive.lerp(_colorTarget, 0.15);
            mat.emissiveIntensity = Math.max(baseIntensity, 0.25);
          } else {
            _colorTarget.setHex(baseEmissive);
            mat.emissive.lerp(_colorTarget, 0.2);
            mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, baseIntensity, 8, dt);
          }
        });
      });

      // Component Functional Animations (Educational Demonstrations)
      // 1) Card insertion
      if (curAnim === 'CARD_AUTH') {
        rig.emvCardMesh.visible = true;
        const cycle = (elapsed * 0.75) % 1;
        rig.emvCardMesh.position.z = 0.17 - Math.sin(cycle * Math.PI) * 0.11;
      } else {
        rig.emvCardMesh.visible = false;
      }

      // 2) Cash withdrawal shutter + emerging notes + cassette pick rollers
      if (curAnim === 'CASH_WITHDRAW') {
        const wave = (Math.sin(elapsed * 2.2) + 1) * 0.5;
        rig.dispenserShutter.position.y = -0.008 + wave * 0.032;
        rig.cashStackGroup.visible = true;
        rig.cashStackGroup.position.z = 0.04 + wave * 0.09;
        rig.cassettePickRollers.forEach((r) => {
          r.rotation.x += dt * 8;
        });
      } else {
        rig.dispenserShutter.position.y = THREE.MathUtils.damp(rig.dispenserShutter.position.y, -0.008, 8, dt);
        rig.cashStackGroup.visible = false;
      }

      // 3) Cash deposit intake
      if (curAnim === 'CASH_DEPOSIT') {
        rig.depositNoteMesh.visible = true;
        const cycle = (elapsed * 0.9) % 1;
        rig.depositNoteMesh.position.z = 0.15 - cycle * 0.11;
      } else {
        rig.depositNoteMesh.visible = false;
      }

      // 4) Receipt printer strip
      if (curAnim === 'RECEIPT_PRINT') {
        rig.receiptStripMesh.visible = true;
        const cycle = (elapsed * 0.7) % 1;
        rig.receiptStripMesh.position.z = 0.08 + cycle * 0.08;
      } else {
        rig.receiptStripMesh.visible = false;
      }

      // 5) Contactless NFC wave pulse
      if (curAnim === 'NFC_TAP') {
        const p = (elapsed * 1.6) % 1;
        const s = 1 + p * 0.95;
        rig.nfcPulseRing.scale.set(s, s, 1);
        (rig.nfcPulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.9;
      } else {
        (rig.nfcPulseRing.material as THREE.MeshBasicMaterial).opacity = 0;
      }

      // 6) Speaker audio rings
      rig.speakerWaves.forEach((ring, i) => {
        if (curAnim === 'SPEAKER_AUDIO' || curAnim === 'CASH_WITHDRAW' || curAnim === 'EMERGENCY_ALERT') {
          const phase = ((elapsed * 1.4 + i * 0.33) % 1);
          const s = 0.8 + phase * 1.3;
          ring.scale.set(s, s, 1);
          (ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.85;
        } else {
          (ring.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      });

      // 7) Keypad key press ripple
      if (curAnim === 'KEYPAD_INPUT' || curAnim === 'CARD_AUTH') {
        const activeIdx = Math.floor(elapsed * 4) % rig.keypadButtons.length;
        rig.keypadButtons.forEach((btn, idx) => {
          const targetY = idx === activeIdx ? (btn.userData.baseY as number) - 0.005 : (btn.userData.baseY as number);
          btn.position.y = THREE.MathUtils.damp(btn.position.y, targetY, 18, dt);
        });
      }

      // 8) Biometric scan line sweep
      if (curAnim === 'BIOMETRIC_SCAN') {
        (rig.biometricBeam.material as THREE.MeshBasicMaterial).opacity = 0.95;
        rig.biometricBeam.position.z = Math.sin(elapsed * 4) * 0.025;
      } else {
        (rig.biometricBeam.material as THREE.MeshBasicMaterial).opacity = 0;
      }

      // 9) Emergency LED & Camera ring
      const emergencyMat = rig.emergencyLed.material as THREE.MeshStandardMaterial;
      if (curAnim === 'EMERGENCY_ALERT') {
        emergencyMat.emissiveIntensity = 1.4 + Math.sin(elapsed * 10) * 0.8;
      } else {
        emergencyMat.emissiveIntensity = 0.55;
      }
      rig.cameraRing.rotation.z = elapsed * 0.6;

      // 10) Sensor laser beams glow during cash ops
      const sensorActive = curAnim === 'CASH_WITHDRAW' || curAnim === 'CASH_DEPOSIT';
      rig.sensorLasers.forEach((laser) => {
        const mat = laser.material as THREE.MeshBasicMaterial;
        mat.opacity = sensorActive ? 0.9 : 0.25;
        mat.color.setHex(sensorActive ? 0x22d3ee : 0x0284c7);
      });

      // Camera flight interpolation
      if (cameraFlightRef.current.active) {
        _targetPos.copy(cameraFlightRef.current.pos);
        _targetLook.copy(cameraFlightRef.current.target);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 5, dt);

        if (
          camera.position.distanceTo(_targetPos) < 0.015 &&
          controls.target.distanceTo(_targetLook) < 0.015
        ) {
          cameraFlightRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Update projected 2D callout labels at ~15Hz when labels are enabled
      labelTimer += dt;
      if (curLabels && labelTimer > 0.065 && container) {
        labelTimer = 0;
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const nextLabels: ProjectedLabel[] = [];
        rig.parts.forEach((part, id) => {
          _originV3.copy(part.basePosition).add(part.anchorLocal);
          _originV3.project(camera);
          const ox = (_originV3.x * 0.5 + 0.5) * cw;
          const oy = (-_originV3.y * 0.5 + 0.5) * ch;

          _v3.copy(part.group.position).add(part.anchorLocal);
          _v3.project(camera);
          const inFront = _v3.z < 1;
          const x = (_v3.x * 0.5 + 0.5) * cw;
          const y = (-_v3.y * 0.5 + 0.5) * ch;
          nextLabels.push({
            id,
            name: ATM_COMPONENT_MAP[id].name,
            x,
            y,
            originX: ox,
            originY: oy,
            visible: inFront && x > 24 && x < cw - 24 && y > 24 && y < ch - 24,
          });
        });
        setProjectedLabels(nextLabels);
      } else if (!curLabels) {
        setProjectedLabels((prev) => (prev.length > 0 ? [] : prev));
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelFlight);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      rig.disposables.forEach((d) => d.dispose());
      floorGeo.dispose();
      floorMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) {
        host.removeChild(renderer.domElement);
      }
      rigRef.current = null;
    };
  }, [compact]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden rounded-xl bg-[#060b18] select-none"
    >
      {/* Isolated WebGL canvas mount */}
      <div ref={canvasHostRef} className="w-full h-full" />

      {/* Projected 3D Callout Labels + SVG Connecting Lines */}
      {showLabels && projectedLabels.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {explodedAmount > 0.08 && (
            <svg className="absolute inset-0 w-full h-full">
              {projectedLabels
                .filter((lbl) => lbl.visible)
                .map((lbl) => {
                  const isSelected = selectedId === lbl.id;
                  return (
                    <line
                      key={`line-${lbl.id}`}
                      x1={lbl.originX}
                      y1={lbl.originY}
                      x2={lbl.x}
                      y2={lbl.y}
                      stroke={isSelected ? '#38bdf8' : 'rgba(56, 189, 248, 0.35)'}
                      strokeWidth={isSelected ? 1.5 : 1}
                      strokeDasharray={isSelected ? undefined : '3 3'}
                    />
                  );
                })}
            </svg>
          )}
          {projectedLabels
            .filter((lbl) => lbl.visible)
            .map((lbl) => {
              const isSelected = selectedId === lbl.id;
              const isActive = highlightedIds.includes(lbl.id);
              const health = componentHealthMap?.[lbl.id] ?? 'Operational';
              const dotClass =
                health === 'Offline'
                  ? 'bg-red-500'
                  : health === 'Warning'
                    ? 'bg-amber-400'
                    : isSelected
                      ? 'bg-slate-950'
                      : isActive
                        ? 'bg-cyan-400'
                        : 'bg-emerald-400';
              return (
                <button
                  key={lbl.id}
                  type="button"
                  onClick={() => onSelectComponent?.(lbl.id)}
                  style={{
                    transform: `translate(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px)`,
                  }}
                  className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    health === 'Offline'
                      ? 'bg-red-950/95 text-red-100 border-red-500 z-20'
                      : health === 'Warning'
                        ? 'bg-amber-950/95 text-amber-100 border-amber-500 z-15'
                        : isSelected
                          ? 'bg-sky-500 text-slate-950 border-sky-300 shadow-lg z-20'
                          : isActive
                            ? 'bg-cyan-950/95 text-cyan-200 border-cyan-400/70 z-15'
                            : 'bg-slate-950/85 text-slate-200 border-slate-700/80 hover:border-sky-400'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
                  <span>{lbl.name}</span>
                </button>
              );
            })}
        </div>
      )}

      {/* Hover Tooltip */}
      {hoveredName && (
        <div
          style={{
            transform: `translate(${Math.min(hoveredName.x + 12, (containerRef.current?.clientWidth || 300) - 180)}px, ${Math.max(12, hoveredName.y - 34)}px)`,
          }}
          className="pointer-events-none absolute top-0 left-0 z-20 px-2.5 py-1 rounded bg-slate-900/95 border border-sky-500/50 text-xs font-medium text-sky-100 whitespace-nowrap"
        >
          {hoveredName.name}
        </div>
      )}

      {/* Graceful Fallback if WebGL unavailable */}
      {webglError && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center p-6 text-center bg-slate-950 text-slate-200">
          <p className="text-sm font-semibold text-sky-400 mb-1">3D Viewport Fallback</p>
          <p className="text-xs text-slate-400 max-w-sm">{webglError}</p>
        </div>
      )}
    </div>
  );
};
