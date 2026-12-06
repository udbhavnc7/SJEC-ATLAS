import type * as THREE_NS from 'three';

type ThreeLib = typeof THREE_NS;

export interface AcademicEnhanceParams {
  THREE: ThreeLib;
  group: THREE_NS.Group;
  buildingId: string;
  ptsM: ReadonlyArray<readonly [number, number]>;
  wallBaseY: number;
  height: number;
  roofY: number;
  centerX: number;
  centerZ: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  plasterTexture: THREE_NS.Texture;
  terracottaTexture: THREE_NS.Texture;
  nightMode: boolean;
}

/**
 * Adds structural vertical pilasters, recessed podium accents, glazed stair/lift atriums,
 * entrance porticos, and signature rooftop details to Academic Blocks I–IV.
 */
export function enhanceAcademicBlock({
  THREE,
  group,
  buildingId,
  ptsM,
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
}: AcademicEnhanceParams): void {
  if (ptsM.length < 3) return;

  const winding = ptsM.reduce((area, pt, i) => {
    const next = ptsM[(i + 1) % ptsM.length];
    return area + pt[0] * next[1] - next[0] * pt[1];
  }, 0);

  const pilasterMat = new THREE.MeshStandardMaterial({
    color: buildingId === 'bld-ab3' ? '#D6D2C7' : '#D5CBB8',
    map: plasterTexture,
    roughness: 0.84,
  });
  const accentBandMat = new THREE.MeshStandardMaterial({
    color: buildingId === 'bld-ab3' ? '#943B29' : '#8F4231',
    roughness: 0.72,
  });
  const curtainGlassMat = new THREE.MeshStandardMaterial({
    color: nightMode ? '#E09B56' : '#1E3C4B',
    roughness: nightMode ? 0.34 : 0.1,
    metalness: nightMode ? 0.06 : 0.42,
    envMapIntensity: nightMode ? 0.35 : 1.45,
    emissive: nightMode ? '#FFAE5C' : '#0E202B',
    emissiveIntensity: nightMode ? 0.52 : 0.14,
  });
  const metalFrameMat = new THREE.MeshStandardMaterial({
    color: '#343D46',
    roughness: 0.42,
    metalness: 0.52,
  });
  const stoneStepMat = new THREE.MeshStandardMaterial({
    color: '#CFC6B4',
    roughness: 0.86,
  });

  // 1. Batched architectural structural pilasters (columns along perimeter bays)
  const pilasterPlacements: Array<{ x: number; z: number; yaw: number }> = [];
  const accentEdges: Array<{ x: number; z: number; len: number; yaw: number }> = [];
  for (let i = 0; i < ptsM.length; i++) {
    const [ax, az] = ptsM[i];
    const [bx, bz] = ptsM[(i + 1) % ptsM.length];
    const dx = bx - ax;
    const dz = bz - az;
    const edgeLen = Math.hypot(dx, dz);
    if (edgeLen < 5.5) continue;

    const outX = winding > 0 ? dz / edgeLen : -dz / edgeLen;
    const outZ = winding > 0 ? -dx / edgeLen : dx / edgeLen;
    const yaw = Math.atan2(outX, outZ);

    accentEdges.push({
      x: (ax + bx) / 2 + outX * 0.16,
      z: (az + bz) / 2 + outZ * 0.16,
      len: edgeLen + 0.2,
      yaw: -Math.atan2(dz, dx),
    });

    const bays = Math.max(2, Math.round(edgeLen / 6.2));
    for (let k = 0; k <= bays; k++) {
      const t = k / bays;
      pilasterPlacements.push({
        x: ax + dx * t + outX * 0.16,
        z: az + dz * t + outZ * 0.16,
        yaw,
      });
    }
  }

  if (pilasterPlacements.length > 0) {
    const pilasters = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.42, height + 0.15, 0.34),
      pilasterMat,
      pilasterPlacements.length
    );
    const dummy = new THREE.Object3D();
    pilasterPlacements.forEach((p, idx) => {
      dummy.position.set(p.x, wallBaseY + height / 2, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pilasters.setMatrixAt(idx, dummy.matrix);
    });
    pilasters.instanceMatrix.needsUpdate = true;
    pilasters.receiveShadow = true;
    group.add(pilasters);
  }

  if (accentEdges.length > 0) {
    // Ground-podium terracotta band + upper cornice collar belt
    const bandMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.28, 0.38),
      accentBandMat,
      accentEdges.length * 2
    );
    const dummy = new THREE.Object3D();
    accentEdges.forEach((e, idx) => {
      dummy.position.set(e.x, wallBaseY + 3.68, e.z);
      dummy.rotation.set(0, e.yaw, 0);
      dummy.scale.set(e.len, 1, 1);
      dummy.updateMatrix();
      bandMesh.setMatrixAt(idx * 2, dummy.matrix);

      dummy.position.set(e.x, roofY - 0.16, e.z);
      dummy.updateMatrix();
      bandMesh.setMatrixAt(idx * 2 + 1, dummy.matrix);
    });
    bandMesh.instanceMatrix.needsUpdate = true;
    group.add(bandMesh);
  }

  // Helper to build a columned stone-and-concrete entrance porch facing a cardinal direction
  const addEntrancePortico = (
    px: number,
    pz: number,
    yaw: number,
    width: number,
    depth: number,
    canopyY: number,
    cols = 4
  ) => {
    const porch = new THREE.Group();
    porch.position.set(px, 0, pz);
    porch.rotation.y = yaw;

    // 3 granite approach steps
    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(width + (2 - s) * 0.7, 0.24, depth + (2 - s) * 0.55),
        stoneStepMat
      );
      step.position.set(0, 0.12 + s * 0.24, 0);
      step.receiveShadow = true;
      porch.add(step);
    }

    // Recessed glazed double vestibule
    const foyer = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.62, canopyY - 0.8, 0.5),
      curtainGlassMat
    );
    foyer.position.set(0, (canopyY - 0.8) / 2 + 0.72, -depth / 2 + 0.28);
    porch.add(foyer);

    // Cylindrical structural columns
    const colH = canopyY - 0.72;
    for (let c = 0; c < cols; c++) {
      const frac = cols === 1 ? 0 : (c / (cols - 1) - 0.5) * (width * 0.84);
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.34, colH, 8),
        pilasterMat
      );
      col.position.set(frac, 0.72 + colH / 2, depth / 2 - 0.55);
      col.castShadow = true;
      porch.add(col);
    }

    // Overhanging portico canopy roof + terracotta trim band
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.8, 0.44, depth + 0.4),
      stoneStepMat
    );
    slab.position.set(0, canopyY + 0.22, 0);
    slab.castShadow = true;
    slab.receiveShadow = true;
    porch.add(slab);

    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.92, 0.22, depth + 0.52),
      accentBandMat
    );
    fascia.position.set(0, canopyY + 0.46, 0);
    porch.add(fascia);

    group.add(porch);
  };

  // Helper to build a projecting full-height glass staircase/lift curtain-wall tower
  const addGlazedStairTower = (
    tx: number,
    tz: number,
    yaw: number,
    towerWidth: number,
    towerDepth: number,
    topH: number,
    fins = true
  ) => {
    const tower = new THREE.Group();
    tower.position.set(tx, 0, tz);
    tower.rotation.y = yaw;

    const glassCore = new THREE.Mesh(
      new THREE.BoxGeometry(towerWidth, topH, towerDepth),
      curtainGlassMat
    );
    glassCore.position.y = wallBaseY + topH / 2;
    glassCore.castShadow = true;
    tower.add(glassCore);

    if (fins) {
      for (const side of [-1, 1]) {
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, topH + 1.4, towerDepth + 0.55),
          accentBandMat
        );
        fin.position.set(side * (towerWidth / 2 + 0.24), wallBaseY + (topH + 1.4) / 2, 0);
        fin.castShadow = true;
        tower.add(fin);
      }
    }

    // Horizontal mullion transoms every storey
    const stories = Math.max(2, Math.round(topH / 3.8));
    const transoms = new THREE.InstancedMesh(
      new THREE.BoxGeometry(towerWidth + 0.16, 0.14, towerDepth + 0.16),
      metalFrameMat,
      stories
    );
    const dummy = new THREE.Object3D();
    for (let s = 0; s < stories; s++) {
      dummy.position.set(0, wallBaseY + (s + 0.95) * 3.8, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      transoms.setMatrixAt(s, dummy.matrix);
    }
    transoms.instanceMatrix.needsUpdate = true;
    tower.add(transoms);

    // Rooftop cap hood
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(towerWidth + 1.1, 0.42, towerDepth + 0.7),
      stoneStepMat
    );
    cap.position.y = wallBaseY + topH + 1.35;
    cap.castShadow = true;
    tower.add(cap);

    group.add(tower);
  };

  // Helper for sculpted Mangalore terracotta hipped roof wing
  const addHipRoofWing = (
    cx: number,
    cz: number,
    wX: number,
    wZ: number,
    baseY: number,
    peak: number,
    colorHex: string
  ) => {
    const longX = wX >= wZ;
    const spanLong = (longX ? wX : wZ) / 2 + 0.85;
    const spanShort = (longX ? wZ : wX) / 2 + 0.85;
    const ridge = Math.max(2.5, spanLong - spanShort * 0.96);
    const eave = baseY - 0.1;
    const top = baseY + peak;
    const verts = [
      -spanLong, eave, -spanShort, spanLong, eave, -spanShort, ridge, top, 0,
      -spanLong, eave, -spanShort, ridge, top, 0, -ridge, top, 0,
      -spanLong, eave, spanShort, -ridge, top, 0, spanLong, eave, spanShort,
      spanLong, eave, spanShort, -ridge, top, 0, ridge, top, 0,
      -spanLong, eave, -spanShort, -spanLong, eave, spanShort, -ridge, top, 0,
      spanLong, eave, spanShort, spanLong, eave, -spanShort, ridge, top, 0,
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const pos = geo.getAttribute('position');
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i);
      uvs[i * 2 + 1] = pos.getZ(i);
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    const roof = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: colorHex,
        map: terracottaTexture,
        roughness: 0.74,
        side: THREE.DoubleSide,
      })
    );
    roof.position.set(cx, 0, cz);
    if (!longX) roof.rotation.y = Math.PI / 2;
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);

    // Architectural ridge cap beam for crisp silhouette
    const ridgeCap = new THREE.Mesh(
      new THREE.BoxGeometry(ridge * 2 + 0.35, 0.22, 0.34),
      accentBandMat
    );
    ridgeCap.position.set(cx, top + 0.04, cz);
    if (!longX) ridgeCap.rotation.y = Math.PI / 2;
    group.add(ridgeCap);
  };

  if (buildingId === 'bld-ab1') {
    // AB-I: Courtyard dual-wing Mangalore terracotta roof + East Student Square Portico + Skybridge
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    // Crossbar spine along middle + North & South wing terracotta roofs
    addHipRoofWing(centerX, minZ + spanZ * 0.2, spanX * 0.92, spanZ * 0.36, roofY, 2.35, '#914233');
    addHipRoofWing(centerX, maxZ - spanZ * 0.2, spanX * 0.92, spanZ * 0.36, roofY, 2.35, '#914233');
    addHipRoofWing(centerX + spanX * 0.14, centerZ, spanX * 0.44, spanZ * 0.94, roofY - 0.05, 2.55, '#863D2F');

    // East entrance portico facing Student Square / Basketball Court
    addEntrancePortico(maxX + 2.3, centerZ - 4, Math.PI / 2, 11.5, 4.8, 5.2, 4);
    addGlazedStairTower(centerX + spanX * 0.16, minZ - 0.65, Math.PI, 6.2, 2.0, height + 1.2, true);

    // Covered multi-level Admin <-> AB-I Skybridge spanning from AB-I north face to Admin south
    const bridgeZ = (minZ + -5.0) / 2;
    const bridgeLen = Math.max(8, minZ - -5.0);
    const bridgeX = -46.8;
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(bridgeX, 0, bridgeZ);
    const bridgeBody = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 11.2, bridgeLen + 1.2),
      pilasterMat
    );
    bridgeBody.position.y = 4.6 + 5.6;
    bridgeBody.castShadow = true;
    bridgeGroup.add(bridgeBody);
    for (const side of [-1, 1]) {
      for (let fl = 0; fl < 3; fl++) {
        const glassStrip = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 1.9, bridgeLen),
          curtainGlassMat
        );
        glassStrip.position.set(side * 2.22, 5.8 + fl * 3.6, 0);
        bridgeGroup.add(glassStrip);
      }
    }
    const bridgeRoof = new THREE.Mesh(
      new THREE.BoxGeometry(5.1, 0.42, bridgeLen + 1.4),
      accentBandMat
    );
    bridgeRoof.position.y = 16.0;
    bridgeGroup.add(bridgeRoof);
    group.add(bridgeGroup);
  } else if (buildingId === 'bld-ab2') {
    // AB-II: West Plaza glazed stair atrium + columned entry porch + rooftop ridge monitor
    addGlazedStairTower(minX - 0.75, centerZ - 2.5, -Math.PI / 2, 6.8, 2.1, height + 2.1, true);
    addEntrancePortico(minX - 2.2, centerZ + 8.5, -Math.PI / 2, 10.2, 4.4, 5.0, 4);
    addHipRoofWing(centerX, centerZ, (maxX - minX) * 0.42, (maxZ - minZ) * 0.36, roofY + 1.45, 1.35, '#6F3A2E');
  } else if (buildingId === 'bld-ab3') {
    // AB-III: Flagship 7-storey contemporary tower — glazed atrium, grand double-height lobby,
    // louvered chiller plant, staircase penthouse, and 8-panel tilted solar PV farm
    addGlazedStairTower(minX + (maxX - minX) * 0.32, minZ - 0.85, Math.PI, 8.2, 2.3, height + 2.6, true);
    addEntrancePortico(minX - 2.6, centerZ + 2.0, -Math.PI / 2, 13.0, 5.4, 7.2, 4);

    // North-facing glazed corner curtain bay facing Student Square
    const cornerGlass = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, height - 1.2, 0.32),
      curtainGlassMat
    );
    cornerGlass.position.set(minX + 12.5, wallBaseY + height / 2, minZ - 0.1);
    group.add(cornerGlass);

    // Rooftop engineering terrace: HVAC enclosures & elevated solar racks
    const deckY = roofY + 0.24;
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.1, 4.4), metalFrameMat);
    hvac.position.set(maxX - 11.5, deckY + 1.05, maxZ - 9.0);
    hvac.castShadow = true;
    group.add(hvac);

    const pergola = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.24, 5.2), metalFrameMat);
    pergola.position.set(minX + (maxX - minX) * 0.32, deckY + 3.1, minZ + 3.2);
    group.add(pergola);

    const solarMat = new THREE.MeshStandardMaterial({
      color: '#172844',
      roughness: 0.14,
      metalness: 0.58,
      envMapIntensity: 1.35,
    });
    const solarArray = new THREE.InstancedMesh(new THREE.BoxGeometry(6.4, 0.12, 3.6), solarMat, 8);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const rx of [-14, -4.5, 5, 14.5]) {
      for (const rz of [-6.5, 4.5]) {
        dummy.position.set(centerX + rx, deckY + 0.9, centerZ + rz);
        dummy.rotation.set(0.24, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        solarArray.setMatrixAt(idx++, dummy.matrix);
      }
    }
    solarArray.instanceMatrix.needsUpdate = true;
    group.add(solarArray);
  } else if (buildingId === 'bld-ab4') {
    // AB-IV: Multi-tiered terracotta hipped roof + glazed core + West plaza entrance canopy
    addHipRoofWing(centerX, centerZ, maxX - minX, maxZ - minZ, roofY, 2.4, '#8A4434');
    addHipRoofWing(centerX + 1.5, centerZ - 2.0, (maxX - minX) * 0.42, (maxZ - minZ) * 0.35, roofY + 1.55, 1.25, '#72372A');
    addGlazedStairTower(minX - 0.65, centerZ + 1.5, -Math.PI / 2, 5.6, 1.85, height + 1.5, true);
    addEntrancePortico(minX + (maxX - minX) * 0.38, maxZ + 2.1, 0, 9.5, 4.2, 4.9, 2);
  }
}

