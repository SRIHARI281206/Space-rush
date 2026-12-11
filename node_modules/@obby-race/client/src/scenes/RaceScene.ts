import Phaser from 'phaser';
import {
  RACE_DISTANCE,
  generateCourse,
  type AbilityType,
  type CourseConfig,
  type GameMode,
  type LaneDirection,
  type PlayerData,
  type ProjectileData,
  type RacePhase,
  type RaceResult,
} from '@obby-race/shared';
import { TrackSystem } from '../systems/TrackSystem.ts';
import { CameraSystem } from '../systems/CameraSystem.ts';
import { InputSystem } from '../systems/InputSystem.ts';
import { LocalMultiplayerManager } from '../systems/LocalMultiplayerManager.ts';
import { HUDSystem } from '../systems/HUDSystem.ts';
import { AudioManager } from '../systems/AudioManager.ts';
import { Spaceship } from '../entities/Spaceship.ts';
import { NetworkManager } from '../network/NetworkManager.ts';
import { StateInterpolator } from '../network/StateInterpolator.ts';
import { getSafeInsets, isMobileLayout } from '../utils/ResponsiveLayout.ts';
import type { WorldScene } from './WorldScene.ts';

interface RaceSceneData {
  mode: GameMode;
}

export class RaceScene extends Phaser.Scene {
  private mode: GameMode = 'solo';
  private trackSystem!: TrackSystem;
  private p2TrackSystem: TrackSystem | null = null;
  private cameraSystem!: CameraSystem;
  private inputSystem!: InputSystem;
  private hudSystem!: HUDSystem;
  private localManager: LocalMultiplayerManager | null = null;
  private interpolator: StateInterpolator | null = null;

  private ships = new Map<string, Spaceship>();
  private p2Ships = new Map<string, Spaceship>();

  private p2Camera: Phaser.Cameras.Scene2D.Camera | null = null;
  private uiOverlayCamera: Phaser.Cameras.Scene2D.Camera | null = null;
  private splitDivider: Phaser.GameObjects.Graphics | null = null;
  private isSplitActive = false;

  private course!: CourseConfig;
  private exitBtn!: Phaser.GameObjects.Text;
  private sfxBtn!: Phaser.GameObjects.Text;
  private devTestText: Phaser.GameObjects.Text | null = null;
  private devKeyHandler: ((event: KeyboardEvent) => void) | null = null;
  private resizeHandler!: () => void;
  private finishedHandled = false;
  private lastCountdownSound = -1;
  private prevRacePhase: RacePhase = 'waiting';
  private lastHitTimes = new Map<string, number>();
  private lastAttackerHitTimes = new Map<string, number>();
  private finishTimer: Phaser.Time.TimerEvent | null = null;
  private onlineFinishWaitMs = 0;

  constructor() {
    super({ key: 'RaceScene' });
  }

  public init(data: RaceSceneData): void {
    this.mode = data?.mode ?? 'solo';
    this.finishedHandled = false;
    this.localManager = null;
    this.interpolator = null;
    this.p2TrackSystem = null;
    this.p2Camera = null;
    this.uiOverlayCamera = null;
    this.splitDivider = null;
    this.isSplitActive = false;
    this.lastCountdownSound = -1;
    this.prevRacePhase = 'waiting';
    this.lastHitTimes.clear();
    this.lastAttackerHitTimes.clear();
    this.finishTimer = null;
    this.onlineFinishWaitMs = 0;
  }

