import Phaser from 'phaser';
import {
  JUMP_DURATION_MS,
  JUMP_HEIGHT_PX,
  KNOCKBACK_RECOVERY_MS,
  ROLL_DURATION_MS,
  ROLL_ROTATION_DEG,
  getSpaceshipDefinition,
  type PlayerData,
  type SpaceshipShape,
} from '@obby-race/shared';
import type { TrackSystem } from '../systems/TrackSystem.ts';

/**
 * Draws any of the 5 cosmetic spaceship hull designs onto a Phaser Graphics object.
 * Reused by both in-race Spaceship entities and the HangarScene previewer.
 */
export function drawSpaceshipHull(
  g: Phaser.GameObjects.Graphics,
  shape: SpaceshipShape,
  colorHex: number
): void {
  g.clear();
  g.fillStyle(colorHex, 0.16);
  g.fillEllipse(0, 4, 90, 40);

  g.fillStyle(0x141d38, 1);
  g.lineStyle(2.5, colorHex, 1);

  if (shape === 'swept') {
    g.beginPath();
    g.moveTo(0, -36);
    g.lineTo(36, 18);
    g.lineTo(18, 4);
    g.lineTo(10, 22);
    g.lineTo(-10, 22);
    g.lineTo(-18, 4);
    g.lineTo(-36, 18);
    g.closePath();
    g.fillPath();
    g.strokePath();
  } else if (shape === 'twin_prong') {
    g.beginPath();
    g.moveTo(0, -24);
    g.lineTo(12, -36);
    g.lineTo(34, 14);
    g.lineTo(12, 22);
    g.lineTo(-12, 22);
    g.lineTo(-34, 14);
    g.lineTo(-12, -36);
    g.closePath();
    g.fillPath();
    g.strokePath();
  } else if (shape === 'diamond') {
    g.beginPath();
    g.moveTo(0, -38);
    g.lineTo(32, 2);
    g.lineTo(14, 22);
    g.lineTo(-14, 22);
    g.lineTo(-32, 2);
    g.closePath();
    g.fillPath();
    g.strokePath();
  } else if (shape === 'apex') {
    g.beginPath();
    g.moveTo(0, -40);
    g.lineTo(18, -10);
    g.lineTo(38, 8);
    g.lineTo(16, 22);
    g.lineTo(-16, 22);
    g.lineTo(-38, 8);
    g.lineTo(-18, -10);
    g.closePath();
    g.fillPath();
    g.strokePath();
  } else {
    // Default 'delta'
    g.beginPath();
    g.moveTo(0, -34);
    g.lineTo(34, 14);
    g.lineTo(14, 10);
    g.lineTo(10, 22);
    g.lineTo(-10, 22);
    g.lineTo(-14, 10);
    g.lineTo(-34, 14);
    g.closePath();
    g.fillPath();
    g.strokePath();
  }

  g.lineStyle(2, colorHex, 0.85);
  g.beginPath();
  g.moveTo(-24, 10);
  g.lineTo(-6, -16);
  g.moveTo(24, 10);
  g.lineTo(6, -16);
  g.strokePath();

  g.fillStyle(colorHex, 0.9);
  g.fillEllipse(0, -8, 12, 20);
  g.fillStyle(0xffffff, 0.8);
  g.fillEllipse(-1.5, -11, 4, 8);
}

/**
 * Futuristic spaceship entity rendered in 2.5D perspective.
 * Supports distinct player colors, thruster animation, banking tilt on lane changes,
 * parabolic jump arc with ground shadow, 360-degree barrel roll with engine trail,
 * and automatic sub-lane offset when two players occupy the same lane.
 */
export class Spaceship {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private shadowGraphics: Phaser.GameObjects.Graphics;
  private shipGraphics: Phaser.GameObjects.Graphics;
  private thrusterGraphics: Phaser.GameObjects.Graphics;
  private labelText: Phaser.GameObjects.Text;
  private colorHex: number;
  private shipId: string;
  private pulseTime = 0;

