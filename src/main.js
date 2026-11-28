import "./style.css";
import * as THREE from "three";
import { LEVELS } from "./data/levelsData.js";
import { SoundEngine } from "./audio/SoundEngine.js";
import { PlayerController } from "./engine/PlayerController.js";
import { LevelBuilder } from "./levels/LevelBuilder.js";
import { GameUI } from "./ui/GameUI.js";

/**
 * Main entry point following Three.js r186 best practices:
 * - WebGLRenderer with ACESFilmicToneMapping and PCFShadowMap
 * - THREE.Timer connected to document
 * - Proper GPU disposal on level transition
 */
class JordanOdysseyGame {
  constructor() {
    this.canvas = document.getElementById("game-canvas");
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 340);

    this.hemiLight = new THREE.HemisphereLight(0xffe9cf, 0x8f7454, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe4bd, 2.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const sc = this.sunLight.shadow.camera;
    sc.left = -80;
    sc.right = 80;
    sc.top = 80;
    sc.bottom = -80;
    sc.near = 1;
    sc.far = 220;
    this.sunLight.shadow.normalBias = 0.03;
    this.sunLight.shadow.bias = -0.0002;
    this.scene.add(this.sunLight);

    this.timer = new THREE.Timer();
    this.timer.connect(document);

    this.sound = new SoundEngine();
    this.player = new PlayerController(this.scene, this.camera);
    this.levelBuilder = new LevelBuilder(this.scene);

    this.state = {
      discoveredStories: new Set(),
      solvedPuzzles: new Set(),
      collectedStars: new Set(),
      completedLevels: new Set(),
    };
    this.currentLevelIndex = 0;
    this.activeInteractable = null;
    this.lastWarningAt = 0;

    this.ui = new GameUI({
      onSelectLevel: (id) => this.loadLevelById(id),
      onToggleMode: () => this.handleToggleMode(),
      onFunAction: () => this.handleFunAction(),
      onInteract: () => this.handleInteract(),
      onOpenJournal: () => this.handleOpenJournal(),
      onOpenSongs: () => this.handleOpenSongs(),
      onToggleMusic: () => this.sound.setMusicEnabled(!this.sound.musicEnabled),
      onToggleSound: () => {
        const nextMuted = !this.sound.muted;
        this.sound.setMuted(nextMuted);
        return nextMuted;
      },
      onPuzzleSolved: (puzzle) => this.handlePuzzleSolved(puzzle),
      onPuzzleError: () => this.sound.playError(),
      onNextLevel: () => this.loadNextLevel(),
      onVirtualKey: (code, pressed) => this.player.setVirtualKey(code, pressed),
    });

    this.ui.renderLevelGrid(LEVELS, this.state.completedLevels);
    this.loadLevelById(LEVELS[0].id, true);

    this._bindGlobalKeys();
    window.addEventListener("resize", () => this._onResize());
    this.renderer.setAnimationLoop(() => this._animate());
  }

  _bindGlobalKeys() {
    window.addEventListener("keydown", (e) => {
      this.sound.init();
      if (e.code === "Escape" && this.ui.isModalOpen() && !this.ui.els.titleScreen.classList.contains("active")) {
        this.ui.closeModals();
        return;
      }
      if (this.ui.els.titleScreen.classList.contains("active")) return;

      if (e.code === "KeyJ") {
        if (!this.ui.els.journalModal.classList.contains("hidden")) {
          this.ui.closeModals();
        } else {
          this.handleOpenJournal();
        }
      } else if (e.code === "KeyF" && !this.ui.isModalOpen()) {
        this.handleToggleMode();
      } else if (e.code === "KeyE" && !this.ui.isModalOpen()) {
        this.handleInteract();
      } else if (e.code === "KeyM" && !this.ui.isModalOpen()) {
        const enabled = this.sound.setMusicEnabled(!this.sound.musicEnabled);
        this.ui.els.btnMusic.style.opacity = enabled ? "1" : "0.55";
        this.ui.showToast(enabled ? "🎵 تم تشغيل موسيقى المحافظة" : "🔇 تم إيقاف الموسيقى", 1800);
      } else if ((e.code === "Space" || e.code === "KeyH") && !this.ui.isModalOpen()) {
        if (e.code === "Space" && this.player.mode === "walk") {
          e.preventDefault();
          if (this.player.jump()) this.sound.playJump();
        } else if (e.code === "KeyH" && this.player.mode === "car") {
          this.sound.playHorn();
        }
      }
    });
  }

