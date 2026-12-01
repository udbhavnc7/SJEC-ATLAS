import { useEffect, useMemo, useRef, useState } from 'react';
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
  'bld-ab2': { base: 0.8, height: 26.6 },
  'bld-ab3': { base: 0.8, height: 30.4 },
  'bld-admin': { base: 0.8, height: 11.4 },
  'bld-canteen': { base: 0.8, height: 7.6 },
  'bld-bethania': { base: 0.8, height: 11.4 },
  'bld-mech-complex': { base: 0.8, height: 19.0 },
};
const M_PER_LAT = 111320;
const M_PER_LNG = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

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
  nightMode = false,
  className,
}: Campus3DCanvasProps) {
  const { resolved: theme } = useThemeContext();
  const [webgl] = useState(detectWebGL);
  const [glbReady, setGlbReady] = useState(false);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);

  const mountRef = useRef<HTMLDivElement>(null);
  const sceneStateRef = useRef<{
    THREE: typeof THREE_NS;
    scene: THREE_NS.Scene;
    camera: THREE_NS.PerspectiveCamera;
    controls: { target: THREE_NS.Vector3; update: () => void; dispose: () => void };
    campusGroup: THREE_NS.Group;
    cutawayGroup: THREE_NS.Group;
    markerGroup: THREE_NS.Group;
    interactiveMeshes: THREE_NS.Object3D[];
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
      const isDark = theme === 'dark';
      const skyColor = nightMode ? '#050913' : isDark ? '#0B1120' : '#CEE5F9';
      scene.background = new THREE.Color(skyColor);
      scene.fog = new THREE.FogExp2(skyColor, nightMode ? 0.0018 : 0.0014);

      const camera = new THREE.PerspectiveCamera(42, w / h, 1.2, 1200);
      camera.position.set(108, 96, 138);

      const compactScreen = window.matchMedia('(max-width: 768px)').matches;
      const renderer = new THREE.WebGLRenderer({ antialias: !nightMode, powerPreference: 'high-performance' });
      // Mobile-first: a phone at DPR 3 would otherwise render nearly 3 MP of
      // foliage. Capping the compact viewport at 1.5 keeps text and edges
      // crisp without paying for pixels the eye cannot resolve.
      renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, nightMode ? 1.25 : compactScreen ? 1.5 : 2)
      );
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = !nightMode;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = nightMode ? 0.96 : isDark ? 0.95 : 1.12;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.075;
      controls.maxPolarAngle = Math.PI * 0.46;
      controls.minDistance = 16;
      controls.maxDistance = 340;
      controls.target.set(8, 5, 4);
      controls.update();

      // Cinematic 3-point outdoor campus lighting
      const hemi = new THREE.HemisphereLight(
        nightMode ? '#9DB6E3' : '#FFFDF7',
        nightMode ? '#17233A' : '#475569',
        nightMode ? 0.58 : isDark ? 0.75 : 1.15
      );
      scene.add(hemi);

      const sun = new THREE.DirectionalLight(
        nightMode ? '#9BB9F5' : '#FFF6E5',
        nightMode ? 0.4 : isDark ? 1.15 : 1.65
      );
      sun.position.set(115, 180, 95);
      sun.castShadow = true;
      sun.shadow.mapSize.set(compactScreen ? 1024 : 2048, compactScreen ? 1024 : 2048);
      sun.shadow.bias = -0.00015;
      sun.shadow.normalBias = 0.35;
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 450;
      const d = 185;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      scene.add(sun);

      const rimFill = new THREE.DirectionalLight('#D6E6F2', nightMode ? 0.42 : isDark ? 0.35 : 0.45);
      rimFill.position.set(-120, 80, -100);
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
      const skyGeo = new THREE.SphereGeometry(900, 28, 16);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new THREE.Color(nightMode ? '#050913' : isDark ? '#0B121A' : '#6FA4D6') },
          uHorizon: { value: new THREE.Color(nightMode ? '#16233A' : isDark ? '#1A242D' : '#EFECE4') },
        },
        vertexShader:
          'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader:
          'uniform vec3 uTop; uniform vec3 uHorizon; varying vec3 vP; void main(){ float h = clamp(vP.y * 1.8, 0.0, 1.0); gl_FragColor = vec4(mix(uHorizon, uTop, pow(h, 0.72)), 1.0); }',
      });
      const skyDome = new THREE.Mesh(skyGeo, skyMat);
      scene.add(skyDome);

      const campusGroup = new THREE.Group();
      const cutawayGroup = new THREE.Group();
      const markerGroup = new THREE.Group();
      scene.add(campusGroup);
      scene.add(cutawayGroup);
      scene.add(markerGroup);

      sceneStateRef.current = {
        THREE,
        scene,
        camera,
        controls,
        campusGroup,
        cutawayGroup,
        markerGroup,
        interactiveMeshes: [],
        anchorMeta: [],
        skyMat,
      };

      const loader = new GLTFLoader();
      loader.load(
        resolvePublicAssetUrl('/models/sjec-campus.glb?v=2026-11-29-campus-road-roof-rebuild-v1'),
        (gltf) => {
          if (disposed) return;
          gltf.scene.updateMatrixWorld(true);
          const retiredRoofMeshes: THREE_NS.Object3D[] = [];
          gltf.scene.traverse((obj) => {
            // The bundled GLB forest is a uniform 6.8x6.4 m scatter grid that
            // reads as fake "AI scenery"; procedural trees replace it below.
            if (/^(Palm|Tree|Shrub)/.test(obj.name)) obj.visible = false;
            if (obj.name.startsWith(retiredRoofMeshPrefix)) retiredRoofMeshes.push(obj);
            if (/^(Road|Verge)_/.test(obj.name)) obj.visible = false;
            if (obj.name.startsWith('PARK_PAV_')) obj.visible = false;
            // The GLB paints court key boxes and circles as large saturated
            // polygons (neon yellow / orange / blue) that read like spilt
            // paint. The white CourtMark_* lines already define the courts, so
            // the coloured fill slabs are dropped.
            if (/^Area_\d+_court_(marking_zone|key_box|center_circle|circle)$/.test(obj.name)) obj.visible = false;
            if (
              obj.name.startsWith('ADMIN_') || obj.name.startsWith('MAINT_') ||
              obj.name.startsWith('BETHANIA_') || obj.name.startsWith('GUEST_') ||
              obj.name.startsWith('MECH_ENG_') || obj.name.startsWith('CANTEEN_') ||
              obj.name.startsWith('Josarena_') ||
              obj.name.includes('Administrative Block') || obj.name.includes('Maintenance Depot') ||
              obj.name.startsWith('AB_II_') || obj.name.startsWith('AB_III_') ||
              obj.name.includes('AB-II') || obj.name.includes('AB-III')
            ) obj.visible = false;
            if ((obj as THREE_NS.Mesh).isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          for (const mesh of retiredRoofMeshes) mesh.parent?.remove(mesh);
          campusGroup.add(gltf.scene);
          void fetch(resolvePublicAssetUrl('/data/sjec-campus-3d-scene.json?v=2026-12-01-campus-pathway-rebuild-v4'))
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
                texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
                // UVs are in metres; four tiles per repeat gives ~0.55 m pavers.
                texture.repeat.set(1 / 2.2, 1 / 2.2);
                return texture;
              };
              const paverTexture = createPaverTexture();
              const asphaltMaterial = new THREE.MeshStandardMaterial({
                color: nightMode ? '#22262A' : '#31363B',
                roughness: 0.9,
                side: THREE.DoubleSide,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -1,
              });
              const paverMaterial = new THREE.MeshStandardMaterial({
                // Tiled campus pathways: SJEC is a pedestrian campus of white
                // tile walks, not internal asphalt roads.
                color: nightMode ? '#8D8778' : '#FFFFFF',
                map: nightMode ? null : paverTexture,
                roughness: 0.8,
                side: THREE.DoubleSide,
                polygonOffset: true,
                polygonOffsetFactor: -2,
                polygonOffsetUnits: -2,
              });
              const paverEdgeMaterial = new THREE.MeshStandardMaterial({
                color: nightMode ? '#6E6758' : '#BDB29C',
                roughness: 0.9,
                side: THREE.DoubleSide,
              });
              const shoulderMaterial = new THREE.MeshStandardMaterial({
                color: nightMode ? '#4A4536' : '#6E6752',
                roughness: 0.96,
                side: THREE.DoubleSide,
              });
              const lanePaintMaterial = new THREE.MeshStandardMaterial({
                color: nightMode ? '#B8B3A2' : '#D8D3C2',
                roughness: 0.7,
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

              // Dashed centre line for vehicle roads, built as one merged mesh.
              const buildCenterDashes = (
                worldPoints: ReadonlyArray<readonly [number, number]>,
                y: number
              ): THREE_NS.BufferGeometry | null => {
                const positions: number[] = [];
                const dashLength = 2.6;
                const gapLength = 3.4;
                const halfLane = 0.09;
                let carried = gapLength / 2;
                for (let i = 1; i < worldPoints.length; i++) {
                  const [ax, az] = worldPoints[i - 1];
                  const [bx, bz] = worldPoints[i];
                  const dx = bx - ax;
                  const dz = bz - az;
                  const segLength = Math.hypot(dx, dz);
                  if (segLength < 0.01) continue;
                  const ux = dx / segLength;
                  const uz = dz / segLength;
                  let cursor = carried;
                  while (cursor < segLength) {
                    const dashStart = cursor;
                    const dashEnd = Math.min(cursor + dashLength, segLength);
                    const sx = ax + ux * dashStart;
                    const sz = az + uz * dashStart;
                    const ex = ax + ux * dashEnd;
                    const ez = az + uz * dashEnd;
                    positions.push(
                      sx - uz * halfLane, y, sz + ux * halfLane, sx + uz * halfLane, y, sz - ux * halfLane, ex - uz * halfLane, y, ez + ux * halfLane,
                      sx + uz * halfLane, y, sz - ux * halfLane, ex + uz * halfLane, y, ez - ux * halfLane, ex - uz * halfLane, y, ez + ux * halfLane
                    );
                    cursor += dashLength + gapLength;
                  }
                  carried = cursor - segLength;
                }
                if (positions.length === 0) return null;
                const geometry = new THREE.BufferGeometry();
                geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
                geometry.computeVertexNormals();
                return geometry;
              };

              const addFlatCircle = (x: number, z: number, y: number, radius: number, segments: number, material: THREE_NS.Material, name: string) => {
                const geometry = new THREE.CircleGeometry(radius, segments);
                geometry.rotateX(-Math.PI / 2);
                geometry.translate(x, y, z);
                // World-space UVs keep the paver grid continuous across junction patches.
                const position = geometry.getAttribute('position');
                const uvs = new Float32Array(position.count * 2);
                for (let index = 0; index < position.count; index++) {
                  uvs[index * 2] = position.getX(index);
                  uvs[index * 2 + 1] = position.getZ(index);
                }
                geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
                const mesh = new THREE.Mesh(geometry, material);
                mesh.name = name;
                mesh.receiveShadow = true;
                campusGroup.add(mesh);
              };

              for (const road of networkRoads) {
                const worldPoints = road.pointsM.map(([x, northing]) => [x, -northing] as const);
                const halfWidth = Math.max(1.1, road.width / 2);
                const surfaceMaterial = road.pedestrian ? paverMaterial : asphaltMaterial;

                if (road.pedestrian) {
                  // A darker soldier-course edge frames the white tile walks so
                  // they read as constructed paths, not poured paint.
                  const edging = buildRibbonGeometry(worldPoints, halfWidth + 0.22, 0.118);
                  if (edging) {
                    const edgingMesh = new THREE.Mesh(edging, paverEdgeMaterial);
                    edgingMesh.name = `CampusPathEdging_${road.name.replaceAll(' ', '_')}`;
                    edgingMesh.receiveShadow = true;
                    campusGroup.add(edgingMesh);
                  }
                } else {
                  const shoulder = buildRibbonGeometry(worldPoints, halfWidth + 0.75, 0.12);
                  if (shoulder) {
                    const shoulderMesh = new THREE.Mesh(shoulder, shoulderMaterial);
                    shoulderMesh.name = `CampusRoadShoulder_${road.name.replaceAll(' ', '_')}`;
                    shoulderMesh.receiveShadow = true;
                    campusGroup.add(shoulderMesh);
                  }
                }

                const surface = buildRibbonGeometry(worldPoints, halfWidth, road.pedestrian ? 0.155 : 0.15);
                if (surface) {
                  const surfaceMesh = new THREE.Mesh(surface, surfaceMaterial);
                  surfaceMesh.name = `CampusRoad_${road.name.replaceAll(' ', '_')}`;
                  surfaceMesh.receiveShadow = true;
                  campusGroup.add(surfaceMesh);
                }

                if (!road.pedestrian && road.width >= 6) {
                  const dashes = buildCenterDashes(worldPoints, 0.168);
                  if (dashes) {
                    const dashMesh = new THREE.Mesh(dashes, lanePaintMaterial);
                    dashMesh.name = `CampusRoadDashes_${road.name.replaceAll(' ', '_')}`;
                    campusGroup.add(dashMesh);
                  }
                }

                // Round end caps at dead-ends (junction points get their own patches).
                for (const end of [worldPoints[0], worldPoints[worldPoints.length - 1]]) {
                  const coveredByJunction = junctions.some(
                    (junction) => Math.hypot(junction.x - end[0], junction.northing + end[1]) < 0.8
                  );
                  if (!coveredByJunction) {
                    addFlatCircle(end[0], end[1], road.pedestrian ? 0.156 : 0.151, halfWidth, 12, surfaceMaterial, 'CampusRoadEndCap');
                  }
                }
              }

              // Junction patches tie the welded arms into one continuous
              // intersection, sitting just above the ribbons to mask seams.
              for (const junction of junctions) {
                addFlatCircle(
                  junction.x,
                  -junction.northing,
                  junction.pedestrian ? 0.163 : 0.158,
                  junction.halfWidth + 0.16,
                  20,
                  junction.pedestrian ? paverMaterial : asphaltMaterial,
                  'CampusRoadJunction'
                );
              }

              // Surveyed plaza polygons (Student Square, forecourts, chapel
              // steps) get the same metre-scaled tile grid as the walks. The
              // baked GLB plaza is a single flat slab, which read like spilt
              // paint beside the new paths.
              const plazaMaterial = new THREE.MeshStandardMaterial({
                color: nightMode ? '#837C6D' : '#F3EDE1',
                map: nightMode ? null : paverTexture,
                roughness: 0.82,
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
                const plazaGeometry = new THREE.ShapeGeometry(plazaShape);
                plazaGeometry.rotateX(-Math.PI / 2);
                plazaGeometry.translate(0, 0.146, 0);
                // Author UVs in metres so joints stay continuous with the
                // adjoining paths instead of stretching across the polygon.
                const plazaPositions = plazaGeometry.getAttribute('position');
                const plazaUvs = new Float32Array(plazaPositions.count * 2);
                for (let index = 0; index < plazaPositions.count; index++) {
                  plazaUvs[index * 2] = plazaPositions.getX(index);
                  plazaUvs[index * 2 + 1] = plazaPositions.getZ(index);
                }
                plazaGeometry.setAttribute('uv', new THREE.BufferAttribute(plazaUvs, 2));
                const plazaMesh = new THREE.Mesh(plazaGeometry, plazaMaterial);
                plazaMesh.name = `CampusPlaza_${area.id}`;
                plazaMesh.receiveShadow = true;
                campusGroup.add(plazaMesh);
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

                const buildingRings = (payload.buildings ?? [])
                  .filter((b) => b.id !== 'bldg-main-gate')
                  .map((b) => worldRing(b.polygonM));
                const blockedAreaRings = (payload.areas ?? [])
                  .filter((a) =>
                    a.kind === 'running_track' || a.kind === 'football_pitch' || a.kind === 'parking_lot' ||
                    a.kind.includes('court') || a.kind === 'plaza_pavement' || a.kind === 'architectural_monument'
                  )
                  .map((a) => worldRing(a.polygonM));
                const amphiW = payload.amphi
                  ? { x: payload.amphi.centerM[0], z: -payload.amphi.centerM[1], r: payload.amphi.radius }
                  : null;
                const boundaryW = payload.boundaryM ? worldRing(payload.boundaryM) : null;

                const clearOfSurfaces = (x: number, z: number) => {
                  for (const ring of buildingRings) {
                    if (pointInRingW(x, z, ring) || distToRingW(x, z, ring) < 3.4) return false;
                  }
                  for (const ring of blockedAreaRings) {
                    if (pointInRingW(x, z, ring)) return false;
                  }
                  if (amphiW && Math.hypot(x - amphiW.x, z - amphiW.z) < amphiW.r + 4.5) return false;
                  if (boundaryW && !pointInRingW(x, z, boundaryW)) return false;
                  return true;
                };
                const clearOfRoads = (x: number, z: number, margin = 2.6) =>
                  networkRoads.every(
                    (road) =>
                      distToPolylineW(x, z, road.pointsM.map(([mx, mn]) => [mx, -mn] as [number, number])) >
                      Math.max(1.1, road.width / 2) + margin
                  );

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

                // Lawn mix: mostly cheap silhouettes (compact, columnar,
                // umbrella) with a minority of the detailed species so the
                // canopy has real variety without multiplying the triangle
                // budget on mobile.
                const pickLawnKind = (): PlantedTree['kind'] => {
                  const roll = rand();
                  if (roll < 0.4) return 'filler';
                  if (roll < 0.6) return 'tall';
                  if (roll < 0.8) return 'umbrella';
                  if (roll < 0.88) return 'canopyA';
                  if (roll < 0.95) return 'canopyB';
                  return 'palm';
                };
                const pickOuterKind = (): PlantedTree['kind'] => {
                  const roll = rand();
                  if (roll < 0.5) return 'filler';
                  if (roll < 0.8) return 'tall';
                  if (roll < 0.95) return 'umbrella';
                  return 'palm';
                };

                // Avenue rows along every walk and road verge, alternating
                // sides - the classic campus allee shading the tiled paths.
                for (const road of networkRoads) {
                  const pts = road.pointsM.map(([mx, mn]) => [mx, -mn] as [number, number]);
                  const verge = Math.max(1.1, road.width / 2) + 2.2;
                  let side = rand() > 0.5 ? 1 : -1;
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
                      const tx = px - uz * verge * side;
                      const tz = pz + ux * verge * side;
                      if (clearOfSurfaces(tx, tz) && clearOfRoads(tx, tz, 1.1)) {
                        plantTree({
                          x: tx, z: tz,
                          kind: rand() < 0.3 ? 'palm' : rand() < 0.55 ? 'canopyA' : 'canopyB',
                          scale: 0.9 + rand() * 0.5,
                          height: 0.85 + rand() * 0.45,
                          spread: 0.85 + rand() * 0.3,
                          rotY: rand() * Math.PI * 2,
                          shade: rand(),
                        }, 5.5);
                      }
                      side = -side;
                      cursor += 7.4 + rand() * 2.2;
                    }
                    spacing = cursor - len;
                  }
                }

                // Grove clusters across open lawns.
                if (boundaryW) {
                  const xsW = boundaryW.map((p) => p[0]);
                  const zsW = boundaryW.map((p) => p[1]);
                  const minX = Math.min(...xsW);
                  const maxX = Math.max(...xsW);
                  const minZ = Math.min(...zsW);
                  const maxZ = Math.max(...zsW);
                  let groveTries = 4500;
                  let groveCount = 0;
                  while (groveTries-- > 0 && groveCount < 360) {
                    const x = minX + rand() * (maxX - minX);
                    const z = minZ + rand() * (maxZ - minZ);
                    if (!clearOfSurfaces(x, z) || !clearOfRoads(x, z, 3)) continue;
                    if (plantTree({
                      x, z,
                      kind: rand() < 0.22 ? 'palm' : rand() < 0.55 ? 'canopyA' : 'canopyB',
                      scale: 0.9 + rand() * 0.6,
                      height: 0.85 + rand() * 0.5,
                      spread: 0.85 + rand() * 0.35,
                      rotY: rand() * Math.PI * 2,
                      shade: rand(),
                    }, 6)) groveCount += 1;
                  }

                  // Boundary fringe just inside the campus wall.
                  for (let i = 0; i < boundaryW.length; i++) {
                    const [ax, az] = boundaryW[i];
                    const [bx, bz] = boundaryW[(i + 1) % boundaryW.length];
                    const segLen = Math.hypot(bx - ax, bz - az);
                    if (segLen < 6) continue;
                    const steps = Math.max(1, Math.floor(segLen / 12));
                    const cx = (ax + bx) / 2;
                    const cz = (az + bz) / 2;
                    for (let s = 1; s < steps; s++) {
                      const t = s / steps;
                      const px = ax + (bx - ax) * t;
                      const pz = az + (bz - az) * t;
                      const inwardX = (cx - px) / (Math.hypot(cx - px, cz - pz) || 1);
                      const inwardZ = (cz - pz) / (Math.hypot(cx - px, cz - pz) || 1);
                      const tx = px + inwardX * 5;
                      const tz = pz + inwardZ * 5;
                      if (clearOfSurfaces(tx, tz) && clearOfRoads(tx, tz, 2.2)) {
                        plantTree({
                          x: tx, z: tz,
                          kind: rand() < 0.45 ? 'palm' : rand() < 0.5 ? 'canopyA' : 'canopyB',
                          scale: 0.85 + rand() * 0.45,
                          height: 0.85 + rand() * 0.45,
                          spread: 0.85 + rand() * 0.3,
                          rotY: rand() * Math.PI * 2,
                          shade: rand(),
                        }, 6);
                      }
                    }
                  }

                  // Dense lawn forest. A jittered lattice is used instead of
                  // another random scatter: random sampling always leaves bald
                  // pockets, while a lattice plus per-cell jitter covers every
                  // lawn patch between buildings, walks and the boundary.
                  // These are the smaller filler trees; the detailed avenue
                  // species still line the paths.
                  // Spacing was opened up from 5.4 x 5.0 m to remove roughly
                  // a fifth of the fill trees while keeping the lawn evenly
                  // covered; canopy size and colour now carry the density.
                  const fillStepX = 6.2;
                  const fillStepZ = 5.75;
                  for (let gz = minZ + 3; gz <= maxZ - 3; gz += fillStepZ) {
                    for (let gx = minX + 3; gx <= maxX - 3; gx += fillStepX) {
                      const x = gx + (rand() - 0.5) * 2.0;
                      const z = gz + (rand() - 0.5) * 2.0;
                      if (!clearOfSurfaces(x, z) || !clearOfRoads(x, z, 1.0)) continue;
                      plantTree({
                        x, z,
                        kind: pickLawnKind(),
                        scale: 0.72 + rand() * 0.52,
                        height: 0.72 + rand() * 0.72,
                        spread: 0.78 + rand() * 0.42,
                        rotY: rand() * Math.PI * 2,
                        shade: rand(),
                      }, 3.2);
                    }
                  }

                  // The terrain beyond the campus wall was a bare green plane.
                  // A surrounding belt of filler trees closes that empty
                  // horizon. Raw OSM roads (not just the clipped campus ones)
                  // are used for clearance so the approach highway stays open.
                  const outerBand = 30;
                  const outerStep = 7.0;
                  const rawRoadsW = (payload.roads ?? []).map((road) => ({
                    pts: road.pointsM.map(([mx, mn]) => [mx, -mn] as [number, number]),
                    clearance: Math.max(1.2, (road.width ?? 3) / 2) + 2.4,
                  }));
                  for (let gz = minZ - outerBand; gz <= maxZ + outerBand; gz += outerStep) {
                    for (let gx = minX - outerBand; gx <= maxX + outerBand; gx += outerStep) {
                      const x = gx + (rand() - 0.5) * 2.4;
                      const z = gz + (rand() - 0.5) * 2.4;
                      if (pointInRingW(x, z, boundaryW)) continue;
                      const wallDistance = distToRingW(x, z, boundaryW);
                      if (wallDistance < 4.5 || wallDistance > outerBand) continue;
                      if (buildingRings.some((ring) => pointInRingW(x, z, ring) || distToRingW(x, z, ring) < 3.4)) continue;
                      if (rawRoadsW.some((road) => distToPolylineW(x, z, road.pts) < road.clearance)) continue;
                      plantTree({
                        x, z,
                        kind: pickOuterKind(),
                        scale: 0.78 + rand() * 0.55,
                        height: 0.78 + rand() * 0.7,
                        spread: 0.8 + rand() * 0.38,
                        rotY: rand() * Math.PI * 2,
                        shade: rand(),
                      }, 5.0);
                    }
                  }
                }

                const canopyATrees = planted.filter((p) => p.kind === 'canopyA');
                const canopyBTrees = planted.filter((p) => p.kind === 'canopyB');
                const palmTrees = planted.filter((p) => p.kind === 'palm');
                const fillerTrees = planted.filter((p) => p.kind === 'filler');
                const tallTrees = planted.filter((p) => p.kind === 'tall');
                const umbrellaTrees = planted.filter((p) => p.kind === 'umbrella');

                // Species A: broad rain tree - thick tapering trunk with
                // branches that reach into a wide, flat-bottomed, irregular
                // crown built from many overlapping lobes (not one blob).
                const treeATrunkParts: THREE_NS.BufferGeometry[] = [];
                const trunkA = new THREE.CylinderGeometry(0.18, 0.36, 3.1, 7);
                trunkA.translate(0, 1.55, 0);
                treeATrunkParts.push(trunkA);
                for (let branch = 0; branch < 4; branch++) {
                  const branchGeometry = new THREE.CylinderGeometry(0.05, 0.12, 1.7, 5);
                  branchGeometry.translate(0, 0.85, 0);
                  branchGeometry.rotateZ(0.55 + branch * 0.16);
                  branchGeometry.rotateY((branch / 4) * Math.PI * 2 + 0.4);
                  branchGeometry.translate(0, 2.35, 0);
                  treeATrunkParts.push(branchGeometry);
                }
                const trunkAGeometry = mergeGeometries(treeATrunkParts);
                if (!trunkAGeometry) return;
                // Detail 1 is enough at campus viewing distance and cuts the
                // crown triangle count by ~75% versus detail 2 - the single
                // biggest mobile GPU saving in the tree system.
                const lobeUnitA = new THREE.IcosahedronGeometry(1, 1);
                const crownAParts: THREE_NS.BufferGeometry[] = [];
                const mainA = lobeUnitA.clone();
                mainA.scale(2.45, 1.35, 2.45);
                mainA.translate(0.15, 4.05, -0.1);
                crownAParts.push(mainA);
                for (let lobe = 0; lobe < 5; lobe++) {
                  const angle = (lobe / 5) * Math.PI * 2 + rand() * 0.5;
                  const radius = 1.9 + rand() * 0.55;
                  const lobeGeometry = lobeUnitA.clone();
                  const size = 0.95 + rand() * 0.5;
                  lobeGeometry.scale(size, size * 0.82, size);
                  lobeGeometry.translate(Math.cos(angle) * radius, 3.35 + rand() * 0.95, Math.sin(angle) * radius);
                  crownAParts.push(lobeGeometry);
                }
                for (let top = 0; top < 2; top++) {
                  const topGeometry = lobeUnitA.clone();
                  const topSize = 0.7 + rand() * 0.35;
                  topGeometry.scale(topSize, topSize * 0.9, topSize);
                  topGeometry.translate((rand() - 0.5) * 1.6, 4.75 + rand() * 0.55, (rand() - 0.5) * 1.6);
                  crownAParts.push(topGeometry);
                }
                const crownAGeometry = mergeGeometries(crownAParts);
                if (!crownAGeometry) return;

                // Species B: upright tree - a taller slim trunk and a
                // stack of offset lobes that reads as a shaggy oval crown.
                const treeBTrunkParts: THREE_NS.BufferGeometry[] = [];
                const trunkB = new THREE.CylinderGeometry(0.13, 0.27, 3.9, 7);
                trunkB.translate(0, 1.95, 0);
                treeBTrunkParts.push(trunkB);
                for (let branch = 0; branch < 2; branch++) {
                  const branchGeometry = new THREE.CylinderGeometry(0.04, 0.09, 1.3, 5);
                  branchGeometry.translate(0, 0.65, 0);
                  branchGeometry.rotateZ(0.7 + branch * 0.25);
                  branchGeometry.rotateY(branch * Math.PI + 0.6);
                  branchGeometry.translate(0, 3.1, 0);
                  treeBTrunkParts.push(branchGeometry);
                }
                const trunkBGeometry = mergeGeometries(treeBTrunkParts);
                if (!trunkBGeometry) return;
                const lobeUnitB = new THREE.IcosahedronGeometry(1, 1);
                const crownBParts: THREE_NS.BufferGeometry[] = [];
                const bStack = [
                  { y: 3.7, size: 1.35, x: 0.0, z: 0.0 },
                  { y: 4.45, size: 1.2, x: 0.45, z: -0.3 },
                  { y: 5.15, size: 1.0, x: -0.4, z: 0.35 },
                  { y: 5.8, size: 0.72, x: 0.1, z: -0.15 },
                ];
                for (const layer of bStack) {
                  const lobeGeometry = lobeUnitB.clone();
                  lobeGeometry.scale(layer.size, layer.size * 0.92, layer.size);
                  lobeGeometry.translate(layer.x, layer.y, layer.z);
                  crownBParts.push(lobeGeometry);
                }
                const crownBGeometry = mergeGeometries(crownBParts);
                if (!crownBGeometry) return;

                // Palm: curved trunk tube plus a radial frond crown with coconuts.
                const trunkCurve = new THREE.CatmullRomCurve3([
                  new THREE.Vector3(0, 0, 0),
                  new THREE.Vector3(0.3, 1.8, 0.12),
                  new THREE.Vector3(0.14, 3.6, 0.06),
                  new THREE.Vector3(-0.18, 5.15, 0),
                ]);
                const palmTrunkGeometry = new THREE.TubeGeometry(trunkCurve, 10, 0.18, 6, false);
                const palmParts: THREE_NS.BufferGeometry[] = [];
                for (let frond = 0; frond < 7; frond++) {
                  const angle = (frond / 9) * Math.PI * 2 + (frond % 2) * 0.22;
                  const frondGeometry = new THREE.ConeGeometry(0.22, 2.8, 5);
                  frondGeometry.translate(0, 1.4, 0);
                  frondGeometry.rotateX(Math.PI / 2.2 + (frond % 2) * 0.12);
                  frondGeometry.rotateY(angle);
                  frondGeometry.translate(0, 5.2, 0);
                  palmParts.push(frondGeometry);
                }
                for (let nut = 0; nut < 3; nut++) {
                  const nutGeometry = new THREE.SphereGeometry(0.22, 6, 5);
                  const nutAngle = (nut / 3) * Math.PI * 2;
                  nutGeometry.translate(Math.cos(nutAngle) * 0.34, 4.95, Math.sin(nutAngle) * 0.34);
                  palmParts.push(nutGeometry);
                }
                const palmCrownGeometry = mergeGeometries(palmParts);
                if (!palmCrownGeometry) return;

                // Species C: compact filler tree. Low-poly on purpose - these
                // are planted by the thousand to close the canopy between the
                // detailed avenue trees, so keeping each one cheap matters.
                const fillerTrunk = new THREE.CylinderGeometry(0.12, 0.26, 2.9, 5);
                fillerTrunk.translate(0, 1.45, 0);
                const fillerTrunkGeometry = mergeGeometries([fillerTrunk]);
                if (!fillerTrunkGeometry) return;
                const fillerLobeUnit = new THREE.IcosahedronGeometry(1, 1);
                const fillerCrownParts: THREE_NS.BufferGeometry[] = [];
                const fillerMain = fillerLobeUnit.clone();
                fillerMain.scale(2.0, 1.35, 2.0);
                fillerMain.translate(0, 3.45, 0);
                fillerCrownParts.push(fillerMain);
                for (let lobe = 0; lobe < 3; lobe++) {
                  const angle = (lobe / 3) * Math.PI * 2 + rand() * 0.6;
                  const radius = 1.05 + rand() * 0.4;
                  const size = 1.05 + rand() * 0.45;
                  const lobeGeometry = fillerLobeUnit.clone();
                  lobeGeometry.scale(size, size * 0.82, size);
                  lobeGeometry.translate(Math.cos(angle) * radius, 3.2 + rand() * 0.8, Math.sin(angle) * radius);
                  fillerCrownParts.push(lobeGeometry);
                }
                const fillerCrownGeometry = mergeGeometries(fillerCrownParts);
                if (!fillerCrownGeometry) return;

                // Species D: tall columnar tree. A straight trunk carries a
                // narrow stack of stretched lobes that rises above the general
                // canopy - the vertical accent that stops the woodland reading
                // as one flat green carpet from the wide camera.
                const tallTrunk = new THREE.CylinderGeometry(0.13, 0.3, 4.8, 6);
                tallTrunk.translate(0, 2.4, 0);
                const tallTrunkGeometry = mergeGeometries([tallTrunk]);
                if (!tallTrunkGeometry) return;
                const tallLobeUnit = new THREE.IcosahedronGeometry(1, 1);
                const tallCrownParts: THREE_NS.BufferGeometry[] = [];
                const tallMain = tallLobeUnit.clone();
                tallMain.scale(1.35, 2.7, 1.35);
                tallMain.translate(0, 5.9, 0);
                tallCrownParts.push(tallMain);
                for (let lobe = 0; lobe < 3; lobe++) {
                  const angle = (lobe / 3) * Math.PI * 2 + rand() * 0.5;
                  const radius = 0.55 + rand() * 0.45;
                  const size = 0.72 + rand() * 0.38;
                  const lobeGeometry = tallLobeUnit.clone();
                  lobeGeometry.scale(size, size * 1.5, size);
                  lobeGeometry.translate(
                    Math.cos(angle) * radius,
                    4.9 + rand() * 2.0,
                    Math.sin(angle) * radius
                  );
                  tallCrownParts.push(lobeGeometry);
                }
                const tallTop = tallLobeUnit.clone();
                tallTop.scale(0.62, 0.95, 0.62);
                tallTop.translate(0, 8.0, 0);
                tallCrownParts.push(tallTop);
                const tallCrownGeometry = mergeGeometries(tallCrownParts);
                if (!tallCrownGeometry) return;

                // Species E: umbrella tree. Short trunk, wide flattened crown -
                // a broad low silhouette that contrasts with the round and
                // columnar species at every zoom level.
                const umbrellaTrunkParts: THREE_NS.BufferGeometry[] = [];
                const umbrellaTrunk = new THREE.CylinderGeometry(0.16, 0.34, 3.6, 6);
                umbrellaTrunk.translate(0, 1.8, 0);
                umbrellaTrunkParts.push(umbrellaTrunk);
                for (let branch = 0; branch < 3; branch++) {
                  const branchGeometry = new THREE.CylinderGeometry(0.06, 0.12, 1.5, 5);
                  branchGeometry.translate(0, 0.75, 0);
                  branchGeometry.rotateZ(0.9);
                  branchGeometry.rotateY((branch / 3) * Math.PI * 2);
                  branchGeometry.translate(0, 3.1, 0);
                  umbrellaTrunkParts.push(branchGeometry);
                }
                const umbrellaTrunkGeometry = mergeGeometries(umbrellaTrunkParts);
                if (!umbrellaTrunkGeometry) return;
                const umbrellaLobeUnit = new THREE.IcosahedronGeometry(1, 1);
                const umbrellaCrownParts: THREE_NS.BufferGeometry[] = [];
                const umbrellaMain = umbrellaLobeUnit.clone();
                umbrellaMain.scale(3.1, 0.72, 3.1);
                umbrellaMain.translate(0, 4.5, 0);
                umbrellaCrownParts.push(umbrellaMain);
                for (let lobe = 0; lobe < 3; lobe++) {
                  const angle = (lobe / 3) * Math.PI * 2 + rand() * 0.4;
                  const radius = 1.7 + rand() * 0.5;
                  const size = 1.1 + rand() * 0.4;
                  const lobeGeometry = umbrellaLobeUnit.clone();
                  lobeGeometry.scale(size, size * 0.42, size);
                  lobeGeometry.translate(
                    Math.cos(angle) * radius,
                    4.25 + rand() * 0.4,
                    Math.sin(angle) * radius
                  );
                  umbrellaCrownParts.push(lobeGeometry);
                }
                const umbrellaCrownGeometry = mergeGeometries(umbrellaCrownParts);
                if (!umbrellaCrownGeometry) return;

                // Discrete shade bands instead of one base colour with tiny
                // jitter. From far away the old trees collapsed into a single
                // green mass; separating deep forest, blue-green, mid,
                // yellow-green and light lime keeps individual crowns legible
                // while staying muted enough to read as real vegetation.
                const canopyShades = [
                  { h: 0.3, s: 0.45, l: 0.16 },
                  { h: 0.34, s: 0.43, l: 0.2 },
                  { h: 0.28, s: 0.45, l: 0.24 },
                  { h: 0.36, s: 0.36, l: 0.27 },
                  { h: 0.31, s: 0.46, l: 0.3 },
                  { h: 0.25, s: 0.48, l: 0.33 },
                  { h: 0.33, s: 0.4, l: 0.36 },
                  { h: 0.22, s: 0.5, l: 0.39 },
                  { h: 0.29, s: 0.43, l: 0.42 },
                  { h: 0.2, s: 0.48, l: 0.45 },
                ];
                const palmShades = [
                  { h: 0.28, s: 0.5, l: 0.25 },
                  { h: 0.32, s: 0.45, l: 0.29 },
                  { h: 0.24, s: 0.52, l: 0.33 },
                  { h: 0.35, s: 0.4, l: 0.35 },
                  { h: 0.21, s: 0.52, l: 0.4 },
                  { h: 0.29, s: 0.46, l: 0.44 },
                ];
                const trunkShades = [
                  { h: 0.08, s: 0.3, l: 0.22 },
                  { h: 0.09, s: 0.28, l: 0.28 },
                  { h: 0.07, s: 0.24, l: 0.33 },
                  { h: 0.1, s: 0.2, l: 0.37 },
                ];
                const palmTrunkShades = [
                  { h: 0.09, s: 0.22, l: 0.3 },
                  { h: 0.1, s: 0.18, l: 0.36 },
                  { h: 0.08, s: 0.2, l: 0.42 },
                ];

                const trunkMaterial = new THREE.MeshStandardMaterial({ roughness: 0.94 });
                const palmTrunkMaterial = new THREE.MeshStandardMaterial({ roughness: 0.92 });
                const crownMaterial = new THREE.MeshStandardMaterial({ roughness: 0.9 });
                const palmFrondMaterial = new THREE.MeshStandardMaterial({ roughness: 0.88 });

                const addInstancedForest = (
                  trees: PlantedTree[],
                  geometry: THREE_NS.BufferGeometry,
                  material: THREE_NS.Material,
                  shades: ReadonlyArray<{ h: number; s: number; l: number }>,
                  yOffset: number,
                  castShadow = true,
                  receiveShadow = true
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
                addInstancedForest(canopyBTrees, trunkBGeometry, trunkMaterial, trunkShades, 0, false);
                addInstancedForest(canopyBTrees, crownBGeometry, crownMaterial, canopyShades.slice(2), 0, false);
                addInstancedForest(palmTrees, palmTrunkGeometry, palmTrunkMaterial, palmTrunkShades, 0, false);
                addInstancedForest(palmTrees, palmCrownGeometry, palmFrondMaterial, palmShades, 0, false);
                addInstancedForest(fillerTrees, fillerTrunkGeometry, trunkMaterial, trunkShades, 0, false, false);
                addInstancedForest(fillerTrees, fillerCrownGeometry, crownMaterial, canopyShades, 0, false, false);
                addInstancedForest(tallTrees, tallTrunkGeometry, trunkMaterial, trunkShades, 0, false, false);
                addInstancedForest(tallTrees, tallCrownGeometry, crownMaterial, canopyShades.slice(0, 6), 0, false, false);
                addInstancedForest(umbrellaTrees, umbrellaTrunkGeometry, trunkMaterial, trunkShades, 0, false, false);
                addInstancedForest(umbrellaTrees, umbrellaCrownGeometry, crownMaterial, canopyShades.slice(3, 9), 0, false, false);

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
                  const wallMaterial = new THREE.MeshStandardMaterial({
                    color: nightMode ? '#8D887B' : '#CFC8B6',
                    roughness: 0.86,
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
                      new THREE.MeshStandardMaterial({ color: nightMode ? '#9A9486' : '#DDD6C4', roughness: 0.82 })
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
              plantTrees();
            })
            .catch(() => undefined);
          const arenaCenter = toCampusMeters(74.899424, 12.911408);
          const arenaGroup = new THREE.Group();
          arenaGroup.name = 'Josarena_Relocated_Amphitheatre';
          const stageAngle = (52.4 * Math.PI) / 180;
          const arcSpan = (230 * Math.PI) / 180;
          const arcStart = stageAngle + Math.PI - arcSpan / 2;
          const arcEnd = stageAngle + Math.PI + arcSpan / 2;
          const stoneMaterial = new THREE.MeshStandardMaterial({
            color: nightMode ? '#B7B0A2' : '#D9D5CA',
            roughness: 0.84,
            emissive: nightMode ? '#383126' : '#000000',
            emissiveIntensity: nightMode ? 0.13 : 0,
            side: THREE.DoubleSide,
          });
          const grassMaterial = new THREE.MeshStandardMaterial({
            color: nightMode ? '#245A35' : '#348448',
            roughness: 0.95,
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
            const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 32 });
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
          const stageGeometry = new THREE.ExtrudeGeometry(stageShape, { depth: 0.24, bevelEnabled: false, curveSegments: 40 });
          stageGeometry.rotateX(-Math.PI / 2);
          const stage = new THREE.Mesh(stageGeometry, stoneMaterial);
          stage.name = 'Josarena_SemicircularStage';
          stage.position.set(arenaCenter[0] + stageX, 0.16, arenaCenter[1] - stageNorthing);
          stage.castShadow = true;
          stage.receiveShadow = true;
          arenaGroup.add(stage);
          const stageBack = new THREE.Mesh(
            new THREE.TorusGeometry(4.85, 0.28, 8, 40, Math.PI),
            new THREE.MeshStandardMaterial({ color: '#B7A88E', roughness: 0.86, side: THREE.DoubleSide })
          );
          stageBack.rotation.x = Math.PI / 2;
          stageBack.rotation.y = Math.PI / 2 - stageAngle;
          stageBack.position.set(arenaCenter[0] + stageX, 1.02, arenaCenter[1] - stageNorthing);
          arenaGroup.add(stageBack);
          campusGroup.add(arenaGroup);
          setGlbReady(true);
        },
        undefined,
        () => {
          const plane = new THREE.Mesh(
            new THREE.PlaneGeometry(420, 420),
            new THREE.MeshStandardMaterial({ color: isDark ? '#111827' : '#DDE5D9', roughness: 0.95 })
          );
          plane.rotation.x = -Math.PI / 2;
          plane.receiveShadow = true;
          campusGroup.add(plane);
          setGlbReady(true);
        }
      );

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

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
        if (!hit) return;
        const { kind, id } = hit.userData as { kind?: string; id?: string };
        if (kind === 'building' && id) callbacksRef.current.onSelectBuilding(id);
        if (kind === 'place' && id) callbacksRef.current.onSelectPlace(id);
        if (kind === 'room' && id) callbacksRef.current.onSelectRoom(id);
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onResize = () => {
        if (!mountRef.current) return;
        const nw = mountRef.current.clientWidth || 800;
        const nh = mountRef.current.clientHeight || 520;
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(container);

      const projVec = new THREE.Vector3();
      let labelTick = 0;

      const animate = () => {
        if (disposed) return;
        frameId = requestAnimationFrame(animate);
        const st = sceneStateRef.current;
        if (!st) return;

        if (st.cameraGoal) {
          camera.position.lerp(st.cameraGoal.pos, 0.1);
          controls.target.lerp(st.cameraGoal.target, 0.12);
          if (
            camera.position.distanceTo(st.cameraGoal.pos) < 0.4 &&
            controls.target.distanceTo(st.cameraGoal.target) < 0.4
          ) {
            st.cameraGoal = undefined;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        labelTick++;
        if (labelTick % 3 === 0 && mountRef.current) {
          const cw = mountRef.current.clientWidth;
          const ch = mountRef.current.clientHeight;
          const nextLabels: ProjectedLabel[] = st.anchorMeta.map((a) => {
            projVec.copy(a.pos).project(camera);
            const visible =
              projVec.z < 1 &&
              projVec.x > -1.02 &&
              projVec.x < 1.02 &&
              projVec.y > -1.02 &&
              projVec.y < 1.02;
            return {
              id: a.id,
              title: a.title,
              subtitle: a.subtitle,
              kind: a.kind,
              x: ((projVec.x + 1) / 2) * cw,
              y: ((-projVec.y + 1) / 2) * ch,
              visible,
              selected: a.selected,
            };
          });
          setLabels(nextLabels);
        }
      };

      animate();

      return () => {
        ro.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        controls.dispose();
        renderer.dispose();
      };
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      sceneStateRef.current = null;
    };
  }, [webgl, nightMode]);

  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;
    const isDark = theme === 'dark';
    const bg = new st.THREE.Color(nightMode ? '#050913' : isDark ? '#0B121A' : '#EFECE4');
    st.scene.background = bg;
    if (st.scene.fog) st.scene.fog.color = bg;
    if (st.skyMat) {
      st.skyMat.uniforms.uTop.value.set(nightMode ? '#050913' : isDark ? '#0B121A' : '#6FA4D6');
      st.skyMat.uniforms.uHorizon.value.set(nightMode ? '#16233A' : isDark ? '#1A242D' : '#EFECE4');
    }
  }, [theme, nightMode]);

  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;
    const { THREE, campusGroup, cutawayGroup, markerGroup } = st;

    while (cutawayGroup.children.length) cutawayGroup.remove(cutawayGroup.children[0]);
    while (markerGroup.children.length) markerGroup.remove(markerGroup.children[0]);
    st.interactiveMeshes = [];
    st.anchorMeta = [];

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

    const addFacadeDetails = (
      ring: NonNullable<Building['footprintPolygon']>,
      storeys: number,
      wallBaseY: number,
      trim: THREE_NS.Material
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
      const glassMaterial = new THREE.MeshStandardMaterial({
        color: nightMode ? '#D99255' : '#365765',
        roughness: nightMode ? 0.38 : 0.24,
        metalness: nightMode ? 0.04 : 0.18,
        emissive: nightMode ? '#FFAA55' : '#172D38',
        emissiveIntensity: nightMode ? 0.72 : 0.14,
      });
      const windowPlacements: Array<{ x: number; y: number; z: number; width: number; height: number; rotationY: number }> = [];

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
        const windowCount = Math.max(1, Math.floor((edgeLength - 1.2) / 3.1));
        const segment = (edgeLength - 1.2) / windowCount;

        for (let storey = 0; storey < storeys; storey++) {
          const floorY = wallBaseY + storey * 3.8;
          const windowHeight = storey === 0 ? 1.85 : 1.72;
          const windowY = floorY + (storey === 0 ? 1.9 : 2.05);

          const belt = new THREE.Mesh(
            new THREE.BoxGeometry(edgeLength + 0.16, 0.2, 0.34),
            trim
          );
          belt.position.set(
            (start.x + end.x) / 2 + outwardX * 0.12,
            floorY + 3.56,
            (start.z + end.z) / 2 + outwardZ * 0.12
          );
          belt.rotation.y = -Math.atan2(dz, dx);
          belt.castShadow = true;
          markerGroup.add(belt);

          for (let pane = 0; pane < windowCount; pane++) {
            if (nightMode && (storey * 13 + i * 7 + pane * 3) % 4 !== 0) continue;
            const t = (1.2 + segment * (pane + 0.5)) / edgeLength;
            const width = Math.min(2.25, segment * 0.72);
            const x = start.x + dx * t + outwardX * 0.16;
            const z = start.z + dz * t + outwardZ * 0.16;
            windowPlacements.push({ x, y: windowY, z, width, height: windowHeight, rotationY });
          }
        }
      }

      if (windowPlacements.length > 0) {
        const windows = new THREE.InstancedMesh(
          new THREE.BoxGeometry(1, 1, 0.12),
          glassMaterial,
          windowPlacements.length
        );
        const mullions = new THREE.InstancedMesh(
          new THREE.BoxGeometry(1, 1, 0.2),
          trim,
          windowPlacements.length
        );
        const transform = new THREE.Object3D();
        windowPlacements.forEach((window, index) => {
          transform.position.set(window.x, window.y, window.z);
          transform.rotation.set(0, window.rotationY, 0);
          transform.scale.set(window.width, window.height, 1);
          transform.updateMatrix();
          windows.setMatrixAt(index, transform.matrix);
          transform.scale.set(0.1, window.height + 0.08, 1);
          transform.updateMatrix();
          mullions.setMatrixAt(index, transform.matrix);
        });
        windows.instanceMatrix.needsUpdate = true;
        mullions.instanceMatrix.needsUpdate = true;
        markerGroup.add(windows, mullions);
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
      markerGroup.add(windows);
    };

    const inFloorCutaway = Boolean(selectedBuilding && floorLayout);
    campusGroup.visible = !inFloorCutaway;

    if (!inFloorCutaway) {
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
          const isSel = b.id === selectedBuildingId;
          const mat = new THREE.MeshBasicMaterial({
            color: isSel ? '#9E331E' : '#166534',
            transparent: true,
            opacity: isSel ? 0.22 : 0.015,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.rotation.x = -Math.PI / 2;
          mesh.userData = { kind: 'building', id: b.id };
          markerGroup.add(mesh);
          st.interactiveMeshes.push(mesh);

          if (b.id === 'bld-ab2' || b.id === 'bld-ab3' || b.id === 'bld-admin' || b.id === 'bld-library' || b.id === 'bld-pnb-bank' || b.id === 'bld-bethania' || b.id === 'bld-mech-complex' || b.id === 'bld-canteen') {
            const spec = GLB_WALL_SPECS[b.id];
            const storyCount = spec
              ? Math.max(1, Math.round(spec.height / 3.8))
              : b.storeyCount ?? b.floorIds.length;
            const height = spec ? spec.height : storyCount * 3.8;
            const buildingShape = shapeForFootprint(ring);
            const wallBaseY = spec ? spec.base : 0.72;
            const isAdmin = b.id === 'bld-admin';
            const isAb2 = b.id === 'bld-ab2';
            const isLibrary = b.id === 'bld-library';
            const isPnb = b.id === 'bld-pnb-bank';
            const isBethania = b.id === 'bld-bethania';
            const isCanteen = b.id === 'bld-canteen';
            const isMech = b.id === 'bld-mech-complex';
            const wallMaterial = new THREE.MeshStandardMaterial({
              color: isAdmin ? '#D6D0C2' : isAb2 ? '#D9D0C1' : isLibrary ? '#E4DED1' : isPnb ? '#D8E3D8' : isBethania ? '#E8D9C7' : isCanteen ? '#E7DDD0' : isMech ? '#D8D4C9' : '#D7D8D0',
              roughness: 0.82,
            });
            const trimMaterial = new THREE.MeshStandardMaterial({
              color: isAdmin ? '#A78F70' : '#B7B8B1',
              roughness: 0.68,
            });

            const plinth = new THREE.Mesh(
              new THREE.ExtrudeGeometry(buildingShape, { depth: wallBaseY, bevelEnabled: false }),
              new THREE.MeshStandardMaterial({ color: '#77766D', roughness: 0.9 })
            );
            plinth.rotation.x = -Math.PI / 2;
            plinth.castShadow = true;
            plinth.receiveShadow = true;
            markerGroup.add(plinth);

            const shell = new THREE.Mesh(
              new THREE.ExtrudeGeometry(buildingShape, { depth: height, bevelEnabled: false }),
              wallMaterial
            );
            shell.rotation.x = -Math.PI / 2;
            shell.position.y = wallBaseY;
            shell.userData = { kind: 'building', id: b.id };
            shell.castShadow = true;
            shell.receiveShadow = true;
            markerGroup.add(shell);
            st.interactiveMeshes.push(shell);
            addFacadeDetails(ring, storyCount, wallBaseY, trimMaterial);

            const roofY = wallBaseY + height;
            const xs = ring.map((point) => toCampusMeters(point.lng, point.lat)[0]);
            const zs = ring.map((point) => toCampusMeters(point.lng, point.lat)[1]);
            const minX = Math.min(...xs);
            const maxX = Math.max(...xs);
            const minZ = Math.min(...zs);
            const maxZ = Math.max(...zs);
            const centerX = (minX + maxX) / 2;
            const centerZ = (minZ + maxZ) / 2;
            const longAlongX = maxX - minX >= maxZ - minZ;
            const spanLong = longAlongX ? maxX - minX : maxZ - minZ;
            const spanShort = longAlongX ? maxZ - minZ : maxX - minX;

            const addSlopedRoof = (vertices: number[], color: string) => {
              const roofGeometry = new THREE.BufferGeometry();
              roofGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
              roofGeometry.computeVertexNormals();
              const roof = new THREE.Mesh(
                roofGeometry,
                new THREE.MeshStandardMaterial({ color, roughness: 0.76, side: THREE.DoubleSide })
              );
              roof.position.set(centerX, 0, centerZ);
              if (!longAlongX) roof.rotation.y = Math.PI / 2;
              roof.castShadow = true;
              roof.receiveShadow = true;
              markerGroup.add(roof);
              return roof;
            };

            if (isAb2) {
              // Proper hip roof: eaves overhang the walls and slightly overlap
              // the wall top, the ridge is inset so both hip ends are real
              // triangles instead of degenerate slivers.
              const halfLong = spanLong / 2 + 0.7;
              const halfShort = spanShort / 2 + 0.7;
              const halfRidge = Math.max(4, halfLong - halfShort * 1.05);
              const eaveY = roofY - 0.06;
              const ridgeY = roofY + 2.5;
              addSlopedRoof(
                [
                  // long-side planes (trapezoids)
                  -halfLong, eaveY, -halfShort, halfLong, eaveY, -halfShort, halfRidge, ridgeY, 0,
                  -halfLong, eaveY, -halfShort, halfRidge, ridgeY, 0, -halfRidge, ridgeY, 0,
                  -halfLong, eaveY, halfShort, -halfRidge, ridgeY, 0, halfLong, eaveY, halfShort,
                  halfLong, eaveY, halfShort, -halfRidge, ridgeY, 0, halfRidge, ridgeY, 0,
                  // hip end triangles
                  -halfLong, eaveY, -halfShort, -halfLong, eaveY, halfShort, -halfRidge, ridgeY, 0,
                  halfLong, eaveY, halfShort, halfLong, eaveY, -halfShort, halfRidge, ridgeY, 0,
                ],
                '#824536'
              );
            } else if (isCanteen) {
              // Gable roof with the ridge along the long axis; the gable ends
              // are closed with wall-coloured triangles so the roof reads solid.
              const halfLong = spanLong / 2 + 0.7;
              const halfShort = spanShort / 2 + 0.6;
              const halfRidge = halfLong - 0.05;
              const eaveY = roofY - 0.06;
              const ridgeY = roofY + 1.9;
              addSlopedRoof(
                [
                  -halfLong, eaveY, -halfShort, halfLong, eaveY, -halfShort, halfRidge, ridgeY, 0,
                  -halfLong, eaveY, -halfShort, halfRidge, ridgeY, 0, -halfRidge, ridgeY, 0,
                  -halfLong, eaveY, halfShort, -halfRidge, ridgeY, 0, halfLong, eaveY, halfShort,
                  halfLong, eaveY, halfShort, -halfRidge, ridgeY, 0, halfRidge, ridgeY, 0,
                ],
                '#9C5636'
              );
              const gableGeometry = new THREE.BufferGeometry();
              const wallHalfLong = spanLong / 2;
              gableGeometry.setAttribute(
                'position',
                new THREE.Float32BufferAttribute(
                  [
                    -halfRidge, roofY, 0, -wallHalfLong, eaveY, -halfShort, -wallHalfLong, eaveY, halfShort,
                    halfRidge, roofY, 0, wallHalfLong, eaveY, halfShort, wallHalfLong, eaveY, -halfShort,
                  ],
                  3
                )
              );
              gableGeometry.computeVertexNormals();
              const gableEnds = new THREE.Mesh(gableGeometry, wallMaterial);
              gableEnds.position.set(centerX, 0, centerZ);
              if (!longAlongX) gableEnds.rotation.y = Math.PI / 2;
              gableEnds.castShadow = true;
              markerGroup.add(gableEnds);
            } else {
              const roofDeck = new THREE.Mesh(
                new THREE.ExtrudeGeometry(buildingShape, { depth: 0.24, bevelEnabled: false }),
                new THREE.MeshStandardMaterial({ color: isAdmin ? '#B6AB99' : '#AAAFA9', roughness: 0.76 })
              );
              roofDeck.rotation.x = -Math.PI / 2;
              roofDeck.position.y = roofY;
              roofDeck.castShadow = true;
              roofDeck.receiveShadow = true;
              markerGroup.add(roofDeck);

              if (!isAdmin && !isLibrary) {
                for (let edge = 0; edge < ring.length; edge++) {
                  const [x1, z1] = toCampusMeters(ring[edge].lng, ring[edge].lat);
                  const [x2, z2] = toCampusMeters(ring[(edge + 1) % ring.length].lng, ring[(edge + 1) % ring.length].lat);
                  const dx = x2 - x1;
                  const dz = z2 - z1;
                  const edgeLength = Math.hypot(dx, dz);
                  if (edgeLength < 1.8) continue;
                  const parapet = new THREE.Mesh(
                    new THREE.BoxGeometry(edgeLength + 0.12, 0.82, 0.3),
                    trimMaterial
                  );
                  parapet.position.set((x1 + x2) / 2, roofY + 0.65, (z1 + z2) / 2);
                  parapet.rotation.y = -Math.atan2(dz, dx);
                  parapet.castShadow = true;
                  markerGroup.add(parapet);
                }

                // Rooftop service rooms only on footprints big enough to hold
                // them; sized as a fraction of the roof so they never hang off
                // small blocks like the bank or canteen.
                if (spanLong >= 30) {
                  const roomLong = Math.min(Math.max(spanLong * 0.32, 4.5), 9);
                  const roomShort = Math.min(Math.max(spanShort * 0.35, 3), 5.5);
                  const serviceRoom = new THREE.Mesh(
                    new THREE.BoxGeometry(
                      longAlongX ? roomLong : roomShort,
                      2.15,
                      longAlongX ? roomShort : roomLong
                    ),
                    new THREE.MeshStandardMaterial({ color: '#C5C8C2', roughness: 0.82 })
                  );
                  serviceRoom.position.set(centerX, roofY + 1.46, centerZ);
                  serviceRoom.castShadow = true;
                  markerGroup.add(serviceRoom);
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
                const stone = new THREE.MeshStandardMaterial({ color: '#D8CFBC', roughness: 0.84 });
                const canopy = new THREE.MeshStandardMaterial({ color: '#5C594E', roughness: 0.78 });
                const column = new THREE.MeshStandardMaterial({ color: '#E1D3B5', roughness: 0.78 });
                const glass = new THREE.MeshStandardMaterial({ color: '#20363B', roughness: 0.32, metalness: 0.18 });
                const addEntryBox = (name: string, geometry: THREE_NS.BufferGeometry, material: THREE_NS.Material, x: number, y: number, z: number, rotation = edgeYaw) => {
                  const mesh = new THREE.Mesh(geometry, material);
                  mesh.name = name;
                  mesh.position.set(x, y, z);
                  mesh.rotation.y = rotation;
                  mesh.castShadow = true;
                  mesh.receiveShadow = true;
                  markerGroup.add(mesh);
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
                  markerGroup.add(shaft);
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
                markerGroup.add(sign);
              }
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

        if (primaryBldIds.has(b.id) || b.id === selectedBuildingId) {
          st.anchorMeta.push({
            id: b.id,
            title: b.abbreviation,
            subtitle: b.hasIndoorMap
              ? `${levels} floors · Indoor`
              : `${levels} floor${levels === 1 ? '' : 's'}`,
            kind: 'building',
            pos: new THREE.Vector3(cx, h + (b.id === 'bld-admin' ? 9 : 3.2), cz),
            selected: b.id === selectedBuildingId,
          });
        } else {
          st.anchorMeta.push({
            id: b.id,
            title: b.abbreviation,
            kind: 'landmark',
            pos: new THREE.Vector3(cx, h + 2.5, cz),
          });
        }
      }

      // Open parking beside the substation: a 40 × 38 m pad, twice the
      // roughly 753 m² substation footprint, with clear individual bays.
      const substation = buildings.find((b) => b.id === 'bld-substation');
      if (substation) {
        const [sx, sz] = toCampusMeters(substation.center.lng, substation.center.lat);
        const lotX = sx + 51;
        const pad = new THREE.Mesh(new THREE.BoxGeometry(39.45, 0.2, 38.18), new THREE.MeshStandardMaterial({ color: '#68736D', roughness: 0.9 }));
        pad.position.set(lotX, 0.18, sz);
        markerGroup.add(pad);
        for (let bay = -3; bay <= 3; bay++) {
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 35), new THREE.MeshBasicMaterial({ color: '#F3EEE1' }));
          stripe.position.set(lotX + bay * 5.35, 0.33, sz);
          markerGroup.add(stripe);
        }
      }

      const admin = buildings.find((b) => b.id === 'bld-admin');
      if (admin) {
        const circleCurb = new THREE.Mesh(
          new THREE.TorusGeometry(3.92, 0.17, 10, 72),
          new THREE.MeshStandardMaterial({ color: '#C9BBA0', roughness: 0.82 })
        );
        circleCurb.name = 'Admin_StJosephCircle_Curb';
        circleCurb.rotation.x = Math.PI / 2;
        circleCurb.position.set(-45.57, 0.2, 6.68);
        circleCurb.receiveShadow = true;
        markerGroup.add(circleCurb);

        const [ax, az] = toCampusMeters(admin.center.lng, admin.center.lat);
        const roofHeight = 0.72 + (admin.storeyCount ?? 2) * 3.8 + 0.38;
        const domeRadius = 7.4;
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(domeRadius, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2),
          new THREE.MeshPhysicalMaterial({ color: '#A9D7E5', roughness: 0.18, metalness: 0.18, transmission: 0.45, transparent: true, opacity: 0.82 })
        );
        dome.position.set(ax, roofHeight + domeRadius * 0.08, az);
        dome.userData = { kind: 'building', id: admin.id };
        markerGroup.add(dome);
        st.interactiveMeshes.push(dome);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(domeRadius, 0.28, 10, 48), new THREE.MeshStandardMaterial({ color: '#D9C395', roughness: 0.45, metalness: 0.35 }));
        rim.rotation.x = Math.PI / 2;
        rim.position.set(ax, roofHeight, az);
        markerGroup.add(rim);
        const finial = new THREE.Mesh(
          new THREE.ConeGeometry(0.34, 1.15, 8),
          new THREE.MeshStandardMaterial({ color: '#D9C395', roughness: 0.38, metalness: 0.45 })
        );
        finial.position.set(ax, roofHeight + domeRadius + 0.55, az);
        markerGroup.add(finial);

        const domeFrameMaterial = new THREE.MeshStandardMaterial({ color: '#D9C395', roughness: 0.42, metalness: 0.38 });
        for (let meridian = 0; meridian < 8; meridian++) {
          const phi = (meridian / 8) * Math.PI * 2;
          const points: THREE_NS.Vector3[] = [];
          for (let sample = 0; sample <= 20; sample++) {
            const theta = (sample / 20) * (Math.PI / 2);
            points.push(new THREE.Vector3(
              ax + domeRadius * Math.sin(theta) * Math.cos(phi),
              roofHeight + domeRadius * Math.cos(theta),
              az + domeRadius * Math.sin(theta) * Math.sin(phi)
            ));
          }
          const rib = new THREE.Mesh(
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 28, 0.075, 6, false),
            domeFrameMaterial
          );
          rib.castShadow = true;
          markerGroup.add(rib);
        }
      }

      const stationery = places.find((p) => p.id === 'plc-stationery')?.coordinates;
      if (stationery) {
        const [gx, gz] = toCampusMeters(stationery.lng, stationery.lat);
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.8, 0.65), new THREE.MeshStandardMaterial({ color: '#E8E0D2', roughness: 0.65 }));
          post.position.set(gx + side * 5.5, 1.4, gz);
          markerGroup.add(post);
        }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(11, 0.18, 0.2), new THREE.MeshStandardMaterial({ color: '#8E9B90', metalness: 0.35, roughness: 0.5 }));
        bar.position.set(gx, 1.5, gz);
        markerGroup.add(bar);
      }

      for (const lm of SECONDARY_LANDMARKS) {
        st.anchorMeta.push({
          id: `lm-${lm.name}`,
          title: lm.name,
          kind: 'landmark',
          pos: new THREE.Vector3(lm.centerM[0], lm.height + 2.5, lm.centerM[1]),
        });
      }

      for (const p of filteredPlaces) {
        if (!p.coordinates) continue;
        const [px, pz] = toCampusMeters(p.coordinates.lng, p.coordinates.lat);
        const isSel = p.id === selectedPlaceId;

        // Sleek floating pin + ring base
        const pinMat = new THREE.MeshStandardMaterial({
          color: isSel ? '#9E331E' : '#B45309',
          roughness: 0.35,
        });
        const head = new THREE.Mesh(new THREE.SphereGeometry(isSel ? 2.2 : 1.55, 16, 16), pinMat);
        head.position.set(px, 8.2, pz);
        head.castShadow = true;
        head.userData = { kind: 'place', id: p.id };

        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 6.8, 10), pinMat);
        stem.position.set(px, 4.1, pz);
        stem.userData = { kind: 'place', id: p.id };

        markerGroup.add(head, stem);
        st.interactiveMeshes.push(head, stem);

        st.anchorMeta.push({
          id: p.id,
          title: p.name,
          kind: 'place',
          pos: new THREE.Vector3(px, 11.5, pz),
          selected: isSel,
        });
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
  }, [
    glbReady,
    buildings,
    filteredPlaces,
    selectedBuilding,
    selectedBuildingId,
    selectedPlaceId,
    selectedRoomId,
    floorLayout,
    theme,
    nightMode,
  ]);

  const cleanLabels = (() => {
    const labelPriority = (l: ProjectedLabel) => l.selected ? 0 : l.kind === 'building' ? 1 : l.kind === 'landmark' ? 2 : 3;
    const ordered = [...labels].filter((l) => l.visible).sort((a, b) => labelPriority(a) - labelPriority(b));
    const accepted: ProjectedLabel[] = [];
    for (const label of ordered) {
      const width = Math.max(72, label.title.length * 7 + 18);
      const collides = accepted.some((other) => {
        const otherWidth = Math.max(72, other.title.length * 7 + 18);
        return Math.abs(label.x - other.x) < (width + otherWidth) / 2 && Math.abs(label.y - other.y) < 35;
      });
      if (!collides || label.selected) accepted.push(label);
    }
    return new Set(accepted.map((label) => label.id));
  })();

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
          <div className="glass flex items-center gap-2.5 rounded-2xl border border-subtle/80 px-4 py-2.5 shadow-lg animate-fade-in">
            <span className="h-4 w-4 rounded-full border-2 border-atlas-accent/30 border-t-atlas-accent animate-spin shrink-0" />
            <span className="text-xs font-medium text-ink-primary"><MessageText source={"Loading 3D SJEC Campus…"} /></span>
          </div>
        </div>
      )}

      {/* Projected 3D Labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((lbl) => {
          if (!lbl.visible || !cleanLabels.has(lbl.id)) return null;
          if (lbl.kind === 'landmark') {
            return (
              <div
                key={lbl.id}
                style={{ left: `${lbl.x}px`, top: `${lbl.y}px`, transform: 'translate(-50%, -100%)' }}
                className="pointer-events-none absolute rounded-md bg-surface/75 px-1.5 py-0.5 text-[9px] font-medium text-ink-secondary backdrop-blur-sm border border-subtle/60 whitespace-nowrap"
              >
                {lbl.title}
              </div>
            );
          }
          return (
            <button
              key={lbl.id}
              type="button"
              onClick={() => {
                if (lbl.kind === 'building') onSelectBuilding(lbl.id);
                if (lbl.kind === 'place') onSelectPlace(lbl.id);
                if (lbl.kind === 'room') onSelectRoom(lbl.id);
              }}
              style={{
                left: `${lbl.x}px`,
                top: `${lbl.y}px`,
                transform: 'translate(-50%, -100%)',
              }}
              className={cn(
                'pointer-events-auto absolute rounded-md border px-2 py-0.5 text-left shadow-sm backdrop-blur-md transition-transform hover:scale-105',
                lbl.selected
                  ? 'border-atlas-accent bg-atlas-accent text-white'
                  : lbl.kind === 'building'
                  ? 'border-subtle bg-surface/90 text-ink-primary'
                  : 'border-subtle/80 bg-surface/88 text-ink-primary'
              )}
            >
              <div className="text-[11px] font-bold leading-tight whitespace-nowrap">{lbl.title}</div>
              {lbl.subtitle && (
                <div className={cn('text-[9px] tabular-nums leading-tight whitespace-nowrap', lbl.selected ? 'text-white/90' : 'text-ink-muted')}>
                  {lbl.subtitle}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Right-side Floating Map Controls (positioned clear of top floating search) */}
      <div className="absolute right-3 bottom-24 lg:bottom-12 flex flex-col gap-1.5 z-10">
        <div className="glass inline-flex flex-col rounded-xl border border-subtle/80 shadow-md overflow-hidden">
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
            }}
            aria-label="Zoom in 3D campus"
            title="Zoom in"
            className="flex h-10 w-full items-center justify-center text-ink-primary hover:bg-elevated/80 transition-colors border-b border-subtle/60"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const st = sceneStateRef.current;
              if (!st) return;
              const offset = st.camera.position.clone().sub(st.controls.target);
              const nextLen = Math.min(320, offset.length() * 1.28);
              offset.setLength(nextLen);
              st.cameraGoal = {
                pos: st.controls.target.clone().add(offset),
                target: st.controls.target.clone(),
              };
            }}
            aria-label="Zoom out 3D campus"
            title="Zoom out"
            className="flex h-10 w-full items-center justify-center text-ink-primary hover:bg-elevated/80 transition-colors"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onSwitchTo2DMap}
          aria-label="Switch to 2D MapLibre map"
          className="glass inline-flex items-center justify-center gap-1.5 rounded-xl border border-subtle/80 px-3 min-h-[42px] text-xs font-semibold text-ink-primary shadow-md hover:bg-elevated/80 transition-colors"
        >
          <Layers className="h-3.5 w-3.5 text-atlas-accent" /> <MessageText source={"2D Map"} /></button>

        <button
          type="button"
          onClick={onOpenStartPicker}
          aria-label="Set starting location manually"
          className="glass inline-flex items-center justify-center gap-1.5 rounded-xl border border-subtle/80 px-3 min-h-[42px] text-xs font-medium text-ink-primary shadow-md hover:bg-elevated/80 transition-colors"
        >
          <Navigation2 className="h-3.5 w-3.5 text-atlas-confirmed" /> <MessageText source={"Start"} /></button>

        <button
          type="button"
          onClick={() => {
            if (selectedBuildingId) {
              onSelectBuilding(undefined);
            } else if (sceneStateRef.current) {
              const st = sceneStateRef.current;
              st.cameraGoal = {
                pos: new st.THREE.Vector3(108, 96, 138),
                target: new st.THREE.Vector3(8, 5, 4),
              };
            }
          }}
          aria-label="Recenter 3D campus"
          className="glass inline-flex items-center justify-center gap-1.5 rounded-xl border border-subtle/80 px-3 min-h-[42px] text-xs font-medium text-ink-primary shadow-md hover:bg-elevated/80 transition-colors"
        >
          <LocateFixed className="h-3.5 w-3.5" /> {selectedBuildingId ? 'Outside' : 'Reset'}
        </button>
      </div>

      {/* Right-Edge Vertical Floor Rail when a Building is Selected */}
      {selectedBuilding && (
        <nav
          aria-label={`${selectedBuilding.abbreviation} floor selector`}
          className="glass absolute right-3 top-1/2 -translate-y-1/2 z-10 flex max-h-[62vh] overflow-y-auto flex-col gap-1 rounded-2xl border border-subtle/80 p-1.5 shadow-xl scrollbar-hide animate-scale-in"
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
                  'flex h-11 min-w-[44px] px-2 items-center justify-center rounded-xl text-xs font-bold transition-all',
                  active
                    ? 'bg-atlas-accent text-white shadow-sm'
                    : 'bg-elevated/70 text-ink-primary hover:bg-elevated'
                )}
              >
                {flr.shortLabel}
              </button>
            );
          })}
        </nav>
      )}

      {/* Subtle Bottom Legend & Attribution */}
      <div className="pointer-events-none absolute bottom-2.5 left-3 flex flex-wrap items-center gap-1.5 z-10 max-w-[calc(100%-80px)]">
        <span className="glass rounded-xl border border-subtle/80 px-3 py-1.5 text-[11px] font-medium text-ink-secondary shadow-sm">
          {selectedBuilding
            ? `${selectedBuilding.name}${floorLayout ? ' · 3D Floor Cutaway (tap rooms)' : ' · Exterior focus'}`
          : 'Tap a building to inspect it · labels stay clear as you explore'}
        </span>
        <span className="hidden md:inline-flex items-center gap-2 rounded-xl border border-subtle bg-surface/88 px-2.5 py-1.5 text-[10px] text-ink-secondary backdrop-blur-md">
          {floorLayout ? (
            <>
              <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-blue-500 inline-block" /> <MessageText source={"Class"} /></span>
              <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-500 inline-block" /> <MessageText source={"Lab"} /></span>
              <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-purple-500 inline-block" /> <MessageText source={"Hall"} /></span>
              <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-amber-500 inline-block" /> <MessageText source={"Office"} /></span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-600 inline-block" /> <MessageText source={"Greenery"} /></span>
              <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-orange-600 inline-block" /> <MessageText source={"Track &amp; Courts"} /></span>
              <span className="inline-flex items-center gap-1"><Box className="h-3 w-3" /> <MessageText source={"© OSM"} /></span>
            </>
          )}
        </span>
      </div>
    </div>
  );
}