  constructor(scene: Phaser.Scene, player: PlayerData) {
    this.scene = scene;
    this.shipId = player.shipId ?? 'interceptor';
    const def = getSpaceshipDefinition(this.shipId);
    const useShipColor = !player.isBot && player.id !== 'local_p2';
    this.colorHex = useShipColor ? def.colorHex : player.colorHex;

    this.shadowGraphics = scene.add.graphics();
    this.shadowGraphics.setDepth(15);

    this.container = scene.add.container(0, 0);
    this.container.setDepth(20);

    this.thrusterGraphics = scene.add.graphics();
    this.shipGraphics = scene.add.graphics();
    this.labelText = scene.add
      .text(0, -48, player.name, {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#050814aa',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5);

    this.container.add([this.thrusterGraphics, this.shipGraphics, this.labelText]);
    this.drawHull();
  }

  private drawHull(): void {
    const def = getSpaceshipDefinition(this.shipId);
    drawSpaceshipHull(this.shipGraphics, def.shape, this.colorHex);
  }

  public updateVisual(
    player: PlayerData,
    track: TrackSystem,
    dtSeconds: number,
    raceElapsedMs: number,
    sameLaneOffset = 0
  ): void {
    this.pulseTime += dtSeconds * 16;

    const effectiveLanePos = player.lanePosition + sameLaneOffset;
    const projected = track.project(player.distance, effectiveLanePos);

    if (!projected.visible) {
      this.container.setVisible(false);
      this.shadowGraphics.setVisible(false);
      return;
    }

    this.container.setVisible(true);
    this.shadowGraphics.setVisible(true);

    // Jump animation: smooth sine arc scaled by perspective & viewport height
    let jumpArc = 0;
    let jumpTiltScaleY = 1;
    if (player.isJumping) {
      const progress = Phaser.Math.Clamp(
        (raceElapsedMs - player.jumpStartTime) / JUMP_DURATION_MS,
        0,
        1
      );
      jumpArc = Math.sin(progress * Math.PI);
      jumpTiltScaleY = 1 + 0.14 * Math.cos(progress * Math.PI);
    }

    const viewportFactor = Phaser.Math.Clamp(this.scene.scale.height / 720, 0.72, 1.25);
    const jumpOffsetPx = JUMP_HEIGHT_PX * jumpArc * projected.scale * viewportFactor;

    // Ground shadow on track surface
    const sg = this.shadowGraphics;
    sg.clear();
    const shadowScale = (1 - jumpArc * 0.35) * projected.scale;
    const shadowAlpha = (0.42 - jumpArc * 0.18) * projected.alpha;
    sg.fillStyle(0x000000, Math.max(0.08, shadowAlpha));
    sg.fillEllipse(projected.x, projected.y + 12 * projected.scale, 68 * shadowScale, 20 * shadowScale);

    // Roll animation: smooth 360-degree barrel roll around forward axis
    let rollScaleX = 1;
    let rollProgress = 0;
    if (player.isRolling) {
      rollProgress = Phaser.Math.Clamp(
        (raceElapsedMs - player.rollStartTime) / ROLL_DURATION_MS,
        0,
        1
      );
      const eased =
        rollProgress < 0.5
          ? 2 * rollProgress * rollProgress
          : 1 - Math.pow(-2 * rollProgress + 2, 2) / 2;
      const angleRad = eased * Phaser.Math.DegToRad(ROLL_ROTATION_DEG);
      rollScaleX = Math.cos(angleRad);
    }

    this.container.setPosition(projected.x, projected.y - jumpOffsetPx);
    this.container.setScale(
      projected.scale * rollScaleX,
      projected.scale * jumpTiltScaleY
    );
    // Keep label un-flipped during barrel roll
    this.labelText.setScale(rollScaleX < 0 ? -1 : 1, 1);

    const isRecovering =
      player.lastHitTime > 0 &&
      raceElapsedMs < player.recoveryUntil &&
      raceElapsedMs - player.lastHitTime < KNOCKBACK_RECOVERY_MS;
    const blinkAlpha = isRecovering
      ? Math.sin(raceElapsedMs * 0.045) > 0
        ? 0.45
        : 1
      : 1;

    this.container.setAlpha(projected.alpha * blinkAlpha);
    this.container.setDepth(20 + Math.round((1 - Math.min(1, projected.scale)) * -10));

    // Banking tilt during lane switching
    const laneVelocity = player.lane - player.lanePosition;
    this.container.setRotation(Phaser.Math.Clamp(laneVelocity * 0.25, -0.28, 0.28));

    // Animated twin plasma thrusters + jump glow + roll trail + collision impact ring
    const flameBoost = player.isJumping ? 1.45 : player.isRolling ? 1.3 : 1;
    const flameLen = (14 + Math.sin(this.pulseTime) * 5) * flameBoost;
    const tg = this.thrusterGraphics;
    tg.clear();

    if (isRecovering) {
      const hitAge = (raceElapsedMs - player.lastHitTime) / KNOCKBACK_RECOVERY_MS;
      tg.lineStyle(4, 0xff3b30, (1 - hitAge) * 0.9);
      tg.strokeCircle(0, 0, 42 + hitAge * 18);
    }

    // Muzzle flash on attack
    if (player.lastAttackTime > 0 && raceElapsedMs - player.lastAttackTime < 180) {
      const flashAlpha = 1 - (raceElapsedMs - player.lastAttackTime) / 180;
      tg.fillStyle(this.colorHex, 0.55 * flashAlpha);
      tg.fillCircle(0, -38, 18 * flashAlpha + 6);
      tg.fillStyle(0xffffff, 0.9 * flashAlpha);
      tg.fillCircle(0, -38, 8 * flashAlpha + 3);
    }

    // Attacker hit-confirmation burst
    if (player.lastAttackerHitTime > 0 && raceElapsedMs - player.lastAttackerHitTime < 450) {
      const burst = (raceElapsedMs - player.lastAttackerHitTime) / 450;
      tg.lineStyle(3, 0x00ff88, (1 - burst) * 0.9);
      tg.strokeCircle(0, -10, 26 + burst * 28);
    }

    if (player.isJumping) {
      tg.fillStyle(this.colorHex, 0.22 * jumpArc);
      tg.fillCircle(0, 12, 36);
    }

    if (player.isRolling) {
      const trailAlpha = Math.sin(rollProgress * Math.PI) * 0.75;
      tg.lineStyle(3, this.colorHex, trailAlpha);
      tg.strokeCircle(0, 4, 34);
      tg.lineStyle(2, 0xffffff, trailAlpha * 0.7);
      tg.strokeEllipse(0, 18, 44, 16);
    }

    tg.fillStyle(this.colorHex, 0.85);
    tg.fillTriangle(-9, 22, -3, 22, -6, 22 + flameLen);
    tg.fillTriangle(3, 22, 9, 22, 6, 22 + flameLen);
    tg.fillStyle(0xffffff, 0.9);
    tg.fillTriangle(-7.5, 22, -4.5, 22, -6, 22 + flameLen * 0.55);
    tg.fillTriangle(4.5, 22, 7.5, 22, 6, 22 + flameLen * 0.55);

    this.labelText.setText(player.name);
  }

  public getGameObjects(): Phaser.GameObjects.GameObject[] {
    return [this.shadowGraphics, this.container];
  }

  public destroy(): void {
    this.shadowGraphics.destroy();
    this.container.destroy();
  }
}
