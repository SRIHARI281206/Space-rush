import Phaser from 'phaser';
import type { PlayerData } from '@obby-race/shared';

export interface CameraOutput {
  cameraDistance: number;
  zoom: number;
  panX: number;
}

export interface HybridCameraOutput {
  shared: CameraOutput;
  p1: CameraOutput;
  p2: CameraOutput;
  isSplitScreen: boolean;
  splitBlend: number;
  separation: number;
}

export const CAMERA_HYBRID_CONFIG = {
  SPLIT_ENTER_SEPARATION: 1800,
  SPLIT_EXIT_SEPARATION: 1300,
  NARROW_VIEWPORT_WIDTH: 640,
  NARROW_ENTER_SEPARATION: 1400,
  NARROW_EXIT_SEPARATION: 1000,
  SPLIT_TRANSITION_MS: 600,
  MIN_ZOOM: 0.58,
  MAX_ZOOM: 1.05,
} as const;

/**
 * Shared & Hybrid Split-Screen Camera System.
 * - Solo / Online: single-focus camera via update().
 * - Local 2-Player: hybrid Mode A (shared camera tracking both players) and
 *   Mode B (vertical split-screen with independent P1/P2 cameras) with hysteresis
 *   and smooth 600ms transitions via updateHybrid().
 */
export class CameraSystem {
  private cameraDistance = -60;
  private zoom = 1.0;
  private panX = 0;

  private p1Distance = -65;
  private p1PanX = 0;
  private p2Distance = -65;
  private p2PanX = 0;

  private isSplitScreen = false;
  private splitBlend = 0;

  private readonly minZoom = CAMERA_HYBRID_CONFIG.MIN_ZOOM;
  private readonly maxZoom = CAMERA_HYBRID_CONFIG.MAX_ZOOM;

  public reset(initialDistance = 0): void {
    this.cameraDistance = initialDistance - 70;
    this.zoom = 1.0;
    this.panX = 0;
    this.p1Distance = initialDistance - 70;
    this.p1PanX = 0;
    this.p2Distance = initialDistance - 70;
    this.p2PanX = 0;
    this.isSplitScreen = false;
    this.splitBlend = 0;
  }

  public update(players: PlayerData[], dtSeconds: number, isLocalTwoPlayer: boolean): CameraOutput {
    if (players.length === 0) {
      return { cameraDistance: this.cameraDistance, zoom: this.zoom, panX: this.panX };
    }

    let targetDistance: number;
    let targetZoom = 1.0;
    let targetPanX = 0;

    if (!isLocalTwoPlayer || players.length === 1) {
      const focus = players[0];
      targetDistance = focus.distance - 70;
      targetZoom = 1.0;
      targetPanX = -(focus.lanePosition - 1) * 28;
    } else {
      const p1 = players[0];
      const p2 = players[1];
      const avgDist = (p1.distance + p2.distance) * 0.5;
      const halfSep = Math.abs(p1.distance - p2.distance) * 0.5;
      const separation = halfSep * 2;

      targetDistance = avgDist - Math.max(95, halfSep + 65);
      const zoomDrop = Math.min(0.45, separation / 2600);
      targetZoom = Phaser.Math.Clamp(1.02 - zoomDrop, this.minZoom, this.maxZoom);

      const avgLane = (p1.lanePosition + p2.lanePosition) * 0.5;
      targetPanX = -(avgLane - 1) * 22;
    }

    const lerpFactor = 1 - Math.exp(-5.5 * dtSeconds);
    this.cameraDistance = Phaser.Math.Linear(this.cameraDistance, targetDistance, lerpFactor);
    this.zoom = Phaser.Math.Linear(this.zoom, targetZoom, 1 - Math.exp(-3.5 * dtSeconds));
    this.panX = Phaser.Math.Linear(this.panX, targetPanX, lerpFactor);

    return {
      cameraDistance: this.cameraDistance,
      zoom: this.zoom,
      panX: this.panX,
    };
  }

  public updateHybrid(
    players: PlayerData[],
    dtSeconds: number,
    viewportWidth: number
  ): HybridCameraOutput {
    if (players.length < 2) {
      const single = this.update(players, dtSeconds, false);
      return {
        shared: single,
        p1: single,
        p2: single,
        isSplitScreen: false,
        splitBlend: 0,
        separation: 0,
      };
    }

    const p1 = players[0];
    const p2 = players[1];
    const separation = Math.abs(p1.distance - p2.distance);

    const isNarrow = viewportWidth < CAMERA_HYBRID_CONFIG.NARROW_VIEWPORT_WIDTH;
    const enterThreshold = isNarrow
      ? CAMERA_HYBRID_CONFIG.NARROW_ENTER_SEPARATION
      : CAMERA_HYBRID_CONFIG.SPLIT_ENTER_SEPARATION;
    const exitThreshold = isNarrow
      ? CAMERA_HYBRID_CONFIG.NARROW_EXIT_SEPARATION
      : CAMERA_HYBRID_CONFIG.SPLIT_EXIT_SEPARATION;

    // Hysteresis prevents rapid toggling near threshold
    if (!this.isSplitScreen && separation >= enterThreshold) {
      this.isSplitScreen = true;
    } else if (this.isSplitScreen && separation <= exitThreshold) {
      this.isSplitScreen = false;
    }

    const blendStep = (dtSeconds * 1000) / CAMERA_HYBRID_CONFIG.SPLIT_TRANSITION_MS;
    if (this.isSplitScreen) {
      this.splitBlend = Math.min(1, this.splitBlend + blendStep);
    } else {
      this.splitBlend = Math.max(0, this.splitBlend - blendStep);
    }

    // Mode A: Shared camera anchored from combined midpoint + separation
    const shared = this.update(players, dtSeconds, true);

    // Mode B: Independent P1 & P2 cameras
    const lerpCam = 1 - Math.exp(-7.5 * dtSeconds);
    this.p1Distance = Phaser.Math.Linear(this.p1Distance, p1.distance - 70, lerpCam);
    this.p1PanX = Phaser.Math.Linear(this.p1PanX, -(p1.lanePosition - 1) * 24, lerpCam);

    this.p2Distance = Phaser.Math.Linear(this.p2Distance, p2.distance - 70, lerpCam);
    this.p2PanX = Phaser.Math.Linear(this.p2PanX, -(p2.lanePosition - 1) * 24, lerpCam);

    return {
      shared,
      p1: {
        cameraDistance: Phaser.Math.Linear(shared.cameraDistance, this.p1Distance, this.splitBlend),
        zoom: Phaser.Math.Linear(shared.zoom, 1.0, this.splitBlend),
        panX: Phaser.Math.Linear(shared.panX, this.p1PanX, this.splitBlend),
      },
      p2: {
        cameraDistance: this.p2Distance,
        zoom: 1.0,
        panX: this.p2PanX,
      },
      isSplitScreen: this.isSplitScreen,
      splitBlend: this.splitBlend,
      separation,
    };
  }
}