  public create(): void {
    const worldScene = this.scene.get('WorldScene') as WorldScene | undefined;
    worldScene?.setWarpSpeed(2.4);

    this.cameraSystem = new CameraSystem();
    this.cameraSystem.reset(0);

    if (this.mode === 'online') {
      const net = NetworkManager.getInstance();
      const snap = net.readSnapshot();
      const seed = snap?.seed ?? 1;
      const totalDistance = snap?.totalDistance ?? RACE_DISTANCE;
      this.course = generateCourse(seed, totalDistance);
      this.interpolator = new StateInterpolator();

      net.onRaceFinished((result: RaceResult) => {
        if (this.finishedHandled) return;
        this.finishedHandled = true;
        const localId = net.getLocalPlayerId();
        result.players.forEach((p) => {
          p.isLocal = p.id === localId;
        });
        this.finishToResults(result);
      });
    } else {
      this.localManager = new LocalMultiplayerManager(this.mode);
      this.course = this.localManager.course;
    }

    this.trackSystem = new TrackSystem(this, this.course);
    this.hudSystem = new HUDSystem(this, this.mode);
    this.inputSystem = new InputSystem(
      this,
      this.mode,
      (slotIndex, dir) => this.handleLaneInput(slotIndex, dir),
      (slotIndex, ability) => this.handleAbilityInput(slotIndex, ability)
    );

    this.exitBtn = this.add
      .text(0, 0, 'EXIT', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#cbd5e1',
        backgroundColor: '#0b132bcc',
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5, 0)
      .setDepth(95)
      .setInteractive({ useHandCursor: true });

    this.exitBtn.on('pointerdown', () => this.exitToMenu());

    const audio = AudioManager.getInstance();
    this.sfxBtn = this.add
      .text(0, 0, audio.isMuted() ? 'SFX: OFF' : 'SFX: ON', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#8be9fd',
        backgroundColor: '#0b132bcc',
        padding: { x: 8, y: 5 },
      })
      .setOrigin(0.5, 0)
      .setDepth(95)
      .setInteractive({ useHandCursor: true });

    this.sfxBtn.on('pointerdown', () => {
      audio.unlock();
      const muted = audio.toggleMute();
      this.sfxBtn.setText(muted ? 'SFX: OFF' : 'SFX: ON');
    });

    if (this.mode === 'local') {
      this.setupSplitScreenCameras();
      if (import.meta.env.DEV && this.localManager) {
        this.setupDevCameraTest();
      }
    }

    this.layoutUI();
    this.resizeHandler = () => this.layoutUI();
    this.scale.on('resize', this.resizeHandler);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  private setupSplitScreenCameras(): void {
    const { width, height } = this.scale;
    const halfW = Math.floor(width * 0.5);

    this.p2TrackSystem = new TrackSystem(this, this.course);
    this.p2TrackSystem.setViewportSize(width - halfW, height);

    this.p2Camera = this.cameras.add(halfW, 0, width - halfW, height);
    this.p2Camera.setVisible(false);

    this.uiOverlayCamera = this.cameras.add(0, 0, width, height);

    this.splitDivider = this.add.graphics().setDepth(92).setVisible(false);

    const mainCam = this.cameras.main;
    const p2Cam = this.p2Camera;
    const uiCam = this.uiOverlayCamera;

    // Track 1: mainCam only
    p2Cam.ignore(this.trackSystem.getGameObjects());
    uiCam.ignore(this.trackSystem.getGameObjects());

    // Track 2: p2Cam only
    mainCam.ignore(this.p2TrackSystem.getGameObjects());
    uiCam.ignore(this.p2TrackSystem.getGameObjects());

    // Overlay UI: uiCam only
    const overlayObjects = [
      ...this.hudSystem.getOverlayObjects(),
      ...this.inputSystem.getGameObjects(),
      this.exitBtn,
      this.sfxBtn,
      this.splitDivider,
    ];
    mainCam.ignore(overlayObjects);
    p2Cam.ignore(overlayObjects);

    // P1 HUD panel: mainCam only
    p2Cam.ignore(this.hudSystem.getPanel1Objects());
    uiCam.ignore(this.hudSystem.getPanel1Objects());

    // P2 HUD panel: starts on mainCam (Shared Mode), switches to p2Cam in Split-Screen
    this.applyPanel2CameraFilter(false);
  }

  private applyPanel2CameraFilter(isSplit: boolean): void {
    if (!this.p2Camera || !this.uiOverlayCamera) return;
    const mainCam = this.cameras.main;
    const p2Cam = this.p2Camera;
    const uiCam = this.uiOverlayCamera;

    for (const obj of this.hudSystem.getPanel2Objects()) {
      const go = obj as Phaser.GameObjects.GameObject & { cameraFilter: number };
      go.cameraFilter = isSplit
        ? mainCam.id | uiCam.id
        : p2Cam.id | uiCam.id;
    }
  }