  handleFunAction() {
    if (this.player.mode === "car") {
      this.sound.playHorn();
    } else if (this.player.jump()) {
      this.sound.playJump();
    }
  }

  loadLevelById(id, silentBackdrop = false) {
    const idx = LEVELS.findIndex((l) => l.id === id);
    if (idx === -1) return;
    this.currentLevelIndex = idx;
    const lvl = LEVELS[idx];
    document.getElementById("osm-attribution")?.classList.toggle("hidden", lvl.id !== "amman");

    this.scene.background = new THREE.Color(lvl.skyColor);
    this.scene.fog = new THREE.Fog(lvl.fogColor, lvl.fogNear, lvl.fogFar);
    this.hemiLight.color.setHex(lvl.hemiSky);
    this.hemiLight.groundColor.setHex(lvl.hemiGround);
    this.sunLight.color.setHex(lvl.sunColor);
    this.sunLight.position.set(...lvl.sunPos);

    const { heightFn, colliders } = this.levelBuilder.build(lvl, this.state);

    lvl.puzzles.forEach((p) => {
      if (this.state.solvedPuzzles.has(p.id)) {
        this.levelBuilder.markSolved(p.id);
      }
    });

    this.player.resetForLevel({
      startMode: lvl.startMode,
      carStart: lvl.carStart,
      walkStart: lvl.walkStart,
      worldBounds: lvl.worldBounds,
      walkOnlyZones: lvl.walkOnlyZones,
      colliders,
      heightFn,
    });

    this._refreshProgressHUD();
    const songTitle = this.sound.setLevelMusic(lvl.id);
    this.ui.setMusicTitle(songTitle);
    if (!silentBackdrop) {
      this.sound.init();
      this.ui.showToast(`وصلت إلى ${lvl.name} — 🎵 ${songTitle}`);
    }
  }

  loadNextLevel() {
    const nextIdx = (this.currentLevelIndex + 1) % LEVELS.length;
    this.loadLevelById(LEVELS[nextIdx].id);
  }

  _refreshProgressHUD() {
    const lvl = LEVELS[this.currentLevelIndex];
    const sDone = lvl.stories.filter((s) => this.state.discoveredStories.has(s.id)).length;
    const pDone = lvl.puzzles.filter((p) => this.state.solvedPuzzles.has(p.id)).length;
    const starDone = (lvl.stars || []).filter((_, i) => this.state.collectedStars.has(`${lvl.id}_star_${i}`)).length;
    this.ui.setLevelHeader(lvl, sDone, pDone, starDone);
    this.ui.renderLevelGrid(LEVELS, this.state.completedLevels);
  }

  handleToggleMode() {
    const res = this.player.toggleMode((msg) => this.ui.showToast(msg));
    if (res.ok) {
      this.sound.playToggleCar();
      this.ui.showToast(res.mode === "walk" ? "ترجّلت سيراً على الأقدام 🚶" : "ركبت السيارة 🚙");
    }
  }

  handleOpenJournal() {
    const lvl = LEVELS[this.currentLevelIndex];
    this.ui.openJournal(lvl, this.state.discoveredStories);
  }

  handleOpenSongs() {
    this.ui.openSongsModal(LEVELS, this.sound.customTracks, (levelId, file) => {
      const url = URL.createObjectURL(file);
      const cleanName = file.name.replace(/\.[^.]+$/, "");
      const title = this.sound.setCustomTrack(levelId, url, cleanName);
      if (LEVELS[this.currentLevelIndex].id === levelId) {
        this.ui.setMusicTitle(title);
      }
      this.ui.showToast(`🎶 تم تحميل أغنية «${cleanName}» بنجاح!`);
    });
  }

