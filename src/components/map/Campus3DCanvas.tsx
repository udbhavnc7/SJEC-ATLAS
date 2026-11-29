import { useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE_NS from 'three';
import { Box, Layers, LocateFixed, Navigation2 } from 'lucide-react';
import type { Building, CampusPlace, Floor, PlaceCategory, Room } from '@/types/atlas';
import type { ParsedFloorLayout3D } from '@/engines/mapping/floorSvgTo3D';
import { useThemeContext } from '@/contexts/ThemeContext';
import { resolvePublicAssetUrl, cn } from '@/lib/utils';
import { CampusMapView } from './CampusMapView';
import { getShapeColor } from './FloorSpaceBreakdown';

const ORIGIN_LNG = 74.8991;
const ORIGIN_LAT = 12.9106;
const M_PER_LAT = 111320;
const M_PER_LNG = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

function toCampusMeters(lng: number, lat: number): [number, number] {
  // Three.js scene frame: +X = East, -Z = North (right-handed Y-up matching GLB export)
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

interface ProjectedLabel {
  id: string;
  title: string;
  subtitle?: string;
  kind: 'building' | 'place' | 'room';
  x: number;
  y: number;
  visible: boolean;
  selected?: boolean;
}

export interface Campus3DCanvasProps {
  buildings: Building[];
  places: CampusPlace[];
  floors: Floor[];
  rooms: Room[];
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
      kind: 'building' | 'place' | 'room';
      pos: THREE_NS.Vector3;
      selected?: boolean;
    }>;
    cameraGoal?: { pos: THREE_NS.Vector3; target: THREE_NS.Vector3 };
  } | null>(null);

  const callbacksRef = useRef({
    onSelectPlace,
    onSelectBuilding,
    onSelectRoom,
  });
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

  const filteredPlaces = useMemo(() => {
    if (selectedCategories.length === 0) return places;
    return places.filter((p) => selectedCategories.includes(p.category));
  }, [places, selectedCategories]);

  // Initialize Three.js + Blender GLB scene once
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
      scene.background = new THREE.Color(isDark ? '#0B1120' : '#E8EEF4');
      scene.fog = new THREE.Fog(isDark ? '#0B1120' : '#E8EEF4', 240, 560);

      const camera = new THREE.PerspectiveCamera(44, w / h, 0.5, 1200);
      camera.position.set(115, 110, 145);

      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.maxPolarAngle = Math.PI * 0.47;
      controls.minDistance = 18;
      controls.maxDistance = 360;
      controls.target.set(12, 6, 8);
      controls.update();

      // Lighting: hemisphere + warm directional sun
      const hemi = new THREE.HemisphereLight('#FFFBEB', '#64748B', isDark ? 0.65 : 1.05);
      scene.add(hemi);

      const sun = new THREE.DirectionalLight('#FFF7ED', isDark ? 0.9 : 1.35);
      sun.position.set(110, 175, 95);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 450;
      const d = 180;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      scene.add(sun);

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
      };

      // Load Blender-generated GLB campus
      const loader = new GLTFLoader();
      loader.load(
        resolvePublicAssetUrl('/models/sjec-campus.glb'),
        (gltf) => {
          if (disposed) return;
          gltf.scene.traverse((obj) => {
            if ((obj as THREE_NS.Mesh).isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          campusGroup.add(gltf.scene);
          setGlbReady(true);
        },
        undefined,
        () => {
          // Fallback ground plane if GLB fails
          const plane = new THREE.Mesh(
            new THREE.PlaneGeometry(400, 400),
            new THREE.MeshLambertMaterial({ color: isDark ? '#111827' : '#DDE5D9' })
          );
          plane.rotation.x = -Math.PI / 2;
          plane.receiveShadow = true;
          campusGroup.add(plane);
          setGlbReady(true);
        }
      );

      // Raycasting for clicking 3D buildings, places, and indoor rooms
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
            const visible = projVec.z < 1 && projVec.x > -1.05 && projVec.x < 1.05 && projVec.y > -1.05 && projVec.y < 1.05;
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
  }, [webgl]);

  // Sync theme background/fog dynamically
  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;
    const isDark = theme === 'dark';
    const bg = new st.THREE.Color(isDark ? '#0B1120' : '#E8EEF4');
    st.scene.background = bg;
    if (st.scene.fog) st.scene.fog.color = bg;
  }, [theme]);

  // Sync interactive building hit proxies, place pins, AND 3D floor cutaway
  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;
    const { THREE, campusGroup, cutawayGroup, markerGroup } = st;

    // Clear previous dynamic groups
    while (cutawayGroup.children.length) cutawayGroup.remove(cutawayGroup.children[0]);
    while (markerGroup.children.length) markerGroup.remove(markerGroup.children[0]);
    st.interactiveMeshes = [];
    st.anchorMeta = [];

    const inFloorCutaway = Boolean(selectedBuilding && floorLayout);
    campusGroup.visible = !inFloorCutaway;

    if (!inFloorCutaway) {
      // Campus 3D mode: add clickable building hit proxies & place pins
      for (const b of buildings) {
        const ring = b.footprintPolygon ?? [];
        const [cx, cz] = toCampusMeters(b.center.lng, b.center.lat);
        const levels = b.id === 'bld-ab3' ? 9 : b.id === 'bld-ab2' ? 5 : b.id === 'bld-ab1' ? 5 : 2;
        const h = levels * 3.8 + 1.5;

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
            color: isSel ? '#2563EB' : '#4F46E5',
            transparent: true,
            opacity: isSel ? 0.35 : 0.04,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.rotation.x = -Math.PI / 2;
          mesh.userData = { kind: 'building', id: b.id };
          markerGroup.add(mesh);
          st.interactiveMeshes.push(mesh);
        }

        st.anchorMeta.push({
          id: b.id,
          title: b.abbreviation,
          subtitle: b.hasIndoorMap ? `${b.floorIds.length} floor(s)` : 'Pending survey',
          kind: 'building',
          pos: new THREE.Vector3(cx, h + 3.5, cz),
          selected: b.id === selectedBuildingId,
        });
      }

      // Outdoor place pins
      for (const p of filteredPlaces) {
        if (!p.coordinates) continue;
        const [px, pz] = toCampusMeters(p.coordinates.lng, p.coordinates.lat);
        const isSel = p.id === selectedPlaceId;
        const pin = new THREE.Mesh(
          new THREE.CylinderGeometry(isSel ? 2.4 : 1.7, 0.4, 7, 16),
          new THREE.MeshLambertMaterial({ color: isSel ? '#2563EB' : '#EA580C' })
        );
        pin.position.set(px, 4.5, pz);
        pin.castShadow = true;
        pin.userData = { kind: 'place', id: p.id };
        markerGroup.add(pin);
        st.interactiveMeshes.push(pin);

        st.anchorMeta.push({
          id: p.id,
          title: p.name,
          kind: 'place',
          pos: new THREE.Vector3(px, 10.5, pz),
          selected: isSel,
        });
      }

      if (selectedBuilding) {
        const [bx, bz] = toCampusMeters(selectedBuilding.center.lng, selectedBuilding.center.lat);
        st.cameraGoal = {
          pos: new THREE.Vector3(bx + 42, 46, bz + 55),
          target: new THREE.Vector3(bx, 8, bz),
        };
      }
    } else if (floorLayout) {
      // 3D Floor Cutaway Stage: crisp rooms proportional to real space!
      const isDark = theme === 'dark';
      const basePlate = new THREE.Mesh(
        new THREE.BoxGeometry(floorLayout.widthMeters + 4, 0.8, floorLayout.depthMeters + 4),
        new THREE.MeshLambertMaterial({ color: isDark ? '#1E293B' : '#F8FAFC' })
      );
      basePlate.position.set(0, -0.4, 0);
      basePlate.receiveShadow = true;
      cutawayGroup.add(basePlate);

      const grid = new THREE.GridHelper(
        Math.max(floorLayout.widthMeters, floorLayout.depthMeters) + 12,
        18,
        isDark ? '#334155' : '#CBD5E1',
        isDark ? '#1E293B' : '#E2E8F0'
      );
      grid.position.y = 0.02;
      cutawayGroup.add(grid);

      for (const s of floorLayout.shapes) {
        if (s.kind === 'corridor') {
          const slab = new THREE.Mesh(
            new THREE.BoxGeometry(s.widthMeters, 0.2, s.depthMeters),
            new THREE.MeshLambertMaterial({ color: isDark ? '#334155' : '#E2E8F0' })
          );
          slab.position.set(s.xMeters, 0.1, s.zMeters);
          slab.receiveShadow = true;
          cutawayGroup.add(slab);
          continue;
        }

        if (s.kind === 'stairs') {
          // 4-step 3D staircase block
          for (let step = 0; step < 4; step++) {
            const stepMesh = new THREE.Mesh(
              new THREE.BoxGeometry(s.widthMeters / 4, (step + 1) * 0.75, s.depthMeters),
              new THREE.MeshLambertMaterial({ color: '#475569' })
            );
            stepMesh.position.set(
              s.xMeters - s.widthMeters / 2 + (step + 0.5) * (s.widthMeters / 4),
              ((step + 1) * 0.75) / 2,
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
        const height = s.kind === 'entrance' ? 0.5 : s.kind === 'elevator' ? 4.2 : 3.4;
        const color = isSel ? '#2563EB' : getShapeColor(s);

        const geo = new THREE.BoxGeometry(s.widthMeters, height, s.depthMeters);
        const mat = new THREE.MeshLambertMaterial({
          color,
          transparent: true,
          opacity: isSel ? 0.95 : 0.86,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(s.xMeters, height / 2, s.zMeters);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        // Crisp architectural edges
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo),
          new THREE.LineBasicMaterial({ color: isSel ? '#1D4ED8' : '#0F172A', transparent: true, opacity: 0.35 })
        );
        mesh.add(edges);

        if (s.roomId) {
          mesh.userData = { kind: 'room', id: s.roomId };
          st.interactiveMeshes.push(mesh);
        }
        cutawayGroup.add(mesh);

        if (s.kind !== 'entrance') {
          st.anchorMeta.push({
            id: s.roomId ?? s.id,
            title: s.label,
            subtitle: `${s.areaSqMeters} m² (${s.areaSharePct}%)`,
            kind: 'room',
            pos: new THREE.Vector3(s.xMeters, height + 1.4, s.zMeters),
            selected: isSel,
          });
        }
      }

      st.cameraGoal = {
        pos: new THREE.Vector3(0, 56, 62),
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
  ]);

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
    <div className={cn('relative w-full h-full min-h-[340px] overflow-hidden rounded-card border border-subtle', className)}>
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" aria-label="SJEC Blender 3D Campus" />

      {/* Projected 3D Labels */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((lbl) => {
          if (!lbl.visible) return null;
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
                'pointer-events-auto absolute rounded-lg border px-2 py-1 text-left shadow-md backdrop-blur-sm transition-transform hover:scale-105',
                lbl.selected
                  ? 'border-atlas-accent bg-atlas-accent text-white'
                  : lbl.kind === 'building'
                  ? 'border-subtle bg-surface/95 text-ink-primary'
                  : 'border-subtle bg-surface/90 text-ink-primary'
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

      {/* Top-right 3D Controls */}
      <div className="absolute right-3 top-3 flex flex-col gap-1.5 z-10">
        <button
          type="button"
          onClick={onSwitchTo2DMap}
          aria-label="Switch to 2D MapLibre map"
          className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-surface/95 px-3 min-h-[42px] text-xs font-semibold text-ink-primary shadow-sm backdrop-blur-sm hover:bg-elevated"
        >
          <Layers className="h-3.5 w-3.5 text-atlas-accent" /> 2D Map
        </button>

        <button
          type="button"
          onClick={onOpenStartPicker}
          aria-label="Set starting location manually"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-subtle bg-surface/95 px-3 min-h-[42px] text-xs font-medium text-ink-primary shadow-sm backdrop-blur-sm hover:bg-elevated"
        >
          <Navigation2 className="h-3.5 w-3.5 text-atlas-confirmed" /> Set Start
        </button>

        <button
          type="button"
          onClick={() => {
            if (selectedBuildingId) {
              onSelectBuilding(undefined);
            } else if (sceneStateRef.current) {
              const st = sceneStateRef.current;
              st.cameraGoal = {
                pos: new st.THREE.Vector3(115, 110, 145),
                target: new st.THREE.Vector3(12, 6, 8),
              };
            }
          }}
          aria-label="Recenter 3D campus"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-subtle bg-surface/95 px-3 min-h-[42px] text-xs font-medium text-ink-primary shadow-sm backdrop-blur-sm hover:bg-elevated"
        >
          <LocateFixed className="h-3.5 w-3.5" /> {selectedBuildingId ? 'Outside' : 'Reset'}
        </button>
      </div>

      {/* Right-Edge Floor Rail when a Building is Selected (inspired by sjec-navigator) */}
      {selectedBuilding && (
        <nav
          aria-label={`${selectedBuilding.abbreviation} floor selector`}
          className="absolute right-3 top-1/2 -translate-y-1/2 z-10 flex flex-col gap-1.5 rounded-xl border border-subtle bg-surface/95 p-1.5 shadow-lg backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => onSelectBuilding(undefined)}
            title="Return to full 3D campus"
            className="flex h-10 px-2.5 items-center justify-center rounded-lg text-[10px] font-semibold text-ink-secondary hover:bg-elevated"
          >
            Out
          </button>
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
                  'flex h-11 min-w-[44px] px-2 items-center justify-center rounded-lg text-xs font-bold transition-colors',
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

      {/* Bottom status / hint bar */}
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 z-10">
        <span className="rounded-lg border border-subtle bg-surface/90 px-2.5 py-1 text-[11px] font-medium text-ink-secondary backdrop-blur-sm">
          {selectedBuilding
            ? `${selectedBuilding.name}${floorLayout ? ' · 3D Floor Cutaway (tap rooms)' : ' · Exterior focus'}`
            : 'Blender 3D Campus · Tap AB-I, AB-II, AB-III or Admin to view floors'}
        </span>
        <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-subtle bg-surface/90 px-2.5 py-1 text-[10px] text-ink-muted backdrop-blur-sm">
          <Box className="h-3 w-3" /> © OpenStreetMap contributors
        </span>
      </div>
    </div>
  );
}