  private setupDevCameraTest(): void {
    this.devTestText = this.add
      .text(0, 0, '', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffd166',
        backgroundColor: '#080e24d9',
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5, 0)
      .setDepth(95);

    if (this.p2Camera) {
      this.cameras.main.ignore(this.devTestText);
      this.p2Camera.ignore(this.devTestText);
    }

    this.devKeyHandler = (event: KeyboardEvent) => {
      if (event.repeat || !this.localManager) return;
      const code = event.code;
      if (code === 'KeyT') {
        this.localManager.setDevSpeedTestEnabled(!this.localManager.isDevSpeedTestEnabled());
      } else if (code === 'Digit1') {
        this.localManager.adjustSpeedMultiplier(0, -0.25);
      } else if (code === 'Digit2') {
        this.localManager.adjustSpeedMultiplier(0, 0.25);
      } else if (code === 'Digit3') {
        this.localManager.adjustSpeedMultiplier(1, -0.25);
      } else if (code === 'Digit4') {
        this.localManager.adjustSpeedMultiplier(1, 0.25);
      } else if (code === 'Digit0') {
        this.localManager.resetSpeedMultipliers();
      }
    };

    this.input.keyboard?.on('keydown', this.devKeyHandler);
  }

  private layoutUI(): void {
    const { width, height } = this.scale;
    const safe = getSafeInsets();
    const halfW = Math.floor(width * 0.5);
    const narrowPortrait = !this.isSplitActive && isMobileLayout(this) && width < 520;
    const btnY = narrowPortrait ? safe.top + 100 : safe.top + 56;

    this.exitBtn.setPosition(width * 0.5 - 32, btnY);
    this.sfxBtn.setPosition(width * 0.5 + 34, btnY);
    this.devTestText?.setPosition(width * 0.5, btnY + 30);

    if (this.mode === 'local' && this.p2Camera && this.uiOverlayCamera) {
      this.cameras.main.setViewport(0, 0, this.isSplitActive ? halfW : width, height);
      this.p2Camera.setViewport(halfW, 0, width - halfW, height);
      this.uiOverlayCamera.setViewport(0, 0, width, height);

      this.trackSystem.setViewportSize(this.isSplitActive ? halfW : width, height);
      this.p2TrackSystem?.setViewportSize(width - halfW, height);
    }
  }

  private drawSplitDivider(alpha: number): void {
    if (!this.splitDivider) return;
    if (alpha <= 0.01) {
      this.splitDivider.setVisible(false);
      return;
    }
    const { width, height } = this.scale;
    const halfW = Math.floor(width * 0.5);
    this.splitDivider.setVisible(true);
    this.splitDivider.clear();
    this.splitDivider.lineStyle(4, 0x00e5ff, 0.7 * alpha);
    this.splitDivider.beginPath();
    this.splitDivider.moveTo(halfW, 0);
    this.splitDivider.lineTo(halfW, height);
    this.splitDivider.strokePath();
    this.splitDivider.lineStyle(1.5, 0xffffff, 0.9 * alpha);
    this.splitDivider.beginPath();
    this.splitDivider.moveTo(halfW, 0);
    this.splitDivider.lineTo(halfW, height);
    this.splitDivider.strokePath();
  }

  private handleLaneInput(slotIndex: 0 | 1, direction: LaneDirection): void {
    AudioManager.getInstance().unlock();
    if (this.mode === 'online') {
      NetworkManager.getInstance().sendLaneChange(direction);
    } else {
      const before = this.localManager?.players[slotIndex]?.lane;
      this.localManager?.handleLaneInput(slotIndex, direction);
      const after = this.localManager?.players[slotIndex]?.lane;
      if (before !== undefined && after !== undefined && before !== after) {
        AudioManager.getInstance().playLaneSwitch();
      }
    }
  }