  handleInteract() {
    if (!this.activeInteractable) return;
    const item = this.activeInteractable;
    const req = item.data.requiredMode || "any";

    if (req === "walk" && this.player.mode !== "walk") {
      this.ui.showToast("ترجّل من السيارة (F) لتتفحص هذا الشاهد الأثري عن قرب!");
      return;
    }
    if (req === "car" && this.player.mode !== "car") {
      this.ui.showToast("اركب سيارتك الدفع الرباعي (F) لعبور هذا القوس الصحراوي!");
      return;
    }

    if (item.kind === "story") {
      this.state.discoveredStories.add(item.id);
      this.levelBuilder.markSolved(item.id);
      this.sound.playDiscovery();
      this.ui.openStory(item.data);
      this._refreshProgressHUD();
    } else if (item.kind === "puzzle") {
      const lvl = LEVELS[this.currentLevelIndex];
      this.ui.openPuzzle(item.data, lvl.stories, this.state.discoveredStories);
    }
  }

  handlePuzzleSolved(puzzle) {
    this.state.solvedPuzzles.add(puzzle.id);
    this.levelBuilder.markSolved(puzzle.id);
    this.sound.playPuzzleSolved();

    const lvl = LEVELS[this.currentLevelIndex];
    const allPuzzlesDone = lvl.puzzles.every((p) => this.state.solvedPuzzles.has(p.id));
    if (allPuzzlesDone) {
      this.state.completedLevels.add(lvl.id);
      setTimeout(() => {
        const hasNext = this.currentLevelIndex < LEVELS.length - 1;
        this.ui.showLevelComplete(lvl, hasNext);
      }, 2000);
    }
    this._refreshProgressHUD();
  }

  _checkStarsAndInteractables() {
    const pos = this.player.getActivePosition();

    // Check collectible stars
    for (const s of this.levelBuilder.stars) {
      if (s.collected) continue;
      const d = Math.hypot(pos.x - s.pos.x, pos.z - s.pos.z);
      if (d < 2.8) {
        if (this.levelBuilder.collectStar(s.id)) {
          this.state.collectedStars.add(s.id);
          this.sound.playStarCollect();
          this.ui.showToast("⭐ أحسنت! حصلت على نجمة التراث الأردني!", 2200);
          this._refreshProgressHUD();
        }
      }
    }

    // Check nearest interactable + nearest unsolved distance
    let best = null;
    let bestDist = 4.9;
    let nearestUnsolved = null;

    for (const item of this.levelBuilder.interactables) {
      const d = Math.hypot(pos.x - item.pos.x, pos.z - item.pos.z);
      if (d < bestDist) {
        bestDist = d;
        best = item;
      }
      if (!item.solved && (nearestUnsolved === null || d < nearestUnsolved)) {
        nearestUnsolved = d;
      }
    }

    this.activeInteractable = best;
    if (best && !this.ui.isModalOpen()) {
      const label =
        best.kind === "story"
          ? `اقرأ قصة: ${best.data.title}`
          : best.solved
            ? `أعد استعراض: ${best.data.title}`
            : `تحدّي اللغز: ${best.data.title}`;
      this.ui.setInteractPrompt(true, label);
    } else {
      this.ui.setInteractPrompt(false);
    }

    return nearestUnsolved;
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _animate() {
    this.timer.update();
    const dt = this.timer.getDelta();
    const elapsed = this.timer.getElapsed();

    const paused = this.ui.isModalOpen();
    const { speedRatio, kmh } = this.player.update(dt, elapsed, paused, (warn) => {
      const now = performance.now();
      if (now - this.lastWarningAt > 2500) {
        this.lastWarningAt = now;
        this.ui.showToast(warn, 4200);
      }
    });

    this.sound.updateMovement(paused ? "walk" : this.player.mode, paused ? 0 : speedRatio, dt);
    this.levelBuilder.update(elapsed, dt);

    if (!paused) {
      const lvl = LEVELS[this.currentLevelIndex];
      const pos = this.player.getActivePosition();
      const inWalkZone = lvl.walkOnlyZones.some((z) => Math.hypot(pos.x - z.x, pos.z - z.z) < z.radius);
      const nearestDist = this._checkStarsAndInteractables();
      this.ui.updateModeHUD(this.player.mode, kmh, inWalkZone, nearestDist);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new JordanOdysseyGame();
