import Phaser from 'phaser';
import {
  LANE_NAMES,
  type GameMode,
  type Lane,
  type PlayerData,
  type RacePhase,
} from '@obby-race/shared';
import { getSafeInsets, isMobileLayout } from '../utils/ResponsiveLayout.ts';

interface PlayerHUDPanel {
  bg: Phaser.GameObjects.Rectangle;
  title: Phaser.GameObjects.Text;
  stats: Phaser.GameObjects.Text;
}

/**
 * Responsive HUD displaying player identity, race rank, track lane, speed,
 * race progress bar, ability cooldowns, and split-screen indicator.
 * Supports camera-isolated P1/P2 panels for split-screen mode.
 */
export class HUDSystem {
  private scene: Phaser.Scene;
  private mode: GameMode;
  private isSplitScreen = false;

  private overlayContainer: Phaser.GameObjects.Container;
  private p1Container: Phaser.GameObjects.Container;
  private p2Container: Phaser.GameObjects.Container;

  private panels: PlayerHUDPanel[] = [];
  private progressBg: Phaser.GameObjects.Rectangle;
  private progressDots: Phaser.GameObjects.Arc[] = [];
  private countdownText: Phaser.GameObjects.Text;
  private modeBadge: Phaser.GameObjects.Text;
  private resizeHandler: () => void;
  private lastCountdownVal = -1;
  private goDisplayUntilMs = 0;
  private prevPhase: RacePhase = 'waiting';

