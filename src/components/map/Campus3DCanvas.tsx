import { useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE_NS from 'three';
import { Box, Layers, LocateFixed, Navigation2, ZoomIn, ZoomOut } from 'lucide-react';
import type { Building, CampusPlace, Floor, PlaceCategory } from '@/types/atlas';
import type { ParsedFloorLayout3D } from '@/engines/mapping/floorSvgTo3D';
import { useThemeContext } from '@/contexts/ThemeContext';
import { resolvePublicAssetUrl, cn } from '@/lib/utils';
import { CampusMapView } from './CampusMapView';
import { getShapeColor } from './FloorSpaceBreakdown';
import { getClippedCampusRoads, type CampusSceneJsonPayload } from '@/engines/mapping/geojsonBuilders';
import { routeEdges as campusRouteEdges, routeNodes as campusRouteNodes } from '@/data/routeGraph';
import { MessageText } from '@/ui-v2/i18n';

const ORIGIN_LNG = 74.8991;
const ORIGIN_LAT = 12.9106;
const retiredRoofMeshNames = new Set([
  // These duplicate procedural roofs; the building geometry already has its roof.
  'RoofPart_1', 'RoofPart_2', 'RoofPart_4', 'RoofPart_14',
  // Roof nodes 17–22 remain in the older bundled GLB but have no current source geometry.
  'RoofPart_17', 'RoofPart_18', 'RoofPart_19', 'RoofPart_20', 'RoofPart_21', 'RoofPart_22',
]);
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
  { name: 'Student Square', centerM: [-11, 20], height: 2 },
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
    ]).then(([THREE, { OrbitControls }, { GLTFLoader }]) => {
      if (disposed || !mountRef.current) return;

      const container = mountRef.current;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 520;

      const scene = new THREE.Scene();
      const isDark = theme === 'dark';
      const skyColor = nightMode ? '#050913' : isDark ? '#0B1120' : '#CEE5F9';
      scene.background = new THREE.Color(skyColor);
      scene.fog = new THREE.FogExp2(skyColor, nightMode ? 0.0018 : 0.0014);

      const camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 1200);
      camera.position.set(108, 96, 138);

      const renderer = new THREE.WebGLRenderer({ antialias: !nightMode, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, nightMode ? 1.25 : 2));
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
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.bias = -0.0004;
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
          const amphiClearCenter = toCampusMeters(74.899424, 12.911408);
          const retiredRoofMeshes: THREE_NS.Object3D[] = [];
          gltf.scene.traverse((obj) => {
            if (/^(Palm|Tree)/.test(obj.name)) {
              const treePosition = new THREE.Vector3();
              obj.getWorldPosition(treePosition);
              if (Math.hypot(treePosition.x - amphiClearCenter[0], treePosition.z - amphiClearCenter[1]) < 23) {
                obj.visible = false;
              }
            }
            if (retiredRoofMeshNames.has(obj.name)) retiredRoofMeshes.push(obj);
            if (/^(Road|Verge)_/.test(obj.name)) obj.visible = false;
            if (obj.name === 'RoofPart_6') {
              // Align the imported Mech roof wing with the updated campus footprint.
              obj.position.x -= 3;
              obj.position.z -= 8;
            }
            if (obj.name.startsWith('PARK_PAV_')) obj.visible = false;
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
          void fetch(resolvePublicAssetUrl('/data/sjec-campus-3d-scene.json?v=2026-11-29-campus-road-roof-rebuild-v1'))
            .then((response) => response.ok ? response.json() as Promise<CampusSceneJsonPayload> : null)
            .then((payload) => {
              if (disposed || !payload) return;
              const clippedRoads = getClippedCampusRoads(payload);
              for (const road of clippedRoads) {
                const halfWidth = Math.max(1.1, road.width / 2);
                const positions: number[] = [];
                const worldPoints = road.pointsM.map(([x, northing]) => [x, -northing] as const);
                for (let index = 1; index < worldPoints.length; index++) {
                  const [ax, az] = worldPoints[index - 1];
                  const [bx, bz] = worldPoints[index];
                  const dx = bx - ax;
                  const dz = bz - az;
                  const length = Math.hypot(dx, dz);
                  if (length < 0.5) continue;
                  const nx = (-dz / length) * halfWidth;
                  const nz = (dx / length) * halfWidth;
                  const y = 0.15;
                  positions.push(
                    ax + nx, y, az + nz, ax - nx, y, az - nz, bx + nx, y, bz + nz,
                    ax - nx, y, az - nz, bx - nx, y, bz - nz, bx + nx, y, bz + nz
                  );
                }
                if (positions.length === 0) continue;
                const geometry = new THREE.BufferGeometry();
                geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
                geometry.computeVertexNormals();
                const surface = new THREE.Mesh(
                  geometry,
                  new THREE.MeshStandardMaterial({
                    color: road.pedestrian ? '#C9BFAF' : '#30363B',
                    roughness: 0.92,
                    side: THREE.DoubleSide,
                  })
                );
                surface.name = `CampusRoad_${road.name.replaceAll(' ', '_')}`;
                surface.receiveShadow = true;
                campusGroup.add(surface);
              }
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
        const levels = b.storeyCount ?? Math.max(b.floorIds.length, 1);
        const h = levels * 3.8 + 1.8;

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
            const storyCount = b.storeyCount ?? b.floorIds.length;
            const height = storyCount * 3.8;
            const buildingShape = shapeForFootprint(ring);
            const wallBaseY = 0.72;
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
            if (isAb2) {
              const xs = ring.map((point) => toCampusMeters(point.lng, point.lat)[0]);
              const zs = ring.map((point) => toCampusMeters(point.lng, point.lat)[1]);
              const minX = Math.min(...xs);
              const maxX = Math.max(...xs);
              const minZ = Math.min(...zs);
              const maxZ = Math.max(...zs);
              const centerX = (minX + maxX) / 2;
              const centerZ = (minZ + maxZ) / 2;
              const longAlongX = maxX - minX >= maxZ - minZ;
              const halfLong = (longAlongX ? maxX - minX : maxZ - minZ) / 2 + 0.7;
              const halfShort = (longAlongX ? maxZ - minZ : maxX - minX) / 2 + 0.7;
              const roofGeometry = new THREE.BufferGeometry();
              const eaveY = roofY + 0.42;
              const ridgeY = roofY + 2.65;
              const halfRidge = halfLong;
              const vertices = [
                -halfLong, eaveY, -halfShort, halfLong, eaveY, -halfShort, halfRidge, ridgeY, 0,
                -halfLong, eaveY, -halfShort, halfRidge, ridgeY, 0, -halfLong, eaveY, halfShort,
                -halfLong, eaveY, halfShort, halfRidge, ridgeY, 0, halfLong, eaveY, halfShort,
                halfLong, eaveY, -halfShort, halfRidge, ridgeY, 0, halfLong, eaveY, halfShort,
                -halfLong, eaveY, -halfShort, -halfLong, eaveY, halfShort, -halfLong, eaveY, 0,
                halfLong, eaveY, -halfShort, halfLong, eaveY, 0, halfLong, eaveY, halfShort,
              ];
              roofGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
              roofGeometry.computeVertexNormals();
              const roof = new THREE.Mesh(
                roofGeometry,
                new THREE.MeshStandardMaterial({ color: '#824536', roughness: 0.76, side: THREE.DoubleSide })
              );
              roof.position.set(centerX, 0, centerZ);
              if (!longAlongX) roof.rotation.y = Math.PI / 2;
              roof.castShadow = true;
              roof.receiveShadow = true;
              markerGroup.add(roof);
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

                const serviceRoom = new THREE.Mesh(
                  new THREE.BoxGeometry(7.2, 2.15, 4.8),
                  new THREE.MeshStandardMaterial({ color: '#C5C8C2', roughness: 0.82 })
                );
                serviceRoom.position.set(cx + 8, roofY + 1.46, cz);
                serviceRoom.castShadow = true;
                markerGroup.add(serviceRoom);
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
