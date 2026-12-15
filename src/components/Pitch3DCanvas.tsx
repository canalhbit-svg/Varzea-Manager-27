import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Club, LiveMatchState } from '../../shared/types';

export type CameraPreset = 'TV' | 'TOP' | 'GOAL';
export type LightingMode = 'NIGHT' | 'DAY';

interface Pitch3DCanvasProps {
  match: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
  cameraPreset: CameraPreset;
  lightingMode?: LightingMode;
  onReplayStateChange?: (isReplaying: boolean) => void;
}

const PITCH_W = 105;
const PITCH_H = 68;

function toWorldX(normX: number): number {
  return ((normX - 50) / 100) * PITCH_W;
}

function toWorldZ(normY: number): number {
  return ((normY - 50) / 100) * PITCH_H;
}

function createPitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 664;
  const ctx = canvas.getContext('2d')!;

  const stripes = 14;
  const sw = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#185C37' : '#1E6B41';
    ctx.fillRect(i * sw, 0, sw + 1, canvas.height);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 4;
  const pad = 28;
  const pw = canvas.width - pad * 2;
  const ph = canvas.height - pad * 2;
  ctx.strokeRect(pad, pad, pw, ph);

  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, pad);
  ctx.lineTo(canvas.width / 2, canvas.height - pad);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 82, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const boxW = 145;
  const boxH = 340;
  const sixW = 50;
  const sixH = 160;
  const cy = canvas.height / 2;

  ctx.strokeRect(pad, cy - boxH / 2, boxW, boxH);
  ctx.strokeRect(canvas.width - pad - boxW, cy - boxH / 2, boxW, boxH);
  ctx.strokeRect(pad, cy - sixH / 2, sixW, sixH);
  ctx.strokeRect(canvas.width - pad - sixW, cy - sixH / 2, sixW, sixH);

  ctx.beginPath();
  ctx.arc(pad + 98, cy, 65, -0.65, 0.65);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(canvas.width - pad - 98, cy, 65, Math.PI - 0.65, Math.PI + 0.65);
  ctx.stroke();

  // Corner arcs
  const cr = 16;
  ctx.beginPath();
  ctx.arc(pad, pad, cr, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(canvas.width - pad, pad, cr, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pad, canvas.height - pad, cr, -Math.PI / 2, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(canvas.width - pad, canvas.height - pad, cr, Math.PI, Math.PI * 1.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createAdBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#10B981';
  ctx.fillRect(0, 0, canvas.width, 8);
  ctx.fillStyle = '#0EA5E9';
  ctx.fillRect(0, canvas.height - 8, canvas.width, 8);

  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('VÁRZEA MANAGER 27  ·  MATCHDAY LIVE  ·  TEMPORADA 26/27', canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 3);
  return tex;
}

function createJerseyNumberTexture(bgHex: string, numberText: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.lineWidth = 6;
  ctx.font = 'bold 64px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(numberText, 64, 68);
  ctx.fillText(numberText, 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface PlayerRig {
  group: THREE.Group;
  bodyRoot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  stridePhase: number;
  kickTimer: number;
  diveTimer: number;
  diveSign: number;
  lastX: number;
  lastZ: number;
  isGk: boolean;
  clubId: string;
}

const SKIN_TONES = ['#E5B89B', '#C98E6B', '#8D5524', '#F1C7A8', '#A66E4E'];

function buildArticulatedPlayer(
  jerseyHex: string,
  shortsHex: string,
  shirtNumber: number,
  isGk: boolean,
  clubId: string,
  skinHex: string,
  texturesToDispose: THREE.Texture[]
): PlayerRig {
  const group = new THREE.Group();

  const ringGeo = new THREE.RingGeometry(0.68, 0.92, 20);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshStandardMaterial({
    color: jerseyHex,
    roughness: 0.7,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.03;
  group.add(ring);

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const jerseyMat = new THREE.MeshStandardMaterial({
    color: jerseyHex,
    roughness: 0.48,
    metalness: 0.06,
  });
  const numberTex = createJerseyNumberTexture(jerseyHex, String(shirtNumber));
  texturesToDispose.push(numberTex);
  const backMat = new THREE.MeshStandardMaterial({
    map: numberTex,
    roughness: 0.45,
    metalness: 0.05,
  });

  const shortsMat = new THREE.MeshStandardMaterial({
    color: shortsHex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    color: jerseyHex,
    roughness: 0.7,
  });
  const cleatMat = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    roughness: 0.4,
    metalness: 0.2,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    roughness: 0.58,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    roughness: 0.85,
  });

  // Hip / Pelvis
  const hipMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.44), shortsMat);
  hipMesh.position.y = 0.94;
  hipMesh.castShadow = true;
  bodyRoot.add(hipMesh);

  // Torso (box with back/front number material on Z faces)
  const torsoMats = [jerseyMat, jerseyMat, jerseyMat, jerseyMat, backMat, backMat];
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.86, 0.48), torsoMats);
  torso.position.y = 1.52;
  torso.castShadow = true;
  bodyRoot.add(torso);

  // Head + Hair cap
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), skinMat);
  head.position.y = 2.24;
  head.castShadow = true;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.295, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hairMat
  );
  hair.position.y = 2.27;
  bodyRoot.add(head, hair);

  // Arms
  const makeArm = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 1.86, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.24), jerseyMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, 0.18), skinMat);
    forearm.position.y = -0.48;
    forearm.castShadow = true;
    pivot.add(sleeve, forearm);
    bodyRoot.add(pivot);
    return pivot;
  };
  const leftArmPivot = makeArm(-0.54);
  const rightArmPivot = makeArm(0.54);

  // Legs
  const makeLeg = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.86, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.3), shortsMat);
    thigh.position.y = -0.15;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.22), sockMat);
    shin.position.y = -0.5;
    shin.castShadow = true;
    const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.34), cleatMat);
    cleat.position.set(0, -0.76, 0.05);
    cleat.castShadow = true;
    pivot.add(thigh, shin, cleat);
    bodyRoot.add(pivot);
    return pivot;
  };
  const leftLegPivot = makeLeg(-0.22);
  const rightLegPivot = makeLeg(0.22);

  return {
    group,
    bodyRoot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    stridePhase: Math.random() * Math.PI * 2,
    kickTimer: 0,
    diveTimer: 0,
    diveSign: 1,
    lastX: 0,
    lastZ: 0,
    isGk,
    clubId,
  };
}

