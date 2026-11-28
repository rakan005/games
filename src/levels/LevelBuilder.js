import * as THREE from "three";
import {
  createDesertSandTexture,
  createJordanFlagTexture,
  createRoadTexture,
  createSandstoneStriationTexture,
  createSkyGradientTexture,
  createStoneTexture,
} from "../engine/Textures.js";

/**
 * Builds realistic 3D environments for each Jordanian governorate with:
 * - Atmospheric sky domes, drifting clouds, and bump-mapped stonework
 * - Prominent waving Jordanian flags in every location
 * - Lively crowds, Roman Theater spectators, families, guides, and camels
 * - Kid-friendly collectible Golden Heritage Stars and glowing waypoint beams
 */
export class LevelBuilder {
  constructor(scene) {
    this.scene = scene;
    this.root = null;
    this.animatedProps = [];
    this.wavingFlags = [];
    this.npcs = []; // { group, leftLeg, rightLeg, baseX, baseZ, walkAxis, walkRange, speed, phase, isSpectator }
    this.clouds = [];
    this.stars = []; // { id, group, starMesh, pos, collected }
    this.interactables = [];
    this.dynamicEffects = {};
    this.jordanFlagTex = null;
  }

  disposeCurrent() {
    if (!this.root) return;
    this.scene.remove(this.root);
    this.root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          for (const val of Object.values(m)) {
            if (val && val.isTexture) val.dispose();
          }
          m.dispose();
        });
      }
    });
    this.root = null;
    this.animatedProps = [];
    this.wavingFlags = [];
    this.npcs = [];
    this.clouds = [];
    this.stars = [];
    this.interactables = [];
    this.dynamicEffects = {};
    this.jordanFlagTex = null;
  }

  build(levelData, stateStore) {
    this.disposeCurrent();
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.jordanFlagTex = createJordanFlagTexture();
    this._buildSkyAndClouds(levelData);

    let heightFn = () => 0;
    const colliders = [];

    if (levelData.id === "amman") {
      heightFn = this._buildAmman(colliders);
    } else if (levelData.id === "petra") {
      heightFn = this._buildPetra(colliders);
    } else if (levelData.id === "wadirum") {
      heightFn = this._buildWadiRum(colliders);
    } else if (levelData.id === "north") {
      heightFn = this._buildNorth(colliders);
    }

    // Add interactive Story & Puzzle 3D waypoints
    levelData.stories.forEach((story) => {
      const y = heightFn(story.pos.x, story.pos.z);
      const isSolved = stateStore.discoveredStories.has(story.id);
      const marker = this._createWaypointMarker(story.pos.x, y, story.pos.z, "story", isSolved);
      this.interactables.push({
        id: story.id,
        kind: "story",
        data: story,
        pos: new THREE.Vector3(story.pos.x, y, story.pos.z),
        mesh: marker.crystal,
        ring: marker.ring,
        beam: marker.beam,
        solved: isSolved,
      });
    });

    levelData.puzzles.forEach((puzzle) => {
      const y = heightFn(puzzle.pos.x, puzzle.pos.z);
      const isSolved = stateStore.solvedPuzzles.has(puzzle.id);
      const marker = this._createWaypointMarker(puzzle.pos.x, y, puzzle.pos.z, "puzzle", isSolved);
      this.interactables.push({
        id: puzzle.id,
        kind: "puzzle",
        data: puzzle,
        pos: new THREE.Vector3(puzzle.pos.x, y, puzzle.pos.z),
        mesh: marker.crystal,
        ring: marker.ring,
        beam: marker.beam,
        solved: isSolved,
      });
    });

    // Add Collectible Golden Stars for kids & explorers
    (levelData.stars || []).forEach((s, idx) => {
      const starId = `${levelData.id}_star_${idx}`;
      const collected = stateStore.collectedStars.has(starId);
      const y = heightFn(s.x, s.z);
      if (!collected) {
        this._createCollectibleStar(starId, s.x, y, s.z);
      } else {
        this.stars.push({ id: starId, group: null, pos: new THREE.Vector3(s.x, y, s.z), collected: true });
      }
    });

    return { heightFn, colliders };
  }

  _buildSkyAndClouds(levelData) {
    const skyTex = createSkyGradientTexture(levelData.skyTop || "#5d9bd5", levelData.skyHorizon || "#ebc396");
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(230, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    this.root.add(skyDome);

    // Sun glow disc
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(10, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff5d6, fog: false })
    );
    sunDisc.position.set(...levelData.sunPos).multiplyScalar(2.4);
    sunDisc.lookAt(0, 0, 0);
    this.root.add(sunDisc);

    // Soft drifting clouds
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, fog: false });
    for (let i = 0; i < 10; i++) {
      const cg = new THREE.Group();
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(3.2 + (p === 1 ? 1.3 : 0), 8, 6), cloudMat);
        puff.position.set((p - 1) * 3.4, p === 1 ? 0.8 : 0, 0);
        puff.scale.set(1.4, 0.55, 0.9);
        cg.add(puff);
      }
      cg.position.set((i - 5) * 28, 48 + (i % 3) * 8, -70 + (i % 4) * 35);
      this.root.add(cg);
      this.clouds.push({ group: cg, speed: 0.8 + (i % 3) * 0.45 });
    }
  }

  _addJordanFlagpole(x, y, z, poleHeight = 14, flagW = 4.6, flagH = 2.4) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.65, 0.7, 10),
      new THREE.MeshStandardMaterial({ color: 0x8b7e6d, roughness: 0.8 })
    );
    base.position.y = 0.35;
    group.add(base);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.2, poleHeight, 10),
      new THREE.MeshStandardMaterial({ color: 0xf0f0f0, metalness: 0.65, roughness: 0.25 })
    );
    pole.position.y = poleHeight * 0.5;
    pole.castShadow = true;
    group.add(pole);

    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 0.8, roughness: 0.2 })
    );
    finial.position.y = poleHeight + 0.15;
    group.add(finial);

    const flagGeo = new THREE.PlaneGeometry(flagW, flagH, 12, 3);
    flagGeo.translate(flagW * 0.5, 0, 0);
    const flagMat = new THREE.MeshStandardMaterial({
      map: this.jordanFlagTex,
      side: THREE.DoubleSide,
      roughness: 0.55,
    });
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.set(0.08, poleHeight - flagH * 0.55, 0);
    flagMesh.castShadow = true;
    group.add(flagMesh);

    this.root.add(group);
    this.wavingFlags.push({ mesh: flagMesh, width: flagW, phase: Math.random() * Math.PI * 2 });
    return group;
  }

  _addPerson(x, y, z, options = {}) {
    const {
      shirtColor = 0x3b6e8c,
      pantsColor = 0x2c2a29,
      hasKeffiyeh = false,
      isChild = false,
      walkAxis = null, // "x" | "z" | null
      walkRange = 4,
      speed = 1.4,
      isSpectator = false,
      facingYaw = 0,
    } = options;

    const scale = isChild ? 0.68 : 1.0;
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = facingYaw;
    group.scale.setScalar(scale);

    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a682, roughness: 0.68 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.66, 0.28), shirtMat);
    torso.position.y = 1.05;
    torso.castShadow = true;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), skinMat);
    head.position.y = 1.56;
    head.castShadow = true;
    group.add(head);

    if (hasKeffiyeh) {
      const scarf = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.23, 0.14, 10),
        new THREE.MeshStandardMaterial({ color: 0xc23434, roughness: 0.65 })
      );
      scarf.position.y = 1.66;
      const agal = new THREE.Mesh(
        new THREE.TorusGeometry(0.2, 0.03, 6, 12),
        new THREE.MeshStandardMaterial({ color: 0x1a1817 })
      );
      agal.rotation.x = Math.PI / 2;
      agal.position.y = 1.7;
      group.add(scarf, agal);
    }

    const legGeo = new THREE.BoxGeometry(0.18, 0.68, 0.2);
    legGeo.translate(0, -0.34, 0);
    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.set(-0.13, 0.72, 0);
    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.set(0.13, 0.72, 0);
    group.add(leftLeg, rightLeg);

    if (isSpectator) {
      // Seated pose for Roman Theater audience
      leftLeg.rotation.x = -Math.PI / 2.2;
      rightLeg.rotation.x = -Math.PI / 2.2;
    }

    this.root.add(group);
    this.npcs.push({
      group,
      leftLeg,
      rightLeg,
      baseX: x,
      baseY: y,
      baseZ: z,
      walkAxis,
      walkRange,
      speed,
      phase: Math.random() * Math.PI * 2,
      isSpectator,
    });
  }

  _addCamel(x, y, z, yaw = 0) {
    const camel = new THREE.Group();
    camel.position.set(x, y, z);
    camel.rotation.y = yaw;
    const furMat = new THREE.MeshStandardMaterial({ color: 0xc89a64, roughness: 0.85 });
    const saddleMat = new THREE.MeshStandardMaterial({ color: 0xb03030, roughness: 0.7 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.9, 1.75), furMat);
    body.position.y = 1.45;
    body.castShadow = true;
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), furMat);
    hump.position.set(0, 1.98, 0.05);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.7), saddleMat);
    saddle.position.set(0, 1.92, 0.05);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.15, 8), furMat);
    neck.rotation.x = -0.35;
    neck.position.set(0, 2.05, -0.95);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.56), furMat);
    head.position.set(0, 2.52, -1.25);

    [
      [-0.3, -0.6],
      [0.3, -0.6],
      [-0.3, 0.6],
      [0.3, 0.6],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 1.25, 7), furMat);
      leg.position.set(lx, 0.62, lz);
      leg.castShadow = true;
      camel.add(leg);
    });

    camel.add(body, hump, saddle, neck, head);
    this.root.add(camel);
  }

  _addBedouinTent(x, y, z, yaw = 0) {
    const tent = new THREE.Group();
    tent.position.set(x, y, z);
    tent.rotation.y = yaw;

    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(4.5, 2.4, 4),
      new THREE.MeshStandardMaterial({ color: 0x261c18, roughness: 0.9 })
    );
    canopy.rotation.y = Math.PI / 4;
    canopy.scale.set(1.5, 1, 1.0);
    canopy.position.y = 2.1;
    canopy.castShadow = true;
    tent.add(canopy);

    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.08, 3.8),
      new THREE.MeshStandardMaterial({ color: 0xa62e2e, roughness: 0.85 })
    );
    rug.position.y = 0.04;
    tent.add(rug);

    this.root.add(tent);
  }

  _createCollectibleStar(id, x, y, z) {
    const group = new THREE.Group();
    group.position.set(x, y + 1.35, z);

    // 5-pointed star using ExtrudeGeometry
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? 0.65 : 0.28;
      const sx = Math.cos(angle) * r;
      const sy = Math.sin(angle) * r;
      if (i === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
    }
    shape.closePath();

    const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
    starGeo.center();
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffd747,
      emissive: 0xffa600,
      emissiveIntensity: 0.85,
      metalness: 0.7,
      roughness: 0.2,
    });
    const starMesh = new THREE.Mesh(starGeo, starMat);
    starMesh.castShadow = true;
    group.add(starMesh);

    this.root.add(group);
    this.stars.push({
      id,
      group,
      pos: new THREE.Vector3(x, y, z),
      collected: false,
      phase: Math.random() * Math.PI * 2,
    });
  }

  collectStar(starId) {
    const s = this.stars.find((x) => x.id === starId);
    if (!s || s.collected) return false;
    s.collected = true;
    if (s.group) {
      this.root.remove(s.group);
    }
    return true;
  }

  _createWaypointMarker(x, y, z, kind, solved) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const color = solved ? 0x6f9a58 : kind === "story" ? 0xf2be5c : 0xe36a4a;

    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.72, 0.75, 10),
      new THREE.MeshStandardMaterial({ color: 0x706254, roughness: 0.85 })
    );
    ped.position.y = 0.37;
    ped.castShadow = true;
    ped.receiveShadow = true;
    group.add(ped);

    const crystalGeo = kind === "story" ? new THREE.OctahedronGeometry(0.46, 0) : new THREE.DodecahedronGeometry(0.52, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: solved ? 0.35 : 0.9,
      roughness: 0.2,
      metalness: 0.35,
    });
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.y = 1.65;
    group.add(crystal);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.5, 28),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: solved ? 0.3 : 0.78 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);

    // Tall gentle light beam so kids can easily spot unvisited landmarks!
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.55, 14, 10, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: solved ? 0 : 0.16, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 7.5;
    group.add(beam);

    this.root.add(group);
    this.animatedProps.push({ mesh: crystal, baseY: 1.65, phase: Math.random() * Math.PI * 2 });
    return { crystal, ring, beam };
  }

  markSolved(id) {
    const item = this.interactables.find((i) => i.id === id);
    if (!item) return;
    item.solved = true;
    item.mesh.material.color.setHex(0x6f9a58);
    item.mesh.material.emissive.setHex(0x6f9a58);
    item.mesh.material.emissiveIntensity = 0.35;
    item.ring.material.color.setHex(0x6f9a58);
    item.ring.material.opacity = 0.3;
    if (item.beam) item.beam.visible = false;

    if (id === "petra_hydraulics" && this.dynamicEffects.petraWater) {
      this.dynamicEffects.petraWater.visible = true;
    }
    if (id === "north_beacons" && this.dynamicEffects.ajlounFlames) {
      this.dynamicEffects.ajlounFlames.forEach((f) => { f.visible = true; });
    }
    if (id === "amman_acoustics") {
      if (this.dynamicEffects.ammanRipple) this.dynamicEffects.ammanRipple.visible = true;
      this.dynamicEffects.audienceCheering = true;
    }
    if (id === "rum_railway_order" && this.dynamicEffects.trainSteam) {
      this.dynamicEffects.trainSteam.visible = true;
    }
  }

  update(elapsed, dt = 0.016) {
    this.animatedProps.forEach((p) => {
      p.mesh.rotation.y = elapsed * 1.3 + p.phase;
      p.mesh.position.y = p.baseY + Math.sin(elapsed * 2.4 + p.phase) * 0.16;
    });

    // Spin collectible stars
    this.stars.forEach((s) => {
      if (!s.collected && s.group) {
        s.group.rotation.y = elapsed * 2.2 + s.phase;
        s.group.position.y = s.pos.y + 1.35 + Math.sin(elapsed * 3 + s.phase) * 0.18;
      }
    });

    // Wave all Jordanian flags in the breeze
    this.wavingFlags.forEach((f) => {
      const posAttr = f.mesh.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const wave = Math.sin(elapsed * 4.5 + f.phase + (vx / f.width) * 4.5) * 0.28 * (vx / f.width);
        posAttr.setZ(i, wave);
      }
      posAttr.needsUpdate = true;
    });

    // Drift clouds gently
    this.clouds.forEach((c) => {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 160) c.group.position.x = -160;
    });

    // Animate NPCs & spectators
    this.npcs.forEach((n) => {
      if (n.isSpectator) {
        const cheerSpeed = this.dynamicEffects.audienceCheering ? 9 : 2.2;
        const cheerAmp = this.dynamicEffects.audienceCheering ? 0.16 : 0.03;
        n.group.position.y = n.baseY + Math.abs(Math.sin(elapsed * cheerSpeed + n.phase)) * cheerAmp;
      } else if (n.walkAxis) {
        const t = elapsed * n.speed + n.phase;
        const offset = Math.sin(t) * n.walkRange;
        const dir = Math.cos(t) >= 0 ? 1 : -1;
        if (n.walkAxis === "x") {
          n.group.position.x = n.baseX + offset;
          n.group.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          n.group.position.z = n.baseZ + offset;
          n.group.rotation.y = dir > 0 ? 0 : Math.PI;
        }
        const swing = Math.sin(t * 4) * 0.42;
        n.leftLeg.rotation.x = swing;
        n.rightLeg.rotation.x = -swing;
      } else {
        n.group.rotation.y += Math.sin(elapsed * 0.8 + n.phase) * 0.002;
      }
    });

    if (this.dynamicEffects.petraWater && this.dynamicEffects.petraWater.visible) {
      this.dynamicEffects.petraWater.material.opacity = 0.68 + Math.sin(elapsed * 5) * 0.12;
    }
    if (this.dynamicEffects.ajlounFlames) {
      this.dynamicEffects.ajlounFlames.forEach((f, idx) => {
        if (f.visible) f.scale.setScalar(0.9 + Math.sin(elapsed * 9 + idx) * 0.18);
      });
    }
    if (this.dynamicEffects.ammanRipple && this.dynamicEffects.ammanRipple.visible) {
      const s = 1 + ((elapsed * 1.2) % 2.5);
      this.dynamicEffects.ammanRipple.scale.set(s, s, 1);
      this.dynamicEffects.ammanRipple.material.opacity = Math.max(0, 0.85 - ((elapsed * 1.2) % 2.5) * 0.34);
    }
    if (this.dynamicEffects.trainSteam && this.dynamicEffects.trainSteam.visible) {
      this.dynamicEffects.trainSteam.position.y = 5.4 + ((elapsed * 1.6) % 3);
      this.dynamicEffects.trainSteam.scale.setScalar(0.7 + ((elapsed * 0.8) % 1.4));
    }
  }

  // =========================================================================
  // LEVEL 1: AMMAN
  // =========================================================================
  _buildAmman(colliders) {
    const limestone = createStoneTexture("#d9ccb4", "#9e8e74", 6, 4, 4, 4);
    // Amman is a dense limestone city, so the playable ground uses paved stone
    // rather than the desert sand used in the southern levels.
    const groundTex = createStoneTexture("#c5bcaa", "#918879", 12, 10, 54, 54).map;
    const roadTex = createRoadTexture(1, 16);

    const groundMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.92 });
    const stoneMat = new THREE.MeshStandardMaterial({
      map: limestone.map,
      bumpMap: limestone.bumpMap,
      bumpScale: 0.12,
      roughness: 0.78,
    });
    const umayyadDomeMat = new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.42, metalness: 0.18 });

    const heightFn = (x, z) => {
      if (z > -20 && z < 30 && Math.abs(x) < 35) return 2.2;
      if (z >= 30 && z < 55) return THREE.MathUtils.lerp(2.2, 0, (z - 30) / 25);
      if (z <= -20 && z > -38) return THREE.MathUtils.lerp(2.2, 0, (-20 - z) / 18);
      return 0;
    };

    const floorGeo = new THREE.PlaneGeometry(220, 220, 48, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const posAttr = floorGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setY(i, heightFn(posAttr.getX(i), posAttr.getZ(i)));
    }
    floorGeo.computeVertexNormals();
    const floor = new THREE.Mesh(floorGeo, groundMat);
    floor.receiveShadow = true;
    this.root.add(floor);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 145),
      new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(34, 0.06, 5);
    road.receiveShadow = true;
    this.root.add(road);

    const southRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 8.5),
      new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 })
    );
    southRoad.rotation.x = -Math.PI / 2;
    southRoad.position.set(17, 0.05, 58);
    this.root.add(southRoad);

    // Neighborhood streets continue beyond the archaeological plateau, giving
    // the approach to Jabal Al-Qal'a a recognisable Amman city skyline.
    const sideRoadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88 });
    const cityRoads = [
      { x: -78, z: 0, w: 7, d: 170 },
      { x: 78, z: 0, w: 7, d: 170 },
      { x: 11, z: 38, w: 100, d: 6 },
      { x: 11, z: -40, w: 100, d: 6 },
      { x: 11, z: 78, w: 100, d: 6 },
      { x: 11, z: -82, w: 100, d: 6 },
    ];
    cityRoads.forEach(({ x, z, w, d }) => {
      const street = new THREE.Mesh(new THREE.PlaneGeometry(w, d), sideRoadMat);
      street.rotation.x = -Math.PI / 2;
      street.position.set(x, 0.09, z);
      street.receiveShadow = true;
      this.root.add(street);
    });

    // Temple of Hercules with column bases, fluted rings, capitals, and colossal hand
    const templeGroup = new THREE.Group();
    templeGroup.position.set(14, 2.2, 5);
    const podium = new THREE.Mesh(new THREE.BoxGeometry(12, 1.2, 10), stoneMat);
    podium.position.y = 0.6;
    podium.receiveShadow = true;
    podium.castShadow = true;
    templeGroup.add(podium);

    const colGeo = new THREE.CylinderGeometry(0.46, 0.56, 7.2, 16);
    const colBaseGeo = new THREE.BoxGeometry(1.4, 0.45, 1.4);
    const capGeo = new THREE.BoxGeometry(1.35, 0.55, 1.35);
    for (let i = 0; i < 4; i++) {
      const cz = -3 + i * 2;
      const colBase = new THREE.Mesh(colBaseGeo, stoneMat);
      colBase.position.set(-4.2, 1.35, cz);
      const col = new THREE.Mesh(colGeo, stoneMat);
      col.position.set(-4.2, 4.9, cz);
      col.castShadow = true;
      const cap = new THREE.Mesh(capGeo, stoneMat);
      cap.position.set(-4.2, 8.6, cz);
      templeGroup.add(colBase, col, cap);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.9, 8.5), stoneMat);
    lintel.position.set(-4.2, 9.3, 0);
    lintel.castShadow = true;
    templeGroup.add(lintel);

    const handBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 1.8), stoneMat);
    handBase.position.set(2.8, 1.6, 2.5);
    templeGroup.add(handBase);
    for (let f = 0; f < 3; f++) {
      const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 1.1, 10), stoneMat);
      finger.rotation.z = Math.PI / 3;
      finger.position.set(2.4 + f * 0.45, 2.35, 2.5);
      templeGroup.add(finger);
    }
    this.root.add(templeGroup);
    colliders.push({ minX: 7.5, maxX: 20.5, minZ: -0.5, maxZ: 10.5 });

    // Umayyad Palace with arched entrance & dome
    const palace = new THREE.Group();
    palace.position.set(0, 2.2, -16);
    const palaceBase = new THREE.Mesh(new THREE.BoxGeometry(14, 4.4, 11), stoneMat);
    palaceBase.position.y = 2.2;
    palaceBase.castShadow = true;
    palaceBase.receiveShadow = true;
    const archDoor = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 3.0, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x2a1d17 })
    );
    archDoor.position.set(0, 1.5, 5.4);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), umayyadDomeMat);
    dome.position.y = 4.4;
    dome.castShadow = true;
    palace.add(palaceBase, archDoor, dome);
    this.root.add(palace);
    colliders.push({ minX: -7.5, maxX: 7.5, minZ: -22, maxZ: -10 });

    // Prominent Jordanian Flags in Amman (Giant Citadel Flagpole + Roman Theater Plaza Flag!)
    this._addJordanFlagpole(-18, 2.2, -6, 22, 7.0, 3.6);
    this._addJordanFlagpole(18, 0, -52, 13, 4.2, 2.2);

    // Roman Theater + Stage + Audience Spectators!
    const theaterGroup = new THREE.Group();
    theaterGroup.position.set(0, 0, -68);
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 0.5, 28), stoneMat);
    stage.position.set(0, 0.25, 11);
    stage.receiveShadow = true;
    theaterGroup.add(stage);

    for (let t = 0; t < 8; t++) {
      const radius = 12 + t * 2.1;
      const tier = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius + 1.4, 1.35, 28, 1, false, Math.PI * 0.9, Math.PI * 1.2),
        stoneMat
      );
      tier.position.set(0, 0.7 + t * 1.35, 11);
      tier.castShadow = true;
      tier.receiveShadow = true;
      theaterGroup.add(tier);
    }
    this.root.add(theaterGroup);
    colliders.push({ minX: -24, maxX: 24, minZ: -86, maxZ: -64 });

    // Add lively Audience Spectators sitting in the Roman Theater tiers!
    const spectatorColors = [0x3b6e8c, 0xc94c4c, 0x4f8a5b, 0xd48d3b, 0x7b568f, 0xe8e0d5];
    for (let row = 0; row < 5; row++) {
      const rad = 12.8 + row * 2.1;
      const tierY = 1.45 + row * 1.35;
      for (let s = -4; s <= 4; s++) {
        if ((row + s) % 2 === 0) continue; // natural spacing
        const ang = Math.PI + s * 0.19;
        const sx = Math.sin(ang) * rad;
        const sz = -57 + Math.cos(ang) * rad;
        this._addPerson(sx, tierY, sz, {
          shirtColor: spectatorColors[(row + s + 10) % spectatorColors.length],
          hasKeffiyeh: (row + s) % 3 === 0,
          isChild: row === 0 && s % 3 === 0,
          isSpectator: true,
          facingYaw: ang + Math.PI,
        });
      }
    }

    // Add ordinary visitors & families strolling around Jabal Al-Qala'a and Downtown plaza
    this._addPerson(-6, 2.2, 10, { shirtColor: 0x4b779e, walkAxis: "x", walkRange: 5, speed: 1.1 });
    this._addPerson(-7.5, 2.2, 11, { shirtColor: 0xd96b43, isChild: true, walkAxis: "x", walkRange: 5, speed: 1.1 });
    this._addPerson(6, 2.2, -4, { shirtColor: 0x5c8048, hasKeffiyeh: true, walkAxis: "z", walkRange: 4, speed: 0.9 });
    this._addPerson(10, 0, -45, { shirtColor: 0x9c4d6b, walkAxis: "x", walkRange: 6, speed: 1.3 });

    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.85, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd166, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(0, 0.56, -56);
    ripple.visible = false;
    this.root.add(ripple);
    this.dynamicEffects.ammanRipple = ripple;

    // Compact limestone apartment blocks, clustered on the hillsides like
    // modern Amman. Shared instanced meshes keep the added city inexpensive.
    const cityBuildings = [];
    for (const side of [-1, 1]) {
      for (let row = 0; row < 5; row++) {
        const z = [-67, -18, 8, 50, 88][row];
        for (let col = 0; col < 3; col++) {
          const x = side * (43 + col * 13 + ((row + col) % 2) * 3);
          // Keep landmarks and the southern car approach open.
          if (Math.abs(z + 68) < 22 && Math.abs(x) < 48) continue;
          if (z > 48 && z < 86 && x > -11 && x < 40) continue;
          const floors = 3 + ((row * 3 + col * 2 + (side > 0 ? 1 : 0)) % 5);
          cityBuildings.push({
            x, z,
            width: 8 + ((row + col) % 3) * 2,
            depth: 9 + ((row * 2 + col) % 3) * 2,
            height: 3.3 + floors * 2.15,
            color: [0xe3d6c1, 0xd4c7b2, 0xc9bea9, 0xe9ddc9][(row + col * 2) % 4],
          });
        }
      }
    }

    const cityBodyGeo = new THREE.BoxGeometry(1, 1, 1);
    const cityBodyMat = new THREE.MeshStandardMaterial({ map: limestone.map, roughness: 0.86 });
    const cityBlocks = new THREE.InstancedMesh(cityBodyGeo, cityBodyMat, cityBuildings.length);
    cityBlocks.castShadow = true;
    cityBlocks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const roofTanks = [];
    cityBuildings.forEach((building, index) => {
      dummy.position.set(building.x, building.height / 2, building.z);
      dummy.scale.set(building.width, building.height, building.depth);
      dummy.rotation.y = ((index % 3) - 1) * 0.035;
      dummy.updateMatrix();
      cityBlocks.setMatrixAt(index, dummy.matrix);
      cityBlocks.setColorAt(index, new THREE.Color(building.color));
      colliders.push({
        minX: building.x - building.width / 2,
        maxX: building.x + building.width / 2,
        minZ: building.z - building.depth / 2,
        maxZ: building.z + building.depth / 2,
      });
      if (index % 3 === 0) roofTanks.push(building);
    });
    cityBlocks.instanceMatrix.needsUpdate = true;
    this.root.add(cityBlocks);

    // Repeated dark window bands make the blocks read as apartments, not rocks.
    const windowGeo = new THREE.BoxGeometry(0.82, 0.95, 0.12);
    const windowMat = new THREE.MeshStandardMaterial({ color: 0x53616a, roughness: 0.42, metalness: 0.12 });
    const windowCount = cityBuildings.reduce((sum, b) => sum + Math.max(2, Math.floor(b.height / 2.2)) * 2, 0);
    const windows = new THREE.InstancedMesh(windowGeo, windowMat, windowCount);
    let wi = 0;
    cityBuildings.forEach((building, index) => {
      const floors = Math.max(2, Math.floor(building.height / 2.2));
      for (let floorIndex = 0; floorIndex < floors; floorIndex++) {
        const y = 1.1 + floorIndex * 2.15;
        for (const offset of [-building.width * 0.22, building.width * 0.22]) {
          dummy.position.set(building.x + offset, y, building.z + building.depth / 2 + 0.07);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          windows.setMatrixAt(wi++, dummy.matrix);
        }
      }
    });
    windows.count = wi;
    windows.instanceMatrix.needsUpdate = true;
    this.root.add(windows);

    const tankGeo = new THREE.CylinderGeometry(0.72, 0.72, 1.25, 10);
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x536774, roughness: 0.55, metalness: 0.24 });
    const tanks = new THREE.InstancedMesh(tankGeo, tankMat, roofTanks.length);
    roofTanks.forEach((building, index) => {
      dummy.position.set(building.x, building.height + 0.62, building.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      tanks.setMatrixAt(index, dummy.matrix);
    });
    this.root.add(tanks);

    return heightFn;
  }

  // =========================================================================
  // LEVEL 2: PETRA
  // =========================================================================
  _buildPetra(colliders) {
    const sandstoneTex = createSandstoneStriationTexture(4, 2);
    const sandTex = createDesertSandTexture("#d69672", "#b8684c", 16);
    const roadTex = createRoadTexture(1, 10);

    const cliffMat = new THREE.MeshStandardMaterial({ map: sandstoneTex, roughness: 0.88 });
    const floorMat = new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.94 });

    const heightFn = () => 0;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 48),
      new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.05, 65);
    this.root.add(road);

    const obelisk = new THREE.Mesh(new THREE.ConeGeometry(1.1, 7, 4), cliffMat);
    obelisk.position.set(-10, 3.5, 44);
    obelisk.castShadow = true;
    this.root.add(obelisk);

    // Prominent Jordanian Flags at Bab Al-Siq and Al-Khazneh Plaza!
    this._addJordanFlagpole(10, 0, 46, 13, 4.4, 2.3);
    this._addJordanFlagpole(-16, 0, -52, 14, 4.8, 2.5);

    // Bedouin tent & camels at Bab Al-Siq & Khazneh
    this._addBedouinTent(-18, 0, 55, 0.6);
    this._addCamel(13, 0, 56, -0.7);
    this._addCamel(15, 0, -45, -1.2);

    // Visitors & local guides in the Siq and Khazneh plaza
    this._addPerson(0.5, 0, 30, { shirtColor: 0x3b6e8c, walkAxis: "z", walkRange: 6, speed: 1.0 });
    this._addPerson(-1.5, 0, -8, { shirtColor: 0xd98043, isChild: true, walkAxis: "z", walkRange: 5, speed: 1.2 });
    this._addPerson(4, 0, -42, { shirtColor: 0xeae2d3, hasKeffiyeh: true, walkAxis: "x", walkRange: 5, speed: 0.9 });
    this._addPerson(-5, 0, -52, { shirtColor: 0x5c8048, walkAxis: "x", walkRange: 4, speed: 1.1 });

    // Siq Canyon Walls
    for (let i = 0; i < 14; i++) {
      const zPos = 36 - i * 4.8;
      const sway = Math.sin(i * 0.65) * 1.4;
      const leftCliff = new THREE.Mesh(new THREE.BoxGeometry(18, 18 + (i % 3) * 3, 5.4), cliffMat);
      leftCliff.position.set(-14.5 + sway, 9, zPos);
      leftCliff.castShadow = true;
      leftCliff.receiveShadow = true;

      const rightCliff = new THREE.Mesh(new THREE.BoxGeometry(18, 19 + ((i + 1) % 3) * 3, 5.4), cliffMat);
      rightCliff.position.set(14.5 + sway, 9.5, zPos);
      rightCliff.castShadow = true;
      rightCliff.receiveShadow = true;

      this.root.add(leftCliff, rightCliff);
      colliders.push({ minX: -23.5 + sway, maxX: -5.5 + sway, minZ: zPos - 2.7, maxZ: zPos + 2.7 });
      colliders.push({ minX: 5.5 + sway, maxX: 23.5 + sway, minZ: zPos - 2.7, maxZ: zPos + 2.7 });
    }

    const channelStone = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 1.1, 64),
      new THREE.MeshStandardMaterial({ color: 0xb05b42, roughness: 0.8 })
    );
    channelStone.position.set(4.5, 0.55, 6);
    this.root.add(channelStone);

    const waterStream = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.25, 64),
      new THREE.MeshStandardMaterial({ color: 0x3dc6e8, emissive: 0x168aad, emissiveIntensity: 0.45, transparent: true, opacity: 0.75 })
    );
    waterStream.position.set(4.5, 1.15, 6);
    waterStream.visible = false;
    this.root.add(waterStream);
    this.dynamicEffects.petraWater = waterStream;

    // Al-Khazneh carved facade
    const khazneh = new THREE.Group();
    khazneh.position.set(0, 0, -68);

    const backingCliff = new THREE.Mesh(new THREE.BoxGeometry(54, 34, 14), cliffMat);
    backingCliff.position.set(0, 17, -7);
    backingCliff.receiveShadow = true;
    khazneh.add(backingCliff);

    const roseMat = new THREE.MeshStandardMaterial({ color: 0xd97d60, roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe89c7f, roughness: 0.65 });

    const lowerBase = new THREE.Mesh(new THREE.BoxGeometry(20, 1.4, 3.2), roseMat);
    lowerBase.position.y = 0.7;
    khazneh.add(lowerBase);

    for (let c = 0; c < 6; c++) {
      const cx = -7.5 + c * 3;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 10, 16), trimMat);
      col.position.set(cx, 6.4, 1.2);
      col.castShadow = true;
      khazneh.add(col);
    }

    const doorway = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 6.5, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x1e0f0c })
    );
    doorway.position.set(0, 4.6, 0.2);
    khazneh.add(doorway);

    const pediment = new THREE.Mesh(new THREE.ConeGeometry(6.5, 3, 4), trimMat);
    pediment.rotation.y = Math.PI / 4;
    pediment.scale.set(1.4, 0.85, 0.4);
    pediment.position.set(0, 12.6, 1.1);
    khazneh.add(pediment);

    const upperEntablature = new THREE.Mesh(new THREE.BoxGeometry(20, 1.6, 3), roseMat);
    upperEntablature.position.set(0, 11.4, 0.9);
    khazneh.add(upperEntablature);

    const tholos = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 7.5, 16), trimMat);
    tholos.position.set(0, 17, 1.1);
    tholos.castShadow = true;
    const tholosRoof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 2.8, 16), roseMat);
    tholosRoof.position.set(0, 22, 1.1);
    const urn = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), trimMat);
    urn.position.set(0, 24.4, 1.1);
    khazneh.add(tholos, tholosRoof, urn);

    [-5.8, 5.8].forEach((sx) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 7.5, 2.4), roseMat);
      wing.position.set(sx, 16.5, 0.8);
      khazneh.add(wing);
    });

    this.root.add(khazneh);
    colliders.push({ minX: -27, maxX: 27, minZ: -75, maxZ: -63 });

    const rockGeo = new THREE.DodecahedronGeometry(4, 0);
    const rocks = new THREE.InstancedMesh(rockGeo, cliffMat, 22);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 22; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      dummy.position.set(side * (24 + (i % 4) * 5), 3 + (i % 3) * 2, -32 - (i % 8) * 5);
      dummy.scale.set(1.8, 2.8 + (i % 3), 1.8);
      dummy.rotation.y = i * 0.9;
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    this.root.add(rocks);

    return heightFn;
  }

  // =========================================================================
  // LEVEL 3: WADI RUM
  // =========================================================================
  _buildWadiRum(colliders) {
    const redSandTex = createDesertSandTexture("#c85e38", "#9c3b20", 20);
    const jebelTex = createSandstoneStriationTexture(3, 2);
    const jebelMat = new THREE.MeshStandardMaterial({ map: jebelTex, roughness: 0.9 });

    const heightFn = (x, z) => {
      const distStation = Math.hypot(x - 34, z + 42);
      const flatFactor = THREE.MathUtils.clamp((distStation - 12) / 14, 0, 1);
      const dune = Math.sin(x * 0.055) * Math.cos(z * 0.05) * 1.6 + Math.sin((x + z) * 0.03) * 0.9;
      return dune * flatFactor;
    };

    const floorGeo = new THREE.PlaneGeometry(240, 240, 52, 52);
    floorGeo.rotateX(-Math.PI / 2);
    const pos = floorGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, heightFn(pos.getX(i), pos.getZ(i)));
    }
    floorGeo.computeVertexNormals();
    const floor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({ map: redSandTex, roughness: 0.96 }));
    floor.receiveShadow = true;
    this.root.add(floor);

    const jebels = [
      { x: -45, z: -30, r: 16, h: 32 },
      { x: -55, z: 18, r: 14, h: 26 },
      { x: 58, z: 24, r: 18, h: 36 },
      { x: 0, z: -72, r: 22, h: 38 },
      { x: -16, z: -18, r: 10, h: 20 },
    ];
    jebels.forEach((j) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(j.r * 0.62, j.r, j.h, 9), jebelMat);
      mesh.position.set(j.x, j.h * 0.45, j.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);
      colliders.push({ x: j.x, z: j.z, r: j.r * 0.85 });
    });

    // Burdah Rock Arch
    const archGroup = new THREE.Group();
    archGroup.position.set(14, heightFn(14, 6), 6);
    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(4, 12, 5), jebelMat);
    leftPillar.position.set(-8, 6, 0);
    leftPillar.castShadow = true;
    const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(4, 12, 5), jebelMat);
    rightPillar.position.set(8, 6, 0);
    rightPillar.castShadow = true;
    const archSpan = new THREE.Mesh(new THREE.BoxGeometry(20, 3.2, 5.2), jebelMat);
    archSpan.position.set(0, 12.5, 0);
    archSpan.castShadow = true;
    archGroup.add(leftPillar, rightPillar, archSpan);
    this.root.add(archGroup);
    colliders.push({ x: 6, z: 6, r: 2.6 });
    colliders.push({ x: 22, z: 6, r: 2.6 });

    // Prominent Jordanian Flags in Wadi Rum (Desert Camp & Hejaz Railway Station!)
    this._addJordanFlagpole(-32, heightFn(-32, 34), 34, 13, 4.4, 2.3);
    this._addJordanFlagpole(44, 0, -40, 15, 5.0, 2.6);

    // Bedouin Desert Camp, Camels & Passengers waiting at Hejaz Railway
    this._addBedouinTent(-36, heightFn(-36, 38), 38, 0.4);
    this._addCamel(-28, heightFn(-28, 34), 34, 0.8);
    this._addCamel(-24, heightFn(-24, 37), 37, 0.5);
    this._addPerson(-31, heightFn(-31, 36), 36, { shirtColor: 0xeee5d8, hasKeffiyeh: true, walkAxis: "x", walkRange: 3 });
    this._addPerson(28, 0, -41, { shirtColor: 0x3b6e8c, walkAxis: "x", walkRange: 5, speed: 1.0 });
    this._addPerson(38, 0, -39, { shirtColor: 0xd96b43, isChild: true, walkAxis: "x", walkRange: 4, speed: 1.2 });
    this._addPerson(31, 0, -37, { shirtColor: 0x6f9a58, hasKeffiyeh: true, walkAxis: "z", walkRange: 3, speed: 0.9 });

    // Stone Railway Station Building
    const stationStone = createStoneTexture("#c9a27e", "#825c42", 5, 4, 2, 2);
    const stationHouse = new THREE.Mesh(
      new THREE.BoxGeometry(9, 4.5, 6),
      new THREE.MeshStandardMaterial({ map: stationStone.map, bumpMap: stationStone.bumpMap, bumpScale: 0.1, roughness: 0.82 })
    );
    stationHouse.position.set(42, 2.25, -56);
    stationHouse.castShadow = true;
    this.root.add(stationHouse);
    colliders.push({ minX: 37, maxX: 47, minZ: -59, maxZ: -53 });

    // Hejaz Railway Tracks + Detailed 1916 Steam Locomotive
    const trainGroup = new THREE.Group();
    trainGroup.position.set(34, 0, -48);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x3b3330, metalness: 0.75, roughness: 0.4 });
    const tieMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.9 });
    for (let r = -1; r <= 1; r += 2) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 70), railMat);
      rail.position.set(r * 1.1, 0.15, 0);
      rail.rotation.y = Math.PI / 2;
      trainGroup.add(rail);
    }
    const tieGeo = new THREE.BoxGeometry(3.2, 0.14, 0.35);
    const ties = new THREE.InstancedMesh(tieGeo, tieMat, 36);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 36; i++) {
      dummy.position.set(-34 + i * 1.95, 0.08, 0);
      dummy.rotation.y = Math.PI / 2;
      dummy.updateMatrix();
      ties.setMatrixAt(i, dummy.matrix);
    }
    trainGroup.add(ties);

    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 6.2, 16), railMat);
    boiler.rotation.z = Math.PI / 2;
    boiler.position.set(0, 1.85, 0);
    boiler.castShadow = true;
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 3.1, 2.5),
      new THREE.MeshStandardMaterial({ color: 0x5d2e1e, roughness: 0.75 })
    );
    cab.position.set(-4, 2.2, 0);
    cab.castShadow = true;
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 1.8, 12), railMat);
    chimney.position.set(2.1, 3.4, 0);
    const tender = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.1, 2.3), railMat);
    tender.position.set(-8, 1.6, 0);
    tender.castShadow = true;

    // Iron train wheels
    const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.2, 14);
    wheelGeo.rotateX(Math.PI / 2);
    [-9, -7, -4, -1, 1.5].forEach((wx) => {
      [-1.1, 1.1].forEach((wz) => {
        const w = new THREE.Mesh(wheelGeo, railMat);
        w.position.set(wx, 0.58, wz);
        trainGroup.add(w);
      });
    });

    const steamPuff = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xf7efe6, transparent: true, opacity: 0.75 })
    );
    steamPuff.position.set(2.1, 5.2, 0);
    steamPuff.visible = false;
    this.dynamicEffects.trainSteam = steamPuff;

    trainGroup.add(boiler, cab, chimney, tender, steamPuff);
    this.root.add(trainGroup);
    colliders.push({ minX: 22, maxX: 40, minZ: -51, maxZ: -45 });

    const boulderGeo = new THREE.DodecahedronGeometry(1.2, 0);
    const boulders = new THREE.InstancedMesh(boulderGeo, jebelMat, 40);
    for (let i = 0; i < 40; i++) {
      const bx = Math.sin(i * 19.3) * 85;
      const bz = Math.cos(i * 11.7) * 85;
      dummy.position.set(bx, heightFn(bx, bz) + 0.5, bz);
      dummy.scale.set(1 + (i % 3) * 0.7, 0.8 + (i % 2) * 0.5, 1 + (i % 3) * 0.6);
      dummy.rotation.y = i;
      dummy.updateMatrix();
      boulders.setMatrixAt(i, dummy.matrix);
    }
    this.root.add(boulders);

    return heightFn;
  }

  // =========================================================================
  // LEVEL 4: AJLOUN CASTLE & UM QAIS
  // =========================================================================
  _buildNorth(colliders) {
    const grassTex = createDesertSandTexture("#6b8c4e", "#52703a", 16);
    const castleTex = createStoneTexture("#c9ba9b", "#8a7b61", 6, 4, 3, 3);
    const basaltTex = createStoneTexture("#303338", "#181a1d", 5, 4, 3, 3);
    const roadTex = createRoadTexture(1, 14);

    const castleMat = new THREE.MeshStandardMaterial({
      map: castleTex.map,
      bumpMap: castleTex.bumpMap,
      bumpScale: 0.14,
      roughness: 0.82,
    });
    const basaltMat = new THREE.MeshStandardMaterial({
      map: basaltTex.map,
      bumpMap: basaltTex.bumpMap,
      bumpScale: 0.14,
      roughness: 0.78,
    });

    const heightFn = (x, z) => {
      if (z > 35 && Math.abs(x) < 28) return 2.4;
      if (z <= 35 && z > 15 && Math.abs(x) < 28) return THREE.MathUtils.lerp(0, 2.4, (z - 15) / 20);
      return 0;
    };

    const floorGeo = new THREE.PlaneGeometry(220, 220, 40, 40);
    floorGeo.rotateX(-Math.PI / 2);
    const pos = floorGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, heightFn(pos.getX(i), pos.getZ(i)));
    }
    floorGeo.computeVertexNormals();
    const floor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 }));
    floor.receiveShadow = true;
    this.root.add(floor);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(9.5, 92),
      new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(16, 0.06, -4);
    this.root.add(road);

    // Ajloun Castle Fortress + Crenellations + Jordan Flag on Center Tower!
    const castle = new THREE.Group();
    castle.position.set(0, 2.4, 66);
    const keep = new THREE.Mesh(new THREE.BoxGeometry(20, 9, 10), castleMat);
    keep.position.y = 4.5;
    keep.castShadow = true;
    keep.receiveShadow = true;
    castle.add(keep);

    // Arched castle gate
    const gate = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 4.4, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x261d17 })
    );
    gate.position.set(0, 2.2, -5.05);
    castle.add(gate);

    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xffaa33,
      emissive: 0xff6600,
      emissiveIntensity: 2.2,
    });
    this.dynamicEffects.ajlounFlames = [];
    [-9.5, 0, 9.5].forEach((tx) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(4.4, 12.5, 4.4), castleMat);
      tower.position.set(tx, 6.25, -4.5);
      tower.castShadow = true;
      castle.add(tower);

      const brazier = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 0.5, 0.7, 8),
        new THREE.MeshStandardMaterial({ color: 0x2c2824 })
      );
      brazier.position.set(tx, 12.8, -4.5);
      castle.add(brazier);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.8, 8), flameMat);
      flame.position.set(tx, 13.8, -4.5);
      flame.visible = false;
      castle.add(flame);
      this.dynamicEffects.ajlounFlames.push(flame);
    });
    this.root.add(castle);
    colliders.push({ minX: -12, maxX: 12, minZ: 59, maxZ: 72 });

    // Prominent Jordanian Flags atop Ajloun Castle & Um Qais Overlook!
    this._addJordanFlagpole(0, 14.9, 66, 9, 4.4, 2.3);
    this._addJordanFlagpole(-16, 0, -56, 14, 4.8, 2.5);

    // Visitors & families at Ajloun Castle and Um Qais
    this._addPerson(3, 2.4, 52, { shirtColor: 0x4b779e, walkAxis: "x", walkRange: 5, speed: 1.0 });
    this._addPerson(-2, 2.4, 50, { shirtColor: 0xd96b43, isChild: true, walkAxis: "x", walkRange: 4, speed: 1.3 });
    this._addPerson(-6, 0, -48, { shirtColor: 0xeee5d8, hasKeffiyeh: true, walkAxis: "x", walkRange: 6, speed: 0.9 });
    this._addPerson(5, 0, -54, { shirtColor: 0x5c8048, walkAxis: "z", walkRange: 4, speed: 1.1 });

    // Um Qais Black Basalt Colonnaded Street
    const basaltPaving = new THREE.Mesh(new THREE.BoxGeometry(28, 0.25, 24), basaltMat);
    basaltPaving.position.set(0, 0.12, -52);
    basaltPaving.receiveShadow = true;
    this.root.add(basaltPaving);

    const colGeo = new THREE.CylinderGeometry(0.45, 0.52, 6.4, 14);
    for (let i = 0; i < 6; i++) {
      const cx = -10 + i * 4;
      const colN = new THREE.Mesh(colGeo, basaltMat);
      colN.position.set(cx, 3.2, -60);
      colN.castShadow = true;
      const colS = new THREE.Mesh(colGeo, basaltMat);
      colS.position.set(cx, 3.2, -42);
      colS.castShadow = true;
      this.root.add(colN, colS);
      colliders.push({ x: cx, z: -60, r: 0.7 });
      colliders.push({ x: cx, z: -42, r: 0.7 });
    }

    const lake = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 48),
      new THREE.MeshStandardMaterial({ color: 0x2d6d8c, roughness: 0.2, metalness: 0.35 })
    );
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(0, -0.5, -104);
    this.root.add(lake);

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 2.2, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.9 });
    const crownGeo = new THREE.DodecahedronGeometry(1.65, 1);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x4f783b, roughness: 0.85 });

    const treeCount = 54;
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < treeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tx = side * (24 + (i % 5) * 11);
      const tz = -65 + i * 2.5;
      const ty = heightFn(tx, tz);

      dummy.position.set(tx, ty + 1.1, tz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, ty + 2.8, tz);
      dummy.scale.set(1.1 + (i % 3) * 0.25, 0.85 + (i % 2) * 0.3, 1.1);
      dummy.rotation.y = i;
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
    }
    trunks.castShadow = true;
    crowns.castShadow = true;
    this.root.add(trunks, crowns);

    return heightFn;
  }
}