  constructor(scene: Phaser.Scene, mode: GameMode) {
    this.scene = scene;
    this.mode = mode;

    this.overlayContainer = scene.add.container(0, 0).setDepth(90);
    this.p1Container = scene.add.container(0, 0).setDepth(90);
    this.p2Container = scene.add.container(0, 0).setDepth(90);

    const modeLabel =
      mode === 'solo'
        ? 'SOLO PRACTICE'
        : mode === 'local'
          ? 'LOCAL 2P'
          : 'ONLINE 1v1';

    this.modeBadge = scene.add
      .text(0, 14, modeLabel, {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#8be9fd',
        backgroundColor: '#0b132bcc',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5, 0);

    this.progressBg = scene.add
      .rectangle(0, 46, 220, 10, 0x1a264d, 0.9)
      .setStrokeStyle(1, 0x4cc9f0, 0.6);

    this.countdownText = scene.add
      .text(0, 0, '', {
        fontSize: '72px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#00e5ff',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.overlayContainer.add([this.modeBadge, this.progressBg, this.countdownText]);

    this.createPanel(this.p1Container, 0x00e5ff);
    if (mode !== 'solo') {
      this.createPanel(
        this.p2Container,
        mode === 'local' ? 0xff3d8b : 0xffab00
      );
    }

    this.layout();
    this.resizeHandler = () => this.layout();
    scene.scale.on('resize', this.resizeHandler);
  }

  private createPanel(targetContainer: Phaser.GameObjects.Container, accentColor: number): void {
    const bg = this.scene.add
      .rectangle(0, 0, 210, 86, 0x080e24, 0.78)
      .setStrokeStyle(2, accentColor, 0.85)
      .setOrigin(0, 0);

    const title = this.scene.add.text(0, 0, '', {
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#ffffff',
    });

    const stats = this.scene.add.text(0, 0, '', {
      fontSize: '12px',
      color: '#cbd5e1',
      lineSpacing: 3,
    });

    const dot = this.scene.add.circle(0, 46, 6, accentColor, 1);

    targetContainer.add([bg, title, stats]);
    this.overlayContainer.add(dot);
    this.panels.push({ bg, title, stats });
    this.progressDots.push(dot);
  }

  public setSplitScreen(isSplit: boolean): void {
    if (this.isSplitScreen === isSplit) return;
    this.isSplitScreen = isSplit;
    if (this.mode === 'local') {
      this.modeBadge.setText(isSplit ? 'LOCAL 2P • SPLIT-SCREEN' : 'LOCAL 2P');
      this.modeBadge.setColor(isSplit ? '#ffd166' : '#8be9fd');
    }
    this.layout();
  }

  public getPanel1Objects(): Phaser.GameObjects.GameObject[] {
    return [this.p1Container];
  }

  public getPanel2Objects(): Phaser.GameObjects.GameObject[] {
    return [this.p2Container];
  }

  public getOverlayObjects(): Phaser.GameObjects.GameObject[] {
    return [this.overlayContainer];
  }

  private getProgressBarWidth(width: number, panelW: number): number {
    if (this.isSplitScreen) {
      return Math.min(200, Math.max(90, width * 0.22));
    }
    if (isMobileLayout(this.scene) && width < 520) {
      return Math.min(220, width - 48);
    }
    return Math.min(240, Math.max(90, width - panelW * 2 - 44));
  }

  private getProgressBarY(safeTop: number): number {
    const { width } = this.scene.scale;
    if (!this.isSplitScreen && isMobileLayout(this.scene) && width < 520) {
      return safeTop + 86;
    }
    return safeTop + 42;
  }

  private layout(): void {
    const { width, height } = this.scene.scale;
    const safe = getSafeInsets();
    const mobile = isMobileLayout(this.scene);
    const compact = width < 700 || mobile;
    const halfW = Math.floor(width * 0.5);
    const rightW = width - halfW;

    const panelW = this.isSplitScreen
      ? Math.min(200, Math.max(120, halfW - 20))
      : mobile
        ? Math.min(185, Math.floor((width - safe.left - safe.right - 28) * (width < 520 ? 0.48 : 0.36)))
        : 224;
    const panelH = mobile ? 52 : compact ? 96 : 108;
    const topY = safe.top + 10;

    const narrowPortrait = !this.isSplitScreen && mobile && width < 520;
    const barY = this.getProgressBarY(safe.top);

    this.modeBadge
      .setFontSize(mobile ? '11px' : '13px')
      .setPosition(width * 0.5, narrowPortrait ? safe.top + 66 : topY);
    this.progressBg.setPosition(width * 0.5, barY);
    this.progressBg.setSize(this.getProgressBarWidth(width, panelW), 8);
    this.countdownText.setPosition(width * 0.5, height * 0.42);

    if (this.panels[0]) {
      const p = this.panels[0];
      const leftX = safe.left + 10;
      p.bg.setPosition(leftX, topY).setSize(panelW, panelH);
      p.title.setFontSize(mobile ? '12px' : '14px').setPosition(leftX + 8, topY + 6);
      p.stats.setFontSize(mobile ? '11px' : '12px').setPosition(leftX + 8, topY + 24);
    }

    if (this.panels[1]) {
      const p = this.panels[1];
      const localRightW = this.isSplitScreen ? rightW : width - safe.right;
      const x = localRightW - panelW - 10;
      p.bg.setPosition(x, topY).setSize(panelW, panelH);
      p.title.setFontSize(mobile ? '12px' : '14px').setPosition(x + 8, topY + 6);
      p.stats.setFontSize(mobile ? '11px' : '12px').setPosition(x + 8, topY + 24);
    }
  }

  public update(
    players: PlayerData[],
    totalDistance: number,
    phase: RacePhase,
    countdownSeconds: number,
    raceElapsedMs = 0
  ): void {
    const { width } = this.scene.scale;
    const safe = getSafeInsets();
    const mobile = isMobileLayout(this.scene);
    const halfW = Math.floor(width * 0.5);
    const panelW = this.isSplitScreen
      ? Math.min(200, Math.max(120, halfW - 20))
      : mobile
        ? Math.min(185, Math.floor((width - safe.left - safe.right - 28) * (width < 520 ? 0.48 : 0.36)))
        : 224;
    const barW = this.getProgressBarWidth(width, panelW);
    const barLeft = width * 0.5 - barW * 0.5;
    const barY = this.getProgressBarY(safe.top);

    players.forEach((player, idx) => {
      const panel = this.panels[idx];
      if (!panel) return;

      const rankLabel = player.rank === 1 ? '1ST' : '2ND';
      const laneLabel = LANE_NAMES[player.lane as Lane] ?? 'CENTER';
      const pct = Math.min(100, Math.round((player.distance / totalDistance) * 100));
      const remDist = Math.max(0, Math.round(totalDistance - player.distance));
      const isRecovering =
        player.lastHitTime > 0 && raceElapsedMs < player.recoveryUntil;

      const jmpRem = Math.max(0, player.jumpCooldownUntil - raceElapsedMs);
      const rolRem = Math.max(0, player.rollCooldownUntil - raceElapsedMs);
      const atkRem = Math.max(0, player.attackCooldownUntil - raceElapsedMs);
      const jmpText = player.isJumping
        ? 'ACTIVE'
        : jmpRem > 0
          ? `${(jmpRem / 1000).toFixed(1)}s`
          : 'READY';
      const rolText = player.isRolling
        ? 'ACTIVE'
        : rolRem > 0
          ? `${(rolRem / 1000).toFixed(1)}s`
          : 'READY';
      const atkText = atkRem > 0 ? `${(atkRem / 1000).toFixed(1)}s` : 'READY';

      const statusTag = player.finished
        ? 'FINISHED!'
        : isRecovering
          ? 'RECOVERING!'
          : `${remDist}u left`;

      panel.bg.setStrokeStyle(
        2,
        isRecovering ? 0xff3b30 : player.colorHex,
        0.95
      );
      panel.title.setText(`${player.name}  [${rankLabel}]`);
      if (mobile) {
        const mobStatus = player.finished
          ? 'DONE!'
          : isRecovering
            ? 'HIT!'
            : `${Math.round(player.speed)} u/s`;
        panel.stats.setText(`${laneLabel} • ${pct}% • ${mobStatus}`);
      } else {
        panel.stats.setText(
          `Lane: ${laneLabel} | ${Math.round(player.speed)} u/s\nProgress: ${pct}% (${statusTag})\nJMP: ${jmpText} | ROL: ${rolText}\nATK: ${atkText}`
        );
      }

      const dot = this.progressDots[idx];
      if (dot) {
        dot.setFillStyle(player.colorHex, 1);
        dot.setPosition(barLeft + (pct / 100) * barW, barY);
      }
    });

    const now = performance.now();
    if (this.prevPhase === 'countdown' && phase === 'racing') {
      this.goDisplayUntilMs = now + 750;
      this.countdownText.setScale(1.35).setAlpha(1);
      this.scene.tweens.add({
        targets: this.countdownText,
        scale: 1.0,
        alpha: 0,
        duration: 720,
        ease: 'Cubic.Out',
      });
    }
    this.prevPhase = phase;

    if (phase === 'countdown') {
      this.countdownText.setVisible(true);
      this.countdownText.setAlpha(1);
      const label = countdownSeconds > 0 ? String(countdownSeconds) : 'GO!';
      this.countdownText.setText(label);
      if (countdownSeconds !== this.lastCountdownVal) {
        this.lastCountdownVal = countdownSeconds;
        this.countdownText.setScale(1.35);
        this.scene.tweens.add({
          targets: this.countdownText,
          scale: 1.0,
          duration: 320,
          ease: 'Back.Out',
        });
      }
    } else if (now < this.goDisplayUntilMs) {
      this.countdownText.setVisible(true);
      this.countdownText.setText('GO!');
    } else if (phase === 'finished') {
      this.countdownText.setVisible(true);
      this.countdownText.setAlpha(1).setScale(1);
      this.countdownText.setText('FINISH!');
    } else {
      this.countdownText.setVisible(false);
    }
  }

  public destroy(): void {
    this.scene.scale.off('resize', this.resizeHandler);
    this.overlayContainer.destroy();
    this.p1Container.destroy();
    this.p2Container.destroy();
  }
}
