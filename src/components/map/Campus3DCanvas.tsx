import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE_NS from 'three';
import { Box, Layers, LocateFixed, Navigation2, ZoomIn, ZoomOut } from 'lucide-react';
import type { Building, CampusPlace, Floor, PlaceCategory } from '@/types/atlas';
import type { ParsedFloorLayout3D } from '@/engines/mapping/floorSvgTo3D';
import { useThemeContext } from '@/contexts/ThemeContext';
import { resolvePublicAssetUrl, cn } from '@/lib/utils';
import { CampusMapView } from './CampusMapView';
import { getShapeColor } from './FloorSpaceBreakdown';
import { getCampusRoadNetwork, type CampusSceneJsonPayload } from '@/engines/mapping/geojsonBuilders';
import { routeEdges as campusRouteEdges, routeNodes as campusRouteNodes } from '@/data/routeGraph';
import { MessageText } from '@/ui-v2/i18n';
import {
  createFoliageCanopyTexture,
  createNaturalTurfTexture,
  createPlasterTexture,
  createSkyEnvironment,
  createSurroundingCountryside,
  createTerracottaTileTexture,
} from './campusSceneVisuals';
import { addCampusMicroRealism, enhanceAcademicBlock } from './campusArchitectureDetails';

const HERO_BLOCK_CODES: Record<string, string> = {
  'bld-admin': 'A',
  'bld-ab1': 'I',
  'bld-ab2': 'II',
  'bld-ab3': 'III',
};
const QUICK_SWITCH_BLOCKS: Array<{ id: string; short: string }> = [
  { id: 'bld-admin', short: 'Admin' },
  { id: 'bld-ab1', short: 'AB-I' },
  { id: 'bld-ab2', short: 'AB-II' },
  { id: 'bld-ab3', short: 'AB-III' },
];
const ORIGIN_LNG = 74.8991;
const ORIGIN_LAT = 12.9106;
// The GLB carries a second, older set of flat roof slabs (`RoofPart_*`) that
// hover roughly 0.8–2.4 m above the real pitched roofs. Every one of them is a
// duplicate, so they are all dropped at load time; the authored `<BUILDING>_Roof`
// meshes (or the procedural shell roofs below) are the only roof surfaces.
const retiredRoofMeshPrefix = 'RoofPart_';
// Real wall-top heights measured from the bundled GLB. The procedural shells
// replace a handful of GLB blocks, so they must use the same base and height
// as the geometry they stand in for - otherwise their roofs float or sink.
const GLB_WALL_SPECS: Record<string, { base: number; height: number }> = {
  'bld-ab1': { base: 0.85, height: 15.2 },
  'bld-ab2': { base: 0.85, height: 19.0 },
  'bld-ab3': { base: 0.85, height: 26.6 },
  'bld-ab4': { base: 0.85, height: 19.0 },
  'bld-admin': { base: 0.8, height: 7.6 },
  'bld-canteen': { base: 0.8, height: 7.6 },
  'bld-bethania': { base: 0.8, height: 11.4 },
  'bld-mech-complex': { base: 0.8, height: 19.0 },
  'bld-lassi-mech': { base: 0.65, height: 3.6 },
};
const M_PER_LAT = 111320;
const M_PER_LNG = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);
// One source of truth for the opening framing and the Reset button. The elevated
// three-quarter architectural view fills the frame cleanly from Main Gate to Track
// without exposing blank horizon haze.
const DEFAULT_CAMERA_POSITION = [118, 162, 188] as const;
const DEFAULT_CAMERA_TARGET = [6, 0, -14] as const;
const CAMERA_MAX_DISTANCE = 440;
// A portrait phone would otherwise see a ~110 m slice of a 390 m campus.
const COMPACT_CAMERA_SCALE = 1.22;

function toCampusMeters(lng: number, lat: number): [number, number] {
  const x = (lng - ORIGIN_LNG) * M_PER_LNG;
  const z = -(lat - ORIGIN_LAT) * M_PER_LAT;
  return [x, z];
}

function detectWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('webgl2')));
  } catch {
    return false;
  }
}

interface OsmLandmark {
  name: string;
  centerM: [number, number];
  height: number;
}

const SECONDARY_LANDMARKS: OsmLandmark[] = [
  // Student Square is the small paved plaza between Admin and the basketball
  // court - not the court itself. Keep the label on the tiled apron north of
  // the court, clear of the Admin footprint.
  { name: 'Student Square', centerM: [-12, -8], height: 2 },
  { name: 'St Joseph Statue', centerM: [-44, 5], height: 5.5 },
  { name: 'Volleyball Court', centerM: [-38, 30], height: 2 },
];

interface ProjectedLabel {
  id: string;
  title: string;
  subtitle?: string;
  kind: 'building' | 'place' | 'room' | 'landmark';
  x: number;
  y: number;
  visible: boolean;
  selected?: boolean;
}

export interface Campus3DCanvasProps {
  buildings: Building[];
  places: CampusPlace[];
  floors: Floor[];
  selectedCategories: PlaceCategory[];
  selectedPlaceId?: string;
  selectedBuildingId?: string;
  selectedFloorId?: string;
  selectedRoomId?: string;
  floorLayout: ParsedFloorLayout3D | null;
  onSelectPlace: (placeId: string) => void;
  onSelectBuilding: (buildingId: string | undefined) => void;
  onSelectFloor: (floorId: string) => void;
  onSelectRoom: (roomId: string) => void;
  onOpenStartPicker: () => void;
  onSwitchTo2DMap: () => void;
  leftInsetPx?: number;
  nightMode?: boolean;
  className?: string;
}

