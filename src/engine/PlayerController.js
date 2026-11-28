import * as THREE from "three";
import { createContactShadowTexture, createJordanFlagTexture } from "./Textures.js";

/**
 * Controls the upgraded 4x4 Expedition Car (with waving Jordanian flag)
 * and the On-Foot Traveler character (with jump physics and smooth animation).
 */
export class PlayerController {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;

    this.mode = "car";
    this.keys = new Set();

    // Physics state
    this.carPos = new THREE.Vector3(0, 0, 0);
    this.carYaw = 0;
    this.carSpeed = 0;
    this.steerAngle = 0;

    this.walkPos = new THREE.Vector3(3, 0, 0);
    this.walkYaw = 0;
    this.walkSpeed = 0;
    this.walkVelY = 0;
    this.walkJumpOffset = 0;
    this.walkAnimTime = 0;

    this.camPos = new THREE.Vector3(0, 6, 12);
    this.camLook = new THREE.Vector3(0, 1, 0);
    this.cameraYawOffset = 0;

    this.worldBounds = 110;
    this.walkOnlyZones = [];
    this.colliders = [];
    this.heightFn = () => 0;

    this.dustParticles = [];
    this.dustTimer = 0;
    this.carFlag = null;

    this._buildCar();
    this._buildWalker();
    this._bindInputs();
  }

  _buildCar() {
    this.carGroup = new THREE.Group();
    const shadowTex = createContactShadowTexture();
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 5.4),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    this.carGroup.add(shadow);

    this.carBodyPivot = new THREE.Group();
    this.carGroup.add(this.carBodyPivot);

    const sandPaint = new THREE.MeshStandardMaterial({ color: 0xde9d4b, roughness: 0.35, metalness: 0.28 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.72 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e3342, roughness: 0.1, metalness: 0.7 });
    const roofRackMat = new THREE.MeshStandardMaterial({ color: 0x824128, roughness: 0.7 });

    // Main lower body + sloped hood
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.68, 4.2), sandPaint);
    chassis.position.y = 0.76;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.carBodyPivot.add(chassis);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.24, 1.35), sandPaint);
    hood.position.set(0, 1.12, -1.32);
    hood.rotation.x = 0.06;
    hood.castShadow = true;
    this.carBodyPivot.add(hood);

    // Cabin & tinted windows
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.76, 2.3), sandPaint);
    cabin.position.set(0, 1.44, 0.35);
    cabin.castShadow = true;
    this.carBodyPivot.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.56, 2.34), glassMat);
    windshield.position.set(0, 1.44, 0.35);
    this.carBodyPivot.add(windshield);

    // Wheel fenders
    const archMat = trimMat;
    [-1.06, 1.06].forEach((ax) => {
      [-1.32, 1.32].forEach((az) => {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 1.08), archMat);
        arch.position.set(ax, 0.85, az);
        this.carBodyPivot.add(arch);
      });
    });

    // Expedition roof rack + spotlights + rolled gear
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.08, 1.85), trimMat);
    rack.position.set(0, 1.86, 0.35);
    this.carBodyPivot.add(rack);

    const gearRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.5, 10), roofRackMat);
    gearRoll.rotation.z = Math.PI / 2;
    gearRoll.position.set(0, 2.0, 0.75);
    this.carBodyPivot.add(gearRoll);

    // Front & rear bumpers + spare tire
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.24, 0.26), trimMat);
    frontBumper.position.set(0, 0.52, -2.16);
    const rearBumper = frontBumper.clone();
    rearBumper.position.z = 2.16;
    this.carBodyPivot.add(frontBumper, rearBumper);

    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 16), trimMat);
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(0, 1.02, 2.22);
    this.carBodyPivot.add(spareTire);

    // Headlights & red taillights
    const headLampMat = new THREE.MeshStandardMaterial({ color: 0xfff7d6, emissive: 0xffdf88, emissiveIntensity: 1.8 });
    const tailLampMat = new THREE.MeshStandardMaterial({ color: 0xd92626, emissive: 0xb51212, emissiveIntensity: 1.1 });
    [-0.72, 0.72].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.08), headLampMat);
      hl.position.set(lx, 0.84, -2.11);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), tailLampMat);
      tl.position.set(lx, 0.84, 2.11);
      this.carBodyPivot.add(hl, tl);
    });

    // Prominent Waving Jordanian Flag mounted on the car's rear mast!
    const flagPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.035, 1.45, 8),
      new THREE.MeshStandardMaterial({ color: 0xeaeaea, metalness: 0.7, roughness: 0.3 })
    );
    flagPole.position.set(-0.85, 2.15, 1.75);
    this.carBodyPivot.add(flagPole);

    const flagGeo = new THREE.PlaneGeometry(0.95, 0.52, 8, 2);
    flagGeo.translate(0.475, 0, 0);
    const flagMat = new THREE.MeshStandardMaterial({
      map: createJordanFlagTexture(),
      side: THREE.DoubleSide,
      roughness: 0.55,
    });
    this.carFlag = new THREE.Mesh(flagGeo, flagMat);
    this.carFlag.position.set(-0.85, 2.6, 1.75);
    this.carFlag.rotation.y = -Math.PI / 2; // Streams backward nicely
    this.carBodyPivot.add(this.carFlag);

    // Wheels
    const tireGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.35, 18);
    tireGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.37, 10);
    hubGeo.rotateZ(Math.PI / 2);
    const hubMat = new THREE.MeshStandardMaterial({ color: 0xc9b99e, metalness: 0.65, roughness: 0.3 });

    this.wheels = [];
    this.frontSteerPivots = [];
    [
      { x: -1.08, z: -1.32, front: true },
      { x: 1.08, z: -1.32, front: true },
      { x: -1.08, z: 1.32, front: false },
      { x: 1.08, z: 1.32, front: false },
    ].forEach((wo) => {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wo.x, 0.46, wo.z);
      const wheelMesh = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, trimMat);
      tire.castShadow = true;
      const hub = new THREE.Mesh(hubGeo, hubMat);
      wheelMesh.add(tire, hub);
      steerPivot.add(wheelMesh);
      this.carGroup.add(steerPivot);
      this.wheels.push(wheelMesh);
      if (wo.front) this.frontSteerPivots.push(steerPivot);
    });

    this.scene.add(this.carGroup);
  }

  _buildWalker() {
    this.walkerGroup = new THREE.Group();
    const shadowTex = createContactShadowTexture();
    this.walkerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.1),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    this.walkerShadow.rotation.x = -Math.PI / 2;
    this.walkerShadow.position.y = 0.03;
    this.walkerGroup.add(this.walkerShadow);

    this.walkerBodyPivot = new THREE.Group();
    this.walkerGroup.add(this.walkerBodyPivot);

    const coatMat = new THREE.MeshStandardMaterial({ color: 0x2e6f7b, roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2b2724, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xdba982, roughness: 0.65 });
    const keffiyehMat = new THREE.MeshStandardMaterial({ color: 0xc23434, roughness: 0.6 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x8f5d38, roughness: 0.75 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.32), coatMat);
    torso.position.y = 1.12;
    torso.castShadow = true;
    this.walkerBodyPivot.add(torso);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.2), packMat);
    pack.position.set(0, 1.14, 0.24);
    pack.castShadow = true;
    this.walkerBodyPivot.add(pack);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skinMat);
    head.position.y = 1.7;
    head.castShadow = true;
    this.walkerBodyPivot.add(head);

    const scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.14, 14), keffiyehMat);
    scarf.position.y = 1.82;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.035, 8, 16), pantsMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.86;
    this.walkerBodyPivot.add(scarf, band);

    const legGeo = new THREE.BoxGeometry(0.2, 0.72, 0.22);
    legGeo.translate(0, -0.34, 0);
    this.leftLeg = new THREE.Mesh(legGeo, pantsMat);
    this.leftLeg.position.set(-0.15, 0.76, 0);
    this.leftLeg.castShadow = true;
    this.rightLeg = new THREE.Mesh(legGeo, pantsMat);
    this.rightLeg.position.set(0.15, 0.76, 0);
    this.rightLeg.castShadow = true;

    const armGeo = new THREE.BoxGeometry(0.16, 0.58, 0.18);
    armGeo.translate(0, -0.26, 0);
    this.leftArm = new THREE.Mesh(armGeo, coatMat);
    this.leftArm.position.set(-0.38, 1.4, 0);
    this.rightArm = new THREE.Mesh(armGeo, coatMat);
    this.rightArm.position.set(0.38, 1.4, 0);

    this.walkerBodyPivot.add(this.leftLeg, this.rightLeg, this.leftArm, this.rightArm);
    this.walkerGroup.visible = false;
    this.scene.add(this.walkerGroup);
  }

  _bindInputs() {
    window.addEventListener("keydown", (e) => this.keys.add(e.code));
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));

    let dragging = false;
    let lastX = 0;
    window.addEventListener("pointerdown", (e) => {
      if (e.target.tagName === "CANVAS") {
        dragging = true;
        lastX = e.clientX;
      }
    });
    window.addEventListener("pointermove", (e) => {
      if (dragging) {
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        this.cameraYawOffset -= dx * 0.005;
      }
    });
    window.addEventListener("pointerup", () => {
      dragging = false;
    });
  }

  setVirtualKey(code, pressed) {
    if (pressed) this.keys.add(code);
    else this.keys.delete(code);
  }

  jump() {
    if (this.mode === "walk" && this.walkJumpOffset <= 0.02) {
      this.walkVelY = 7.4;
      return true;
    }
    return false;
  }

  resetForLevel(config) {
    this.mode = config.startMode || "car";
    this.carPos.set(config.carStart.x, 0, config.carStart.z);
    this.carYaw = config.carStart.yaw || 0;
    this.carSpeed = 0;

    if (config.walkStart) {
      this.walkPos.set(config.walkStart.x, 0, config.walkStart.z);
      this.walkYaw = config.walkStart.yaw || 0;
    } else {
      this.walkPos.set(this.carPos.x + 2.6, 0, this.carPos.z);
      this.walkYaw = this.carYaw;
    }
    this.walkJumpOffset = 0;
    this.walkVelY = 0;

    this.worldBounds = config.worldBounds || 110;
    this.walkOnlyZones = config.walkOnlyZones || [];
    this.colliders = config.colliders || [];
    this.heightFn = config.heightFn || (() => 0);
    this.cameraYawOffset = 0;

    this.carPos.y = this.heightFn(this.carPos.x, this.carPos.z);
    this.walkPos.y = this.heightFn(this.walkPos.x, this.walkPos.z);

    this._syncVisibility();
    this.snapCamera();
  }

  _syncVisibility() {
    this.carGroup.position.copy(this.carPos);
    this.carGroup.rotation.y = this.carYaw;
    this.walkerGroup.position.copy(this.walkPos);
    this.walkerGroup.rotation.y = this.walkYaw;
    this.walkerGroup.visible = this.mode === "walk";
  }

  toggleMode(onBlockedMessage) {
    if (this.mode === "car") {
      const sideX = Math.cos(this.carYaw) * 2.5;
      const sideZ = -Math.sin(this.carYaw) * 2.5;
      this.walkPos.set(this.carPos.x + sideX, 0, this.carPos.z + sideZ);
      this.walkPos.y = this.heightFn(this.walkPos.x, this.walkPos.z);
      this.walkYaw = this.carYaw;
      this.carSpeed = 0;
      this.walkJumpOffset = 0;
      this.walkVelY = 0;
      this.mode = "walk";
      this._syncVisibility();
      return { ok: true, mode: "walk" };
    } else {
      const dist = Math.hypot(this.walkPos.x - this.carPos.x, this.walkPos.z - this.carPos.z);
      if (dist > 6.5) {
        if (onBlockedMessage) onBlockedMessage("اقترب من سيارتك أولاً لتركبها!");
        return { ok: false, reason: "too-far" };
      }
      this.mode = "car";
      this._syncVisibility();
      return { ok: true, mode: "car" };
    }
  }

  getActivePosition() {
    return this.mode === "car" ? this.carPos : this.walkPos;
  }

  _resolveCollisions(pos, radius) {
    pos.x = THREE.MathUtils.clamp(pos.x, -this.worldBounds, this.worldBounds);
    pos.z = THREE.MathUtils.clamp(pos.z, -this.worldBounds, this.worldBounds);

    for (const c of this.colliders) {
      if (c.r !== undefined) {
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const dist = Math.hypot(dx, dz);
        const minD = c.r + radius;
        if (dist < minD && dist > 0.0001) {
          pos.x = c.x + (dx / dist) * minD;
          pos.z = c.z + (dz / dist) * minD;
        }
      } else if (c.minX !== undefined) {
        const closestX = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
        const closestZ = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq) || 0.001;
          pos.x = closestX + (dx / dist) * radius;
          pos.z = closestZ + (dz / dist) * radius;
        }
      }
    }
  }

  _spawnDust(x, y, z) {
    if (this.dustParticles.length > 45) return;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xd9a87e, transparent: true, opacity: 0.45 })
    );
    mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + 0.25, z + (Math.random() - 0.5) * 0.6);
    this.scene.add(mesh);
    this.dustParticles.push({ mesh, life: 0.65 });
  }

  update(dt, elapsed, paused, onZoneWarning) {
    const clampedDt = Math.min(dt, 0.05);

    // Animate car's Jordanian flag wave
    if (this.carFlag) {
      const posAttr = this.carFlag.geometry.attributes.position;
      const windSpeed = 5 + Math.abs(this.carSpeed) * 0.45;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const wave = Math.sin(elapsed * windSpeed + vx * 5) * 0.09 * vx;
        posAttr.setZ(i, wave);
      }
      posAttr.needsUpdate = true;
    }

    // Update dust particles
    for (let i = this.dustParticles.length - 1; i >= 0; i--) {
      const p = this.dustParticles[i];
      p.life -= clampedDt;
      p.mesh.position.y += clampedDt * 0.8;
      p.mesh.scale.multiplyScalar(1 + clampedDt * 1.4);
      p.mesh.material.opacity = Math.max(0, p.life * 0.65);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.dustParticles.splice(i, 1);
      }
    }

    if (paused) {
      this._updateCamera(clampedDt);
      return { speedRatio: 0, kmh: 0 };
    }

    const forward = (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) -
                    (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0);
    const turn = (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0) -
                 (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0);

    let speedRatio = 0;
    let kmh = 0;

    if (this.mode === "car") {
      const maxSpeed = 24;
      const accel = 26;
      const friction = 10;

      if (forward !== 0) {
        this.carSpeed += forward * accel * clampedDt;
      } else {
        if (Math.abs(this.carSpeed) < 0.3) this.carSpeed = 0;
        else this.carSpeed -= Math.sign(this.carSpeed) * friction * clampedDt;
      }
      this.carSpeed = THREE.MathUtils.clamp(this.carSpeed, -10, maxSpeed);

      const targetSteer = turn * 0.42;
      this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, clampedDt * 10);

      if (Math.abs(this.carSpeed) > 0.4) {
        const dirSign = this.carSpeed >= 0 ? 1 : -1;
        this.carYaw += turn * 2.1 * dirSign * Math.min(1, Math.abs(this.carSpeed) / 7) * clampedDt;
      }

      const nextX = this.carPos.x - Math.sin(this.carYaw) * this.carSpeed * clampedDt;
      const nextZ = this.carPos.z - Math.cos(this.carYaw) * this.carSpeed * clampedDt;

      let blockedByZone = null;
      for (const z of this.walkOnlyZones) {
        if (Math.hypot(nextX - z.x, nextZ - z.z) < z.radius) {
          blockedByZone = z;
          break;
        }
      }

      if (blockedByZone) {
        this.carSpeed = -this.carSpeed * 0.25;
        if (onZoneWarning) onZoneWarning(blockedByZone.message);
      } else {
        this.carPos.x = nextX;
        this.carPos.z = nextZ;
      }

      this._resolveCollisions(this.carPos, 1.55);
      this.carPos.y = this.heightFn(this.carPos.x, this.carPos.z);

      this.frontSteerPivots.forEach((p) => { p.rotation.y = this.steerAngle; });
      const wheelSpin = (this.carSpeed * clampedDt) / 0.46;
      this.wheels.forEach((w) => { w.rotation.x -= wheelSpin; });
      this.carBodyPivot.rotation.z = THREE.MathUtils.lerp(this.carBodyPivot.rotation.z, -turn * (this.carSpeed / maxSpeed) * 0.08, clampedDt * 6);

      const aheadY = this.heightFn(this.carPos.x - Math.sin(this.carYaw) * 1.5, this.carPos.z - Math.cos(this.carYaw) * 1.5);
      this.carBodyPivot.rotation.x = THREE.MathUtils.lerp(this.carBodyPivot.rotation.x, Math.atan2(aheadY - this.carPos.y, 1.5) * 0.6, clampedDt * 8);

      this.carGroup.position.copy(this.carPos);
      this.carGroup.rotation.y = this.carYaw;

      if (Math.abs(this.carSpeed) > 6) {
        this.dustTimer += clampedDt;
        if (this.dustTimer > 0.09) {
          this.dustTimer = 0;
          this._spawnDust(this.carPos.x + Math.sin(this.carYaw) * 1.8, this.carPos.y, this.carPos.z + Math.cos(this.carYaw) * 1.8);
        }
      }

      speedRatio = Math.abs(this.carSpeed) / maxSpeed;
      kmh = Math.round(Math.abs(this.carSpeed) * 3.4);
    } else {
      const walkMax = 8.4;
      this.walkYaw += turn * 2.8 * clampedDt;
      const targetWalkSpeed = forward * walkMax;
      this.walkSpeed = THREE.MathUtils.lerp(this.walkSpeed, targetWalkSpeed, clampedDt * 12);

      this.walkPos.x -= Math.sin(this.walkYaw) * this.walkSpeed * clampedDt;
      this.walkPos.z -= Math.cos(this.walkYaw) * this.walkSpeed * clampedDt;
      this._resolveCollisions(this.walkPos, 0.55);
      this.walkPos.y = this.heightFn(this.walkPos.x, this.walkPos.z);

      // Jump gravity
      if (this.walkJumpOffset > 0 || this.walkVelY > 0) {
        this.walkVelY -= 20 * clampedDt;
        this.walkJumpOffset += this.walkVelY * clampedDt;
        if (this.walkJumpOffset <= 0) {
          this.walkJumpOffset = 0;
          this.walkVelY = 0;
        }
      }

      this.walkerGroup.position.copy(this.walkPos);
      this.walkerGroup.rotation.y = this.walkYaw;
      this.walkerBodyPivot.position.y = this.walkJumpOffset;
      const sScale = Math.max(0.5, 1 - this.walkJumpOffset * 0.25);
      this.walkerShadow.scale.setScalar(sScale);

      if (Math.abs(this.walkSpeed) > 0.4 && this.walkJumpOffset < 0.05) {
        this.walkAnimTime += clampedDt * Math.abs(this.walkSpeed) * 1.4;
        const swing = Math.sin(this.walkAnimTime) * 0.55;
        this.leftLeg.rotation.x = swing;
        this.rightLeg.rotation.x = -swing;
        this.leftArm.rotation.x = -swing * 0.7;
        this.rightArm.rotation.x = swing * 0.7;
      } else {
        this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, clampedDt * 10);
        this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, clampedDt * 10);
        this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0, clampedDt * 10);
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0, clampedDt * 10);
      }

      speedRatio = Math.abs(this.walkSpeed) / walkMax;
      kmh = Math.round(Math.abs(this.walkSpeed) * 0.8);
    }

    this._updateCamera(clampedDt);
    return { speedRatio, kmh };
  }

  snapCamera() {
    const pos = this.getActivePosition();
    const yaw = (this.mode === "car" ? this.carYaw : this.walkYaw) + this.cameraYawOffset;
    const dist = this.mode === "car" ? 10.5 : 5.5;
    const height = this.mode === "car" ? 4.4 : 2.9;
    this.camPos.set(pos.x + Math.sin(yaw) * dist, pos.y + height, pos.z + Math.cos(yaw) * dist);
    this.camLook.set(pos.x, pos.y + 1.5, pos.z);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  _updateCamera(dt) {
    const pos = this.getActivePosition();
    const yaw = (this.mode === "car" ? this.carYaw : this.walkYaw) + this.cameraYawOffset;
    const dist = this.mode === "car" ? 10.5 : 5.5;
    const height = this.mode === "car" ? 4.4 : 2.9;

    const desiredPos = new THREE.Vector3(
      pos.x + Math.sin(yaw) * dist,
      pos.y + height + (this.mode === "walk" ? this.walkJumpOffset * 0.4 : 0),
      pos.z + Math.cos(yaw) * dist
    );
    const desiredLook = new THREE.Vector3(
      pos.x - Math.sin(yaw) * 2.5,
      pos.y + 1.4,
      pos.z - Math.cos(yaw) * 2.5
    );

    const alpha = 1 - Math.exp(-dt * 6.5);
    this.camPos.lerp(desiredPos, alpha);
    this.camLook.lerp(desiredLook, alpha);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }
}