function buildGoal(xPos: number, facingDir: 1 | -1, netTex: THREE.CanvasTexture): THREE.Group {
  const goal = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({
    color: '#F8FAFC',
    roughness: 0.28,
    metalness: 0.6,
  });
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    roughness: 0.75,
  });

  const postGeo = new THREE.CylinderGeometry(0.14, 0.14, 3.2, 10);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(0, 1.6, -4.6);
  leftPost.castShadow = true;
  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(0, 1.6, 4.6);
  rightPost.castShadow = true;

  const barGeo = new THREE.CylinderGeometry(0.14, 0.14, 9.4, 10);
  barGeo.rotateX(Math.PI / 2);
  const crossbar = new THREE.Mesh(barGeo, postMat);
  crossbar.position.set(0, 3.2, 0);
  crossbar.castShadow = true;

  const netBack = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 3.2), netMat);
  netBack.rotation.y = Math.PI / 2;
  netBack.position.set(facingDir * -2.2, 1.6, 0);

  const netTop = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 9.2), netMat);
  netTop.rotation.x = Math.PI / 2;
  netTop.position.set(facingDir * -1.1, 3.2, 0);

  const netSideL = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.2), netMat);
  netSideL.position.set(facingDir * -1.1, 1.6, -4.6);
  const netSideR = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.2), netMat);
  netSideR.position.set(facingDir * -1.1, 1.6, 4.6);

  goal.add(leftPost, rightPost, crossbar, netBack, netTop, netSideL, netSideR);
  goal.position.set(xPos, 0, 0);
  return goal;
}

interface ReplayFrame {
  ballX: number;
  ballY: number;
  ballZ: number;
  players: Array<{ id: string; x: number; y: number }>;
}

interface CrowdSeat {
  x: number;
  y: number;
  z: number;
  rotY: number;
  phase: number;
}