export function Campus3DCanvas({
  buildings,
  places,
  floors,
  selectedCategories,
  selectedPlaceId,
  selectedBuildingId,
  selectedFloorId,
  selectedRoomId,
  floorLayout,
  onSelectPlace,
  onSelectBuilding,
  onSelectFloor,
  onSelectRoom,
  onOpenStartPicker,
  onSwitchTo2DMap,
  leftInsetPx = 0,
  nightMode = false,
  className,
}: Campus3DCanvasProps) {
  const { resolved: theme } = useThemeContext();
  const initialThemeRef = useRef(theme);
  const [webgl] = useState(detectWebGL);
  const [glbReady, setGlbReady] = useState(false);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const labelDomRefs = useRef<Map<string, HTMLElement>>(new Map());
  const leftInsetRef = useRef(leftInsetPx);
  leftInsetRef.current = leftInsetPx;

  const mountRef = useRef<HTMLDivElement>(null);
  const sceneStateRef = useRef<{
    THREE: typeof THREE_NS;
    scene: THREE_NS.Scene;
    camera: THREE_NS.PerspectiveCamera;
    controls: { target: THREE_NS.Vector3; update: () => void; dispose: () => void };
    campusGroup: THREE_NS.Group;
    staticBuildingsGroup: THREE_NS.Group;
    cutawayGroup: THREE_NS.Group;
    markerGroup: THREE_NS.Group;
    plasterTexture: THREE_NS.CanvasTexture;
    terracottaTexture: THREE_NS.CanvasTexture;
    interactiveMeshes: THREE_NS.Object3D[];
    staticBuildingInteractives: THREE_NS.Object3D[];
    buildingHighlightMeshes: Map<string, THREE_NS.Mesh>;
    staticBuildingPolys: Array<{ id: string; ring: Array<[number, number]> }>;
    lowTierDevice?: boolean;
    mergeStaticMeshes?: (root: THREE_NS.Object3D, excludeRoots?: Set<THREE_NS.Object3D>) => void;
    staticOccluders: Array<{
      id: string;
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
      minZ: number;
      maxZ: number;
    }>;
    staticAnchors: Array<{
      id: string;
      title: string;
      subtitle?: string;
      kind: 'building' | 'place' | 'room' | 'landmark';
      pos: THREE_NS.Vector3;
    }>;
    buildingOccluders: Array<{
      id: string;
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
      minZ: number;
      maxZ: number;
    }>;
    anchorMeta: Array<{
      id: string;
      title: string;
      subtitle?: string;
      kind: 'building' | 'place' | 'room' | 'landmark';
      pos: THREE_NS.Vector3;
      selected?: boolean;
    }>;
    cameraGoal?: { pos: THREE_NS.Vector3; target: THREE_NS.Vector3 };
    skyMat?: THREE_NS.ShaderMaterial;
    requestRender?: (forceLabels?: boolean) => void;
    markShadowDirty?: () => void;
  } | null>(null);

  const callbacksRef = useRef({ onSelectPlace, onSelectBuilding, onSelectRoom });
  callbacksRef.current = { onSelectPlace, onSelectBuilding, onSelectRoom };

  const selectedBuilding = useMemo(
    () => buildings.find((b) => b.id === selectedBuildingId),
    [buildings, selectedBuildingId]
  );

  const buildingFloors = useMemo(() => {
    if (!selectedBuildingId) return [];
    return floors
      .filter((f) => f.buildingId === selectedBuildingId)
      .sort((a, b) => b.levelOrder - a.levelOrder);
  }, [floors, selectedBuildingId]);

  const displayedBuildings = useMemo(
    () => buildings.filter((b) => b.id !== 'bld-depot'),
    [buildings]
  );

  const filteredPlaces = useMemo(() => {
    if (selectedCategories.length === 0) return places;
    return places.filter((p) => selectedCategories.includes(p.category));
  }, [places, selectedCategories]);

  useEffect(() => {
    if (!webgl || !mountRef.current) return;
    let disposed = false;
    let frameId = 0;
    let cleanupScene: (() => void) | null = null;

    Promise.all([
      import('three'),
      import('three/examples/jsm/controls/OrbitControls.js'),
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/utils/BufferGeometryUtils.js'),
    ]).then(([THREE, { OrbitControls }, { GLTFLoader }, { mergeGeometries }]) => {
      if (disposed || !mountRef.current) return;

      const container = mountRef.current;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 520;

      const scene = new THREE.Scene();
      const isDark = initialThemeRef.current === 'dark';
      const skyTop = nightMode ? '#070E1C' : isDark ? '#0E1926' : '#5897D2';
      const skyHorizon = nightMode ? '#16233A' : isDark ? '#1B2632' : '#DCE5E6';
      scene.background = new THREE.Color(skyHorizon);
      scene.fog = new THREE.FogExp2(skyHorizon, nightMode ? 0.00095 : 0.00048);

      const compactScreen = window.matchMedia('(max-width: 768px)').matches;
      const lowTierDevice =
        compactScreen ||
        (typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 4) <= 4);
      const camera = new THREE.PerspectiveCamera(compactScreen ? 50 : 42, w / h, 1.2, 1400);
      const homeTarget = new THREE.Vector3(...DEFAULT_CAMERA_TARGET);
      const homeOffset = new THREE.Vector3(...DEFAULT_CAMERA_POSITION).sub(homeTarget);
      if (compactScreen) homeOffset.multiplyScalar(COMPACT_CAMERA_SCALE);
      camera.position.copy(homeTarget).add(homeOffset);
      const renderer = new THREE.WebGLRenderer({
        antialias: !nightMode && !lowTierDevice,
        powerPreference: 'high-performance',
      });
      // Cap pixel ratio cleanly so Android 6, iOS 13, and high-DPI laptops hit steady frame times.
      renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, lowTierDevice ? 1.0 : 1.15)
      );
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = !nightMode && !lowTierDevice;
      renderer.shadowMap.type = THREE.BasicShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.toneMapping = lowTierDevice ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = nightMode ? 0.98 : isDark ? 1.0 : 1.04;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      scene.environment = lowTierDevice ? null : createSkyEnvironment(THREE, renderer, nightMode, isDark);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = lowTierDevice ? 0.18 : 0.14;
      controls.maxPolarAngle = Math.PI * 0.415;
      controls.minDistance = 16;
      controls.maxDistance = CAMERA_MAX_DISTANCE;
      controls.target.copy(homeTarget);
      controls.update();

      // Crisp sunlight + rich Karnataka shadow contrast
      const hemi = new THREE.HemisphereLight(
        nightMode ? '#8DA8DA' : isDark ? '#9BBCE0' : '#DDF0FF',
        nightMode ? '#14202C' : '#3E522D',
        nightMode ? 0.56 : isDark ? 0.62 : 0.72
      );
      scene.add(hemi);

      const sun = new THREE.DirectionalLight(
        nightMode ? '#9AB6EE' : '#FFF1D6',
        nightMode ? 0.42 : isDark ? 1.25 : 2.1
      );
      sun.position.set(125, 175, 92);
      sun.castShadow = true;
      sun.shadow.mapSize.set(compactScreen ? 768 : 1024, compactScreen ? 768 : 1024);
      sun.shadow.bias = -0.0002;
      sun.shadow.normalBias = 0.35;
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 450;
      const d = 185;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      scene.add(sun);

      const rimFill = new THREE.DirectionalLight('#CDE2F5', nightMode ? 0.36 : isDark ? 0.28 : 0.32);
      rimFill.position.set(-120, 75, -105);
      scene.add(rimFill);

      if (nightMode) {
        // A single static point cloud adds a quiet night-sky cue without
        // per-frame animation or extra lighting cost.
        const starPositions: number[] = [];
        const starRadius = 820;
        for (let index = 0; index < 144; index++) {
          const azimuth = index * 2.399963;
          const elevation = 0.12 + ((index * 37) % 79) / 100;
          const horizontalRadius = Math.sqrt(1 - elevation * elevation) * starRadius;
          starPositions.push(
            Math.cos(azimuth) * horizontalRadius,
            elevation * starRadius,
            Math.sin(azimuth) * horizontalRadius
          );
        }
        const starGeometry = new THREE.BufferGeometry();
        starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
        const stars = new THREE.Points(
          starGeometry,
          new THREE.PointsMaterial({
            color: '#D8E5FF',
            size: 1.35,
            sizeAttenuation: false,
            transparent: true,
            opacity: 0.58,
            depthWrite: false,
            fog: false,
          })
        );
        stars.frustumCulled = false;
        scene.add(stars);

        const glowPoints = [
          { lng: 74.89899, lat: 12.91046, height: 11, intensity: 62, distance: 78 },
          { lng: 74.899334, lat: 12.91079, height: 14, intensity: 38, distance: 48 },
        ];
        for (const point of glowPoints) {
          const [x, z] = toCampusMeters(point.lng, point.lat);
          const lantern = new THREE.PointLight('#FFB86B', point.intensity, point.distance, 2);
          lantern.position.set(x, point.height, z);
          scene.add(lantern);
        }

        const roadNodes = new Map(campusRouteNodes.map((node) => [node.id, node]));
        const roadPoleMaterial = new THREE.MeshStandardMaterial({ color: '#26313A', metalness: 0.72, roughness: 0.34 });
        const roadBulbMaterial = new THREE.MeshStandardMaterial({
          color: '#FFE8B8',
          emissive: '#FFB957',
          emissiveIntensity: 2.2,
          roughness: 0.28,
        });
        const poleGeometry = new THREE.CylinderGeometry(0.055, 0.1, 4.15, 7);
        const armGeometry = new THREE.BoxGeometry(0.82, 0.075, 0.085);
        const lampGeometry = new THREE.BoxGeometry(0.55, 0.16, 0.3);
        let roadLampCount = 0;
        for (const edge of campusRouteEdges) {
          if (edge.connectionType !== 'outdoor_path' || edge.covered || edge.id === 'edge-mech-ground' || roadLampCount >= 24) continue;
          const from = roadNodes.get(edge.fromNodeId)?.coordinates;
          const to = roadNodes.get(edge.toNodeId)?.coordinates;
          if (!from || !to) continue;
          const [x1, z1] = toCampusMeters(from.lng, from.lat);
          const [x2, z2] = toCampusMeters(to.lng, to.lat);
          const roadLength = Math.hypot(x2 - x1, z2 - z1);
          if (roadLength < 10) continue;
          const lampCount = Math.min(3, Math.max(1, Math.floor(roadLength / 34)));
          for (let lampIndex = 0; lampIndex < lampCount && roadLampCount < 24; lampIndex++) {
            const t = (lampIndex + 1) / (lampCount + 1);
            const x = x1 + (x2 - x1) * t;
            const z = z1 + (z2 - z1) * t;
            const side = Math.sign((lampIndex % 2) - 0.5);
            const sideX = ((z2 - z1) / roadLength) * 1.8 * side;
            const sideZ = (-(x2 - x1) / roadLength) * 1.8 * side;
            const poleX = x + sideX;
            const poleZ = z + sideZ;

            const pole = new THREE.Mesh(poleGeometry, roadPoleMaterial);
            pole.position.set(poleX, 2.08, poleZ);
            scene.add(pole);
            const arm = new THREE.Mesh(armGeometry, roadPoleMaterial);
            arm.position.set(poleX + 0.34, 4.08, poleZ);
            arm.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
            scene.add(arm);
            const lamp = new THREE.Mesh(lampGeometry, roadBulbMaterial);
            lamp.position.set(poleX + 0.68, 3.98, poleZ);
            scene.add(lamp);
            // Visible lamp fixtures line the full route; fewer actual lights keep
            // the night scene performant while maintaining overlapping pools.
            if (roadLampCount % 5 === 0) {
              const pool = new THREE.PointLight('#FFCA78', 7, 22, 2);
              pool.position.set(poleX + 0.65, 3.8, poleZ);
              scene.add(pool);
            }
            roadLampCount++;
          }
        }

        const addFloodlight = (
          x: number,
          z: number,
          targetX: number,
          targetZ: number,
          height: number,
          color: string,
          intensity: number,
          distance: number,
          beamAngle: number
        ) => {
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, height, 8), roadPoleMaterial);
          mast.position.set(x, height / 2, z);
          scene.add(mast);
          const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.5), roadBulbMaterial);
          head.position.set(x, height - 0.2, z);
          scene.add(head);
          const target = new THREE.Object3D();
          target.position.set(targetX, 0.6, targetZ);
          scene.add(target);
          const flood = new THREE.SpotLight(color, intensity, distance, beamAngle, 0.72, 1.3);
          flood.position.set(x, height - 0.25, z);
          flood.target = target;
          scene.add(flood);
        };

        // High-mast floods sit around the existing sports-ground track boundary.
        const groundTarget = { x: 200.7, z: 27.8 };
        for (const [x, z] of [[112, 88], [289, -32]]) {
          addFloodlight(x, z, groundTarget.x, groundTarget.z, 17, '#FFE2AE', 105, 225, Math.PI / 4.5);
        }

        // Lower corner floods light the basketball court apron and inbounds surface.
        const courtTarget = { x: -11.9, z: 21.2 };
        for (const [x, z] of [[-26, 46]]) {
          addFloodlight(x, z, courtTarget.x, courtTarget.z, 9.5, '#FFDCA3', 54, 82, Math.PI / 3.8);
        }

        // Aim paired warm spots toward the amphitheatre stage from its rear corners.
        const amphiCenter = toCampusMeters(74.899424, 12.911408);
        const stageAngle = (52.4 * Math.PI) / 180;
        const stageTarget = {
          x: amphiCenter[0] + Math.cos(stageAngle) * 5,
          z: amphiCenter[1] - Math.sin(stageAngle) * 5,
        };
        addFloodlight(stageTarget.x, stageTarget.z - 7, stageTarget.x, stageTarget.z, 8, '#FFC477', 58, 56, Math.PI / 4.2);
      }

      // Coastal horizon-to-zenith gradient sky dome
      const skyGeo = new THREE.SphereGeometry(1150, 18, 10);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new THREE.Color(skyTop) },
          uHorizon: { value: new THREE.Color(skyHorizon) },
        },
        vertexShader:
          'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader:
          'uniform vec3 uTop; uniform vec3 uHorizon; varying vec3 vP; void main(){ float h = clamp(vP.y * 1.9, 0.0, 1.0); gl_FragColor = vec4(mix(uHorizon, uTop, pow(h, 0.68)), 1.0); }',
      });
      const skyDome = new THREE.Mesh(skyGeo, skyMat);
      scene.add(skyDome);

      const campusGroup = new THREE.Group();
      const staticBuildingsGroup = new THREE.Group();
      const cutawayGroup = new THREE.Group();
      const markerGroup = new THREE.Group();
      campusGroup.add(createSurroundingCountryside(THREE, nightMode, isDark));
      campusGroup.add(staticBuildingsGroup);
      scene.add(campusGroup);
      scene.add(cutawayGroup);
      scene.add(markerGroup);

      const maxAniso = lowTierDevice ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
      const plasterTexture = createPlasterTexture(THREE, maxAniso);
      const terracottaTexture = createTerracottaTileTexture(THREE, maxAniso);
      const foliageTexture = createFoliageCanopyTexture(THREE, maxAniso);

      const normalizeMergeGeometry = (src: THREE_NS.BufferGeometry, hasColor: boolean): THREE_NS.BufferGeometry => {
        const g = src.index ? src.toNonIndexed() : src.clone();
        const pos = g.getAttribute('position');
        if (!g.getAttribute('normal')) g.computeVertexNormals();
        if (!g.getAttribute('uv') && pos) {
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
        }
        for (const key of Object.keys(g.attributes)) {
          if (key === 'position' || key === 'normal' || key === 'uv') continue;
          if (hasColor && key === 'color') continue;
          g.deleteAttribute(key);
        }
        return g;
      };

      const mergeStaticMeshesByMaterial = (
        root: THREE_NS.Object3D,
        excludeRoots?: Set<THREE_NS.Object3D>
      ) => {
        root.updateMatrixWorld(true);
        const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
        const relMatrix = new THREE.Matrix4();

        interface MergeBucket {
          material: THREE_NS.Material;
          meshes: THREE_NS.Mesh[];
          hasColor: boolean;
          castShadow: boolean;
          receiveShadow: boolean;
        }
        const buckets = new Map<string, MergeBucket>();

        const visit = (obj: THREE_NS.Object3D) => {
          if (!obj.visible || excludeRoots?.has(obj)) return;
          if (
            (obj as THREE_NS.InstancedMesh).isInstancedMesh ||
            (obj as THREE_NS.Points).isPoints ||
            (obj as THREE_NS.Line).isLine ||
            obj.name === 'CampusTrees' ||
            obj.name === 'SurroundingCountryside' ||
            obj.name === 'MergedStaticBatch'
          ) {
            return;
          }
          const mesh = obj as THREE_NS.Mesh;
          if (mesh.isMesh && !mesh.userData?.kind) {
            const rawMat = mesh.material;
            const mat = Array.isArray(rawMat) ? (rawMat.length === 1 ? rawMat[0] : null) : rawMat;
            if (mat && mesh.geometry?.getAttribute('position')) {
              const std = mat as THREE_NS.MeshStandardMaterial;
              const lam = mat as THREE_NS.MeshLambertMaterial;
              const colorHex = (std.color ?? lam.color)?.getHexString?.() ?? 'none';
              const emissiveHex = (std.emissive ?? lam.emissive)?.getHexString?.() ?? 'none';
              const ei = Math.round(((std.emissiveIntensity ?? lam.emissiveIntensity ?? 0)) * 100);
              const mapUuid = (std.map ?? lam.map)?.uuid ?? 'none';
              const rough = Math.round((std.roughness ?? 1) * 100);
              const metal = Math.round((std.metalness ?? 0) * 100);
              const hasColor = Boolean(mesh.geometry.getAttribute('color'));
              const key = [
                mat.type,
                colorHex,
                emissiveHex,
                ei,
                mapUuid,
                rough,
                metal,
                mat.side,
                mat.transparent ? 1 : 0,
                Math.round((mat.opacity ?? 1) * 100),
                mat.depthWrite ? 1 : 0,
                mat.vertexColors ? 1 : 0,
                hasColor ? 1 : 0,
                mesh.castShadow ? 1 : 0,
                mesh.receiveShadow ? 1 : 0,
              ].join('|');
              let bucket = buckets.get(key);
              if (!bucket) {
                bucket = {
                  material: mat,
                  meshes: [],
                  hasColor,
                  castShadow: mesh.castShadow,
                  receiveShadow: mesh.receiveShadow,
                };
                buckets.set(key, bucket);
              }
              bucket.meshes.push(mesh);
            }
          }
          for (let i = 0; i < obj.children.length; i++) {
            visit(obj.children[i]);
          }
        };
        visit(root);

        const batchGroup = new THREE.Group();
        batchGroup.name = 'MergedStaticBatch';
        const mergedOutGeos: THREE_NS.BufferGeometry[] = [];
        const retiredGeos = new Set<THREE_NS.BufferGeometry>();

        for (const bucket of buckets.values()) {
          if (bucket.meshes.length < 2) continue;
          const parts: THREE_NS.BufferGeometry[] = [];
          for (const mesh of bucket.meshes) {
            const g = normalizeMergeGeometry(mesh.geometry, bucket.hasColor);
            relMatrix.multiplyMatrices(rootInv, mesh.matrixWorld);
            g.applyMatrix4(relMatrix);
            parts.push(g);
          }
          const merged = mergeGeometries(parts, false);
          for (const part of parts) part.dispose();
          if (!merged) continue;
          const batchMesh = new THREE.Mesh(merged, bucket.material);
          batchMesh.name = 'MergedStaticBatch';
          batchMesh.castShadow = bucket.castShadow;
          batchMesh.receiveShadow = bucket.receiveShadow;
          batchGroup.add(batchMesh);
          mergedOutGeos.push(merged);
          for (const mesh of bucket.meshes) {
            retiredGeos.add(mesh.geometry);
            mesh.parent?.remove(mesh);
          }
        }

        if (batchGroup.children.length > 0) {
          root.add(batchGroup);
          const stillUsed = new Set<THREE_NS.BufferGeometry>(mergedOutGeos);
          root.traverse((obj) => {
            const m = obj as THREE_NS.Mesh;
            if (m.isMesh && m.geometry) stillUsed.add(m.geometry);
          });
          for (const g of retiredGeos) {
            if (!stillUsed.has(g)) g.dispose();
          }
        }
      };

      sceneStateRef.current = {
        THREE,
        scene,
        camera,
        controls,
        campusGroup,
        staticBuildingsGroup,
        cutawayGroup,
        markerGroup,
        plasterTexture,
        terracottaTexture,
        interactiveMeshes: [],
        staticBuildingInteractives: [],
        buildingHighlightMeshes: new Map(),
        staticBuildingPolys: [],
        lowTierDevice,
        mergeStaticMeshes: mergeStaticMeshesByMaterial,
        staticOccluders: [],
        staticAnchors: [],
        buildingOccluders: [],
        anchorMeta: [],
        skyMat,
      };

      const loader = new GLTFLoader();
      const turfTexture = createNaturalTurfTexture(THREE, maxAniso);

      const applyPlanarGrassUvs = (mesh: THREE_NS.Mesh, metresPerRepeat: number) => {
        const geometry = mesh.geometry;
        const position = geometry.getAttribute('position');
        if (!position) return;
        const normal = geometry.getAttribute('normal');
        const uvs = new Float32Array(position.count * 2);
        for (let index = 0; index < position.count; index++) {
          const x = position.getX(index);
          const y = position.getY(index);
          const z = position.getZ(index);
          const ny = normal ? Math.abs(normal.getY(index)) : 1;
          if (ny < 0.55) {
            uvs[index * 2] = (x + z) / metresPerRepeat;
            uvs[index * 2 + 1] = y / metresPerRepeat;
          } else {
            uvs[index * 2] = x / metresPerRepeat;
            uvs[index * 2 + 1] = z / metresPerRepeat;
          }
        }
        geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      };

      loader.load(
        resolvePublicAssetUrl('/models/sjec-campus.glb?v=2026-12-06-compact-glb-v2'),
        (gltf) => {
          if (disposed) return;
          gltf.scene.updateMatrixWorld(true);
          const retiredGlbNodes: THREE_NS.Object3D[] = [];
          const glbRoadMeshes: THREE_NS.Mesh[] = [];
          const turfMaterial = new THREE.MeshLambertMaterial({
            color: nightMode ? '#374936' : isDark ? '#4F6642' : '#DAE7C4',
            map: turfTexture,
          });
          const isTurfMaterial = (material: THREE_NS.Material) =>
            /CampusTerrain|RoundaboutLawn|CampusInnerLawn|AmphiTurf/i.test(material.name);
          const toLambert = (
            mat: THREE_NS.Material,
            mapOverride?: THREE_NS.Texture | null
          ): THREE_NS.Material => {
            const std = mat as THREE_NS.MeshStandardMaterial;
            if (!std.isMeshStandardMaterial) return mat;
            return new THREE.MeshLambertMaterial({
              name: std.name,
              color: std.color.clone(),
              map: mapOverride !== undefined ? mapOverride : std.map,
              emissive: std.emissive?.clone(),
              emissiveIntensity: std.emissiveIntensity ?? 0,
              transparent: std.transparent,
              opacity: std.opacity,
              side: std.side,
              vertexColors: std.vertexColors,
            });
          };
          gltf.scene.traverse((obj) => {
            // Detach the 8,400+ baked GLB tree/palm/shrub & retired nodes from the scene graph
            // completely so Three.js never traverses dead objects during frame matrix updates.
            const isRetired =
              /^(Palm|Tree|Shrub)/.test(obj.name) ||
              obj.name.startsWith(retiredRoofMeshPrefix) ||
              /^Verge_/.test(obj.name) ||
              obj.name.startsWith('PARK_PAV_') ||
              /^Area_\d+_court_(marking_zone|key_box|center_circle|circle)$/.test(obj.name) ||
              obj.name.startsWith('ADMIN_') ||
              obj.name.startsWith('MAINT_') ||
              obj.name.startsWith('BETHANIA_') ||
              obj.name.startsWith('GUEST_') ||
              obj.name.startsWith('MECH_ENG_') ||
              obj.name.startsWith('CANTEEN_') ||
              obj.name.startsWith('LASSI_') ||
              obj.name.startsWith('Josarena_') ||
              obj.name.includes('Administrative Block') ||
              obj.name.includes('Maintenance Depot') ||
              obj.name.startsWith('AB_I_') ||
              obj.name.startsWith('AB_II_') ||
              obj.name.startsWith('AB_III_') ||
              obj.name.startsWith('AB_IV_') ||
              obj.name.includes('AB-I') ||
              obj.name.includes('AB-II') ||
              obj.name.includes('AB-III') ||
              obj.name.includes('AB-IV');
            if (isRetired) {
              retiredGlbNodes.push(obj);
              return;
            }
            if (/^Road_/.test(obj.name) && (obj as THREE_NS.Mesh).isMesh) {
              obj.visible = false;
              glbRoadMeshes.push(obj as THREE_NS.Mesh);
            }
            if ((obj as THREE_NS.Mesh).isMesh) {
              const mesh = obj as THREE_NS.Mesh;
              const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              let isGround = false;
              if (materials.some(isTurfMaterial)) {
                isGround = true;
                mesh.material = turfMaterial;
                applyPlanarGrassUvs(mesh, 18);
              } else if (materials.some((m) => /RoofTerracotta|^Roof_/i.test(m.name))) {
                applyPlanarGrassUvs(mesh, 1);
                mesh.material = Array.isArray(mesh.material)
                  ? mesh.material.map((m) => toLambert(m, terracottaTexture))
                  : toLambert(mesh.material, terracottaTexture);
              } else if (materials.some((m) => /^Wall_|BuildingWall|LateritePlinth/i.test(m.name))) {
                applyPlanarGrassUvs(mesh, 1);
                mesh.material = Array.isArray(mesh.material)
                  ? mesh.material.map((m) => toLambert(m, plasterTexture))
                  : toLambert(mesh.material, plasterTexture);
              } else if (materials.some((m) => /Glass/i.test(m.name))) {
                if (lowTierDevice) {
                  mesh.material = Array.isArray(mesh.material)
                    ? mesh.material.map((m) => toLambert(m))
                    : toLambert(mesh.material);
                } else {
                  for (const m of materials) {
                    const std = m as THREE_NS.MeshStandardMaterial;
                    if (std.isMeshStandardMaterial) {
                      std.roughness = 0.12;
                      std.metalness = 0.34;
                      std.envMapIntensity = 1.3;
                      std.needsUpdate = true;
                    }
                  }
                }
              } else {
                mesh.material = Array.isArray(mesh.material)
                  ? mesh.material.map((m) => toLambert(m))
                  : toLambert(mesh.material);
              }
              obj.castShadow = !isGround;
              obj.receiveShadow = true;
            }
          });
          for (const node of retiredGlbNodes) {
            node.parent?.remove(node);
            if ((node as THREE_NS.Mesh).isMesh) (node as THREE_NS.Mesh).geometry?.dispose();
          }
          campusGroup.add(gltf.scene);
          void fetch(resolvePublicAssetUrl('/data/sjec-campus-3d-scene.json?v=2026-12-06-roads-roofs-v5'))
            .then((response) => response.ok ? response.json() as Promise<CampusSceneJsonPayload> : null)
            .then((payload) => {
              if (disposed || !payload) return;
              const { roads: networkRoads, junctions } = getCampusRoadNetwork(payload);
              // A canvas-generated paver texture gives every walk real tile
              // joints. UVs are authored in metres below, so the joints line up
              // across welded arms instead of stretching with each segment.
              const createPaverTexture = (): THREE_NS.CanvasTexture | null => {
                const canvas = document.createElement('canvas');
                canvas.width = 256;
                canvas.height = 256;
                const ctx = canvas.getContext('2d');
                if (!ctx) return null;
                ctx.fillStyle = '#AFA48C';
                ctx.fillRect(0, 0, 256, 256);
                const tile = 64;
                for (let row = 0; row < 4; row++) {
                  for (let col = 0; col < 4; col++) {
                    const shade = 243 + ((row * 5 + col * 7) % 4) * 3;
                    ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 14})`;
                    ctx.fillRect(col * tile + 3, row * tile + 3, tile - 6, tile - 6);
                    ctx.fillStyle = 'rgba(255, 252, 244, 0.55)';
                    ctx.fillRect(col * tile + 3, row * tile + 3, tile - 6, 1);
                    ctx.fillStyle = 'rgba(110, 99, 80, 0.16)';
                    ctx.fillRect(col * tile + 3, row * tile + tile - 4, tile - 6, 1);
                    ctx.fillStyle = 'rgba(120, 108, 88, 0.09)';
                    for (let speck = 0; speck < 4; speck++) {
                      const sx = col * tile + 8 + ((row * 13 + col * 29 + speck * 37) % (tile - 16));
                      const sy = row * tile + 8 + ((row * 31 + col * 17 + speck * 23) % (tile - 16));
                      ctx.fillRect(sx, sy, 2, 2);
                    }
                  }
                }
                const texture = new THREE.CanvasTexture(canvas);
                texture.wrapS = THREE.RepeatWrapping;
                texture.wrapT = THREE.RepeatWrapping;
                texture.colorSpace = THREE.SRGBColorSpace;
                texture.anisotropy = maxAniso;
                // UVs are in metres; four tiles per repeat gives ~0.55 m pavers.
                texture.repeat.set(1 / 2.2, 1 / 2.2);
                return texture;
              };
              const paverTexture = createPaverTexture();
              const paverMaterial = new THREE.MeshLambertMaterial({
                color: nightMode ? '#8D8778' : '#FFFDF6',
                map: nightMode ? null : paverTexture,
                side: THREE.DoubleSide,
                polygonOffset: true,
                polygonOffsetFactor: -2,
                polygonOffsetUnits: -2,
              });
              const vehiclePaverMaterial = new THREE.MeshLambertMaterial({
                color: nightMode ? '#7D7668' : '#E8DFCE',
                map: nightMode ? null : paverTexture,
                side: THREE.DoubleSide,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -1,
              });
              const paverEdgeMaterial = new THREE.MeshLambertMaterial({
                color: nightMode ? '#6E6758' : '#BDB29C',
                side: THREE.DoubleSide,
              });

              // Mitered ribbon along a polyline so bends and welded junctions
              // read as one continuous surface instead of per-segment quads.
              const buildRibbonGeometry = (
                worldPoints: ReadonlyArray<readonly [number, number]>,
                halfWidth: number,
                y: number
              ): THREE_NS.BufferGeometry | null => {
                const count = worldPoints.length;
                if (count < 2) return null;
                const offsets: Array<readonly [number, number]> = [];
                for (let i = 0; i < count; i++) {
                  const [px, pz] = worldPoints[i];
                  const prev = worldPoints[Math.max(0, i - 1)];
                  const next = worldPoints[Math.min(count - 1, i + 1)];
                  let dx = next[0] - prev[0];
                  let dz = next[1] - prev[1];
                  const len = Math.hypot(dx, dz) || 1;
                  dx /= len;
                  dz /= len;
                  let hw = halfWidth;
                  if (i > 0 && i < count - 1) {
                    const inDx = px - worldPoints[i - 1][0];
                    const inDz = pz - worldPoints[i - 1][1];
                    const outDx = worldPoints[i + 1][0] - px;
                    const outDz = worldPoints[i + 1][1] - pz;
                    const inLen = Math.hypot(inDx, inDz) || 1;
                    const outLen = Math.hypot(outDx, outDz) || 1;
                    const dot = (inDx / inLen) * (outDx / outLen) + (inDz / inLen) * (outDz / outLen);
                    const halfSin = Math.sqrt(Math.max(0.05, (1 - dot) / 2));
                    hw = halfWidth * Math.min(1 / Math.max(halfSin, 0.34), 2.2);
                  }
                  offsets.push([-dz * hw, dx * hw]);
                }
                const positions: number[] = [];
                const uvs: number[] = [];
                const distances: number[] = [0];
                for (let i = 1; i < count; i++) {
                  distances[i] = distances[i - 1] + Math.hypot(
                    worldPoints[i][0] - worldPoints[i - 1][0],
                    worldPoints[i][1] - worldPoints[i - 1][1]
                  );
                }
                for (let i = 1; i < count; i++) {
                  const [ax, az] = worldPoints[i - 1];
                  const [bx, bz] = worldPoints[i];
                  const [aox, aoz] = offsets[i - 1];
                  const [box, boz] = offsets[i];
                  positions.push(
                    ax + aox, y, az + aoz, ax - aox, y, az - aoz, bx + box, y, bz + boz,
                    ax - aox, y, az - aoz, bx - box, y, bz - boz, bx + box, y, bz + boz
                  );
                  uvs.push(
                    distances[i - 1], halfWidth, distances[i - 1], -halfWidth, distances[i], halfWidth,
                    distances[i - 1], -halfWidth, distances[i], -halfWidth, distances[i], halfWidth
                  );
                }
                if (positions.length === 0) return null;
                const geometry = new THREE.BufferGeometry();
                geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
                geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
                geometry.computeVertexNormals();
                return geometry;
              };

              const buildFlatCircleGeo = (
                x: number,
                z: number,
                y: number,
                radius: number,
                segments: number
              ): THREE_NS.BufferGeometry => {
                const raw = new THREE.CircleGeometry(radius, segments);
                raw.rotateX(-Math.PI / 2);
                raw.translate(x, y, z);
                const geometry = raw.index ? raw.toNonIndexed() : raw;
                raw.dispose();
                // World-space UVs keep the paver grid continuous across junction patches.
                const position = geometry.getAttribute('position');
                const uvs = new Float32Array(position.count * 2);
                for (let index = 0; index < position.count; index++) {
                  uvs[index * 2] = position.getX(index);
                  uvs[index * 2 + 1] = position.getZ(index);
                }
                geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
                geometry.computeVertexNormals();
                return geometry;
              };

              const edgingGeos: THREE_NS.BufferGeometry[] = [];
              const pedestrianGeos: THREE_NS.BufferGeometry[] = [];
              const vehicleGeos: THREE_NS.BufferGeometry[] = [];
              const plazaGeos: THREE_NS.BufferGeometry[] = [];

              const orderedRoads = networkRoads
                .slice()
                .sort((a, b) => Number(a.pedestrian) - Number(b.pedestrian));

              for (const road of orderedRoads) {
                const worldPoints = road.pointsM.map(([x, northing]) => [x, -northing] as const);
                const halfWidth = Math.max(1.1, road.width / 2);
                const targetList = road.pedestrian ? pedestrianGeos : vehicleGeos;

                const edging = buildRibbonGeometry(worldPoints, halfWidth + 0.22, 0.118);
                if (edging) edgingGeos.push(edging);

                const surface = buildRibbonGeometry(worldPoints, halfWidth, road.pedestrian ? 0.156 : 0.151);
                if (surface) targetList.push(surface);

                // Round end caps at dead-ends (junction points get their own patches).
                for (const end of [worldPoints[0], worldPoints[worldPoints.length - 1]]) {
                  const coveredByJunction = junctions.some(
                    (junction) => Math.hypot(junction.x - end[0], junction.northing + end[1]) < 0.8
                  );
                  if (!coveredByJunction) {
                    targetList.push(buildFlatCircleGeo(end[0], end[1], road.pedestrian ? 0.156 : 0.151, halfWidth, 12));
                  }
                }
              }

              // Junction patches tie the welded arms into one continuous intersection.
              for (const junction of junctions) {
                const targetList = junction.pedestrian ? pedestrianGeos : vehicleGeos;
                targetList.push(
                  buildFlatCircleGeo(
                    junction.x,
                    -junction.northing,
                    junction.pedestrian ? 0.163 : 0.158,
                    junction.halfWidth + 0.16,
                    18
                  )
                );
              }

              const addMergedSurface = (geos: THREE_NS.BufferGeometry[], material: THREE_NS.Material, name: string) => {
                if (geos.length === 0) return;
                const merged = mergeGeometries(geos, false);
                geos.forEach((g) => g.dispose());
                if (!merged) return;
                const mesh = new THREE.Mesh(merged, material);
                mesh.name = name;
                mesh.receiveShadow = true;
                campusGroup.add(mesh);
              };

              addMergedSurface(edgingGeos, paverEdgeMaterial, 'CampusPathEdging');
              addMergedSurface(vehicleGeos, vehiclePaverMaterial, 'CampusVehicleRoads');
              addMergedSurface(pedestrianGeos, paverMaterial, 'CampusPedestrianWalks');

              // Surveyed plaza polygons (Student Square, forecourts, chapel steps)
              const plazaMaterial = new THREE.MeshLambertMaterial({
                color: nightMode ? '#837C6D' : '#F3EDE1',
                map: nightMode ? null : paverTexture,
                side: THREE.DoubleSide,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -1,
              });
              for (const area of payload.areas ?? []) {
                if (area.kind !== 'plaza_pavement' || area.polygonM.length < 3) continue;
                const plazaShape = new THREE.Shape(
                  area.polygonM.map(([x, northing]) => new THREE.Vector2(x, northing))
                );
                const rawPlaza = new THREE.ShapeGeometry(plazaShape);
                rawPlaza.rotateX(-Math.PI / 2);
                rawPlaza.translate(0, 0.146, 0);
                const plazaGeometry = rawPlaza.index ? rawPlaza.toNonIndexed() : rawPlaza;
                rawPlaza.dispose();
                const plazaPositions = plazaGeometry.getAttribute('position');
                const plazaUvs = new Float32Array(plazaPositions.count * 2);
                for (let index = 0; index < plazaPositions.count; index++) {
                  plazaUvs[index * 2] = plazaPositions.getX(index);
                  plazaUvs[index * 2 + 1] = plazaPositions.getZ(index);
                }
                plazaGeometry.setAttribute('uv', new THREE.BufferAttribute(plazaUvs, 2));
                plazaGeometry.computeVertexNormals();
                plazaGeos.push(plazaGeometry);
              }
              addMergedSurface(plazaGeos, plazaMaterial, 'CampusPlazas');

              // Ground Main Gate into the outer NH-169 approach highway by showing
              // only GLB road meshes outside the walled campus land boundary.
              if (payload.boundaryM && glbRoadMeshes.length > 0) {
                const boundaryCheck = payload.boundaryM.map(([x, northing]) => [x, -northing] as [number, number]);
                const pointInCampus = (x: number, z: number) => {
                  let inside = false;
                  for (let i = 0, j = boundaryCheck.length - 1; i < boundaryCheck.length; j = i++) {
                    const [xi, zi] = boundaryCheck[i];
                    const [xj, zj] = boundaryCheck[j];
                    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
                  }
                  return inside;
                };
                const highwayMaterial = new THREE.MeshLambertMaterial({
                  color: nightMode ? '#222831' : '#3C424A',
                });
                const highwayBox = new THREE.Box3();
                const highwayCenter = new THREE.Vector3();
                for (const rMesh of glbRoadMeshes) {
                  let keep = false;
                  if (!/^Road_(1|2|3|5|6|10|11|12|13|14)$/.test(rMesh.name)) {
                    highwayBox.setFromObject(rMesh);
                    highwayBox.getCenter(highwayCenter);
                    const nearCampus = Math.hypot(highwayCenter.x, highwayCenter.z) <= 520;
                    if (nearCampus && !pointInCampus(highwayCenter.x, highwayCenter.z)) {
                      rMesh.material = highwayMaterial;
                      rMesh.receiveShadow = true;
                      rMesh.castShadow = false;
                      rMesh.visible = true;
                      keep = true;
                    }
                  }
                  if (!keep) {
                    rMesh.parent?.remove(rMesh);
                    rMesh.geometry?.dispose();
                  }
                }
              }

              // Opposite-highway Vamanjoor neighborhood frontage: 4 roadside commercial/residential
              // structures across Solapur-Mangalore Highway (NH-169) opposite Main Gate.
              const oppositeStructures: ReadonlyArray<{ x: number; z: number; w: number; d: number; h: number; wall: string; roof: string }> = [
                { x: -220, z: -96, w: 13.5, d: 9.8, h: 6.4, wall: '#EDE5D5', roof: '#8E4332' },
                { x: -202, z: -125, w: 15.2, d: 10.6, h: 7.2, wall: '#F2ECE0', roof: '#984836' },
                { x: -187, z: -155, w: 12.2, d: 9.2, h: 4.4, wall: '#E8DFCE', roof: '#7D3B2C' },
                { x: -173, z: -184, w: 14.0, d: 10.0, h: 6.8, wall: '#EFE7D6', roof: '#924634' },
              ];
              {
                const highwayFacingYaw = Math.atan2(0.881, 0.473);
                const oppContextGroup = new THREE.Group();
                oppContextGroup.name = 'OppositeHighwayNeighborhood';
                for (let idx = 0; idx < oppositeStructures.length; idx++) {
                  const s = oppositeStructures[idx];
                  const bGroup = new THREE.Group();
                  bGroup.position.set(s.x, 0, s.z);
                  bGroup.rotation.y = highwayFacingYaw;

                  const wallMat = new THREE.MeshLambertMaterial({
                    color: nightMode ? '#74726A' : s.wall,
                    map: plasterTexture,
                  });
                  const roofMat = new THREE.MeshLambertMaterial({
                    color: nightMode ? '#52342C' : s.roof,
                    map: terracottaTexture,
                  });

                  const body = new THREE.Mesh(new THREE.BoxGeometry(s.d, s.h, s.w), wallMat);
                  body.position.y = s.h / 2;
                  body.castShadow = true;
                  body.receiveShadow = true;
                  bGroup.add(body);

                  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(s.d, s.w) * 0.76, 2.2, 4), roofMat);
                  roof.rotation.y = Math.PI / 4;
                  roof.scale.set(s.d / Math.max(s.d, s.w), 1, s.w / Math.max(s.d, s.w));
                  roof.position.y = s.h + 1.1;
                  roof.castShadow = true;
                  roof.receiveShadow = true;
                  bGroup.add(roof);

                  const canopy = new THREE.Mesh(
                    new THREE.BoxGeometry(2.2, 0.18, s.w * 0.86),
                    new THREE.MeshLambertMaterial({ color: nightMode ? '#4A5560' : '#57606A' })
                  );
                  canopy.position.set(s.d / 2 + 1.0, 2.9, 0);
                  canopy.castShadow = true;
                  bGroup.add(canopy);

                  oppContextGroup.add(bGroup);
                }
                campusGroup.add(oppContextGroup);
                addCampusMicroRealism({
                  THREE,
                  group: campusGroup,
                  oppositeStructures,
                  highwayFacingYaw,
                  nightMode,
                });
              }

              // ---- procedural trees (avenue rows, groves, boundary fringe) ----
              const plantTrees = () => {
                type PlantedTree = {
                  x: number;
                  z: number;
                  kind: 'canopyA' | 'canopyB' | 'palm' | 'filler' | 'tall' | 'umbrella';
                  scale: number;
                  height: number;
                  spread: number;
                  rotY: number;
                  shade: number;
                };
                const worldRing = (pointsM: ReadonlyArray<readonly [number, number]>) =>
                  pointsM.map(([x, northing]) => [x, -northing] as [number, number]);

                const pointInRingW = (x: number, z: number, ring: ReadonlyArray<readonly [number, number]>) => {
                  let inside = false;
                  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                    const [xi, zi] = ring[i];
                    const [xj, zj] = ring[j];
                    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
                  }
                  return inside;
                };
                const distToPolylineW = (x: number, z: number, pts: ReadonlyArray<readonly [number, number]>) => {
                  let min = Number.POSITIVE_INFINITY;
                  for (let i = 1; i < pts.length; i++) {
                    const [ax, az] = pts[i - 1];
                    const [bx, bz] = pts[i];
                    const sx = bx - ax;
                    const sz = bz - az;
                    const lenSq = sx * sx + sz * sz || 1e-9;
                    const t = Math.max(0, Math.min(1, ((x - ax) * sx + (z - az) * sz) / lenSq));
                    min = Math.min(min, Math.hypot(x - (ax + sx * t), z - (az + sz * t)));
                  }
                  return min;
                };
                const distToRingW = (x: number, z: number, ring: ReadonlyArray<readonly [number, number]>) => {
                  let min = Number.POSITIVE_INFINITY;
                  for (let i = 0; i < ring.length; i++) {
                    const [ax, az] = ring[i];
                    const [bx, bz] = ring[(i + 1) % ring.length];
                    min = Math.min(min, distToPolylineW(x, z, [[ax, az], [bx, bz]]));
                  }
                  return min;
                };

                const withBounds = <T,>(pts: ReadonlyArray<readonly [number, number]>, extra?: T) => {
                  let minX = Number.POSITIVE_INFINITY;
                  let maxX = Number.NEGATIVE_INFINITY;
                  let minZ = Number.POSITIVE_INFINITY;
                  let maxZ = Number.NEGATIVE_INFINITY;
                  for (const [px, pz] of pts) {
                    if (px < minX) minX = px;
                    if (px > maxX) maxX = px;
                    if (pz < minZ) minZ = pz;
                    if (pz > maxZ) maxZ = pz;
                  }
                  return { pts, minX, maxX, minZ, maxZ, extra };
                };

                const buildingRings = (payload.buildings ?? [])
                  .filter((b) => b.id !== 'bldg-main-gate')
                  .map((b) => withBounds(worldRing(b.polygonM)));
                const blockedAreaRings = (payload.areas ?? [])
                  .filter((a) =>
                    a.kind === 'running_track' || a.kind === 'football_pitch' || a.kind === 'parking_lot' ||
                    a.kind.includes('court') || a.kind === 'plaza_pavement' || a.kind === 'architectural_monument'
                  )
                  .map((a) => withBounds(worldRing(a.polygonM)));
                const amphiW = payload.amphi
                  ? { x: payload.amphi.centerM[0], z: -payload.amphi.centerM[1], r: payload.amphi.radius }
                  : null;
                const boundaryW = payload.boundaryM ? worldRing(payload.boundaryM) : null;

                const insideOrNearRing = (
                  x: number,
                  z: number,
                  entry: { pts: ReadonlyArray<readonly [number, number]>; minX: number; maxX: number; minZ: number; maxZ: number },
                  pad: number
                ) => {
                  if (x < entry.minX - pad || x > entry.maxX + pad || z < entry.minZ - pad || z > entry.maxZ + pad) {
                    return false;
                  }
                  return pointInRingW(x, z, entry.pts) || distToRingW(x, z, entry.pts) < pad;
                };

                const clearOfSurfaces = (x: number, z: number) => {
                  // Keep all tree trunks and crowns strictly inside the campus land boundary
                  // and within the underlying terrain slab so zero trees hang off edges.
                  if (x < -260 || x > 340 || z < -390 || z > 220) return false;
                  if (boundaryW && (!pointInRingW(x, z, boundaryW) || distToRingW(x, z, boundaryW) < 4.4)) return false;
                  for (const ring of buildingRings) {
                    if (insideOrNearRing(x, z, ring, 3.6)) return false;
                  }
                  for (const ring of blockedAreaRings) {
                    if (insideOrNearRing(x, z, ring, 1.8)) return false;
                  }
                  if (amphiW && Math.hypot(x - amphiW.x, z - amphiW.z) < amphiW.r + 4.5) return false;
                  return true;
                };
                const networkRoadsW = networkRoads.map((road) =>
                  withBounds(
                    road.pointsM.map(([mx, mn]) => [mx, -mn] as [number, number]),
                    Math.max(1.1, road.width / 2)
                  )
                );
                const clearOfRoads = (x: number, z: number, margin = 2.6) => {
                  for (const road of networkRoadsW) {
                    const pad = (road.extra ?? 1.5) + margin;
                    if (x < road.minX - pad || x > road.maxX + pad || z < road.minZ - pad || z > road.maxZ + pad) continue;
                    if (distToPolylineW(x, z, road.pts) <= pad) return false;
                  }
                  return true;
                };

                // Deterministic RNG so the campus looks the same on every load.
                let seed = 0x5fec21;
                const rand = () => {
                  seed |= 0;
                  seed = (seed + 0x6d2b79f5) | 0;
                  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
                  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
                  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
                };

                const planted: PlantedTree[] = [];
                // A coarse spatial hash keeps the 5,000-tree fill fast: every
                // proximity test only scans the candidate's own bucket and its
                // immediate neighbours instead of the whole planted array.
                const TREE_BUCKET = 8;
                const treeBuckets = new Map<string, PlantedTree[]>();
                const bucketKey = (x: number, z: number) =>
                  `${Math.floor(x / TREE_BUCKET)},${Math.floor(z / TREE_BUCKET)}`;
                const tooCloseToTree = (x: number, z: number, min: number) => {
                  const bx = Math.floor(x / TREE_BUCKET);
                  const bz = Math.floor(z / TREE_BUCKET);
                  const span = Math.max(1, Math.ceil(min / TREE_BUCKET));
                  for (let ox = -span; ox <= span; ox++) {
                    for (let oz = -span; oz <= span; oz++) {
                      const bucket = treeBuckets.get(`${bx + ox},${bz + oz}`);
                      if (!bucket) continue;
                      for (const p of bucket) {
                        if (Math.hypot(p.x - x, p.z - z) < min) return true;
                      }
                    }
                  }
                  return false;
                };
                const plantTree = (tree: PlantedTree, minDistance: number) => {
                  if (tooCloseToTree(tree.x, tree.z, minDistance)) return false;
                  planted.push(tree);
                  const key = bucketKey(tree.x, tree.z);
                  const bucket = treeBuckets.get(key);
                  if (bucket) bucket.push(tree);
                  else treeBuckets.set(key, [tree]);
                  return true;
                };

                // Lawn mix: lush tropical species kept lightweight so canvas stays fast on mobile & laptop.
                const pickLawnKind = (): PlantedTree['kind'] => {
                  const roll = rand();
                  if (roll < 0.28) return 'canopyA';
                  if (roll < 0.44) return 'canopyB';
                  if (roll < 0.68) return 'filler';
                  if (roll < 0.84) return 'umbrella';
                  if (roll < 0.94) return 'tall';
                  return 'palm';
                };

                // Avenue rows along every walk and road verge. Both sides are
                // planted at a steady spacing so the walks read as formal
                // tree-lined allees instead of a random zigzag of singles.
                for (const road of networkRoads) {
                  const pts = road.pointsM.map(([mx, mn]) => [mx, -mn] as [number, number]);
                  const verge = Math.max(1.1, road.width / 2) + 2.3;
                  const palmAvenue = /main gate|access|entrance/i.test(road.name);
                  let spacing = verge;
                  for (let i = 1; i < pts.length; i++) {
                    const [ax, az] = pts[i - 1];
                    const [bx, bz] = pts[i];
                    const dx = bx - ax;
                    const dz = bz - az;
                    const len = Math.hypot(dx, dz);
                    if (len < 0.5) continue;
                    const ux = dx / len;
                    const uz = dz / len;
                    let cursor = spacing;
                    while (cursor < len) {
                      const px = ax + ux * cursor;
                      const pz = az + uz * cursor;
                      for (const side of [-1, 1]) {
                        const tx = px - uz * verge * side;
                        const tz = pz + ux * verge * side;
                        if (!clearOfSurfaces(tx, tz) || !clearOfRoads(tx, tz, 1.0)) continue;
                        const kind: PlantedTree['kind'] = palmAvenue
                          ? 'palm'
                          : rand() < 0.5
                            ? 'canopyA'
                            : rand() < 0.6
                              ? 'canopyB'
                              : 'umbrella';
                        plantTree({
                          x: tx, z: tz,
                          kind,
                          scale: 0.94 + rand() * 0.5,
                          height: 0.9 + rand() * 0.4,
                          spread: 0.9 + rand() * 0.3,
                          rotY: rand() * Math.PI * 2,
                          shade: rand(),
                        }, 4.6);
                      }
                      cursor += 8.6 + rand() * 1.6;
                    }
                    spacing = cursor - len;
                  }
                }

                // Grove clusters across open lawns. Real campuses plant trees
                // in loose groups; a pure scatter of singles was what made the
                // old canopy read as confetti.
                if (boundaryW) {
                  const xsW = boundaryW.map((p) => p[0]);
                  const zsW = boundaryW.map((p) => p[1]);
                  const minX = Math.min(...xsW);
                  const maxX = Math.max(...xsW);
                  const minZ = Math.min(...zsW);
                  const maxZ = Math.max(...zsW);
                  let groveTries = 950;
                  let groveCount = 0;
                  while (groveTries-- > 0 && groveCount < 22) {
                    const gx = minX + rand() * (maxX - minX);
                    const gz = minZ + rand() * (maxZ - minZ);
                    if (!clearOfSurfaces(gx, gz) || !clearOfRoads(gx, gz, 4.4)) continue;
                    if (planted.some((tree) => Math.hypot(tree.x - gx, tree.z - gz) < 11)) continue;
                    const groveSize = 4 + Math.floor(rand() * 4);
                    for (let tree = 0; tree < groveSize; tree++) {
                      const angle = rand() * Math.PI * 2;
                      const radius = Math.sqrt(rand()) * (5.2 + rand() * 5.0);
                      const x = gx + Math.cos(angle) * radius;
                      const z = gz + Math.sin(angle) * radius;
                      if (!clearOfSurfaces(x, z) || !clearOfRoads(x, z, 1.8)) continue;
                      const roll = rand();
                      plantTree({
                        x, z,
                        kind: roll < 0.36 ? 'canopyA' : roll < 0.56 ? 'canopyB' : roll < 0.74 ? 'umbrella' : roll < 0.9 ? 'tall' : 'palm',
                        scale: 1.0 + rand() * 0.48,
                        height: 0.92 + rand() * 0.45,
                        spread: 1.0 + rand() * 0.32,
                        rotY: rand() * Math.PI * 2,
                        shade: rand(),
                      }, 4.8);
                    }
                    groveCount += 1;
                  }

                  // Boundary fringe strictly inside the campus property wall using the true
                  // inward normal of each boundary segment so no tree hangs outside the land.
                  for (let rank = 0; rank < 2; rank++) {
                    const inset = 5.4 + rank * 6.0;
                    for (let i = 0; i < boundaryW.length; i++) {
                      const [ax, az] = boundaryW[i];
                      const [bx, bz] = boundaryW[(i + 1) % boundaryW.length];
                      const segLen = Math.hypot(bx - ax, bz - az);
                      if (segLen < 8) continue;
                      const midX = (ax + bx) / 2;
                      const midZ = (az + bz) / 2;
                      const perpX = -(bz - az) / segLen;
                      const perpZ = (bx - ax) / segLen;
                      const sign = pointInRingW(midX + perpX * 2.5, midZ + perpZ * 2.5, boundaryW) ? 1 : -1;
                      const inwardX = perpX * sign;
                      const inwardZ = perpZ * sign;
                      const steps = Math.max(1, Math.floor(segLen / 11));
                      for (let s = 0; s < steps; s++) {
                        const t = (s + 0.35 + (rank % 2) * 0.4) / steps;
                        const px = ax + (bx - ax) * t;
                        const pz = az + (bz - az) * t;
                        const tx = px + inwardX * inset;
                        const tz = pz + inwardZ * inset;
                        if (!clearOfSurfaces(tx, tz) || !clearOfRoads(tx, tz, 2.0)) continue;
                        plantTree({
                          x: tx, z: tz,
                          kind: rand() < 0.32 ? 'palm' : rand() < 0.56 ? 'canopyA' : rand() < 0.78 ? 'canopyB' : 'tall',
                          scale: 0.96 + rand() * 0.46,
                          height: 0.92 + rand() * 0.42,
                          spread: 0.95 + rand() * 0.3,
                          rotY: rand() * Math.PI * 2,
                          shade: rand(),
                        }, 6.2);
                      }
                    }
                  }

                  // Balanced lawn forest inside campus bounds (~600 trees inside campus)
                  const fillStepX = 14.0;
                  const fillStepZ = 13.5;
                  for (let gz = minZ + 5; gz <= maxZ - 5; gz += fillStepZ) {
                    for (let gx = minX + 5; gx <= maxX - 5; gx += fillStepX) {
                      const x = gx + (rand() - 0.5) * 3.8;
                      const z = gz + (rand() - 0.5) * 3.8;
                      if (!clearOfSurfaces(x, z) || !clearOfRoads(x, z, 1.5)) continue;
                      plantTree({
                        x, z,
                        kind: pickLawnKind(),
                        scale: 1.0 + rand() * 0.54,
                        height: 0.88 + rand() * 0.55,
                        spread: 1.04 + rand() * 0.36,
                        rotY: rand() * Math.PI * 2,
                        shade: rand(),
                      }, 7.2);
                    }
                  }

                  // Fill all unfilled spaces outside the college campus boundary evenly
                  // on flat ground, except Main Gate highway corridor and the 4 opposite buildings.
                  const rawRoadsW = (payload.roads ?? []).map((road) =>
                    withBounds(
                      road.pointsM.map(([mx, mn]) => [mx, -mn] as [number, number]),
                      Math.max(1.6, (road.width ?? 3) / 2) + 5.2
                    )
                  );
                  const outerMinX = -258;
                  const outerMaxX = 338;
                  const outerMinZ = -345;
                  const outerMaxZ = 216;
                  const outerStep = lowTierDevice ? 22.5 : 19.5;
                  const maxPlanted = lowTierDevice ? 700 : 1020;
                  for (let gz = outerMinZ; gz <= outerMaxZ; gz += outerStep) {
                    for (let gx = outerMinX; gx <= outerMaxX; gx += outerStep) {
                      if (planted.length >= maxPlanted) break;
                      const x = gx + (rand() - 0.5) * 5.2;
                      const z = gz + (rand() - 0.5) * 5.2;
                      if (x < outerMinX || x > outerMaxX || z < outerMinZ || z > outerMaxZ) continue;
                      if (pointInRingW(x, z, boundaryW) || distToRingW(x, z, boundaryW) < 4.5) continue;
                      // Keep Main Gate & Solapur-Mangalore Highway entrance open
                      if (Math.hypot(x + 158, z + 120) < 28) continue;
                      // Clear the 4 opposite-highway neighborhood buildings & their frontage apron
                      if (oppositeStructures.some((s) => Math.hypot(x - s.x, z - s.z) < 13.5)) continue;
                      if (buildingRings.some((ring) => insideOrNearRing(x, z, ring, 3.6))) continue;
                      if (blockedAreaRings.some((ring) => insideOrNearRing(x, z, ring, 2.0))) continue;
                      if (rawRoadsW.some((road) => {
                        const c = road.extra ?? 6.8;
                        return x >= road.minX - c && x <= road.maxX + c && z >= road.minZ - c && z <= road.maxZ + c && distToPolylineW(x, z, road.pts) < c;
                      })) continue;
                      const roll = rand();
                      plantTree({
                        x, z,
                        kind: roll < 0.52 ? 'filler' : roll < 0.7 ? 'tall' : roll < 0.86 ? 'umbrella' : 'palm',
                        scale: 1.15 + rand() * 0.58,
                        height: 0.92 + rand() * 0.6,
                        spread: 1.15 + rand() * 0.4,
                        rotY: rand() * Math.PI * 2,
                        shade: rand(),
                      }, lowTierDevice ? 12.2 : 11.2);
                    }
                  }
                }

                const canopyATrees = planted.filter((p) => p.kind === 'canopyA');
                const canopyBTrees = planted.filter((p) => p.kind === 'canopyB');
                const palmTrees = planted
                  .filter((p) => p.kind === 'palm')
                  .map((tree) => ({
                    ...tree,
                    // Slimmer palms: the shared instance scale was turning the
                    // frond star into a 7 m-wide umbrella.
                    spread: tree.spread * 0.62,
                    height: tree.height * 0.86,
                  }));
                const fillerTrees = planted.filter((p) => p.kind === 'filler');
                const tallTrees = planted.filter((p) => p.kind === 'tall');
                const umbrellaTrees = planted.filter((p) => p.kind === 'umbrella');

                // Organic crown shaping. A perfectly smooth ellipsoid reads as
                // a balloon at every zoom level; modulating each vertex by a
                // cheap sine field gives the crown a clumped, leafy silhouette.
                const deformCrown = (geometry: THREE_NS.BufferGeometry, amount: number, phase: number) => {
                  const position = geometry.getAttribute('position');
                  for (let index = 0; index < position.count; index++) {
                    const x = position.getX(index);
                    const y = position.getY(index);
                    const z = position.getZ(index);
                    const noise =
                      Math.sin(x * 2.7 + phase) * 0.5 +
                      Math.sin(y * 4.1 + z * 2.3 + phase * 1.9) * 0.32 +
                      Math.sin(z * 6.7 - x * 3.9 + phase * 2.6) * 0.18;
                    const factor = 1 + noise * amount;
                    position.setXYZ(index, x * factor, y * (1 + noise * amount * 0.55), z * factor);
                  }
                  position.needsUpdate = true;
                  geometry.computeVertexNormals();
                };

                // A baked vertical gradient darkens the underside of each
                // crown and catches the light on top, so canopies have volume
                // even when the sun is behind them. Instance colours still
                // multiply on top for per-tree variation.
                const shadeCanopyVertices = (geometry: THREE_NS.BufferGeometry) => {
                  const position = geometry.getAttribute('position');
                  let minY = Number.POSITIVE_INFINITY;
                  let maxY = Number.NEGATIVE_INFINITY;
                  for (let index = 0; index < position.count; index++) {
                    const y = position.getY(index);
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                  }
                  const span = Math.max(1, maxY - minY);
                  const colors = new Float32Array(position.count * 3);
                  for (let index = 0; index < position.count; index++) {
                    const x = position.getX(index);
                    const y = position.getY(index);
                    const z = position.getZ(index);
                    const t = (y - minY) / span;
                    const clump = Math.sin(x * 1.9 + z * 2.3) * 0.05 + Math.cos(y * 2.7) * 0.03;
                    const brightness = Math.max(0.5, Math.min(1.12, 0.56 + t * 0.5 + clump));
                    colors[index * 3] = brightness;
                    colors[index * 3 + 1] = brightness;
                    colors[index * 3 + 2] = brightness * 0.96;
                  }
                  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
                };

                // Species A: broad rain tree - thick tapering trunk with
                // branches that reach into a wide, flat-bottomed, irregular
                // crown built from many overlapping lobes (not one blob).
                const treeATrunkParts: THREE_NS.BufferGeometry[] = [];
                const trunkA = new THREE.CylinderGeometry(0.18, 0.36, 3.1, 4, 1, true);
                trunkA.translate(0, 1.55, 0);
                treeATrunkParts.push(trunkA);
                for (let branch = 0; branch < 2; branch++) {
                  const branchGeometry = new THREE.CylinderGeometry(0.05, 0.12, 1.7, 4, 1, true);
                  branchGeometry.translate(0, 0.85, 0);
                  branchGeometry.rotateZ(0.58 + branch * 0.22);
                  branchGeometry.rotateY((branch / 2) * Math.PI * 2 + 0.4);
                  branchGeometry.translate(0, 2.35, 0);
                  treeATrunkParts.push(branchGeometry);
                }
                const trunkAGeometry = mergeGeometries(treeATrunkParts);
                if (!trunkAGeometry) return;
                // Detail 0 (20 tris/lobe) preserves full organic cluster silhouette at ~1/3 vertex cost.
                const lobeUnitA = new THREE.IcosahedronGeometry(1, 0);
                const crownAParts: THREE_NS.BufferGeometry[] = [];
                const mainA = lobeUnitA.clone();
                mainA.scale(2.8, 1.48, 2.8);
                mainA.translate(0.15, 4.15, -0.1);
                crownAParts.push(mainA);
                const subA = lobeUnitA.clone();
                subA.scale(1.55, 1.12, 1.55);
                subA.translate(-1.35, 3.55, 0.85);
                crownAParts.push(subA);
                const crownAGeometry = mergeGeometries(crownAParts);
                if (!crownAGeometry) return;
                deformCrown(crownAGeometry, 0.14, 1.7);
                shadeCanopyVertices(crownAGeometry);

                // Species B: upright tree (2 lobes = 40 tris)
                const trunkBGeometry = new THREE.CylinderGeometry(0.13, 0.27, 3.9, 4, 1, true);
                trunkBGeometry.translate(0, 1.95, 0);
                const lobeUnitB = new THREE.IcosahedronGeometry(1, 0);
                const crownBParts: THREE_NS.BufferGeometry[] = [];
                const bStack = [
                  { y: 4.15, size: 1.62, x: 0.0, z: 0.0 },
                  { y: 5.3, size: 1.15, x: -0.22, z: 0.2 },
                ];
                for (const layer of bStack) {
                  const lobeGeometry = lobeUnitB.clone();
                  lobeGeometry.scale(layer.size, layer.size * 0.96, layer.size);
                  lobeGeometry.translate(layer.x, layer.y, layer.z);
                  crownBParts.push(lobeGeometry);
                }
                const crownBGeometry = mergeGeometries(crownBParts);
                if (!crownBGeometry) return;
                deformCrown(crownBGeometry, 0.1, 3.4);
                shadeCanopyVertices(crownBGeometry);

                // Palm: lightweight curved 2-segment trunk + 5 arched blade fronds (~32 tris total).
                const palmTrunkLow = new THREE.CylinderGeometry(0.14, 0.22, 2.1, 4, 1, true);
                palmTrunkLow.translate(0, 1.05, 0);
                const palmTrunkTop = new THREE.CylinderGeometry(0.09, 0.14, 2.0, 4, 1, true);
                palmTrunkTop.rotateZ(0.09);
                palmTrunkTop.translate(-0.08, 3.0, 0);
                const palmTrunkGeometry = mergeGeometries([palmTrunkLow, palmTrunkTop]);
                if (!palmTrunkGeometry) return;
                const palmParts: THREE_NS.BufferGeometry[] = [];
                const bladePositions = new Float32Array([
                  0, 0, 0,  -0.22, 0.34, 0.85,  0.22, 0.34, 0.85,
                  -0.22, 0.34, 0.85,  0, -0.42, 2.05,  0.22, 0.34, 0.85,
                ]);
                const bladeUvs = new Float32Array([
                  0.5, 0.0,  0.15, 0.45,  0.85, 0.45,
                  0.15, 0.45,  0.5, 1.0,  0.85, 0.45,
                ]);
                for (let frond = 0; frond < 5; frond++) {
                  const angle = (frond / 5) * Math.PI * 2 + (frond % 2) * 0.18;
                  const frondGeometry = new THREE.BufferGeometry();
                  frondGeometry.setAttribute('position', new THREE.BufferAttribute(bladePositions.slice(), 3));
                  frondGeometry.setAttribute('uv', new THREE.BufferAttribute(bladeUvs.slice(), 2));
                  frondGeometry.computeVertexNormals();
                  frondGeometry.rotateX((frond % 3) * 0.06);
                  frondGeometry.rotateY(angle);
                  frondGeometry.translate(-0.14, 3.92, 0);
                  palmParts.push(frondGeometry);
                }
                const spearRaw = new THREE.ConeGeometry(0.09, 0.95, 4);
                const spear = spearRaw.toNonIndexed();
                spearRaw.dispose();
                spear.translate(-0.14, 4.28, 0);
                palmParts.push(spear);
                const palmCrownGeometry = mergeGeometries(palmParts);
                if (!palmCrownGeometry) return;

                // Species C: ultra-light filler tree (1 deformed icosahedron = 20 tris).
                const fillerTrunkGeometry = new THREE.CylinderGeometry(0.14, 0.3, 3.2, 4, 1, true);
                fillerTrunkGeometry.translate(0, 1.6, 0);
                const fillerCrownGeometry = new THREE.IcosahedronGeometry(1, 0);
                fillerCrownGeometry.scale(2.55, 1.65, 2.55);
                fillerCrownGeometry.translate(0, 3.75, 0);
                deformCrown(fillerCrownGeometry, 0.16, 5.6);
                shadeCanopyVertices(fillerCrownGeometry);

                // Species D: tall columnar tree (1 deformed icosahedron = 20 tris).
                const tallTrunkGeometry = new THREE.CylinderGeometry(0.13, 0.3, 4.8, 4, 1, true);
                tallTrunkGeometry.translate(0, 2.4, 0);
                const tallCrownGeometry = new THREE.IcosahedronGeometry(1, 0);
                tallCrownGeometry.scale(1.68, 3.15, 1.68);
                tallCrownGeometry.translate(0, 6.2, 0);
                deformCrown(tallCrownGeometry, 0.14, 7.4);
                shadeCanopyVertices(tallCrownGeometry);

                // Species E: umbrella tree (1 deformed icosahedron = 20 tris).
                const umbrellaTrunkGeometry = new THREE.CylinderGeometry(0.16, 0.34, 3.6, 4, 1, true);
                umbrellaTrunkGeometry.translate(0, 1.8, 0);
                const umbrellaCrownGeometry = new THREE.IcosahedronGeometry(1, 0);
                umbrellaCrownGeometry.scale(3.65, 0.92, 3.65);
                umbrellaCrownGeometry.translate(0, 4.58, 0);
                deformCrown(umbrellaCrownGeometry, 0.14, 9.2);
                shadeCanopyVertices(umbrellaCrownGeometry);

                // Discrete shade bands instead of one base colour with tiny
                // jitter. From far away the old trees collapsed into a single
                // green mass; separating deep forest, blue-green, mid,
                // yellow-green and light lime keeps individual crowns legible
                // while staying muted enough to read as real vegetation.
                // Authentic coastal Karnataka tropical foliage shades: deep jackfruit
                // evergreen, mango canopy green, olive rain-tree and warm bronze-green
                // accents replace bright cartoon lime tones.
                const canopyShades = [
                  { h: 0.31, s: 0.44, l: 0.14 },
                  { h: 0.34, s: 0.42, l: 0.17 },
                  { h: 0.29, s: 0.41, l: 0.2 },
                  { h: 0.36, s: 0.34, l: 0.22 },
                  { h: 0.32, s: 0.4, l: 0.25 },
                  { h: 0.27, s: 0.42, l: 0.27 },
                  { h: 0.33, s: 0.36, l: 0.3 },
                  { h: 0.24, s: 0.42, l: 0.31 },
                  { h: 0.28, s: 0.38, l: 0.33 },
                  { h: 0.22, s: 0.38, l: 0.35 },
                ];
                const palmShades = [
                  { h: 0.29, s: 0.46, l: 0.18 },
                  { h: 0.32, s: 0.42, l: 0.21 },
                  { h: 0.26, s: 0.45, l: 0.24 },
                  { h: 0.34, s: 0.38, l: 0.26 },
                  { h: 0.24, s: 0.44, l: 0.28 },
                  { h: 0.3, s: 0.42, l: 0.31 },
                ];
                const trunkShades = [
                  { h: 0.08, s: 0.28, l: 0.2 },
                  { h: 0.09, s: 0.26, l: 0.25 },
                  { h: 0.07, s: 0.22, l: 0.3 },
                  { h: 0.1, s: 0.18, l: 0.34 },
                ];
                const palmTrunkShades = [
                  { h: 0.09, s: 0.22, l: 0.28 },
                  { h: 0.1, s: 0.18, l: 0.34 },
                  { h: 0.08, s: 0.2, l: 0.39 },
                ];

                const trunkMaterial = new THREE.MeshLambertMaterial({});
                const palmTrunkMaterial = new THREE.MeshLambertMaterial({});
                const crownMaterial = new THREE.MeshLambertMaterial({
                  map: foliageTexture,
                  vertexColors: true,
                });
                const palmFrondMaterial = new THREE.MeshLambertMaterial({
                  map: foliageTexture,
                });

                const addInstancedForest = (
                  trees: PlantedTree[],
                  geometry: THREE_NS.BufferGeometry,
                  material: THREE_NS.Material,
                  shades: ReadonlyArray<{ h: number; s: number; l: number }>,
                  yOffset: number,
                  castShadow = false,
                  receiveShadow = false
                ) => {
                  if (trees.length === 0) return;
                  const mesh = new THREE.InstancedMesh(geometry, material, trees.length);
                  const matrix = new THREE.Matrix4();
                  const quaternion = new THREE.Quaternion();
                  const upAxis = new THREE.Vector3(0, 1, 0);
                  const position = new THREE.Vector3();
                  const scaleVector = new THREE.Vector3();
                  const color = new THREE.Color();
                  trees.forEach((tree, index) => {
                    position.set(tree.x, yOffset, tree.z);
                    quaternion.setFromAxisAngle(upAxis, tree.rotY);
                    scaleVector.set(
                      tree.scale * tree.spread,
                      tree.scale * tree.height,
                      tree.scale * tree.spread
                    );
                    matrix.compose(position, quaternion, scaleVector);
                    mesh.setMatrixAt(index, matrix);
                    const shade = shades[Math.min(shades.length - 1, Math.floor(tree.shade * shades.length))];
                    color.setHSL(shade.h, shade.s, shade.l);
                    mesh.setColorAt(index, color);
                  });
                  mesh.instanceMatrix.needsUpdate = true;
                  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
                  mesh.castShadow = castShadow;
                  mesh.receiveShadow = receiveShadow;
                  mesh.frustumCulled = false;
                  mesh.name = 'CampusTrees';
                  campusGroup.add(mesh);
                };

                addInstancedForest(canopyATrees, trunkAGeometry, trunkMaterial, trunkShades, 0);
                addInstancedForest(canopyATrees, crownAGeometry, crownMaterial, canopyShades, 0);
                addInstancedForest(canopyBTrees, trunkBGeometry, trunkMaterial, trunkShades, 0);
                addInstancedForest(canopyBTrees, crownBGeometry, crownMaterial, canopyShades.slice(2), 0);
                addInstancedForest(palmTrees, palmTrunkGeometry, palmTrunkMaterial, palmTrunkShades, 0);
                addInstancedForest(palmTrees, palmCrownGeometry, palmFrondMaterial, palmShades, 0);
                addInstancedForest(fillerTrees, fillerTrunkGeometry, trunkMaterial, trunkShades, 0);
                addInstancedForest(fillerTrees, fillerCrownGeometry, crownMaterial, canopyShades, 0);
                addInstancedForest(tallTrees, tallTrunkGeometry, trunkMaterial, trunkShades, 0);
                addInstancedForest(tallTrees, tallCrownGeometry, crownMaterial, canopyShades.slice(0, 6), 0);
                addInstancedForest(umbrellaTrees, umbrellaTrunkGeometry, trunkMaterial, trunkShades, 0);
                addInstancedForest(umbrellaTrees, umbrellaCrownGeometry, crownMaterial, canopyShades.slice(3, 9), 0);

                // Boundary wall on the audience side of the amphi: two arcs
                // beside the open bowl with a central entry gap, set outside
                // the seating ring (r 22.6 m) so it never crosses the stage,
                // terraces, or aisles.
                if (payload.amphi) {
                  const amphiX = payload.amphi.centerM[0];
                  const amphiZ = -payload.amphi.centerM[1];
                  const stageDeg = payload.amphi.stageDirDeg ?? 52.4;
                  const frontDeg = stageDeg + 180;
                  const wallRadius = 22.6;
                  const wallMaterial = new THREE.MeshLambertMaterial({
                    color: nightMode ? '#8D887B' : '#CFC8B6',
                  });
                  const wallParts: THREE_NS.BufferGeometry[] = [];
                  const buildWallArc = (fromDeg: number, toDeg: number) => {
                    const steps = Math.max(2, Math.ceil((toDeg - fromDeg) / 4));
                    const arcRadians = ((toDeg - fromDeg) * Math.PI) / 180;
                    const segmentLength = (wallRadius * arcRadians) / steps + 0.12;
                    for (let step = 0; step < steps; step++) {
                      const midDeg = fromDeg + ((toDeg - fromDeg) * (step + 0.5)) / steps;
                      const midRad = (midDeg * Math.PI) / 180;
                      const segment = new THREE.BoxGeometry(segmentLength, 1.9, 0.42);
                      segment.rotateY(midRad + Math.PI / 2);
                      segment.translate(
                        amphiX + Math.cos(midRad) * wallRadius,
                        0.95,
                        amphiZ - Math.sin(midRad) * wallRadius
                      );
                      wallParts.push(segment);
                    }
                  };
                  buildWallArc(frontDeg - 78, frontDeg - 9);
                  buildWallArc(frontDeg + 9, frontDeg + 78);
                  const wallGeometry = mergeGeometries(wallParts);
                  if (wallGeometry) {
                    const wall = new THREE.Mesh(wallGeometry, wallMaterial);
                    wall.name = 'Josarena_BoundaryWall';
                    wall.castShadow = true;
                    wall.receiveShadow = true;
                    campusGroup.add(wall);
                  }
                  for (const side of [-1, 1]) {
                    const gapRad = ((frontDeg + side * 9) * Math.PI) / 180;
                    const pillar = new THREE.Mesh(
                      new THREE.BoxGeometry(0.95, 2.25, 0.95),
                      new THREE.MeshLambertMaterial({ color: nightMode ? '#9A9486' : '#DDD6C4' })
                    );
                    pillar.position.set(
                      amphiX + Math.cos(gapRad) * wallRadius,
                      1.12,
                      amphiZ - Math.sin(gapRad) * wallRadius
                    );
                    pillar.castShadow = true;
                    pillar.receiveShadow = true;
                    campusGroup.add(pillar);
                  }
                }
              };
              sceneStateRef.current?.requestRender?.(true);
              window.setTimeout(() => {
                if (disposed) return;
                plantTrees();
                mergeStaticMeshesByMaterial(campusGroup, new Set([staticBuildingsGroup]));
                sceneStateRef.current?.markShadowDirty?.();
                sceneStateRef.current?.requestRender?.(true);
              }, 0);
            })
            .catch(() => undefined);
          const arenaCenter = toCampusMeters(74.899424, 12.911408);
          const arenaGroup = new THREE.Group();
          arenaGroup.name = 'Josarena_Relocated_Amphitheatre';
          const stageAngle = (52.4 * Math.PI) / 180;
          const arcSpan = (230 * Math.PI) / 180;
          const arcStart = stageAngle + Math.PI - arcSpan / 2;
          const arcEnd = stageAngle + Math.PI + arcSpan / 2;
          const stoneMaterial = new THREE.MeshLambertMaterial({
            color: nightMode ? '#B7B0A2' : '#D9D5CA',
            emissive: nightMode ? '#383126' : '#000000',
            emissiveIntensity: nightMode ? 0.13 : 0,
            side: THREE.DoubleSide,
          });
          const grassMaterial = new THREE.MeshLambertMaterial({
            color: nightMode ? '#245A35' : '#348448',
            side: THREE.DoubleSide,
          });
          const makeAnnularSector = (inner: number, outer: number, start: number, end: number) => {
            const shape = new THREE.Shape();
            shape.absarc(0, 0, outer, start, end, false);
            shape.lineTo(inner * Math.cos(end), inner * Math.sin(end));
            shape.absarc(0, 0, inner, end, start, true);
            shape.closePath();
            return shape;
          };
          const addHorizontalSector = (name: string, shape: THREE_NS.Shape, height: number, y: number, material: THREE_NS.Material) => {
            const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 14 });
            geometry.rotateX(-Math.PI / 2);
            const mesh = new THREE.Mesh(geometry, material);
            mesh.name = name;
            mesh.position.set(arenaCenter[0], y, arenaCenter[1]);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            arenaGroup.add(mesh);
            return mesh;
          };

          // The audience bowl is open toward its paved entry, with low grass terraces,
          // pale stone risers, and three broad aisles that lead toward the stage.
          const tiers = 7;
          const innerRadius = 9.8;
          const outerRadius = 20.4;
          const tierWidth = (outerRadius - innerRadius) / tiers;
          const tierRise = 0.38;
          for (let tier = 0; tier < tiers; tier++) {
            const inner = innerRadius + tier * tierWidth;
            const outer = inner + tierWidth;
            const baseY = 0.12 + tier * tierRise;
            addHorizontalSector(`Josarena_StoneTier_${tier}`, makeAnnularSector(inner, outer, arcStart, arcEnd), 0.3, baseY, stoneMaterial);
            addHorizontalSector(
              `Josarena_GrassSeat_${tier}`,
              makeAnnularSector(inner + 0.22, outer - 0.34, arcStart, arcEnd),
              0.055,
              baseY + 0.31,
              grassMaterial
            );
            addHorizontalSector(
              `Josarena_StoneTread_${tier}`,
              makeAnnularSector(outer - 0.31, outer - 0.04, arcStart, arcEnd),
              0.055,
              baseY + 0.31,
              stoneMaterial
            );

            for (const offset of [-0.48, 0, 0.48]) {
              const aisleAngle = stageAngle + Math.PI + offset * arcSpan / 2;
              const halfAtInner = 0.82 / inner;
              const halfAtOuter = 0.82 / outer;
              const aisleShape = new THREE.Shape();
              aisleShape.moveTo(inner * Math.cos(aisleAngle - halfAtInner), inner * Math.sin(aisleAngle - halfAtInner));
              aisleShape.lineTo(outer * Math.cos(aisleAngle - halfAtOuter), outer * Math.sin(aisleAngle - halfAtOuter));
              aisleShape.lineTo(outer * Math.cos(aisleAngle + halfAtOuter), outer * Math.sin(aisleAngle + halfAtOuter));
              aisleShape.lineTo(inner * Math.cos(aisleAngle + halfAtInner), inner * Math.sin(aisleAngle + halfAtInner));
              aisleShape.closePath();
              addHorizontalSector(`Josarena_StoneAisle_${tier}_${offset}`, aisleShape, 0.075, baseY + 0.32, stoneMaterial);
            }
          }

          // A matching curved retaining wall and an upper stone promenade finish the bowl.
          addHorizontalSector(
            'Josarena_CurvedRetainingWall',
            makeAnnularSector(outerRadius - 0.55, outerRadius, arcStart, arcEnd),
            1.35,
            0.12,
            stoneMaterial
          );
          addHorizontalSector(
            'Josarena_UpperPromenade',
            makeAnnularSector(outerRadius + 0.08, outerRadius + 3.05, arcStart, arcEnd),
            0.16,
            0.1,
            stoneMaterial
          );
          const entryHalf = 5.3;
          const entryInner = outerRadius + 2.9;
          const entryOuter = outerRadius + 10.5;
          const entryShape = new THREE.Shape();
          entryShape.moveTo(entryInner * Math.cos(stageAngle - entryHalf / entryInner), entryInner * Math.sin(stageAngle - entryHalf / entryInner));
          entryShape.lineTo(entryOuter * Math.cos(stageAngle - entryHalf / entryOuter), entryOuter * Math.sin(stageAngle - entryHalf / entryOuter));
          entryShape.lineTo(entryOuter * Math.cos(stageAngle + entryHalf / entryOuter), entryOuter * Math.sin(stageAngle + entryHalf / entryOuter));
          entryShape.lineTo(entryInner * Math.cos(stageAngle + entryHalf / entryInner), entryInner * Math.sin(stageAngle + entryHalf / entryInner));
          entryShape.closePath();
          addHorizontalSector('Josarena_PavedEntry', entryShape, 0.12, 0.11, stoneMaterial);

          // The stage is a broad paved semicircle with a curved stone backdrop, not a box.
          const stageX = Math.cos(stageAngle) * 5.0;
          const stageNorthing = Math.sin(stageAngle) * 5.0;
          const stageShape = new THREE.Shape();
          const stageStart = stageAngle + Math.PI / 2;
          const stageEnd = stageAngle + Math.PI * 1.5;
          stageShape.absarc(0, 0, 4.7, stageStart, stageEnd, false);
          stageShape.lineTo(4.7 * Math.cos(stageStart), 4.7 * Math.sin(stageStart));
          stageShape.closePath();
          const stageGeometry = new THREE.ExtrudeGeometry(stageShape, { depth: 0.24, bevelEnabled: false, curveSegments: 18 });
          stageGeometry.rotateX(-Math.PI / 2);
          const stage = new THREE.Mesh(stageGeometry, stoneMaterial);
          stage.name = 'Josarena_SemicircularStage';
          stage.position.set(arenaCenter[0] + stageX, 0.16, arenaCenter[1] - stageNorthing);
          stage.castShadow = true;
          stage.receiveShadow = true;
          arenaGroup.add(stage);
          const stageBack = new THREE.Mesh(
            new THREE.TorusGeometry(4.85, 0.28, 6, 20, Math.PI),
            new THREE.MeshLambertMaterial({ color: '#B7A88E', side: THREE.DoubleSide })
          );
          stageBack.rotation.x = Math.PI / 2;
          stageBack.rotation.y = Math.PI / 2 - stageAngle;
          stageBack.position.set(arenaCenter[0] + stageX, 1.02, arenaCenter[1] - stageNorthing);
          arenaGroup.add(stageBack);
          campusGroup.add(arenaGroup);
          setGlbReady(true);
          sceneStateRef.current?.markShadowDirty?.();
          sceneStateRef.current?.requestRender?.(true);
        },
        undefined,
        () => {
          const plane = new THREE.Mesh(
            new THREE.PlaneGeometry(420, 420),
            new THREE.MeshLambertMaterial({ color: isDark ? '#111827' : '#DDE5D9' })
          );
          plane.rotation.x = -Math.PI / 2;
          plane.receiveShadow = true;
          campusGroup.add(plane);
          setGlbReady(true);
          sceneStateRef.current?.requestRender?.(true);
        }
      );

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      const groundPickPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -2.5);
      const groundPickPoint = new THREE.Vector3();
      let downPos = { x: 0, y: 0 };

      const pointInRing2D = (x: number, z: number, ring: Array<[number, number]>): boolean => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, zi] = ring[i];
          const [xj, zj] = ring[j];
          if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
            inside = !inside;
          }
        }
        return inside;
      };

      const onPointerDown = (e: PointerEvent) => {
        downPos = { x: e.clientX, y: e.clientY };
      };
      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
        const state = sceneStateRef.current;
        if (!state) return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, state.camera);
        const hits = raycaster.intersectObjects(state.interactiveMeshes, false);
        const hit = hits[0]?.object;
        if (hit) {
          const { kind, id, pinPlaceIds } = hit.userData as {
            kind?: string;
            id?: string;
            pinPlaceIds?: string[];
          };
          if (kind === 'building' && id) callbacksRef.current.onSelectBuilding(id);
          if (kind === 'place') {
            const instId = hits[0]?.instanceId;
            const resolvedId = typeof instId === 'number' && pinPlaceIds ? pinPlaceIds[instId] : id;
            if (resolvedId) callbacksRef.current.onSelectPlace(resolvedId);
          }
          if (kind === 'room' && id) callbacksRef.current.onSelectRoom(id);
          return;
        }
        if (raycaster.ray.intersectPlane(groundPickPlane, groundPickPoint)) {
          for (const poly of state.staticBuildingPolys) {
            if (pointInRing2D(groundPickPoint.x, groundPickPoint.z, poly.ring)) {
              callbacksRef.current.onSelectBuilding(poly.id);
              return;
            }
          }
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const projVec = new THREE.Vector3();
      const prevCamPos = new THREE.Vector3();
      const prevTargetPos = new THREE.Vector3();
      let cachedW = w;
      let cachedH = h;
      let labelsDirty = true;
      let lastLabelSyncMs = 0;
      let settleFrames = 2;
      let renderQueued = false;
      let inRenderFrame = false;
      const labelStyleCache = new Map<string, string>();

      const syncLabels = (force = false) => {
        const st = sceneStateRef.current;
        if (!st || !cachedW || !cachedH) return;
        const now = performance.now();
        if (!force && now - lastLabelSyncMs < 48) return;
        lastLabelSyncMs = now;
        labelsDirty = false;

        const cw = cachedW;
        const ch = cachedH;
        const leftGuard = leftInsetRef.current > 0 ? leftInsetRef.current + 52 : 46;
        const isOccluded = (anchorId: string, pos: THREE_NS.Vector3): boolean => {
          const dx = pos.x - camera.position.x;
          const dy = pos.y - camera.position.y;
          const dz = pos.z - camera.position.z;
          for (const box of st.buildingOccluders) {
            if (box.id === anchorId) continue;
            let tmin = 0.05;
            let tmax = 0.92;
            const checkAxis = (orig: number, dir: number, minB: number, maxB: number) => {
              if (Math.abs(dir) < 1e-6) return orig >= minB && orig <= maxB;
              let t1 = (minB - orig) / dir;
              let t2 = (maxB - orig) / dir;
              if (t1 > t2) [t1, t2] = [t2, t1];
              tmin = Math.max(tmin, t1);
              tmax = Math.min(tmax, t2);
              return tmin <= tmax;
            };
            if (
              checkAxis(camera.position.x, dx, box.minX, box.maxX) &&
              checkAxis(camera.position.y, dy, box.minY, box.maxY) &&
              checkAxis(camera.position.z, dz, box.minZ, box.maxZ)
            ) {
              return true;
            }
          }
          return false;
        };

        const projected: Array<{
          id: string;
          title: string;
          subtitle?: string;
          kind: ProjectedLabel['kind'];
          selected?: boolean;
          x: number;
          y: number;
          visible: boolean;
        }> = [];
        for (const a of st.anchorMeta) {
          projVec.copy(a.pos).project(camera);
          const x = Math.round(((projVec.x + 1) / 2) * cw);
          const y = Math.round(((-projVec.y + 1) / 2) * ch);
          const nearEdge = x < leftGuard || x > cw - 52 || y < 32 || y > ch - 28;
          // Run heavy box-ray occlusion checks only when camera settles (force) to keep drag 60 FPS.
          const occluded = force && !a.selected && a.kind !== 'room' && isOccluded(a.id, a.pos);
          const visible =
            projVec.z < 1 &&
            projVec.x > -1.02 &&
            projVec.x < 1.02 &&
            projVec.y > -1.02 &&
            projVec.y < 1.02 &&
            ((!nearEdge && !occluded) || Boolean(a.selected));
          projected.push({
            id: a.id,
            title: a.title,
            subtitle: a.subtitle,
            kind: a.kind,
            selected: a.selected,
            x,
            y,
            visible,
          });
        }

        const labelPriority = (l: (typeof projected)[number]) =>
          l.selected ? 0 : HERO_BLOCK_CODES[l.id] ? 1 : l.kind === 'building' ? 2 : l.kind === 'place' ? 3 : 4;
        const ordered = projected.filter((l) => l.visible).sort((a, b) => labelPriority(a) - labelPriority(b));
        const accepted: Array<{ id: string; x0: number; x1: number; y0: number; y1: number }> = [];
        const shownIds = new Set<string>();
        for (const label of ordered) {
          const isHero = Boolean(HERO_BLOCK_CODES[label.id]);
          const w = Math.max(isHero ? 112 : 84, label.title.length * 7.4 + (isHero ? 38 : 22));
          const h = label.subtitle && !isHero ? 34 : 28;
          const x0 = label.x - w / 2 - 6;
          const x1 = label.x + w / 2 + 6;
          const y0 = label.y - h - 4;
          const y1 = label.y + 4;
          const collides = accepted.some((other) => x0 < other.x1 && x1 > other.x0 && y0 < other.y1 && y1 > other.y0);
          if (!collides || label.selected) {
            accepted.push({ id: label.id, x0, x1, y0, y1 });
            shownIds.add(label.id);
          }
        }

        for (const item of projected) {
          const el = labelDomRefs.current.get(item.id);
          if (!el) continue;
          const nextKey = shownIds.has(item.id) ? `${item.x},${item.y}` : 'none';
          if (labelStyleCache.get(item.id) === nextKey) continue;
          labelStyleCache.set(item.id, nextKey);
          if (shownIds.has(item.id)) {
            el.style.display = '';
            el.style.transform = `translate3d(${item.x}px,${item.y}px,0) translate(-50%,-100%)`;
          } else {
            el.style.display = 'none';
          }
        }
      };

      const renderFrame = () => {
        if (disposed) return;
        renderQueued = false;
        frameId = 0;
        const st = sceneStateRef.current;
        if (!st) return;

        prevCamPos.copy(camera.position);
        prevTargetPos.copy(controls.target);

        let animating = false;
        if (st.cameraGoal) {
          camera.position.lerp(st.cameraGoal.pos, 0.18);
          controls.target.lerp(st.cameraGoal.target, 0.2);
          if (
            camera.position.distanceTo(st.cameraGoal.pos) < 0.4 &&
            controls.target.distanceTo(st.cameraGoal.target) < 0.4
          ) {
            camera.position.copy(st.cameraGoal.pos);
            controls.target.copy(st.cameraGoal.target);
            st.cameraGoal = undefined;
          } else {
            animating = true;
          }
          labelsDirty = true;
        }

        // Guard against synchronous 'change' events emitted by OrbitControls.update()
        // so damping never schedules a duplicate requestAnimationFrame for the same frame.
        inRenderFrame = true;
        controls.update();
        inRenderFrame = false;
        const moved =
          prevCamPos.distanceToSquared(camera.position) > 1e-4 ||
          prevTargetPos.distanceToSquared(controls.target) > 1e-4;
        if (moved) {
          labelsDirty = true;
          settleFrames = 2;
        }

        renderer.render(scene, camera);

        if (animating || moved || settleFrames > 0) {
          if (!animating && !moved) settleFrames--;
          if (labelsDirty) syncLabels(false);
          if (!renderQueued) {
            renderQueued = true;
            frameId = requestAnimationFrame(renderFrame);
          }
        } else {
          // Idle state: finalize labels once and pause WebGL loop until next interaction.
          if (labelsDirty) syncLabels(true);
        }
      };

      const requestRender = (forceLabels = false) => {
        if (disposed) return;
        if (forceLabels) labelsDirty = true;
        settleFrames = Math.max(settleFrames, 2);
        if (!renderQueued && !inRenderFrame) {
          renderQueued = true;
          frameId = requestAnimationFrame(renderFrame);
        }
      };

      if (sceneStateRef.current) {
        sceneStateRef.current.requestRender = requestRender;
        sceneStateRef.current.markShadowDirty = () => {
          renderer.shadowMap.needsUpdate = true;
        };
      }

      const onControlsChange = () => requestRender(true);
      controls.addEventListener('change', onControlsChange);

      const onResize = () => {
        if (!mountRef.current) return;
        const nw = mountRef.current.clientWidth || 800;
        const nh = mountRef.current.clientHeight || 520;
        cachedW = nw;
        cachedH = nh;
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
        requestRender(true);
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(container);

      requestRender(true);

      cleanupScene = () => {
        controls.removeEventListener('change', onControlsChange);
        ro.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        controls.dispose();
        scene.traverse((obj) => {
          const m = obj as THREE_NS.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) {
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const mat of mats) mat.dispose();
          }
        });
        plasterTexture.dispose();
        terracottaTexture.dispose();
        foliageTexture.dispose();
        turfTexture.dispose();
        (scene.environment as THREE_NS.Texture | null)?.dispose?.();
        renderer.dispose();
      };
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      cleanupScene?.();
      cleanupScene = null;
      sceneStateRef.current = null;
    };
  }, [webgl, nightMode]);

  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;
    const isDark = theme === 'dark';
    const top = nightMode ? '#070E1C' : isDark ? '#0E1926' : '#5897D2';
    const horizon = nightMode ? '#16233A' : isDark ? '#1B2632' : '#DCE5E6';
    const bg = new st.THREE.Color(horizon);
    st.scene.background = bg;
    if (st.scene.fog) st.scene.fog.color = bg;
    if (st.skyMat) {
      st.skyMat.uniforms.uTop.value.set(top);
      st.skyMat.uniforms.uHorizon.value.set(horizon);
    }
    st.requestRender?.(false);
  }, [theme, nightMode]);

  // Static campus architecture: built ONCE when GLB & nightMode settle so UI clicks
  // (building select, category chips, Dark mode) never rebuild 3D building meshes.
  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;
    const { THREE, staticBuildingsGroup, plasterTexture, terracottaTexture } = st;

    const disposeSubtree = (root: THREE_NS.Object3D) => {
      root.traverse((obj) => {
        const mesh = obj as THREE_NS.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if ((mat as THREE_NS.MeshStandardMaterial).map && (mat as THREE_NS.MeshStandardMaterial).map !== plasterTexture && (mat as THREE_NS.MeshStandardMaterial).map !== terracottaTexture) {
              (mat as THREE_NS.MeshStandardMaterial).map?.dispose();
            }
            mat.dispose();
          }
        }
      });
    };

    while (staticBuildingsGroup.children.length) {
      const child = staticBuildingsGroup.children[0];
      staticBuildingsGroup.remove(child);
      disposeSubtree(child);
    }
    st.staticBuildingInteractives = [];
    st.staticBuildingPolys = [];
    st.staticOccluders = [];
    st.staticAnchors = [];
    st.buildingHighlightMeshes.clear();

    const shapeForFootprint = (ring: NonNullable<Building['footprintPolygon']>) => {
      const points = ring.map((point) => {
        const [x, z] = toCampusMeters(point.lng, point.lat);
        return new THREE.Vector2(x, -z);
      });
      const shape = new THREE.Shape();
      if (points.length > 0) {
        shape.moveTo(points[0].x, points[0].y);
        for (const point of points.slice(1)) shape.lineTo(point.x, point.y);
        shape.closePath();
      }
      return shape;
    };

    const pooledWindows: Array<{ x: number; y: number; z: number; width: number; height: number; rotationY: number; trimHex: string }> = [];
    const pooledBelts: Array<{ x: number; y: number; z: number; length: number; yaw: number; trimHex: string }> = [];

    const addFacadeDetails = (
      ring: NonNullable<Building['footprintPolygon']>,
      storeys: number,
      wallBaseY: number,
      trimHex: string
    ) => {
      const points = ring.map((point) => {
        const [x, z] = toCampusMeters(point.lng, point.lat);
        return { x, z };
      });
      if (points.length < 3) return;

      const winding = points.reduce((area, point, i) => {
        const next = points[(i + 1) % points.length];
        return area + point.x * next.z - next.x * point.z;
      }, 0);

      for (let i = 0; i < points.length; i++) {
        const start = points[i];
        const end = points[(i + 1) % points.length];
        const dx = end.x - start.x;
        const dz = end.z - start.z;
        const edgeLength = Math.hypot(dx, dz);
        if (edgeLength < 4.2) continue;

        const outwardX = winding > 0 ? dz / edgeLength : -dz / edgeLength;
        const outwardZ = winding > 0 ? -dx / edgeLength : dx / edgeLength;
        const rotationY = Math.atan2(outwardX, outwardZ);
        const beltYaw = -Math.atan2(dz, dx);
        const beltX = (start.x + end.x) / 2 + outwardX * 0.12;
        const beltZ = (start.z + end.z) / 2 + outwardZ * 0.12;
        const windowCount = Math.max(1, Math.floor((edgeLength - 1.2) / 3.1));
        const segment = (edgeLength - 1.2) / windowCount;

        for (let storey = 0; storey < storeys; storey++) {
          const floorY = wallBaseY + storey * 3.8;
          const windowHeight = storey === 0 ? 1.85 : 1.72;
          const windowY = floorY + (storey === 0 ? 1.9 : 2.05);

          pooledBelts.push({
            x: beltX,
            y: floorY + 3.56,
            z: beltZ,
            length: edgeLength + 0.16,
            yaw: beltYaw,
            trimHex,
          });

          for (let pane = 0; pane < windowCount; pane++) {
            if (nightMode && (storey * 13 + i * 7 + pane * 3) % 4 !== 0) continue;
            const t = (1.2 + segment * (pane + 0.5)) / edgeLength;
            const width = Math.min(2.25, segment * 0.72);
            const x = start.x + dx * t + outwardX * 0.16;
            const z = start.z + dz * t + outwardZ * 0.16;
            pooledWindows.push({ x, y: windowY, z, width, height: windowHeight, rotationY, trimHex });
          }
        }
      }
    };

    const flushPooledFacadeDetails = () => {
      const trimMat = new THREE.MeshLambertMaterial({ color: '#FFFFFF' });
      const color = new THREE.Color();
      if (pooledBelts.length > 0) {
        const belts = new THREE.InstancedMesh(
          new THREE.BoxGeometry(1, 0.2, 0.34),
          trimMat,
          pooledBelts.length
        );
        const beltTransform = new THREE.Object3D();
        pooledBelts.forEach((b, index) => {
          beltTransform.position.set(b.x, b.y, b.z);
          beltTransform.rotation.set(0, b.yaw, 0);
          beltTransform.scale.set(b.length, 1, 1);
          beltTransform.updateMatrix();
          belts.setMatrixAt(index, beltTransform.matrix);
          color.set(b.trimHex);
          belts.setColorAt(index, color);
        });
        belts.instanceMatrix.needsUpdate = true;
        if (belts.instanceColor) belts.instanceColor.needsUpdate = true;
        belts.castShadow = false;
        staticBuildingsGroup.add(belts);
      }

      if (pooledWindows.length > 0) {
        const glassMaterial = st.lowTierDevice
          ? new THREE.MeshLambertMaterial({
              color: nightMode ? '#D99255' : '#2E4C5B',
              emissive: nightMode ? '#FFAA55' : '#132630',
              emissiveIntensity: nightMode ? 0.72 : 0.12,
            })
          : new THREE.MeshStandardMaterial({
              color: nightMode ? '#D99255' : '#2E4C5B',
              roughness: nightMode ? 0.38 : 0.14,
              metalness: nightMode ? 0.04 : 0.34,
              envMapIntensity: nightMode ? 0.3 : 1.3,
              emissive: nightMode ? '#FFAA55' : '#132630',
              emissiveIntensity: nightMode ? 0.72 : 0.1,
            });
        const windows = new THREE.InstancedMesh(
          new THREE.BoxGeometry(1, 1, 0.12),
          glassMaterial,
          pooledWindows.length
        );
        const mullions = new THREE.InstancedMesh(
          new THREE.BoxGeometry(1, 1, 0.2),
          trimMat,
          pooledWindows.length
        );
        const sunshades = new THREE.InstancedMesh(
          new THREE.BoxGeometry(1, 0.12, 0.36),
          trimMat,
          pooledWindows.length
        );
        const transform = new THREE.Object3D();
        pooledWindows.forEach((window, index) => {
          transform.position.set(window.x, window.y, window.z);
          transform.rotation.set(0, window.rotationY, 0);
          transform.scale.set(window.width, window.height, 1);
          transform.updateMatrix();
          windows.setMatrixAt(index, transform.matrix);
          transform.scale.set(0.1, window.height + 0.08, 1);
          transform.updateMatrix();
          mullions.setMatrixAt(index, transform.matrix);
          transform.position.set(window.x, window.y + window.height * 0.5 + 0.06, window.z);
          transform.scale.set(window.width + 0.22, 1, 1);
          transform.updateMatrix();
          sunshades.setMatrixAt(index, transform.matrix);
          color.set(window.trimHex);
          mullions.setColorAt(index, color);
          sunshades.setColorAt(index, color);
        });
        windows.instanceMatrix.needsUpdate = true;
        mullions.instanceMatrix.needsUpdate = true;
        sunshades.instanceMatrix.needsUpdate = true;
        if (mullions.instanceColor) mullions.instanceColor.needsUpdate = true;
        if (sunshades.instanceColor) sunshades.instanceColor.needsUpdate = true;
        sunshades.castShadow = false;
        staticBuildingsGroup.add(windows, mullions, sunshades);
      }
    };

    const addNightWindowLights = (
      ring: NonNullable<Building['footprintPolygon']>,
      storeys: number,
      wallBaseY = 0.72
    ) => {
      if (!nightMode || ring.length < 3) return;
      const points = ring.map((point) => {
        const [x, z] = toCampusMeters(point.lng, point.lat);
        return { x, z };
      });
      const winding = points.reduce((area, point, index) => {
        const next = points[(index + 1) % points.length];
        return area + point.x * next.z - next.x * point.z;
      }, 0);
      const litGlass = new THREE.MeshStandardMaterial({
        color: '#FFD18B',
        emissive: '#FF9B43',
        emissiveIntensity: 1.25,
        roughness: 0.42,
        metalness: 0.02,
      });

      const windowPlacements: Array<{ x: number; y: number; z: number; width: number; rotationY: number }> = [];
      for (let storey = 0; storey < storeys; storey++) {
        let floorHasLight = false;
        for (let edge = storey % points.length; edge < storey % points.length + points.length && !floorHasLight; edge++) {
          const edgeIndex = edge % points.length;
          const start = points[edgeIndex];
          const end = points[(edgeIndex + 1) % points.length];
          const dx = end.x - start.x;
          const dz = end.z - start.z;
          const length = Math.hypot(dx, dz);
          if (length < 4.2) continue;
          const outwardX = winding > 0 ? dz / length : -dz / length;
          const outwardZ = winding > 0 ? -dx / length : dx / length;
          const count = Math.max(1, Math.floor((length - 1.2) / 3.6));
          const segment = (length - 1.2) / count;
          for (let pane = (storey * 3) % count; pane < count; pane++) {
            const t = (1.2 + segment * (pane + 0.5)) / length;
            const width = Math.min(1.3, segment * 0.54);
            windowPlacements.push({
              x: start.x + dx * t + outwardX * 0.2,
              y: wallBaseY + storey * 3.8 + 2.02,
              z: start.z + dz * t + outwardZ * 0.2,
              width,
              rotationY: Math.atan2(outwardX, outwardZ),
            });
            floorHasLight = true;
            break;
          }
        }
      }

      if (windowPlacements.length === 0) return;
      const windows = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1.2, 0.1),
        litGlass,
        windowPlacements.length
      );
      const transform = new THREE.Object3D();
      windowPlacements.forEach((window, index) => {
        transform.position.set(window.x, window.y, window.z);
        transform.rotation.set(0, window.rotationY, 0);
        transform.scale.set(window.width, 1, 1);
        transform.updateMatrix();
        windows.setMatrixAt(index, transform.matrix);
      });
      windows.instanceMatrix.needsUpdate = true;
      staticBuildingsGroup.add(windows);
    };

    const fitOrientedRect = (ptsXZ: ReadonlyArray<readonly [number, number]>, fixedAlpha?: number) => {
      let alpha = fixedAlpha ?? 0;
      if (fixedAlpha === undefined) {
        let bestLen = -1;
        for (let i = 0; i < ptsXZ.length; i++) {
          const [x1, z1] = ptsXZ[i];
          const [x2, z2] = ptsXZ[(i + 1) % ptsXZ.length];
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len > bestLen) {
            bestLen = len;
            alpha = Math.atan2(z2 - z1, x2 - x1);
          }
        }
      }
      const ca = Math.cos(alpha);
      const sa = Math.sin(alpha);
      let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
      for (const [x, z] of ptsXZ) {
        const u = x * ca + z * sa;
        const v = -x * sa + z * ca;
        if (u < uMin) uMin = u;
        if (u > uMax) uMax = u;
        if (v < vMin) vMin = v;
        if (v > vMax) vMax = v;
      }
      const uMid = (uMin + uMax) / 2;
      const vMid = (vMin + vMax) / 2;
      return {
        cx: uMid * ca - vMid * sa,
        cz: uMid * sa + vMid * ca,
        lenU: uMax - uMin,
        lenV: vMax - vMin,
        alpha,
      };
    };

    const addOrientedRoof = (params: {
      cx: number;
      cz: number;
      lenU: number;
      lenV: number;
      alpha: number;
      eaveY: number;
      peakHeight: number;
      color: string;
      mode: 'hip' | 'gable';
      gableWallMaterial?: THREE_NS.Material;
      materialMap?: THREE_NS.Texture | null;
      ridgeColor?: string;
    }) => {
      const { cx, cz, lenU, lenV, alpha, eaveY, peakHeight, color, mode, gableWallMaterial, materialMap, ridgeColor } = params;
      const longAlongU = lenU >= lenV;
      const spanLong = (longAlongU ? lenU : lenV) / 2 + 0.65;
      const spanShort = (longAlongU ? lenV : lenU) / 2 + 0.6;
      const yaw = -alpha + (longAlongU ? 0 : Math.PI / 2);
      const halfRidge = mode === 'gable' ? spanLong - 0.08 : Math.max(0.5, spanLong - spanShort * 0.92);
      const ridgeY = eaveY + peakHeight;
      const verts = [
        -spanLong, eaveY, -spanShort, spanLong, eaveY, -spanShort, halfRidge, ridgeY, 0,
        -spanLong, eaveY, -spanShort, halfRidge, ridgeY, 0, -halfRidge, ridgeY, 0,
        -spanLong, eaveY, spanShort, -halfRidge, ridgeY, 0, spanLong, eaveY, spanShort,
        spanLong, eaveY, spanShort, -halfRidge, ridgeY, 0, halfRidge, ridgeY, 0,
      ];
      if (mode === 'hip') {
        verts.push(
          -spanLong, eaveY, -spanShort, -spanLong, eaveY, spanShort, -halfRidge, ridgeY, 0,
          spanLong, eaveY, spanShort, spanLong, eaveY, -spanShort, halfRidge, ridgeY, 0
        );
      }
      const roofGeometry = new THREE.BufferGeometry();
      roofGeometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const roofPos = roofGeometry.getAttribute('position');
      const roofUvs = new Float32Array(roofPos.count * 2);
      for (let idx = 0; idx < roofPos.count; idx++) {
        roofUvs[idx * 2] = roofPos.getX(idx);
        roofUvs[idx * 2 + 1] = roofPos.getZ(idx);
      }
      roofGeometry.setAttribute('uv', new THREE.BufferAttribute(roofUvs, 2));
      roofGeometry.computeVertexNormals();
      const roof = new THREE.Mesh(
        roofGeometry,
        new THREE.MeshLambertMaterial({
          color,
          map: materialMap === undefined ? terracottaTexture : materialMap,
          side: THREE.DoubleSide,
        })
      );
      roof.position.set(cx, 0, cz);
      roof.rotation.y = yaw;
      roof.castShadow = true;
      roof.receiveShadow = true;
      staticBuildingsGroup.add(roof);

      const ridgeCap = new THREE.Mesh(
        new THREE.BoxGeometry(halfRidge * 2 + 0.28, 0.2, 0.32),
        new THREE.MeshLambertMaterial({ color: ridgeColor ?? '#6E3224' })
      );
      ridgeCap.position.set(cx, ridgeY + 0.03, cz);
      ridgeCap.rotation.y = yaw;
      staticBuildingsGroup.add(ridgeCap);

      if (mode === 'gable' && gableWallMaterial) {
        const wallHalfLong = (longAlongU ? lenU : lenV) / 2;
        const wallHalfShort = (longAlongU ? lenV : lenU) / 2;
        const gableGeo = new THREE.BufferGeometry();
        gableGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(
            [
              -wallHalfLong, ridgeY, 0, -wallHalfLong, eaveY, -wallHalfShort, -wallHalfLong, eaveY, wallHalfShort,
              wallHalfLong, ridgeY, 0, wallHalfLong, eaveY, wallHalfShort, wallHalfLong, eaveY, -wallHalfShort,
            ],
            3
          )
        );
        gableGeo.computeVertexNormals();
        const gableEnds = new THREE.Mesh(gableGeo, gableWallMaterial);
        gableEnds.position.set(cx, 0, cz);
        gableEnds.rotation.y = yaw;
        gableEnds.castShadow = true;
        staticBuildingsGroup.add(gableEnds);
      }
    };

    for (const b of displayedBuildings) {
      const ring = b.footprintPolygon ?? [];
      const [cx, cz] = toCampusMeters(b.center.lng, b.center.lat);
      const wallSpec = GLB_WALL_SPECS[b.id];
      const levels = wallSpec
        ? Math.max(1, Math.round(wallSpec.height / 3.8))
        : b.storeyCount ?? Math.max(b.floorIds.length, 1);
      const h = wallSpec
        ? wallSpec.base + wallSpec.height + 1.8
        : levels * 3.8 + 1.8;

      if (ring.length >= 3 && levels >= 2) {
        const ptsM = ring.map((pt) => toCampusMeters(pt.lng, pt.lat));
        st.staticOccluders.push({
          id: b.id,
          minX: Math.min(...ptsM.map(([px]) => px)),
          maxX: Math.max(...ptsM.map(([px]) => px)),
          minY: 0.4,
          maxY: wallSpec ? wallSpec.base + wallSpec.height : levels * 3.8 + 0.8,
          minZ: Math.min(...ptsM.map(([, pz]) => pz)),
          maxZ: Math.max(...ptsM.map(([, pz]) => pz)),
        });
      }

      if (nightMode && !['bld-ab2', 'bld-ab3', 'bld-admin', 'bld-library'].includes(b.id)) {
        const mappedLevels = new Set(
          floors
            .filter((floor) => floor.buildingId === b.id && floor.levelOrder >= 0)
            .map((floor) => floor.levelOrder)
        );
        const lightedStoreys = Math.max(1, Math.min(12, b.storeyCount ?? (mappedLevels.size || b.floorIds.length)));
        addNightWindowLights(ring, lightedStoreys);
      }

      if (ring.length >= 3) {
        const shape = new THREE.Shape(
          ring.map((pt) => {
            const [px, pz] = toCampusMeters(pt.lng, pt.lat);
            return new THREE.Vector2(px, -pz);
          })
        );
        const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
        const mat = new THREE.MeshBasicMaterial({
          color: '#166534',
          transparent: true,
          opacity: 0.015,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.visible = false;
        mesh.userData = { kind: 'building', id: b.id };
        staticBuildingsGroup.add(mesh);
        st.buildingHighlightMeshes.set(b.id, mesh);
        st.staticBuildingPolys.push({
          id: b.id,
          ring: ring.map((pt) => toCampusMeters(pt.lng, pt.lat)),
        });

        if (b.id === 'bld-ab1' || b.id === 'bld-ab2' || b.id === 'bld-ab3' || b.id === 'bld-ab4' || b.id === 'bld-admin' || b.id === 'bld-library' || b.id === 'bld-pnb-bank' || b.id === 'bld-bethania' || b.id === 'bld-mech-complex' || b.id === 'bld-canteen' || b.id === 'bld-lassi-mech') {
          const spec = GLB_WALL_SPECS[b.id];
          const storyCount = spec
            ? Math.max(1, Math.round(spec.height / 3.8))
            : b.storeyCount ?? b.floorIds.length;
          const height = spec ? spec.height : storyCount * 3.8;
          const buildingShape = shapeForFootprint(ring);
          const wallBaseY = spec ? spec.base : 0.72;
          const isAdmin = b.id === 'bld-admin';
          const isAb1 = b.id === 'bld-ab1';
          const isAb2 = b.id === 'bld-ab2';
          const isAb3 = b.id === 'bld-ab3';
          const isAb4 = b.id === 'bld-ab4';
          const isLibrary = b.id === 'bld-library';
          const isPnb = b.id === 'bld-pnb-bank';
          const isBethania = b.id === 'bld-bethania';
          const isCanteen = b.id === 'bld-canteen';
          const isMech = b.id === 'bld-mech-complex';
          const isLassi = b.id === 'bld-lassi-mech';
          const wallMaterial = new THREE.MeshLambertMaterial({
            color: isAdmin ? '#DFD8C8' : isAb1 ? '#EAE1D0' : isAb2 ? '#DED5C6' : isAb3 ? '#ECEAE0' : isAb4 ? '#E7DFCF' : isLibrary ? '#E7E1D4' : isPnb ? '#D8E3D8' : isBethania ? '#EADBC9' : isCanteen ? '#E9DFD2' : isMech ? '#DCD8CE' : isLassi ? '#EFE6D5' : '#DCDCD4',
            map: plasterTexture,
          });
          const trimMaterial = new THREE.MeshLambertMaterial({
            color: isAdmin ? '#B49E80' : '#BEBFB7',
          });

          const plinth = new THREE.Mesh(
            new THREE.ExtrudeGeometry(buildingShape, { depth: wallBaseY, bevelEnabled: false }),
            new THREE.MeshLambertMaterial({ color: '#77766D' })
          );
          plinth.rotation.x = -Math.PI / 2;
          plinth.castShadow = true;
          plinth.receiveShadow = true;
          staticBuildingsGroup.add(plinth);

          const shell = new THREE.Mesh(
            new THREE.ExtrudeGeometry(buildingShape, { depth: height, bevelEnabled: false }),
            wallMaterial
          );
          shell.rotation.x = -Math.PI / 2;
          shell.position.y = wallBaseY;
          shell.userData = { kind: 'building', id: b.id };
          shell.castShadow = true;
          shell.receiveShadow = true;
          staticBuildingsGroup.add(shell);
          st.staticBuildingInteractives.push(shell);
          addFacadeDetails(ring, storyCount, wallBaseY, isAdmin ? '#B49E80' : '#BEBFB7');

          const roofY = wallBaseY + height;
          const ringPtsM = ring.map((point) => toCampusMeters(point.lng, point.lat));
          const xs = ringPtsM.map(([x]) => x);
          const zs = ringPtsM.map(([, z]) => z);
          const minX = Math.min(...xs);
          const maxX = Math.max(...xs);
          const minZ = Math.min(...zs);
          const maxZ = Math.max(...zs);
          const centerX = (minX + maxX) / 2;
          const centerZ = (minZ + maxZ) / 2;
          const longAlongX = maxX - minX >= maxZ - minZ;
          const spanLong = longAlongX ? maxX - minX : maxZ - minZ;
          const spanShort = longAlongX ? maxZ - minZ : maxX - minX;

          if (isAb1 || isAb2 || isAb3 || isAb4) {
            enhanceAcademicBlock({
              THREE,
              group: staticBuildingsGroup,
              buildingId: b.id,
              ptsM: ringPtsM,
              wallBaseY,
              height,
              roofY,
              centerX,
              centerZ,
              minX,
              maxX,
              minZ,
              maxZ,
              plasterTexture,
              terracottaTexture,
              nightMode,
            });
          }

          if (isAb1 || isAb4) {
            // Roof & skybridge already sculpted in enhanceAcademicBlock; close off block slab cleanly.
          } else if (isAb2) {
            addOrientedRoof({
              cx: 25.65,
              cz: -12.85,
              lenU: 25.5,
              lenV: 33.5,
              alpha: 0,
              eaveY: roofY - 0.08,
              peakHeight: 2.55,
              color: '#824536',
              mode: 'hip',
            });
            addOrientedRoof({
              cx: 25.15,
              cz: -31.5,
              lenU: 17.7,
              lenV: 6.4,
              alpha: 0,
              eaveY: roofY - 0.08,
              peakHeight: 2.05,
              color: '#7A3E30',
              mode: 'hip',
            });
          } else if (isCanteen) {
            const box = fitOrientedRect(ringPtsM);
            addOrientedRoof({
              ...box,
              eaveY: roofY - 0.06,
              peakHeight: 1.95,
              color: '#9C5636',
              mode: 'gable',
              gableWallMaterial: wallMaterial,
            });
          } else if (isPnb) {
            const box = fitOrientedRect(ringPtsM);
            addOrientedRoof({
              ...box,
              eaveY: roofY - 0.06,
              peakHeight: 1.65,
              color: '#8E4735',
              mode: 'hip',
            });
          } else if (isBethania) {
            const swWing = fitOrientedRect(ringPtsM.slice(0, 4));
            const neWing = fitOrientedRect(ringPtsM.slice(7, 11));
            addOrientedRoof({
              ...swWing,
              eaveY: roofY - 0.06,
              peakHeight: 2.35,
              color: '#944A36',
              mode: 'hip',
            });
            addOrientedRoof({
              ...neWing,
              eaveY: roofY - 0.06,
              peakHeight: 2.15,
              color: '#8C4331',
              mode: 'hip',
            });
            const nexus = new THREE.Mesh(
              new THREE.BoxGeometry(7.6, 1.35, 7.6),
              trimMaterial
            );
            nexus.position.set(0.2, roofY + 0.65, -112.5);
            nexus.rotation.y = Math.PI / 4;
            nexus.castShadow = true;
            staticBuildingsGroup.add(nexus);
          } else if (isMech) {
            addOrientedRoof({
              cx: 114.95,
              cz: -57.3,
              lenU: 21.7,
              lenV: 13.0,
              alpha: 0,
              eaveY: roofY - 0.08,
              peakHeight: 2.3,
              color: '#8D4332',
              mode: 'hip',
            });
            addOrientedRoof({
              cx: 118.5,
              cz: -69.2,
              lenU: 14.6,
              lenV: 12.2,
              alpha: 0,
              eaveY: roofY - 0.08,
              peakHeight: 2.1,
              color: '#853D2D',
              mode: 'hip',
            });
          } else if (isLibrary) {
            const box = fitOrientedRect(ringPtsM);
            addOrientedRoof({
              ...box,
              eaveY: roofY - 0.05,
              peakHeight: 1.45,
              color: '#8F4736',
              mode: 'hip',
            });
            const clerestory = new THREE.Mesh(
              new THREE.BoxGeometry(11.5, 0.55, 1.45),
              new THREE.MeshStandardMaterial({ color: '#263B47', roughness: 0.2, metalness: 0.35 })
            );
            clerestory.position.set(box.cx, roofY + 1.32, box.cz);
            staticBuildingsGroup.add(clerestory);
          } else if (isLassi) {
            const box = fitOrientedRect(ringPtsM);
            addOrientedRoof({
              ...box,
              eaveY: roofY - 0.05,
              peakHeight: 1.65,
              color: '#9A4B34',
              mode: 'hip',
            });
            const kioskCounter = new THREE.Mesh(
              new THREE.BoxGeometry(3.4, 1.25, 0.24),
              new THREE.MeshStandardMaterial({ color: '#1F3A48', roughness: 0.2, metalness: 0.3 })
            );
            kioskCounter.position.set(centerX, wallBaseY + 1.45, maxZ + 0.05);
            staticBuildingsGroup.add(kioskCounter);
          } else {
            const roofDeck = new THREE.Mesh(
              new THREE.ExtrudeGeometry(buildingShape, { depth: 0.24, bevelEnabled: false }),
              new THREE.MeshLambertMaterial({ color: isAdmin ? '#B6AB99' : '#AAAFA9' })
            );
            roofDeck.rotation.x = -Math.PI / 2;
            roofDeck.position.y = roofY;
            roofDeck.castShadow = true;
            roofDeck.receiveShadow = true;
            staticBuildingsGroup.add(roofDeck);

            if (!isAdmin) {
              const parapetEdges: Array<{ x: number; z: number; len: number; yaw: number }> = [];
              for (let edge = 0; edge < ring.length; edge++) {
                const [x1, z1] = ringPtsM[edge];
                const [x2, z2] = ringPtsM[(edge + 1) % ring.length];
                const dx = x2 - x1;
                const dz = z2 - z1;
                const edgeLength = Math.hypot(dx, dz);
                if (edgeLength < 1.8) continue;
                parapetEdges.push({
                  x: (x1 + x2) / 2,
                  z: (z1 + z2) / 2,
                  len: edgeLength + 0.12,
                  yaw: -Math.atan2(dz, dx),
                });
              }
              if (parapetEdges.length > 0) {
                const parapets = new THREE.InstancedMesh(
                  new THREE.BoxGeometry(1, 0.82, 0.3),
                  trimMaterial,
                  parapetEdges.length
                );
                const pDummy = new THREE.Object3D();
                parapetEdges.forEach((pe, idx) => {
                  pDummy.position.set(pe.x, roofY + 0.65, pe.z);
                  pDummy.rotation.set(0, pe.yaw, 0);
                  pDummy.scale.set(pe.len, 1, 1);
                  pDummy.updateMatrix();
                  parapets.setMatrixAt(idx, pDummy.matrix);
                });
                parapets.instanceMatrix.needsUpdate = true;
                parapets.castShadow = false;
                staticBuildingsGroup.add(parapets);
              }

              if (spanLong >= 30) {
                const roomLong = Math.min(Math.max(spanLong * 0.32, 4.5), 9);
                const roomShort = Math.min(Math.max(spanShort * 0.35, 3), 5.5);
                const serviceRoom = new THREE.Mesh(
                  new THREE.BoxGeometry(
                    longAlongX ? roomLong : roomShort,
                    2.15,
                    longAlongX ? roomShort : roomLong
                  ),
                  new THREE.MeshLambertMaterial({ color: '#C5C8C2' })
                );
                serviceRoom.position.set(centerX, roofY + 1.46, centerZ);
                serviceRoom.castShadow = true;
                staticBuildingsGroup.add(serviceRoom);
              }
            }

            if (isAdmin) {
              const worldRing = ring.map((point) => {
                const [x, z] = toCampusMeters(point.lng, point.lat);
                return [x, z] as const;
              });
              let frontEdge = { start: worldRing[0], end: worldRing[1], score: Number.NEGATIVE_INFINITY };
              for (let edge = 0; edge < worldRing.length; edge++) {
                const start = worldRing[edge];
                const end = worldRing[(edge + 1) % worldRing.length];
                const score = (start[1] + end[1]) / 2;
                if (score > frontEdge.score) frontEdge = { start, end, score };
              }
              const dx = frontEdge.end[0] - frontEdge.start[0];
              const dz = frontEdge.end[1] - frontEdge.start[1];
              const edgeLength = Math.hypot(dx, dz);
              const tangentX = dx / edgeLength;
              const tangentZ = dz / edgeLength;
              const edgeX = (frontEdge.start[0] + frontEdge.end[0]) / 2;
              const edgeZ = (frontEdge.start[1] + frontEdge.end[1]) / 2;
              const outwardLength = Math.hypot(edgeX - cx, edgeZ - cz) || 1;
              const outwardX = (edgeX - cx) / outwardLength;
              const outwardZ = (edgeZ - cz) / outwardLength;
              const edgeYaw = Math.atan2(-tangentZ, tangentX);
              const faceYaw = Math.atan2(outwardX, outwardZ);
              const porticoWidth = Math.min(17, edgeLength + 1.8);
              const porticoDepth = 5.8;
              const porticoX = edgeX + outwardX * (porticoDepth / 2);
              const porticoZ = edgeZ + outwardZ * (porticoDepth / 2);
              const stone = new THREE.MeshLambertMaterial({ color: '#D8CFBC' });
              const canopy = new THREE.MeshLambertMaterial({ color: '#5C594E' });
              const column = new THREE.MeshLambertMaterial({ color: '#E1D3B5' });
              const glass = st.lowTierDevice
                ? new THREE.MeshLambertMaterial({ color: '#20363B' })
                : new THREE.MeshStandardMaterial({ color: '#20363B', roughness: 0.32, metalness: 0.18 });
              const addEntryBox = (name: string, geometry: THREE_NS.BufferGeometry, material: THREE_NS.Material, x: number, y: number, z: number, rotation = edgeYaw) => {
                const mesh = new THREE.Mesh(geometry, material);
                mesh.name = name;
                mesh.position.set(x, y, z);
                mesh.rotation.y = rotation;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                staticBuildingsGroup.add(mesh);
                return mesh;
              };

              // Broad shallow steps, stone columns, and a deep canopy frame the south-facing entry.
              for (let step = 0; step < 4; step++) {
                const distance = 0.85 + step * 0.9;
                const y = 0.48 - step * 0.12;
                addEntryBox(
                  `Admin_EntryStep_${step}`,
                  new THREE.BoxGeometry(porticoWidth + 1.0, 0.16, 0.9),
                  stone,
                  edgeX + outwardX * distance,
                  y,
                  edgeZ + outwardZ * distance
                );
              }
              for (const fraction of [-0.41, -0.14, 0.14, 0.41]) {
                const x = edgeX + tangentX * (porticoWidth * fraction) + outwardX * 1.55;
                const z = edgeZ + tangentZ * (porticoWidth * fraction) + outwardZ * 1.55;
                const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.61, 4.35, 10), column);
                shaft.position.set(x, 2.2, z);
                shaft.castShadow = true;
                staticBuildingsGroup.add(shaft);
                addEntryBox(`Admin_PorticoBase_${fraction}`, new THREE.BoxGeometry(1.12, 0.3, 1.12), stone, x, 0.9, z);
                addEntryBox(`Admin_PorticoCapital_${fraction}`, new THREE.BoxGeometry(1.05, 0.28, 1.05), stone, x, 4.35, z);
              }
              addEntryBox(
                'Admin_EntryCanopy',
                new THREE.BoxGeometry(porticoWidth + 2.0, 0.52, porticoDepth + 0.8),
                canopy,
                porticoX,
                4.85,
                porticoZ
              );
              addEntryBox(
                'Admin_EntryCanopyFascia',
                new THREE.BoxGeometry(porticoWidth + 2.0, 0.7, 0.38),
                stone,
                edgeX + outwardX * (porticoDepth - 0.18),
                4.55,
                edgeZ + outwardZ * (porticoDepth - 0.18)
              );
              addEntryBox(
                'Admin_EntryGlazing',
                new THREE.BoxGeometry(porticoWidth * 0.5, 3.0, 0.18),
                glass,
                edgeX + outwardX * 0.13,
                2.25,
                edgeZ + outwardZ * 0.13
              );

              const signCanvas = document.createElement('canvas');
              signCanvas.width = 1024;
              signCanvas.height = 128;
              const signContext = signCanvas.getContext('2d');
              if (signContext) {
                signContext.fillStyle = '#F0E8D8';
                signContext.fillRect(0, 0, signCanvas.width, signCanvas.height);
                signContext.fillStyle = '#34413C';
                signContext.textAlign = 'center';
                signContext.textBaseline = 'middle';
                signContext.font = '700 48px Arial, sans-serif';
                signContext.fillText('ST JOSEPH ENGINEERING COLLEGE', signCanvas.width / 2, 46);
                signContext.font = '600 27px Arial, sans-serif';
                signContext.fillText('ADMINISTRATIVE BLOCK', signCanvas.width / 2, 95);
              }
              const signTexture = new THREE.CanvasTexture(signCanvas);
              signTexture.colorSpace = THREE.SRGBColorSpace;
              const sign = new THREE.Mesh(
                new THREE.PlaneGeometry(porticoWidth * 0.72, 0.92),
                new THREE.MeshBasicMaterial({ map: signTexture, side: THREE.DoubleSide })
              );
              sign.name = 'Admin_CollegeEntrySign';
              sign.position.set(edgeX + outwardX * (porticoDepth + 0.12), 5.58, edgeZ + outwardZ * (porticoDepth + 0.12));
              sign.rotation.y = faceYaw;
              staticBuildingsGroup.add(sign);
            }
          }
        } else if (b.id === 'bld-gents-hostel' && ring.length >= 15) {
          const ptsM = ring.map((pt) => toCampusMeters(pt.lng, pt.lat));
          const alpha = Math.atan2(ptsM[14][1] - ptsM[0][1], ptsM[14][0] - ptsM[0][0]);
          const ca = Math.cos(alpha);
          const sa = Math.sin(alpha);
          const addLocalWing = (u0: number, u1: number, v0: number, v1: number, peak: number, color: string) => {
            const uMid = (u0 + u1) / 2;
            const vMid = (v0 + v1) / 2;
            addOrientedRoof({
              cx: uMid * ca - vMid * sa,
              cz: uMid * sa + vMid * ca,
              lenU: Math.abs(u1 - u0),
              lenV: Math.abs(v1 - v0),
              alpha,
              eaveY: 32.15,
              peakHeight: peak,
              color,
              mode: 'hip',
            });
          };
          addLocalWing(-206.0, -166.4, 26.5, 79.6, 2.65, '#8D4332');
          addLocalWing(-201.0, -163.8, 13.1, 29.5, 2.2, '#863F2E');
          addLocalWing(-168.5, -155.1, 23.1, 36.3, 1.85, '#7D392A');
        } else if (b.id === 'bld-substation' && ring.length >= 4) {
          const ptsM = ring.map((pt) => toCampusMeters(pt.lng, pt.lat));
          const box = fitOrientedRect(ptsM);
          addOrientedRoof({
            ...box,
            eaveY: 5.55,
            peakHeight: 1.9,
            color: '#4A5868',
            mode: 'hip',
            materialMap: null,
            ridgeColor: '#2D3748',
          });
          const solarMat = new THREE.MeshStandardMaterial({
            color: '#172844',
            roughness: 0.16,
            metalness: 0.55,
          });
          for (const uOff of [-9, -3, 3, 9]) {
            const panel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 3.2), solarMat);
            const ca = Math.cos(box.alpha);
            const sa = Math.sin(box.alpha);
            panel.position.set(box.cx + uOff * ca, 6.75, box.cz + uOff * sa);
            panel.rotation.set(0, -box.alpha, 0);
            staticBuildingsGroup.add(panel);
          }
        }
      }

      const primaryBldIds = new Set([
        'bld-ab3',
        'bld-ab1',
        'bld-ab2',
        'bld-library',
        'bld-admin',
        'bld-ab4',
        'bld-canteen',
        'bld-pnb-bank',
        'bld-cafeteria',
        'bld-lassi-mech',
        'bld-chapel',
        'bld-mech-complex',
        'bld-mech-workshop',
        'bld-civil-south',
        'bld-gents-hostel',
        'bld-girls-hostel',
        'bld-bethania',
        'bld-main-gate',
        'bld-scholars-a',
        'bld-scholars-b',
        'bld-substation',
      ]);

      if (primaryBldIds.has(b.id)) {
        const displayFloors = b.storeyCount ?? levels;
        st.staticAnchors.push({
          id: b.id,
          title: b.abbreviation,
          subtitle: b.hasIndoorMap ? `${displayFloors}F · Indoor` : `${displayFloors}F`,
          kind: 'building',
          pos: new THREE.Vector3(cx, h + (b.id === 'bld-admin' ? 10.6 : 3.2), cz),
        });
      } else {
        st.staticAnchors.push({
          id: b.id,
          title: b.abbreviation,
          kind: 'landmark',
          pos: new THREE.Vector3(cx, h + 2.5, cz),
        });
      }
    }

    // Open parking beside the substation: a 40 × 38 m pad, twice the
    // roughly 753 m² substation footprint, with clear individual bays.
    const substation = displayedBuildings.find((b) => b.id === 'bld-substation');
    if (substation) {
      const [sx, sz] = toCampusMeters(substation.center.lng, substation.center.lat);
      const lotX = sx + 51;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(39.45, 0.2, 38.18), new THREE.MeshStandardMaterial({ color: '#68736D', roughness: 0.9 }));
      pad.position.set(lotX, 0.18, sz);
      staticBuildingsGroup.add(pad);
      const bayStripes = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.16, 0.08, 35),
        new THREE.MeshBasicMaterial({ color: '#F3EEE1' }),
        7
      );
      const stripeDummy = new THREE.Object3D();
      for (let bay = -3; bay <= 3; bay++) {
        stripeDummy.position.set(lotX + bay * 5.35, 0.33, sz);
        stripeDummy.rotation.set(0, 0, 0);
        stripeDummy.scale.set(1, 1, 1);
        stripeDummy.updateMatrix();
        bayStripes.setMatrixAt(bay + 3, stripeDummy.matrix);
      }
      bayStripes.instanceMatrix.needsUpdate = true;
      staticBuildingsGroup.add(bayStripes);
    }

    const admin = displayedBuildings.find((b) => b.id === 'bld-admin');
    if (admin) {
      const circleCurb = new THREE.Mesh(
        new THREE.TorusGeometry(3.92, 0.17, 10, 48),
        new THREE.MeshLambertMaterial({ color: '#C9BBA0' })
      );
      circleCurb.name = 'Admin_StJosephCircle_Curb';
      circleCurb.rotation.x = Math.PI / 2;
      circleCurb.position.set(-45.57, 0.2, 6.68);
      circleCurb.receiveShadow = true;
      staticBuildingsGroup.add(circleCurb);

      const [ax, az] = toCampusMeters(admin.center.lng, admin.center.lat);
      const adminSpec = GLB_WALL_SPECS['bld-admin'];
      const roofDeckY = (adminSpec?.base ?? 0.8) + (adminSpec?.height ?? (admin.storeyCount ?? 2) * 3.8) + 0.24;
      const domeRadius = 7.4;
      const drumHeight = 0.85;
      const domeBaseY = roofDeckY + drumHeight;
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(domeRadius + 0.28, domeRadius + 0.45, drumHeight, 24),
        new THREE.MeshLambertMaterial({ color: '#D6D0C2' })
      );
      drum.position.set(ax, roofDeckY + drumHeight / 2 - 0.05, az);
      drum.castShadow = true;
      drum.receiveShadow = true;
      staticBuildingsGroup.add(drum);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(domeRadius, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: '#9ED2E6',
          roughness: 0.1,
          metalness: 0.28,
          envMapIntensity: 1.45,
          transparent: true,
          opacity: 0.86,
        })
      );
      dome.position.set(ax, domeBaseY + domeRadius * 0.04, az);
      dome.userData = { kind: 'building', id: admin.id };
      staticBuildingsGroup.add(dome);
      st.staticBuildingInteractives.push(dome);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(domeRadius, 0.28, 8, 36), new THREE.MeshStandardMaterial({ color: '#D9C395', roughness: 0.45, metalness: 0.35 }));
      rim.rotation.x = Math.PI / 2;
      rim.position.set(ax, domeBaseY, az);
      staticBuildingsGroup.add(rim);
      const finial = new THREE.Mesh(
        new THREE.ConeGeometry(0.34, 1.15, 8),
        new THREE.MeshStandardMaterial({ color: '#D9C395', roughness: 0.38, metalness: 0.45 })
      );
      finial.position.set(ax, domeBaseY + domeRadius + 0.55, az);
      staticBuildingsGroup.add(finial);

      const domeFrameMaterial = new THREE.MeshStandardMaterial({ color: '#D9C395', roughness: 0.42, metalness: 0.38 });
      for (let meridian = 0; meridian < 8; meridian++) {
        const phi = (meridian / 8) * Math.PI * 2;
        const points: THREE_NS.Vector3[] = [];
        for (let sample = 0; sample <= 14; sample++) {
          const theta = (sample / 14) * (Math.PI / 2);
          points.push(new THREE.Vector3(
            ax + domeRadius * Math.sin(theta) * Math.cos(phi),
            domeBaseY + domeRadius * Math.cos(theta),
            az + domeRadius * Math.sin(theta) * Math.sin(phi)
          ));
        }
        const rib = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 18, 0.075, 5, false),
          domeFrameMaterial
        );
        rib.castShadow = false;
        staticBuildingsGroup.add(rib);
      }
    }

    // Basketball court stanchions & backboards framing the paved sports court
    {
      const hoopPostMat = new THREE.MeshLambertMaterial({ color: '#374151' });
      const boardMat = new THREE.MeshLambertMaterial({ color: '#F8FAFC' });
      const rimMat = new THREE.MeshLambertMaterial({ color: '#C2410C' });
      for (const [hz, dir] of [[10.6, 1], [31.6, -1]] as const) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 7), hoopPostMat);
        pole.position.set(-11.9, 1.8, hz);
        pole.castShadow = true;
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.1, 0.08), boardMat);
        board.position.set(-11.9, 3.35, hz + dir * 0.6);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 6, 14), rimMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(-11.9, 3.05, hz + dir * 0.9);
        staticBuildingsGroup.add(pole, board, rim);
      }
    }

    // Simple two-post gate across the west approach road beside Stationery & Canteen
    {
      const gx = -163;
      const gz = -4.5;
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.6, 0.55), new THREE.MeshLambertMaterial({ color: '#E8E0D2' }));
        post.position.set(gx + side * 2.9, 1.3, gz);
        post.castShadow = true;
        staticBuildingsGroup.add(post);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.16, 0.16), new THREE.MeshLambertMaterial({ color: '#9E331E' }));
      bar.position.set(gx, 1.35, gz);
      staticBuildingsGroup.add(bar);
    }

    flushPooledFacadeDetails();
    st.mergeStaticMeshes?.(staticBuildingsGroup);
    for (const lm of SECONDARY_LANDMARKS) {
      st.staticAnchors.push({
        id: `lm-${lm.name}`,
        title: lm.name,
        kind: 'landmark',
        pos: new THREE.Vector3(lm.centerM[0], lm.height + 2.5, lm.centerM[1]),
      });
    }
    st.markShadowDirty?.();
    st.requestRender?.(true);
  }, [glbReady, displayedBuildings, floors, nightMode]);

  // Fast reactive overlay pass: updates only selection highlight & filtered pins (<2 ms)
  // without rebuilding buildings or recomputing shadows.
  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;
    const { THREE, campusGroup, cutawayGroup, markerGroup } = st;

    const disposeGroupMeshes = (group: THREE_NS.Group) => {
      const disposedGeos = new Set<THREE_NS.BufferGeometry>();
      const disposedMats = new Set<THREE_NS.Material>();
      while (group.children.length) {
        const child = group.children[0];
        group.remove(child);
        child.traverse((obj) => {
          const m = obj as THREE_NS.Mesh;
          if (m.geometry && !disposedGeos.has(m.geometry)) {
            disposedGeos.add(m.geometry);
            m.geometry.dispose();
          }
          if (m.material) {
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const mat of mats) {
              if (!disposedMats.has(mat)) {
                disposedMats.add(mat);
                mat.dispose();
              }
            }
          }
        });
      }
    };

    disposeGroupMeshes(cutawayGroup);
    disposeGroupMeshes(markerGroup);
    st.interactiveMeshes = [];
    st.buildingOccluders = [];
    st.anchorMeta = [];

    const inFloorCutaway = Boolean(selectedBuilding && floorLayout);
    campusGroup.visible = !inFloorCutaway;

    if (!inFloorCutaway) {
      for (const [bId, mesh] of st.buildingHighlightMeshes) {
        const isSel = bId === selectedBuildingId;
        mesh.visible = isSel;
        if (isSel) {
          const mat = mesh.material as THREE_NS.MeshBasicMaterial;
          mat.color.set('#9E331E');
          mat.opacity = 0.22;
        }
      }
      st.interactiveMeshes.push(...st.staticBuildingInteractives);
      st.buildingOccluders.push(...st.staticOccluders);
      for (const a of st.staticAnchors) {
        st.anchorMeta.push({
          ...a,
          selected: a.kind === 'building' && a.id === selectedBuildingId,
        });
      }

      const sharedPinMat = new THREE.MeshLambertMaterial({ color: '#B45309' });
      const sharedSelPinMat = new THREE.MeshLambertMaterial({ color: '#9E331E' });
      const sharedHeadGeo = new THREE.SphereGeometry(1.55, 8, 6);
      const sharedSelHeadGeo = new THREE.SphereGeometry(2.2, 10, 8);
      const sharedStemGeo = new THREE.CylinderGeometry(0.28, 0.28, 6.8, 6);

      const unselPlaces: Array<{ id: string; px: number; pz: number }> = [];
      for (const p of filteredPlaces) {
        if (!p.coordinates) continue;
        const [px, pz] = toCampusMeters(p.coordinates.lng, p.coordinates.lat);
        const isSel = p.id === selectedPlaceId;
        if (isSel) {
          const head = new THREE.Mesh(sharedSelHeadGeo, sharedSelPinMat);
          head.position.set(px, 8.2, pz);
          head.castShadow = true;
          head.userData = { kind: 'place', id: p.id };

          const stem = new THREE.Mesh(sharedStemGeo, sharedSelPinMat);
          stem.position.set(px, 4.1, pz);
          stem.userData = { kind: 'place', id: p.id };

          markerGroup.add(head, stem);
          st.interactiveMeshes.push(head, stem);
        } else {
          unselPlaces.push({ id: p.id, px, pz });
        }

        st.anchorMeta.push({
          id: p.id,
          title: p.name,
          kind: 'place',
          pos: new THREE.Vector3(px, 11.5, pz),
          selected: isSel,
        });
      }

      if (unselPlaces.length > 0) {
        const pinHeads = new THREE.InstancedMesh(sharedHeadGeo, sharedPinMat, unselPlaces.length);
        const pinStems = new THREE.InstancedMesh(sharedStemGeo, sharedPinMat, unselPlaces.length);
        const pinPlaceIds = unselPlaces.map((u) => u.id);
        const mat4 = new THREE.Matrix4();
        unselPlaces.forEach((u, index) => {
          mat4.makeTranslation(u.px, 8.2, u.pz);
          pinHeads.setMatrixAt(index, mat4);
          mat4.makeTranslation(u.px, 4.1, u.pz);
          pinStems.setMatrixAt(index, mat4);
        });
        pinHeads.instanceMatrix.needsUpdate = true;
        pinStems.instanceMatrix.needsUpdate = true;
        pinHeads.castShadow = true;
        pinHeads.userData = { kind: 'place', pinPlaceIds };
        pinStems.userData = { kind: 'place', pinPlaceIds };
        markerGroup.add(pinHeads, pinStems);
        st.interactiveMeshes.push(pinHeads, pinStems);
      }

      if (selectedBuilding) {
        const [bx, bz] = toCampusMeters(selectedBuilding.center.lng, selectedBuilding.center.lat);
        st.cameraGoal = {
          pos: new THREE.Vector3(bx + 38, 42, bz + 50),
          target: new THREE.Vector3(bx, 8, bz),
        };
      }
    } else if (floorLayout) {
      // Architectural 3D Floor Cutaway Stage
      const isDark = theme === 'dark';
      const wM = floorLayout.widthMeters;
      const dM = floorLayout.depthMeters;

      // Structural floor slab + subtle architectural glass enclosure
      const basePlate = new THREE.Mesh(
        new THREE.BoxGeometry(wM + 3.2, 0.9, dM + 3.2),
        new THREE.MeshStandardMaterial({ color: isDark ? '#1E293B' : '#F8FAFC', roughness: 0.85 })
      );
      basePlate.position.set(0, -0.45, 0);
      basePlate.receiveShadow = true;
      cutawayGroup.add(basePlate);

      const curtainGeo = new THREE.BoxGeometry(wM + 0.6, 3.8, dM + 0.6);
      const curtain = new THREE.Mesh(
        curtainGeo,
        new THREE.MeshStandardMaterial({
          color: '#93C5FD',
          transparent: true,
          opacity: 0.08,
          roughness: 0.15,
          depthWrite: false,
        })
      );
      curtain.position.set(0, 1.9, 0);
      const curtainEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(curtainGeo),
        new THREE.LineBasicMaterial({ color: isDark ? '#475569' : '#94A3B8', transparent: true, opacity: 0.45 })
      );
      curtain.add(curtainEdges);
      cutawayGroup.add(curtain);

      const grid = new THREE.GridHelper(
        Math.max(wM, dM) + 16,
        20,
        isDark ? '#334155' : '#CBD5E1',
        isDark ? '#1E293B' : '#E2E8F0'
      );
      grid.position.y = -0.88;
      cutawayGroup.add(grid);

      for (const s of floorLayout.shapes) {
        if (s.kind === 'corridor') {
          const slab = new THREE.Mesh(
            new THREE.BoxGeometry(s.widthMeters, 0.24, s.depthMeters),
            new THREE.MeshStandardMaterial({ color: isDark ? '#334155' : '#E2E8F0', roughness: 0.8 })
          );
          slab.position.set(s.xMeters, 0.12, s.zMeters);
          slab.receiveShadow = true;
          cutawayGroup.add(slab);
          continue;
        }

        if (s.kind === 'stairs') {
          for (let step = 0; step < 5; step++) {
            const stepMesh = new THREE.Mesh(
              new THREE.BoxGeometry(s.widthMeters / 5, (step + 1) * 0.64, s.depthMeters),
              new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.7 })
            );
            stepMesh.position.set(
              s.xMeters - s.widthMeters / 2 + (step + 0.5) * (s.widthMeters / 5),
              ((step + 1) * 0.64) / 2,
              s.zMeters
            );
            stepMesh.castShadow = true;
            cutawayGroup.add(stepMesh);
          }
          st.anchorMeta.push({
            id: s.id,
            title: 'Stairs',
            subtitle: `${s.areaSqMeters} m²`,
            kind: 'room',
            pos: new THREE.Vector3(s.xMeters, 4.2, s.zMeters),
          });
          continue;
        }

        const isSel = Boolean(s.roomId && s.roomId === selectedRoomId);
        const height = s.kind === 'entrance' ? 0.6 : s.kind === 'elevator' ? 4.4 : 3.4;
        const color = isSel ? '#9E331E' : getShapeColor(s);

        const geo = new THREE.BoxGeometry(s.widthMeters, height, s.depthMeters);
        const mat = new THREE.MeshStandardMaterial({
          color,
          transparent: true,
          opacity: isSel ? 0.94 : 0.84,
          roughness: 0.45,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(s.xMeters, height / 2, s.zMeters);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo),
          new THREE.LineBasicMaterial({ color: isSel ? '#7C2614' : '#0F172A', transparent: true, opacity: 0.4 })
        );
        mesh.add(edges);

        if (s.roomId) {
          mesh.userData = { kind: 'room', id: s.roomId };
          st.interactiveMeshes.push(mesh);
        }
        cutawayGroup.add(mesh);

        // Interior architectural scale furniture cues (desks in labs, rows in halls)
        if (s.kind === 'room' && (s.roomType === 'lab' || s.roomType === 'classroom')) {
          const deskMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.6 });
          for (let r = -1; r <= 1; r++) {
            const desk = new THREE.Mesh(
              new THREE.BoxGeometry(Math.max(2, s.widthMeters * 0.65), 0.75, 1.1),
              deskMat
            );
            desk.position.set(s.xMeters, 0.45, s.zMeters + r * (s.depthMeters * 0.24));
            cutawayGroup.add(desk);
          }
        } else if (s.kind === 'room' && (s.roomType === 'seminar_hall' || s.roomType === 'auditorium')) {
          const seatMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.7 });
          for (let r = -1; r <= 2; r++) {
            const row = new THREE.Mesh(
              new THREE.BoxGeometry(Math.max(3, s.widthMeters * 0.72), 0.65 + (r + 1) * 0.15, 1.2),
              seatMat
            );
            row.position.set(s.xMeters, 0.38, s.zMeters + r * (s.depthMeters * 0.18));
            cutawayGroup.add(row);
          }
        }

        if (s.kind !== 'entrance' && (isSel || s.kind === 'room')) {
          const showSize = isSel || s.areaSqMeters >= 55;
          st.anchorMeta.push({
            id: s.roomId ?? s.id,
            title: s.label,
            subtitle: showSize
              ? `${s.widthMeters}×${s.depthMeters}m · ${s.areaSqMeters} m² (${s.areaSharePct}%)`
              : undefined,
            kind: 'room',
            pos: new THREE.Vector3(s.xMeters, height + 1.4, s.zMeters),
            selected: isSel,
          });
        }
      }

      st.cameraGoal = {
        pos: new THREE.Vector3(0, 52, 58),
        target: new THREE.Vector3(0, 1, 0),
      };
    }
    if (inFloorCutaway) st.markShadowDirty?.();
    setLabels(
      st.anchorMeta.map((a) => ({
        id: a.id,
        title: a.title,
        subtitle: a.subtitle,
        kind: a.kind,
        x: -9999,
        y: -9999,
        visible: true,
        selected: a.selected,
      }))
    );
    st.requestRender?.(true);
  }, [
    glbReady,
    filteredPlaces,
    selectedBuilding,
    selectedBuildingId,
    selectedPlaceId,
    selectedRoomId,
    floorLayout,
    theme,
    nightMode,
  ]);

  useEffect(() => {
    sceneStateRef.current?.requestRender?.(true);
  }, [labels]);

  const bindLabelRef = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) labelDomRefs.current.set(id, el);
      else labelDomRefs.current.delete(id);
    },
    []
  );

  if (!webgl) {
    return (
      <div className={cn('relative w-full h-full', className)}>
        <CampusMapView
          buildings={buildings}
          places={places}
          selectedCategories={selectedCategories}
          selectedPlaceId={selectedPlaceId}
          selectedBuildingId={selectedBuildingId}
          onSelectPlace={onSelectPlace}
          onSelectBuilding={(id) => onSelectBuilding(id)}
        />
      </div>
    );
  }

  return (
    <div className={cn('relative w-full h-full min-h-[360px] overflow-hidden bg-canvas', className)}>
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" aria-label="SJEC Blender 3D Campus" />

      {!glbReady && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
          <div className="flex items-center gap-2.5 rounded-2xl border border-subtle bg-surface px-4 py-2.5 shadow-lg animate-fade-in">
            <span className="h-4 w-4 rounded-full border-2 border-atlas-accent/30 border-t-atlas-accent animate-spin shrink-0" />
            <span className="text-xs font-medium text-ink-primary"><MessageText source={"Loading 3D SJEC Campus…"} /></span>
          </div>
        </div>
      )}

      {/* Projected 3D Labels (Opaque two-tier pills moved via GPU translate3d without React re-renders) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((lbl) => {
          if (lbl.kind === 'landmark') {
            return (
              <div
                key={lbl.id}
                ref={bindLabelRef(lbl.id)}
                style={{ left: 0, top: 0, display: 'none', transform: 'translate3d(-9999px,-9999px,0)' }}
                className="pointer-events-none absolute will-change-transform rounded-full bg-slate-900/95 px-2 py-0.5 text-[9.5px] font-semibold text-white border border-white/15 shadow-sm whitespace-nowrap"
              >
                {lbl.title}
              </div>
            );
          }

          const heroCode = lbl.kind === 'building' ? HERO_BLOCK_CODES[lbl.id] : undefined;
          if (heroCode) {
            return (
              <div
                key={lbl.id}
                ref={bindLabelRef(lbl.id)}
                style={{ left: 0, top: 0, display: 'none', transform: 'translate3d(-9999px,-9999px,0)' }}
                className="pointer-events-none absolute will-change-transform"
              >
                <button
                  type="button"
                  onClick={() => onSelectBuilding(lbl.id)}
                  className={cn(
                    'pointer-events-auto inline-flex items-center gap-1.5 rounded-full border pl-1 pr-2.5 py-1 text-left shadow-md transition-transform hover:scale-105',
                    lbl.selected
                      ? 'border-atlas-accent bg-atlas-accent text-white'
                      : 'border-subtle bg-surface text-ink-primary'
                  )}
                >
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                      lbl.selected ? 'bg-white text-atlas-accent' : 'bg-atlas-accent text-white'
                    )}
                  >
                    {heroCode}
                  </span>
                  <span className="text-[11px] font-bold leading-none whitespace-nowrap">{lbl.title}</span>
                </button>
              </div>
            );
          }

          return (
            <div
              key={lbl.id}
              ref={bindLabelRef(lbl.id)}
              style={{ left: 0, top: 0, display: 'none', transform: 'translate3d(-9999px,-9999px,0)' }}
              className="pointer-events-none absolute will-change-transform"
            >
              <button
                type="button"
                onClick={() => {
                  if (lbl.kind === 'building') onSelectBuilding(lbl.id);
                  if (lbl.kind === 'place') onSelectPlace(lbl.id);
                  if (lbl.kind === 'room') onSelectRoom(lbl.id);
                }}
                className={cn(
                  'pointer-events-auto rounded-full border px-2.5 py-0.5 text-left shadow-sm transition-transform hover:scale-105',
                  lbl.selected
                    ? 'border-atlas-accent bg-atlas-accent text-white shadow-md'
                    : lbl.kind === 'room'
                      ? 'border-subtle bg-surface text-ink-primary'
                      : 'border-white/15 bg-slate-900/95 text-white'
                )}
              >
                <div className="flex items-center gap-1 text-[10px] font-semibold leading-tight whitespace-nowrap">
                  <span>{lbl.title}</span>
                  {lbl.kind === 'room' && lbl.subtitle && (
                    <span className={cn('text-[9px] font-medium tabular-nums', lbl.selected ? 'text-white/85' : 'text-ink-muted')}>
                      · {lbl.subtitle}
                    </span>
                  )}
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {/* Right-side Floating Map Controls */}
      <div className="absolute right-3 bottom-24 lg:bottom-4 flex flex-col items-end gap-1.5 z-10">
        <div className="bg-surface inline-flex flex-col rounded-xl border border-subtle shadow-md overflow-hidden">
          <button
            type="button"
            onClick={() => {
              const st = sceneStateRef.current;
              if (!st) return;
              const offset = st.camera.position.clone().sub(st.controls.target);
              const nextLen = Math.max(18, offset.length() * 0.78);
              offset.setLength(nextLen);
              st.cameraGoal = {
                pos: st.controls.target.clone().add(offset),
                target: st.controls.target.clone(),
              };
              st.requestRender?.(true);
            }}
            aria-label="Zoom in 3D campus"
            title="Zoom in"
            className="flex h-9 w-9 items-center justify-center text-ink-primary hover:bg-elevated transition-colors border-b border-subtle"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const st = sceneStateRef.current;
              if (!st) return;
              const offset = st.camera.position.clone().sub(st.controls.target);
              const nextLen = Math.min(CAMERA_MAX_DISTANCE, offset.length() * 1.28);
              offset.setLength(nextLen);
              st.cameraGoal = {
                pos: st.controls.target.clone().add(offset),
                target: st.controls.target.clone(),
              };
              st.requestRender?.(true);
            }}
            aria-label="Zoom out 3D campus"
            title="Zoom out"
            className="flex h-9 w-9 items-center justify-center text-ink-primary hover:bg-elevated transition-colors"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onSwitchTo2DMap}
          aria-label="Switch to 2D MapLibre map"
          className="bg-surface inline-flex items-center justify-center gap-1.5 rounded-xl border border-subtle px-2.5 min-h-[36px] text-xs font-semibold text-ink-primary shadow-md hover:bg-elevated transition-colors"
        >
          <Layers className="h-3.5 w-3.5 text-atlas-accent" /> <MessageText source={"2D Map"} /></button>

        <button
          type="button"
          onClick={onOpenStartPicker}
          aria-label="Set starting location manually"
          className="bg-surface inline-flex items-center justify-center gap-1.5 rounded-xl border border-subtle px-2.5 min-h-[36px] text-xs font-medium text-ink-primary shadow-md hover:bg-elevated transition-colors"
        >
          <Navigation2 className="h-3.5 w-3.5 text-atlas-confirmed" /> <MessageText source={"Start"} /></button>

        <button
          type="button"
          onClick={() => {
            if (selectedBuildingId) {
              onSelectBuilding(undefined);
            } else if (sceneStateRef.current) {
              const st = sceneStateRef.current;
              const target = new st.THREE.Vector3(...DEFAULT_CAMERA_TARGET);
              const offset = new st.THREE.Vector3(...DEFAULT_CAMERA_POSITION).sub(target);
              if (st.camera.aspect < 0.8) offset.multiplyScalar(COMPACT_CAMERA_SCALE);
              st.cameraGoal = {
                pos: target.clone().add(offset),
                target,
              };
              st.requestRender?.(true);
            }
          }}
          aria-label="Recenter 3D campus"
          className="bg-surface inline-flex items-center justify-center gap-1.5 rounded-xl border border-subtle px-2.5 min-h-[36px] text-xs font-medium text-ink-primary shadow-md hover:bg-elevated transition-colors"
        >
          <LocateFixed className="h-3.5 w-3.5" /> {selectedBuildingId ? 'Outside' : 'Reset'}
        </button>
      </div>

      {/* Quick Campus / Hero Block Switcher Pill Bar */}
      <div
        role="group"
        aria-label="Quick campus block switcher"
        className="hidden sm:inline-flex items-center gap-0.5 rounded-full border border-subtle bg-surface p-1 shadow-md absolute bottom-3 left-1/2 -translate-x-1/2 z-10"
      >
        <button
          type="button"
          onClick={() => onSelectBuilding(undefined)}
          className={cn(
            'rounded-full px-3 py-1 text-[11px] font-semibold transition-colors',
            !selectedBuildingId ? 'bg-atlas-accent text-white' : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
          )}
        >
          <MessageText source={"Campus"} />
        </button>
        {QUICK_SWITCH_BLOCKS.map((blk) => {
          const active = selectedBuildingId === blk.id;
          return (
            <button
              key={blk.id}
              type="button"
              onClick={() => onSelectBuilding(blk.id)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                active ? 'bg-atlas-accent text-white' : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
              )}
            >
              {blk.short}
            </button>
          );
        })}
      </div>

      {/* Right-Edge Vertical Floor Rail when a Building is Selected */}
      {selectedBuilding && (
        <nav
          aria-label={`${selectedBuilding.abbreviation} floor selector`}
          className="bg-surface absolute right-3 top-1/2 -translate-y-1/2 z-10 flex max-h-[62vh] overflow-y-auto flex-col gap-1 rounded-2xl border border-subtle p-1.5 shadow-xl scrollbar-hide animate-scale-in"
        >
          <button
            type="button"
            onClick={() => onSelectBuilding(undefined)}
            title="Return to full 3D campus"
            className="flex h-9 px-2.5 items-center justify-center rounded-xl text-[10px] font-semibold text-ink-secondary hover:bg-elevated"
          >
            <MessageText source={"Out"} /></button>
          {buildingFloors.map((flr) => {
            const active = flr.id === selectedFloorId;
            return (
              <button
                key={flr.id}
                type="button"
                onClick={() => onSelectFloor(flr.id)}
                title={flr.label}
                aria-pressed={active}
                className={cn(
                  'flex h-11 min-w-[44px] px-2 items-center justify-center rounded-xl text-xs font-bold transition-colors',
                  active
                    ? 'bg-atlas-accent text-white shadow-sm'
                    : 'bg-elevated text-ink-primary hover:bg-elevated/80'
                )}
              >
                {flr.shortLabel}
              </button>
            );
          })}
        </nav>
      )}

      {/* Minimal Bottom Attribution & Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5 z-10 max-w-[calc(100%-80px)]">
        {floorLayout ? (
          <span className="bg-surface inline-flex items-center gap-2 rounded-xl border border-subtle px-2.5 py-1 text-[10px] font-medium text-ink-secondary shadow-sm">
            <span>{selectedBuilding?.name}</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-blue-500 inline-block" /> <MessageText source={"Class"} /></span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-emerald-500 inline-block" /> <MessageText source={"Lab"} /></span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-purple-500 inline-block" /> <MessageText source={"Hall"} /></span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-amber-500 inline-block" /> <MessageText source={"Office"} /></span>
          </span>
        ) : (
          <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface px-2.5 py-1 text-[10px] font-medium text-ink-secondary shadow-sm">
            <Box className="h-3 w-3 text-ink-muted" />
            <span>{selectedBuilding ? selectedBuilding.name : <MessageText source={"SJEC Vamanjoor · © OpenStreetMap"} />}</span>
          </span>
        )}
      </div>
    </div>
  );
}