export interface MicroRealismParams {
  THREE: ThreeLib;
  group: THREE_NS.Group;
  oppositeStructures: ReadonlyArray<{ x: number; z: number; w: number; d: number; h: number }>;
  highwayFacingYaw: number;
  nightMode: boolean;
}

/**
 * Adds batched low-draw-call micro-realism props: NH-169 lane dashes, opposite-highway windows,
 * campus boulevard lamp posts, courtyard planters/benches, and stadium football pitch lines/goalposts.
 */
export function addCampusMicroRealism({
  THREE,
  group,
  oppositeStructures,
  highwayFacingYaw,
  nightMode,
}: MicroRealismParams): void {
  // 1. NH-169 Solapur-Mangalore Highway white dashed centerline markings
  const highwayChains: Array<[number, number][]> = [
    [[-305, 36], [-220, -49], [-141, -196], [-121, -233], [-71, -303]],
  ];
  const dashPositions: Array<{ x: number; z: number; yaw: number }> = [];
  for (const chain of highwayChains) {
    for (let i = 1; i < chain.length; i++) {
      const [ax, az] = chain[i - 1];
      const [bx, bz] = chain[i];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      for (let d = 5; d < len - 4; d += 11) {
        const t = d / len;
        dashPositions.push({ x: ax + dx * t, z: az + dz * t, yaw });
      }
    }
  }
  if (dashPositions.length > 0) {
    const dashes = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.28, 0.05, 4.2),
      new THREE.MeshBasicMaterial({ color: '#EAE7DC' }),
      dashPositions.length
    );
    const dummy = new THREE.Object3D();
    dashPositions.forEach((p, idx) => {
      dummy.position.set(p.x, 0.145, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dashes.setMatrixAt(idx, dummy.matrix);
    });
    dashes.instanceMatrix.needsUpdate = true;
    group.add(dashes);
  }

  // 2. Glazed frontage windows on the 4 opposite-highway neighborhood buildings
  if (oppositeStructures.length > 0) {
    const oppGlass = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.12, 1.35, 1),
      new THREE.MeshStandardMaterial({
        color: nightMode ? '#FFB463' : '#263B47',
        roughness: nightMode ? 0.35 : 0.16,
        emissive: nightMode ? '#FF9E44' : '#000000',
        emissiveIntensity: nightMode ? 0.65 : 0,
      }),
      oppositeStructures.length * 2
    );
    const oppPlinth = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.55, 1),
      new THREE.MeshStandardMaterial({ color: '#787266', roughness: 0.9 }),
      oppositeStructures.length
    );
    const dummy = new THREE.Object3D();
    const cosY = Math.cos(highwayFacingYaw);
    const sinY = Math.sin(highwayFacingYaw);
    oppositeStructures.forEach((s, idx) => {
      const fx = sinY * (s.d / 2 + 0.08);
      const fz = cosY * (s.d / 2 + 0.08);
      dummy.position.set(s.x + fx, 1.9, s.z + fz);
      dummy.rotation.set(0, highwayFacingYaw, 0);
      dummy.scale.set(1, 1, s.w * 0.72);
      dummy.updateMatrix();
      oppGlass.setMatrixAt(idx * 2, dummy.matrix);

      dummy.position.set(s.x + fx, 4.9, s.z + fz);
      dummy.scale.set(1, 1, s.w * 0.72);
      dummy.updateMatrix();
      oppGlass.setMatrixAt(idx * 2 + 1, dummy.matrix);

      dummy.position.set(s.x, 0.275, s.z);
      dummy.scale.set(s.d + 0.45, 1, s.w + 0.45);
      dummy.updateMatrix();
      oppPlinth.setMatrixAt(idx, dummy.matrix);
    });
    oppGlass.instanceMatrix.needsUpdate = true;
    oppPlinth.instanceMatrix.needsUpdate = true;
    group.add(oppGlass, oppPlinth);
  }

  // 3. Campus boulevard pedestrian lamp posts & courtyard benches around Student Square & Central Walk
  const lampCoords: Array<[number, number]> = [
    [-28, 2], [-18, -3], [-4, -10], [8, -4], [14, 10],
    [16, 26], [14, 42], [-28, 18], [-22, 34], [-108, -75],
    [-86, -54], [-64, -36],
  ];
  const lampPoles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.06, 0.1, 3.6, 6),
    new THREE.MeshStandardMaterial({ color: '#2F363E', metalness: 0.5, roughness: 0.45 }),
    lampCoords.length
  );
  const lampHeads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.22, 8, 6),
    new THREE.MeshStandardMaterial({
      color: nightMode ? '#FFE9BA' : '#E5E7EB',
      emissive: nightMode ? '#FFB355' : '#000000',
      emissiveIntensity: nightMode ? 1.8 : 0,
      roughness: 0.25,
    }),
    lampCoords.length
  );
  const dummy = new THREE.Object3D();
  lampCoords.forEach(([lx, lz], idx) => {
    dummy.position.set(lx, 1.8, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoles.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(lx, 3.72, lz);
    dummy.updateMatrix();
    lampHeads.setMatrixAt(idx, dummy.matrix);
  });
  lampPoles.instanceMatrix.needsUpdate = true;
  lampHeads.instanceMatrix.needsUpdate = true;
  group.add(lampPoles, lampHeads);

  const benchData: Array<{ x: number; z: number; yaw: number }> = [
    { x: -16, z: -12, yaw: 0.15 },
    { x: -8, z: -14, yaw: 0.15 },
    { x: -24, z: 12, yaw: Math.PI / 2 },
    { x: -24, z: 24, yaw: Math.PI / 2 },
    { x: 4, z: 10, yaw: -Math.PI / 2 },
    { x: 4, z: 22, yaw: -Math.PI / 2 },
  ];
  const benches = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.4, 0.5, 0.7),
    new THREE.MeshStandardMaterial({ color: '#9C6B43', roughness: 0.85 }),
    benchData.length
  );
  benchData.forEach((b, idx) => {
    dummy.position.set(b.x, 0.4, b.z);
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    benches.setMatrixAt(idx, dummy.matrix);
  });
  benches.instanceMatrix.needsUpdate = true;
  group.add(benches);

  // 4. Athletics Football Ground Goalposts & crisp pitch markings (centered at x=200.7, z=27.8)
  const fieldCx = 200.7;
  const fieldCz = 27.8;
  const goalPostMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.35 });
  const lineMat = new THREE.MeshBasicMaterial({ color: '#F1F5F9', transparent: true, opacity: 0.82 });

  const pitchHalfLen = 58;
  const pitchHalfWid = 35;
  const pitchStrips: Array<{ x: number; z: number; w: number; d: number }> = [
    { x: fieldCx, z: fieldCz - pitchHalfWid, w: pitchHalfLen * 2, d: 0.24 },
    { x: fieldCx, z: fieldCz + pitchHalfWid, w: pitchHalfLen * 2, d: 0.24 },
    { x: fieldCx - pitchHalfLen, z: fieldCz, w: 0.24, d: pitchHalfWid * 2 },
    { x: fieldCx + pitchHalfLen, z: fieldCz, w: 0.24, d: pitchHalfWid * 2 },
    { x: fieldCx, z: fieldCz, w: 0.24, d: pitchHalfWid * 2 },
  ];
  for (const s of pitchStrips) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.04, s.d), lineMat);
    strip.position.set(s.x, 0.14, s.z);
    group.add(strip);
  }
  const centerCircle = new THREE.Mesh(
    new THREE.RingGeometry(8.9, 9.15, 32),
    lineMat
  );
  centerCircle.rotation.x = -Math.PI / 2;
  centerCircle.position.set(fieldCx, 0.142, fieldCz);
  group.add(centerCircle);

  for (const endX of [fieldCx - pitchHalfLen, fieldCx + pitchHalfLen]) {
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 7.3, 6), goalPostMat);
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(endX, 2.44, fieldCz);
    group.add(crossbar);
    for (const sideZ of [-3.65, 3.65]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.44, 6), goalPostMat);
      post.position.set(endX, 1.22, fieldCz + sideZ);
      post.castShadow = true;
      group.add(post);
    }
  }

  // 5. Athletics Ground Spectator Bleachers & Viewing Pavilion (south apron z=100..107, clear of running track z<=96.8)
  const standGroup = new THREE.Group();
  standGroup.position.set(fieldCx, 0, 102.5);
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#CFC8B8', roughness: 0.88 });
  const tierMat = new THREE.MeshStandardMaterial({ color: '#B44B34', roughness: 0.78 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.55, roughness: 0.42 });
  for (let tier = 0; tier < 3; tier++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(56, 0.72, 2.1), tier === 1 ? tierMat : concreteMat);
    step.position.set(0, 0.36 + tier * 0.72, (tier - 1) * 1.9);
    step.castShadow = true;
    step.receiveShadow = true;
    standGroup.add(step);
  }
  for (const px of [-24, -12, 0, 12, 24]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.4, 0.32), steelMat);
    pillar.position.set(px, 2.4, 2.3);
    pillar.castShadow = true;
    standGroup.add(pillar);
  }
  const pavilionCanopy = new THREE.Mesh(new THREE.BoxGeometry(57.5, 0.28, 7.6), tierMat);
  pavilionCanopy.position.set(0, 4.75, 0.4);
  pavilionCanopy.rotation.x = 0.12;
  pavilionCanopy.castShadow = true;
  standGroup.add(pavilionCanopy);
  group.add(standGroup);

  // 6. Zebra crosswalk markings at Main Gate plaza & Central Academic crossing
  const crosswalkClusters: Array<{ x: number; z: number; yaw: number; count: number }> = [
    { x: -118, z: -109, yaw: 0.25, count: 4 },
    { x: -66, z: -42, yaw: -0.4, count: 4 },
    { x: 10, z: 10, yaw: 0.02, count: 4 },
    { x: -29, z: 66, yaw: 1.35, count: 4 },
  ];
  const totalStripes = crosswalkClusters.reduce((sum, c) => sum + c.count, 0);
  const crosswalkMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.45, 0.04, 2.6),
    new THREE.MeshBasicMaterial({ color: '#F5F2E8' }),
    totalStripes
  );
  let cwIdx = 0;
  for (const c of crosswalkClusters) {
    const cosY = Math.cos(c.yaw);
    const sinY = Math.sin(c.yaw);
    for (let s = 0; s < c.count; s++) {
      const offset = (s - (c.count - 1) / 2) * 0.95;
      dummy.position.set(c.x + cosY * offset, 0.172, c.z - sinY * offset);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      crosswalkMesh.setMatrixAt(cwIdx++, dummy.matrix);
    }
  }
  crosswalkMesh.instanceMatrix.needsUpdate = true;
  group.add(crosswalkMesh);
}