  private handleAbilityInput(slotIndex: 0 | 1, ability: AbilityType): void {
    const audio = AudioManager.getInstance();
    audio.unlock();
    if (this.mode === 'online') {
      NetworkManager.getInstance().sendAbility(ability);
      if (ability === 'jump') audio.playJump();
      else if (ability === 'roll') audio.playRoll();
      else if (ability === 'attack') audio.playAttackFire();
    } else if (this.localManager) {
      const p = this.localManager.players[slotIndex];
      const prevJump = p?.isJumping;
      const prevRoll = p?.isRolling;
      const prevAtk = p?.lastAttackTime;
      this.localManager.handleAbilityInput(slotIndex, ability);
      if (ability === 'jump' && !prevJump && p?.isJumping) audio.playJump();
      else if (ability === 'roll' && !prevRoll && p?.isRolling) audio.playRoll();
      else if (ability === 'attack' && prevAtk !== p?.lastAttackTime) audio.playAttackFire();
    }
  }

  public update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, 100);
    const dtSeconds = dtMs / 1000;

    let players: PlayerData[] = [];
    let projectiles: ProjectileData[] = [];
    let phase: RacePhase = 'racing';
    let countdownSeconds = 0;
    let raceElapsedMs = 0;

    if (this.mode === 'online') {
      const snap = NetworkManager.getInstance().readSnapshot();
      if (!snap) return;

      players = snap.players;
      projectiles = snap.projectiles;
      phase = snap.phase;
      countdownSeconds = snap.countdownSeconds;
      raceElapsedMs = this.interpolator?.syncClock(snap.raceElapsedMs, dtMs) ?? snap.raceElapsedMs;

      for (const p of players) {
        this.interpolator?.pushSnapshot(p);
      }
      this.interpolator?.step(players, dtSeconds);

      if (phase === 'finished' && !this.finishedHandled) {
        this.onlineFinishWaitMs += dtMs;
        // Wait for authoritative 'race_finished' message with serverRewardsByPlayerId;
        // only fall back after 1500ms if the message was missed.
        if (this.onlineFinishWaitMs >= 1500) {
          this.finishedHandled = true;
          this.finishToResults({
            raceId: `online_${snap.seed}`,
            mode: 'online',
            seed: snap.seed,
            isBotMatch: snap.isBotMatch,
            isGenuineHumanMatch: snap.isGenuineHumanMatch,
            winnerId: snap.winnerId,
            players,
            durationMs: Math.round(snap.raceElapsedMs),
          });
          return;
        }
      }
    } else if (this.localManager) {
      const result = this.localManager.update(dtMs);
      players = this.localManager.players;
      projectiles = this.localManager.projectiles;
      phase = this.localManager.phase;
      countdownSeconds = this.localManager.countdownSeconds;
      raceElapsedMs = this.localManager.raceElapsedMs;

      if (result && !this.finishedHandled) {
        this.finishedHandled = true;
        this.finishToResults(result);
        return;
      }
    }

    this.syncShipEntities(players);

    if (this.mode === 'local' && this.p2Camera && this.p2TrackSystem) {
      const hybrid = this.cameraSystem.updateHybrid(players, dtSeconds, this.scale.width);

      if (hybrid.isSplitScreen !== this.isSplitActive) {
        this.isSplitActive = hybrid.isSplitScreen;
        this.p2Camera.setVisible(this.isSplitActive);
        this.hudSystem.setSplitScreen(this.isSplitActive);
        this.applyPanel2CameraFilter(this.isSplitActive);
        this.layoutUI();
      }

      this.drawSplitDivider(hybrid.splitBlend);

      const leftCam = this.isSplitActive ? hybrid.p1 : hybrid.shared;
      this.trackSystem.setCameraState(leftCam.cameraDistance, leftCam.zoom, leftCam.panX);
      this.trackSystem.render(raceElapsedMs, projectiles);
      this.renderShipsOnTrack(players, this.ships, this.trackSystem, dtSeconds, raceElapsedMs);

      if (this.isSplitActive) {
        this.p2TrackSystem.setCameraState(hybrid.p2.cameraDistance, hybrid.p2.zoom, hybrid.p2.panX);
        this.p2TrackSystem.render(raceElapsedMs, projectiles);
        this.renderShipsOnTrack(players, this.p2Ships, this.p2TrackSystem, dtSeconds, raceElapsedMs);
      }

      this.updateDevOverlay(players, hybrid.isSplitScreen, leftCam.zoom, hybrid.separation);
    } else {
      const camTargets =
        this.mode === 'online'
          ? players.filter((p) => p.isLocal)
          : players.filter((p) => p.isLocal);

      const cam = this.cameraSystem.update(
        camTargets.length > 0 ? camTargets : players,
        dtSeconds,
        false
      );

      this.trackSystem.setCameraState(cam.cameraDistance, cam.zoom, cam.panX);
      this.trackSystem.render(raceElapsedMs, projectiles);
      this.renderShipsOnTrack(players, this.ships, this.trackSystem, dtSeconds, raceElapsedMs);
    }

    this.hudSystem.update(
      players,
      this.course.totalDistance,
      phase,
      countdownSeconds,
      raceElapsedMs
    );
    this.inputSystem.updateCooldowns(players, raceElapsedMs);

    this.processAudioAndVisualFeedback(players, phase, countdownSeconds);
  }

  private processAudioAndVisualFeedback(
    players: PlayerData[],
    phase: RacePhase,
    countdownSeconds: number
  ): void {
    const audio = AudioManager.getInstance();

    if (phase === 'countdown' && countdownSeconds > 0 && countdownSeconds !== this.lastCountdownSound) {
      this.lastCountdownSound = countdownSeconds;
      audio.playCountdownTick();
    }

    if (this.prevRacePhase === 'countdown' && phase === 'racing') {
      audio.playRaceStart();
      audio.startEngine();
    }
    this.prevRacePhase = phase;

    // Sync WorldScene nebula theme to lead player's current course section
    const lead = players[0];
    if (lead) {
      const sec = this.course.sections.find(
        (s) => lead.distance >= s.startDistance && lead.distance < s.endDistance
      );
      if (sec) {
        const worldScene = this.scene.get('WorldScene') as WorldScene | undefined;
        worldScene?.setTheme(sec.themeTag);
      }
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    for (const p of players) {
      const prevHit = this.lastHitTimes.get(p.id) ?? 0;
      if (p.lastHitTime > prevHit) {
        this.lastHitTimes.set(p.id, p.lastHitTime);
        if (p.lastHitObstacleId.startsWith('proj_')) {
          audio.playProjectileHit();
        } else {
          audio.playObstacleCollision();
        }
        if (p.isLocal && !reducedMotion) {
          this.cameras.main.shake(120, 0.005);
        }
      }

      const prevAtkHit = this.lastAttackerHitTimes.get(p.id) ?? 0;
      if (p.lastAttackerHitTime > prevAtkHit) {
        this.lastAttackerHitTimes.set(p.id, p.lastAttackerHitTime);
        audio.playProjectileHit();
      }
    }
  }

  private renderShipsOnTrack(
    players: PlayerData[],
    shipMap: Map<string, Spaceship>,
    track: TrackSystem,
    dtSeconds: number,
    raceElapsedMs: number
  ): void {
    players.forEach((player, idx) => {
      const ship = shipMap.get(player.id);
      if (!ship) return;

      let sameLaneOffset = 0;
      if (players.length === 2) {
        const other = players[idx === 0 ? 1 : 0];
        const closeDist = Math.abs(player.distance - other.distance) < 130;
        const closeLane = Math.abs(player.lanePosition - other.lanePosition) < 0.35;
        if (closeDist && closeLane) {
          sameLaneOffset = player.slotIndex === 0 ? -0.18 : 0.18;
        }
      }

      ship.updateVisual(player, track, dtSeconds, raceElapsedMs, sameLaneOffset);
    });
  }

  private updateDevOverlay(
    players: PlayerData[],
    isSplit: boolean,
    zoom: number,
    separation: number
  ): void {
    if (!this.devTestText || !this.localManager || players.length < 2) return;
    if (!this.localManager.isDevSpeedTestEnabled()) {
      this.devTestText.setText('[T] Dev Camera Test: OFF');
    } else {
      const [m1, m2] = this.localManager.getSpeedMultipliers();
      const camMode = isSplit ? 'SPLIT' : 'SHARED';
      this.devTestText.setText(
        `DEV TEST: ${camMode} | P1: ${m1.toFixed(2)}x [1/2] | P2: ${m2.toFixed(2)}x [3/4] | Sep: ${Math.round(separation)}u | Zoom: ${zoom.toFixed(2)}x | [0] Reset`
      );
    }
  }

  private syncShipEntities(players: PlayerData[]): void {
    const activeIds = new Set(players.map((p) => p.id));

    for (const [id, ship] of this.ships.entries()) {
      if (!activeIds.has(id)) {
        ship.destroy();
        this.ships.delete(id);
      }
    }
    for (const player of players) {
      if (!this.ships.has(player.id)) {
        const ship = new Spaceship(this, player);
        if (this.p2Camera && this.uiOverlayCamera) {
          this.p2Camera.ignore(ship.getGameObjects());
          this.uiOverlayCamera.ignore(ship.getGameObjects());
        }
        this.ships.set(player.id, ship);
      }
    }

    if (this.mode === 'local' && this.p2Camera && this.uiOverlayCamera) {
      for (const [id, ship] of this.p2Ships.entries()) {
        if (!activeIds.has(id)) {
          ship.destroy();
          this.p2Ships.delete(id);
        }
      }
      for (const player of players) {
        if (!this.p2Ships.has(player.id)) {
          const ship = new Spaceship(this, player);
          this.cameras.main.ignore(ship.getGameObjects());
          this.uiOverlayCamera.ignore(ship.getGameObjects());
          this.p2Ships.set(player.id, ship);
        }
      }
    }
  }

  private async finishToResults(result: RaceResult): Promise<void> {
    const audio = AudioManager.getInstance();
    audio.stopEngine();

    const localPlayer = result.players.find((p) => p.isLocal) ?? result.players[0];
    const isVictory = localPlayer?.id === result.winnerId;
    audio.playFinish(isVictory);

    if (this.mode === 'online') {
      await NetworkManager.getInstance().leaveRoom();
    }

    this.finishTimer = this.time.delayedCall(850, () => {
      this.scene.start('ResultScene', { result });
    });
  }

  private async exitToMenu(): Promise<void> {
    AudioManager.getInstance().stopEngine();
    if (this.mode === 'online') {
      await NetworkManager.getInstance().leaveRoom();
    }
    this.scene.start('MenuScene');
  }

  private cleanup(): void {
    AudioManager.getInstance().stopEngine();
    this.finishTimer?.remove(false);
    this.finishTimer = null;

    const worldScene = this.scene.get('WorldScene') as WorldScene | undefined;
    worldScene?.setWarpSpeed(1);
    worldScene?.setTheme('nebula_gate');

    if (this.devKeyHandler) {
      this.input.keyboard?.off('keydown', this.devKeyHandler);
      this.devKeyHandler = null;
    }
    this.devTestText?.destroy();
    this.devTestText = null;
    this.splitDivider?.destroy();
    this.splitDivider = null;

    if (this.p2Camera) {
      this.cameras.remove(this.p2Camera);
      this.p2Camera = null;
    }
    if (this.uiOverlayCamera) {
      this.cameras.remove(this.uiOverlayCamera);
      this.uiOverlayCamera = null;
    }

    this.scale.off('resize', this.resizeHandler);
    this.inputSystem?.destroy();
    this.hudSystem?.destroy();
    this.trackSystem?.destroy();
    this.p2TrackSystem?.destroy();
    this.p2TrackSystem = null;
    this.interpolator?.clear();

    for (const ship of this.ships.values()) {
      ship.destroy();
    }
    this.ships.clear();
    for (const ship of this.p2Ships.values()) {
      ship.destroy();
    }
    this.p2Ships.clear();
  }
}