export const Pitch3DCanvas: React.FC<Pitch3DCanvasProps> = ({
  match,
  homeClub,
  awayClub,
  cameraPreset,
  lightingMode = 'NIGHT',
  onReplayStateChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const matchRef = useRef(match);
  const presetRef = useRef<CameraPreset>(cameraPreset);
  const lightingRef = useRef<LightingMode>(lightingMode);
  const manualCamRef = useRef(false);
  const replayCallbackRef = useRef(onReplayStateChange);

  useEffect(() => {
    matchRef.current = match;
  }, [match]);

  useEffect(() => {
    presetRef.current = cameraPreset;
    manualCamRef.current = false;
  }, [cameraPreset]);

  useEffect(() => {
    lightingRef.current = lightingMode;
  }, [lightingMode]);

  useEffect(() => {
    replayCallbackRef.current = onReplayStateChange;
  }, [onReplayStateChange]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const texturesToDispose: THREE.Texture[] = [];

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

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 450);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const nightBg = new THREE.Color('#091017');
    const dayBg = new THREE.Color('#7DD3FC');
    const nightFog = new THREE.FogExp2('#091017', 0.0038);
    const dayFog = new THREE.FogExp2('#BAE6FD', 0.0018);

    scene.background = lightingRef.current === 'DAY' ? dayBg.clone() : nightBg.clone();
    scene.fog = lightingRef.current === 'DAY' ? dayFog : nightFog;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || 800) / (container.clientHeight || 450),
      0.5,
      400
    );
    camera.position.set(0, 56, 68);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.minDistance = 22;
    controls.maxDistance = 145;
    controls.addEventListener('start', () => {
      manualCamRef.current = true;
    });

    // Lighting Rig
    const hemi = new THREE.HemisphereLight('#93C5FD', '#14532D', 0.7);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.9);
    keyLight.position.set(42, 68, 38);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -65;
    keyLight.shadow.camera.right = 65;
    keyLight.shadow.camera.top = 50;
    keyLight.shadow.camera.bottom = -50;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#BAE6FD', 0.65);
    rimLight.position.set(-48, 36, -40);
    scene.add(rimLight);

    // Outer stadium apron
    const apronGeo = new THREE.PlaneGeometry(175, 128);
    apronGeo.rotateX(-Math.PI / 2);
    const apronMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.9,
      metalness: 0.05,
    });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.y = -0.04;
    apron.receiveShadow = true;
    scene.add(apron);

    // Pitch turf
    const pitchTex = createPitchTexture(renderer.capabilities.getMaxAnisotropy());
    texturesToDispose.push(pitchTex);
    const pitchGeo = new THREE.PlaneGeometry(PITCH_W, PITCH_H);
    pitchGeo.rotateX(-Math.PI / 2);
    const pitchMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.85,
      metalness: 0.02,
    });
    const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
    pitchMesh.receiveShadow = true;
    scene.add(pitchMesh);

    // LED Ad Boards around pitch perimeter
    const adTex = createAdBoardTexture();
    texturesToDispose.push(adTex);
    const adMat = new THREE.MeshStandardMaterial({
      map: adTex,
      emissiveMap: adTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });
    const adNorth = new THREE.Mesh(new THREE.BoxGeometry(PITCH_W + 4, 1.35, 0.4), adMat);
    adNorth.position.set(0, 0.68, -PITCH_H / 2 - 2.4);
    const adSouth = new THREE.Mesh(new THREE.BoxGeometry(PITCH_W + 4, 1.35, 0.4), adMat);
    adSouth.position.set(0, 0.68, PITCH_H / 2 + 2.4);
    const adWest = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.35, PITCH_H + 2), adMat);
    adWest.position.set(-PITCH_W / 2 - 3.6, 0.68, 0);
    const adEast = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.35, PITCH_H + 2), adMat);
    adEast.position.set(PITCH_W / 2 + 3.6, 0.68, 0);
    scene.add(adNorth, adSouth, adWest, adEast);

    // 4 Corner Flags
    const flagPoleMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.3 });
    const flagClothMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      side: THREE.DoubleSide,
      roughness: 0.6,
    });
    const cornerFlags: THREE.Mesh[] = [];
    const cornerCoords = [
      [-PITCH_W / 2 + 2.6, -PITCH_H / 2 + 2.8],
      [PITCH_W / 2 - 2.6, -PITCH_H / 2 + 2.8],
      [-PITCH_W / 2 + 2.6, PITCH_H / 2 - 2.8],
      [PITCH_W / 2 - 2.6, PITCH_H / 2 - 2.8],
    ];
    cornerCoords.forEach(([cx, cz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.85, 8), flagPoleMat);
      pole.position.set(cx, 0.92, cz);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.5), flagClothMat);
      cloth.position.set(cx + 0.36, 1.58, cz);
      scene.add(pole, cloth);
      cornerFlags.push(cloth);
    });

    // Modular Stepped Stadium Stands
    const standMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.78,
      metalness: 0.12,
    });
    const tierStepMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.8,
      metalness: 0.08,
    });
    for (let t = 0; t < 3; t++) {
      const wOff = t * 3.5;
      const h = 2.6 + t * 2.6;
      const nTier = new THREE.Mesh(new THREE.BoxGeometry(116, 2.6, 3.8), t % 2 === 0 ? standMat : tierStepMat);
      nTier.position.set(0, h - 1.3, -40.5 - wOff);
      const sTier = new THREE.Mesh(new THREE.BoxGeometry(116, 2.6, 3.8), t % 2 === 0 ? standMat : tierStepMat);
      sTier.position.set(0, h - 1.3, 40.5 + wOff);
      const wTier = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.6, 76), t % 2 === 0 ? standMat : tierStepMat);
      wTier.position.set(-59.5 - wOff, h - 1.3, 0);
      const eTier = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.6, 76), t % 2 === 0 ? standMat : tierStepMat);
      eTier.position.set(59.5 + wOff, h - 1.3, 0);
      scene.add(nTier, sTier, wTier, eTier);
    }

    // Stylized Animated Crowd (InstancedMesh)
    const seats: CrowdSeat[] = [];
    for (let t = 0; t < 3; t++) {
      const yBase = 2.6 + t * 2.6 + 0.55;
      const zNorth = -40.5 - t * 3.5;
      const zSouth = 40.5 + t * 3.5;
      for (let x = -52; x <= 52; x += 2.3) {
        seats.push({ x, y: yBase, z: zNorth, rotY: 0, phase: Math.random() * Math.PI * 2 });
        seats.push({ x, y: yBase, z: zSouth, rotY: Math.PI, phase: Math.random() * Math.PI * 2 });
      }
      const xWest = -59.5 - t * 3.5;
      const xEast = 59.5 + t * 3.5;
      for (let z = -34; z <= 34; z += 2.4) {
        seats.push({ x: xWest, y: yBase, z, rotY: Math.PI / 2, phase: Math.random() * Math.PI * 2 });
        seats.push({ x: xEast, y: yBase, z, rotY: -Math.PI / 2, phase: Math.random() * Math.PI * 2 });
      }
    }
    const fanGeo = new THREE.BoxGeometry(0.95, 1.35, 0.7);
    const fanMat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.05 });
    const crowdMesh = new THREE.InstancedMesh(fanGeo, fanMat, seats.length);
    const _dummy = new THREE.Object3D();
    const _tmpColor = new THREE.Color();
    const homeCol = new THREE.Color(homeClub.primaryColor);
    const awayCol = new THREE.Color(awayClub.primaryColor);
    const neutralCol = new THREE.Color('#94A3B8');
    seats.forEach((s, idx) => {
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(0, s.rotY, 0);
      _dummy.updateMatrix();
      crowdMesh.setMatrixAt(idx, _dummy.matrix);
      const isEastEnd = s.x > 30;
      const r = Math.random();
      _tmpColor.copy(isEastEnd && r < 0.75 ? awayCol : r < 0.72 ? homeCol : neutralCol);
      crowdMesh.setColorAt(idx, _tmpColor);
    });
    crowdMesh.instanceMatrix.needsUpdate = true;
    if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
    scene.add(crowdMesh);

    // Floodlight towers
    const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.7, roughness: 0.3 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#FEF3C7',
      emissiveIntensity: 1.4,
    });
    [
      [-64, -44],
      [64, -44],
      [-64, 44],
      [64, 44],
    ].forEach(([tx, tz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 28, 8), poleMat);
      pole.position.set(tx, 14, tz);
      const head = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.2, 1.2), lampMat);
      head.position.set(tx, 28.5, tz);
      head.lookAt(0, 0, 0);
      scene.add(pole, head);
    });

    // Goals with textured nets
    const netTex = createNetTexture();
    texturesToDispose.push(netTex);
    scene.add(buildGoal(-PITCH_W / 2 + 2.6, -1, netTex));
    scene.add(buildGoal(PITCH_W / 2 - 2.6, 1, netTex));

    // Ball + Contact shadow
    const ballGroup = new THREE.Group();
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 14),
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.32, metalness: 0.12 })
    );
    ballMesh.castShadow = true;
    const ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.58, 14),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.42 })
    );
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = 0.03;
    ballGroup.add(ballMesh, ballShadow);
    scene.add(ballGroup);

    // Grass & Dust Particle Pool (for tackles, fouls & hard shots)
    const PARTICLE_COUNT = 84;
    const pPositions = new Float32Array(PARTICLE_COUNT * 3);
    const pVelocities = new Float32Array(PARTICLE_COUNT * 3);
    const pLife = new Float32Array(PARTICLE_COUNT);
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: '#A7F3D0',
      size: 0.48,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const particleSystem = new THREE.Points(pGeo, pMat);
    particleSystem.frustumCulled = false;
    scene.add(particleSystem);
    let particleCursor = 0;

    const spawnBurst = (wx: number, wz: number, count: number, colorHex: string) => {
      pMat.color.set(colorHex);
      for (let i = 0; i < count; i++) {
        const idx = particleCursor % PARTICLE_COUNT;
        particleCursor++;
        pPositions[idx * 3] = wx + (Math.random() - 0.5) * 0.9;
        pPositions[idx * 3 + 1] = 0.15 + Math.random() * 0.25;
        pPositions[idx * 3 + 2] = wz + (Math.random() - 0.5) * 0.9;
        pVelocities[idx * 3] = (Math.random() - 0.5) * 7.5;
        pVelocities[idx * 3 + 1] = 2.2 + Math.random() * 4.5;
        pVelocities[idx * 3 + 2] = (Math.random() - 0.5) * 7.5;
        pLife[idx] = 0.55 + Math.random() * 0.35;
      }
      (pGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    };

    // Player Rigs keyed by player id
    const playerRigs = new Map<string, PlayerRig>();
    const syncPlayerRigs = (m: LiveMatchState) => {
      let homeNum = 1;
      let awayNum = 1;
      for (const t of m.players) {
        const num = t.clubId === homeClub.id ? homeNum++ : awayNum++;
        if (!playerRigs.has(t.id)) {
          const club = t.clubId === homeClub.id ? homeClub : awayClub;
          const isGk = t.pos === 'GOL';
          const jersey = isGk
            ? t.clubId === homeClub.id
              ? '#F59E0B'
              : '#06B6D4'
            : club.primaryColor;
          const skinHex = SKIN_TONES[Math.abs(t.name.charCodeAt(0) + num) % SKIN_TONES.length];
          const rig = buildArticulatedPlayer(
            jersey,
            club.secondaryColor,
            num,
            isGk,
            t.clubId,
            skinHex,
            texturesToDispose
          );
          const wx = toWorldX(t.x);
          const wz = toWorldZ(t.y);
          rig.group.position.set(wx, 0, wz);
          rig.lastX = wx;
          rig.lastZ = wz;
          scene.add(rig.group);
          playerRigs.set(t.id, rig);
        }
      }
      const activeIds = new Set(m.players.map((p) => p.id));
      for (const [id, rig] of playerRigs.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(rig.group);
          playerRigs.delete(id);
        }
      }
    };

    syncPlayerRigs(matchRef.current);

    // Goal celebration + 5s 0.5x Replay Ring Buffer
    const replayBuffer: ReplayFrame[] = [];
    let bufferAccum = 0;
    let seenGoalIds = new Set(
      matchRef.current.events.filter((e) => e.type === 'GOL').map((e) => e.id)
    );
    let seenEventCount = matchRef.current.events.length;
    let celebrationTimer = 0;
    let celebratingClubId: string | null = null;
    let replayActive = false;
    let replayFrames: ReplayFrame[] = [];
    let replayCursor = 0;
    let replayElapsed = 0;
    let replayGoalSide: 1 | -1 = 1;
    let prevBallOwnerId: string | null = matchRef.current.ball.ownerId;
    let prevBallSpeed = 0;
    let prevBallWorldX = toWorldX(matchRef.current.ball.x);
    let prevBallWorldZ = toWorldZ(matchRef.current.ball.y);
    let lastAppliedLighting: LightingMode | null = null;

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    const desiredCamPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      try {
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
            frameId = window.setTimeout(cb, 75);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } catch {
        frameId = window.setTimeout(cb, 80);
      }
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.elapsedTime;
      const m = matchRef.current;

      // Dynamic Day/Night Lighting Switch
      if (lastAppliedLighting !== lightingRef.current) {
        lastAppliedLighting = lightingRef.current;
        if (lightingRef.current === 'DAY') {
          scene.background = dayBg;
          scene.fog = dayFog;
          hemi.color.set('#E0F2FE');
          hemi.groundColor.set('#15803D');
          hemi.intensity = 1.05;
          keyLight.color.set('#FFFBEB');
          keyLight.intensity = 2.45;
          rimLight.intensity = 0.8;
          lampMat.emissiveIntensity = 0.08;
        } else {
          scene.background = nightBg;
          scene.fog = nightFog;
          hemi.color.set('#93C5FD');
          hemi.groundColor.set('#14532D');
          hemi.intensity = 0.68;
          keyLight.color.set('#FFF7ED');
          keyLight.intensity = 1.9;
          rimLight.intensity = 0.65;
          lampMat.emissiveIntensity = 1.5;
        }
      }

      syncPlayerRigs(m);

      // Detect new goal -> Celebration + 5s Slow-Motion (0.5x) Instant Replay
      const goalEvents = m.events.filter((e) => e.type === 'GOL');
      const newestGoal = goalEvents.find((g) => !seenGoalIds.has(g.id));
      if (newestGoal) {
        seenGoalIds.add(newestGoal.id);
        celebrationTimer = 6.2;
        celebratingClubId = newestGoal.clubId ?? null;
        replayGoalSide = newestGoal.clubId === homeClub.id ? 1 : -1;
        if (replayBuffer.length >= 10) {
          replayActive = true;
          replayFrames = replayBuffer.slice(-65);
          replayCursor = 0;
          replayElapsed = 0;
          replayCallbackRef.current?.(true);
        }
      }

      // Detect new card/chance event -> grass/dust burst at ball position
      if (m.events.length > seenEventCount) {
        const latest = m.events[0];
        seenEventCount = m.events.length;
        if (latest && (latest.type === 'AMARELO' || latest.type === 'VERMELHO' || latest.type === 'CHANCE')) {
          spawnBurst(ballGroup.position.x, ballGroup.position.z, 18, '#A3E635');
        }
      }

      // Record live frames into replay buffer while not replaying
      if (!replayActive && !m.paused && m.half !== 'HT' && m.half !== 'FT') {
        bufferAccum += dt;
        if (bufferAccum >= 0.04) {
          bufferAccum = 0;
          replayBuffer.push({
            ballX: m.ball.x,
            ballY: m.ball.y,
            ballZ: m.ball.z,
            players: m.players.map((p) => ({ id: p.id, x: p.x, y: p.y })),
          });
          if (replayBuffer.length > 140) replayBuffer.shift();
        }
      }

      // Trigger kick animation & turf particles when ball changes owner or accelerates sharply
      if (m.ball.ownerId !== prevBallOwnerId) {
        if (prevBallOwnerId && playerRigs.has(prevBallOwnerId)) {
          playerRigs.get(prevBallOwnerId)!.kickTimer = 0.28;
        }
        prevBallOwnerId = m.ball.ownerId;
      }

      let targetBallX = m.ball.x;
      let targetBallY = m.ball.y;
      let targetBallZ = m.ball.z;
      let frameOverrideMap: Map<string, { x: number; y: number }> | null = null;

      // Step 5-second 0.5x Replay Playback
      if (replayActive && replayFrames.length > 0) {
        replayElapsed += dt;
        // Advance through frames at 0.5x real-time pace (~12.5 fps vs 25 fps recorded)
        replayCursor = Math.min(
          replayFrames.length - 1,
          replayCursor + dt * 12.5
        );
        const idx0 = Math.floor(replayCursor);
        const idx1 = Math.min(replayFrames.length - 1, idx0 + 1);
        const alpha = replayCursor - idx0;
        const f0 = replayFrames[idx0];
        const f1 = replayFrames[idx1];
        targetBallX = THREE.MathUtils.lerp(f0.ballX, f1.ballX, alpha);
        targetBallY = THREE.MathUtils.lerp(f0.ballY, f1.ballY, alpha);
        targetBallZ = THREE.MathUtils.lerp(f0.ballZ, f1.ballZ, alpha);
        frameOverrideMap = new Map();
        for (let i = 0; i < f0.players.length; i++) {
          const p0 = f0.players[i];
          const p1 = f1.players[i] || p0;
          frameOverrideMap.set(p0.id, {
            x: THREE.MathUtils.lerp(p0.x, p1.x, alpha),
            y: THREE.MathUtils.lerp(p0.y, p1.y, alpha),
          });
        }
        if (replayElapsed >= 5.0) {
          replayActive = false;
          replayCallbackRef.current?.(false);
        }
      }

      if (celebrationTimer > 0) {
        celebrationTimer = Math.max(0, celebrationTimer - dt);
      }

      // Animate articulated players
      for (const t of m.players) {
        const rig = playerRigs.get(t.id);
        if (!rig) continue;
        if (t.hasRed) {
          rig.group.visible = false;
          continue;
        }
        rig.group.visible = true;

        const src = frameOverrideMap?.get(t.id);
        const wx = toWorldX(src ? src.x : t.x);
        const wz = toWorldZ(src ? src.y : t.y);
        const dampRate = replayActive ? 20 : 10;
        rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, wx, dampRate, dt);
        rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, wz, dampRate, dt);

        const vx = (rig.group.position.x - rig.lastX) / Math.max(dt, 0.001);
        const vz = (rig.group.position.z - rig.lastZ) / Math.max(dt, 0.001);
        rig.lastX = rig.group.position.x;
        rig.lastZ = rig.group.position.z;
        const speed = Math.hypot(vx, vz);

        // Rotate character smoothly toward movement or ball
        if (speed > 0.65) {
          const targetYaw = Math.atan2(vx, vz);
          let diff = targetYaw - rig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          rig.group.rotation.y += diff * Math.min(1, dt * 10);
        } else {
          const toBallYaw = Math.atan2(
            ballGroup.position.x - rig.group.position.x,
            ballGroup.position.z - rig.group.position.z
          );
          let diff = toBallYaw - rig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          rig.group.rotation.y += diff * Math.min(1, dt * 5);
        }

        // Goalkeeper lateral dive check when ball approaches box fast
        if (rig.isGk && Math.abs(vz) > 5.2 && rig.diveTimer <= 0 && Math.abs(ballGroup.position.x) > 34) {
          rig.diveTimer = 0.65;
          rig.diveSign = vz >= 0 ? 1 : -1;
        }

        const isCelebrating = celebrationTimer > 0 && !replayActive && rig.clubId === celebratingClubId;

        if (rig.diveTimer > 0) {
          rig.diveTimer = Math.max(0, rig.diveTimer - dt);
          const diveArc = Math.sin((rig.diveTimer / 0.65) * Math.PI);
          rig.bodyRoot.position.y = diveArc * 0.7;
          rig.bodyRoot.rotation.z = rig.diveSign * diveArc * 0.95;
          rig.leftArmPivot.rotation.x = -2.4 * diveArc;
          rig.rightArmPivot.rotation.x = -2.4 * diveArc;
          rig.leftLegPivot.rotation.x = 0.25 * diveArc;
          rig.rightLegPivot.rotation.x = -0.25 * diveArc;
        } else if (isCelebrating) {
          rig.bodyRoot.rotation.z = 0;
          const jump = Math.abs(Math.sin(elapsed * 7.5 + rig.stridePhase)) * 0.55;
          rig.bodyRoot.position.y = jump;
          rig.leftArmPivot.rotation.x = -2.65 + Math.sin(elapsed * 12) * 0.2;
          rig.rightArmPivot.rotation.x = -2.65 - Math.sin(elapsed * 12) * 0.2;
          rig.leftLegPivot.rotation.x = Math.sin(elapsed * 8) * 0.25;
          rig.rightLegPivot.rotation.x = -Math.sin(elapsed * 8) * 0.25;
        } else {
          rig.bodyRoot.position.y = 0;
          rig.bodyRoot.rotation.z = THREE.MathUtils.damp(rig.bodyRoot.rotation.z, 0, 10, dt);

          // Speed-proportional running gait
          const normSpeed = Math.min(speed / 11, 1.25);
          rig.stridePhase += dt * (2.5 + speed * 1.45);
          const swing = Math.sin(rig.stridePhase) * 0.72 * normSpeed;

          if (rig.kickTimer > 0) {
            rig.kickTimer = Math.max(0, rig.kickTimer - dt);
            const kickPhase = Math.sin((rig.kickTimer / 0.28) * Math.PI);
            rig.rightLegPivot.rotation.x = -1.25 * kickPhase;
            rig.leftLegPivot.rotation.x = 0.35 * kickPhase;
            rig.leftArmPivot.rotation.x = -0.5 * kickPhase;
            rig.rightArmPivot.rotation.x = 0.45 * kickPhase;
          } else {
            rig.leftLegPivot.rotation.x = swing;
            rig.rightLegPivot.rotation.x = -swing;
            rig.leftArmPivot.rotation.x = -swing * 0.85;
            rig.rightArmPivot.rotation.x = swing * 0.85;
          }
        }
      }

      // Ball position, roll spin & hard-shot turf particles
      const bx = toWorldX(targetBallX);
      const bz = toWorldZ(targetBallY);
      const ballDamp = replayActive ? 22 : 13;
      ballGroup.position.x = THREE.MathUtils.damp(ballGroup.position.x, bx, ballDamp, dt);
      ballGroup.position.z = THREE.MathUtils.damp(ballGroup.position.z, bz, ballDamp, dt);
      ballMesh.position.y = THREE.MathUtils.damp(ballMesh.position.y, 0.55 + targetBallZ, ballDamp, dt);

      const bvx = (ballGroup.position.x - prevBallWorldX) / Math.max(dt, 0.001);
      const bvz = (ballGroup.position.z - prevBallWorldZ) / Math.max(dt, 0.001);
      const bSpeed = Math.hypot(bvx, bvz);
      prevBallWorldX = ballGroup.position.x;
      prevBallWorldZ = ballGroup.position.z;

      if (bSpeed > 0.2) {
        ballMesh.rotation.z -= (bvx * dt) / 0.55;
        ballMesh.rotation.x += (bvz * dt) / 0.55;
      }
      if (!replayActive && bSpeed > 22 && prevBallSpeed <= 22) {
        spawnBurst(ballGroup.position.x, ballGroup.position.z, 14, '#D9F99D');
      }
      prevBallSpeed = bSpeed;

      // Update pooled particles
      let particlesDirty = false;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        if (pLife[i] > 0) {
          pLife[i] -= dt;
          pPositions[i * 3] += pVelocities[i * 3] * dt;
          pPositions[i * 3 + 1] = Math.max(0.04, pPositions[i * 3 + 1] + pVelocities[i * 3 + 1] * dt);
          pPositions[i * 3 + 2] += pVelocities[i * 3 + 2] * dt;
          pVelocities[i * 3 + 1] -= 13.5 * dt;
          if (pLife[i] <= 0) {
            pPositions[i * 3 + 1] = -20;
          }
          particlesDirty = true;
        }
      }
      if (particlesDirty) {
        (pGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }

      // Corner flags gentle wind flutter
      cornerFlags.forEach((f, idx) => {
        f.rotation.y = Math.sin(elapsed * 4.2 + idx) * 0.22;
      });

      // Crowd celebration bounce when a goal is scored
      if (celebrationTimer > 0) {
        for (let i = 0; i < seats.length; i++) {
          const s = seats[i];
          const bounce = Math.abs(Math.sin(elapsed * 9.5 + s.phase)) * 0.85;
          _dummy.position.set(s.x, s.y + bounce, s.z);
          _dummy.rotation.set(0, s.rotY, 0);
          _dummy.updateMatrix();
          crowdMesh.setMatrixAt(i, _dummy.matrix);
        }
        crowdMesh.instanceMatrix.needsUpdate = true;
      }

      // Camera positioning: 5s Replay alternate angle vs live preset
      if (replayActive) {
        const goalX = replayGoalSide * (PITCH_W / 2 - 2);
        const sweep = Math.sin(replayElapsed * 0.7) * 14;
        desiredCamPos.set(goalX + replayGoalSide * 13, 12.5, sweep + 15);
        desiredTarget.set(ballGroup.position.x, 1.2, ballGroup.position.z);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 6, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 6, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 6, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, 8, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, 8, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, 8, dt);
      } else if (!manualCamRef.current) {
        if (presetRef.current === 'TV') {
          desiredCamPos.set(ballGroup.position.x * 0.45, 42, 56);
          desiredTarget.set(ballGroup.position.x * 0.5, 0, ballGroup.position.z * 0.35);
        } else if (presetRef.current === 'TOP') {
          desiredCamPos.set(0, 86, 12);
          desiredTarget.set(0, 0, 0);
        } else {
          desiredCamPos.set(-72, 22, 0);
          desiredTarget.set(0, 1.2, 0);
        }
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 4, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 4, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 4, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, 4, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, 4, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, 4, dt);
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    tick();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 450;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const onContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      texturesToDispose.forEach((tex) => tex.dispose());
      pGeo.dispose();
      pMat.dispose();
      fanGeo.dispose();
      fanMat.dispose();
      renderer.dispose();
    };
  }, [homeClub.id, awayClub.id]);

  return <div ref={mountRef} className="w-full h-full" />;
};
