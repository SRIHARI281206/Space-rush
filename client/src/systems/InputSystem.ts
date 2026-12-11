import Phaser from 'phaser';
import type { AbilityType, GameMode, LaneDirection, PlayerData } from '@obby-race/shared';
import {
  getSafeInsets,
  isMobileLayout,
  isPortrait,
} from '../utils/ResponsiveLayout.ts';

export type LaneInputCallback = (slotIndex: 0 | 1, direction: LaneDirection) => void;
export type AbilityInputCallback = (slotIndex: 0 | 1, ability: AbilityType) => void;

interface TouchButton {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  baseText: string;
  slotIndex: 0 | 1;
  action: 'left' | 'right' | AbilityType;
  colorHex: number;
}

const PREVENT_SCROLL_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'Enter',
]);

/**
 * Handles isolated desktop keyboard controls (including Jump/Roll/Attack and scroll prevention)
 * and responsive mobile touch controls with live cooldown feedback and blur/release cleanup.
 */
export class InputSystem {
  private scene: Phaser.Scene;
  private mode: GameMode;
  private onLaneInput: LaneInputCallback;
  private onAbilityInput: AbilityInputCallback;
  private touchButtons: TouchButton[] = [];
  private touchContainer: Phaser.GameObjects.Container;
  private rotateHintText: Phaser.GameObjects.Text | null = null;
  private keyDownHandler: (event: KeyboardEvent) => void;
  private resizeHandler: () => void;
  private blurHandler: () => void;

  constructor(
    scene: Phaser.Scene,
    mode: GameMode,
    onLaneInput: LaneInputCallback,
    onAbilityInput: AbilityInputCallback
  ) {
    this.scene = scene;
    this.mode = mode;
    this.onLaneInput = onLaneInput;
    this.onAbilityInput = onAbilityInput;
    this.touchContainer = scene.add.container(0, 0);
    this.touchContainer.setDepth(100);

    // Enable multi-touch for simultaneous local 2-player mobile taps
    this.scene.input.addPointer(3);

    this.keyDownHandler = (event: KeyboardEvent) => this.handleKeyDown(event);
    this.scene.input.keyboard?.on('keydown', this.keyDownHandler);

    this.blurHandler = () => this.resetAllButtonStates();
    if (typeof window !== 'undefined') {
      window.addEventListener('blur', this.blurHandler);
    }

    this.buildTouchControls();
    this.layoutTouchControls();

    this.resizeHandler = () => this.layoutTouchControls();
    this.scene.scale.on('resize', this.resizeHandler);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (PREVENT_SCROLL_CODES.has(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;

    const code = event.code;

    if (this.mode === 'local') {
      // Player 1: A/D lane, W jump, S roll, F attack
      if (code === 'KeyA') this.onLaneInput(0, -1);
      else if (code === 'KeyD') this.onLaneInput(0, 1);
      else if (code === 'KeyW') this.onAbilityInput(0, 'jump');
      else if (code === 'KeyS') this.onAbilityInput(0, 'roll');
      else if (code === 'KeyF') this.onAbilityInput(0, 'attack');
      // Player 2: Left/Right lane, Up jump, Down roll, Enter attack
      else if (code === 'ArrowLeft') this.onLaneInput(1, -1);
      else if (code === 'ArrowRight') this.onLaneInput(1, 1);
      else if (code === 'ArrowUp') this.onAbilityInput(1, 'jump');
      else if (code === 'ArrowDown') this.onAbilityInput(1, 'roll');
      else if (code === 'Enter' || code === 'NumpadEnter') this.onAbilityInput(1, 'attack');
    } else {
      // Solo or Online: A/D or Left/Right, W/Up jump, S/Down roll, F/Enter attack
      if (code === 'KeyA' || code === 'ArrowLeft') this.onLaneInput(0, -1);
      else if (code === 'KeyD' || code === 'ArrowRight') this.onLaneInput(0, 1);
      else if (code === 'KeyW' || code === 'ArrowUp') this.onAbilityInput(0, 'jump');
      else if (code === 'KeyS' || code === 'ArrowDown') this.onAbilityInput(0, 'roll');
      else if (code === 'KeyF' || code === 'Enter' || code === 'NumpadEnter') {
        this.onAbilityInput(0, 'attack');
      }
    }
  }

  private buildTouchControls(): void {
    if (this.mode === 'local') {
      this.createTouchButton(0, 'left', 'P1 ◀', 0x00e5ff);
      this.createTouchButton(0, 'right', 'P1 ▶', 0x00e5ff);
      this.createTouchButton(0, 'jump', 'P1 JMP', 0x00e5ff);
      this.createTouchButton(0, 'roll', 'P1 ROL', 0x00e5ff);
      this.createTouchButton(0, 'attack', 'P1 ATK', 0x00e5ff);

      this.createTouchButton(1, 'left', 'P2 ◀', 0xff3d8b);
      this.createTouchButton(1, 'right', 'P2 ▶', 0xff3d8b);
      this.createTouchButton(1, 'jump', 'P2 JMP', 0xff3d8b);
      this.createTouchButton(1, 'roll', 'P2 ROL', 0xff3d8b);
      this.createTouchButton(1, 'attack', 'P2 ATK', 0xff3d8b);

      this.rotateHintText = this.scene.add
        .text(0, 0, 'Tip: Rotate to Landscape for wider 2-Player touch controls', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffd166',
          backgroundColor: '#080e24d9',
          padding: { x: 10, y: 4 },
        })
        .setOrigin(0.5);
      this.touchContainer.add(this.rotateHintText);
    } else {
      this.createTouchButton(0, 'left', '◀', 0x00e5ff);
      this.createTouchButton(0, 'right', '▶', 0x00e5ff);
      this.createTouchButton(0, 'jump', 'JUMP', 0x00ff88);
      this.createTouchButton(0, 'roll', 'ROLL', 0xffd166);
      this.createTouchButton(0, 'attack', 'ATTACK', 0xff3d8b);
    }
  }

  private createTouchButton(
    slotIndex: 0 | 1,
    action: TouchButton['action'],
    text: string,
    colorHex: number
  ): void {
    const bg = this.scene.add
      .rectangle(0, 0, 80, 56, 0x0b132b, 0.62)
      .setStrokeStyle(2, colorHex, 0.88)
      .setInteractive({ useHandCursor: true });

    const label = this.scene.add
      .text(0, 0, text, {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
        align: 'center',
      })
      .setOrigin(0.5);

    const release = () => bg.setFillStyle(0x0b132b, 0.62);
    bg.on('pointerdown', () => {
      bg.setFillStyle(colorHex, 0.35);
      if (action === 'left') this.onLaneInput(slotIndex, -1);
      else if (action === 'right') this.onLaneInput(slotIndex, 1);
      else this.onAbilityInput(slotIndex, action);
    });
    bg.on('pointerup', release);
    bg.on('pointerupoutside', release);
    bg.on('pointercancel', release);
    bg.on('pointerout', release);

    this.touchContainer.add([bg, label]);
    this.touchButtons.push({
      bg,
      label,
      baseText: text,
      slotIndex,
      action,
      colorHex,
    });
  }

  private resetAllButtonStates(): void {
    for (const btn of this.touchButtons) {
      btn.bg.setFillStyle(0x0b132b, 0.62);
    }
  }

  private layoutTouchControls(): void {
    const { width, height } = this.scene.scale;
    const safe = getSafeInsets();
    const showTouch = isMobileLayout(this.scene);
    this.touchContainer.setVisible(showTouch);

    if (this.rotateHintText) {
      const showRotate = showTouch && this.mode === 'local' && isPortrait(this.scene);
      this.rotateHintText.setVisible(showRotate);
      this.rotateHintText.setPosition(width * 0.5, height - safe.bottom - 134);
    }

    if (this.mode === 'local' && this.touchButtons.length === 10) {
      const availHalf = Math.floor((width - safe.left - safe.right - 28) * 0.5);
      const gap = 5;
      const btnW = Math.max(44, Math.min(76, Math.floor((availHalf - gap * 2) / 3)));
      const btnH = Math.max(44, Math.min(54, height * 0.08));
      const bottomY = height - safe.bottom - btnH * 0.5 - 10;
      const topY = bottomY - btnH - gap;

      const leftBase = safe.left + 10;
      const rightEdge = width - safe.right - 10;

      const p1Coords = [
        { x: leftBase + btnW * 0.5, y: bottomY },
        { x: leftBase + btnW * 1.5 + gap, y: bottomY },
        { x: leftBase + btnW * 0.5, y: topY },
        { x: leftBase + btnW * 1.5 + gap, y: topY },
        { x: leftBase + btnW * 2.5 + gap * 2, y: topY },
      ];
      const p2Coords = [
        { x: rightEdge - btnW * 1.5 - gap, y: bottomY },
        { x: rightEdge - btnW * 0.5, y: bottomY },
        { x: rightEdge - btnW * 2.5 - gap * 2, y: topY },
        { x: rightEdge - btnW * 1.5 - gap, y: topY },
        { x: rightEdge - btnW * 0.5, y: topY },
      ];

      const allCoords = [...p1Coords, ...p2Coords];
      this.touchButtons.forEach((btn, i) => {
        btn.bg.setSize(btnW, btnH).setPosition(allCoords[i].x, allCoords[i].y);
        btn.label
          .setFontSize(btnW < 54 ? '10px' : '12px')
          .setPosition(allCoords[i].x, allCoords[i].y);
      });
    } else if (this.touchButtons.length === 5) {
      const gap = 8;
      const maxSingleW = Math.floor((width - safe.left - safe.right - 48 - gap * 3) / 5);
      const btnW = Math.max(54, Math.min(96, maxSingleW));
      const btnH = Math.max(48, Math.min(62, height * 0.095));
      const y = height - safe.bottom - btnH * 0.5 - 14;

      const leftBase = safe.left + 14;
      const rightEdge = width - safe.right - 14;

      const coords = [
        { x: leftBase + btnW * 0.5, y },
        { x: leftBase + btnW * 1.5 + gap, y },
        { x: rightEdge - btnW * 2.5 - gap * 2, y },
        { x: rightEdge - btnW * 1.5 - gap, y },
        { x: rightEdge - btnW * 0.5, y },
      ];
      this.touchButtons.forEach((btn, i) => {
        btn.bg.setSize(btnW, btnH).setPosition(coords[i].x, coords[i].y);
        btn.label
          .setFontSize(btnW < 64 ? '11px' : '13px')
          .setPosition(coords[i].x, coords[i].y);
      });
    }
  }

  public updateCooldowns(players: PlayerData[], raceElapsedMs: number): void {
    if (!this.touchContainer.visible) return;

    for (const btn of this.touchButtons) {
      if (btn.action !== 'jump' && btn.action !== 'roll' && btn.action !== 'attack') continue;
      const player = players.find((p) => p.slotIndex === btn.slotIndex);
      if (!player) continue;

      const isActive =
        btn.action === 'jump'
          ? player.isJumping
          : btn.action === 'roll'
            ? player.isRolling
            : raceElapsedMs - player.lastAttackTime < 220 && player.lastAttackTime > 0;
      const cooldownUntil =
        btn.action === 'jump'
          ? player.jumpCooldownUntil
          : btn.action === 'roll'
            ? player.rollCooldownUntil
            : player.attackCooldownUntil;
      const remainingMs = Math.max(0, cooldownUntil - raceElapsedMs);

      if (isActive) {
        btn.bg.setAlpha(0.9).setStrokeStyle(2, 0xffffff, 1);
        btn.label.setText('ACTIVE');
      } else if (remainingMs > 0) {
        btn.bg.setAlpha(0.35).setStrokeStyle(1, 0x64748b, 0.7);
        btn.label.setText(`${(remainingMs / 1000).toFixed(1)}s`);
      } else {
        btn.bg.setAlpha(1).setStrokeStyle(2, btn.colorHex, 0.9);
        btn.label.setText(btn.baseText);
      }
    }
  }

  public getGameObjects(): Phaser.GameObjects.GameObject[] {
    return [this.touchContainer];
  }

  public destroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('blur', this.blurHandler);
    }
    this.scene.input.keyboard?.off('keydown', this.keyDownHandler);
    this.scene.scale.off('resize', this.resizeHandler);
    this.touchContainer.destroy();
    this.touchButtons = [];
    this.rotateHintText = null;
  }
}
