import Phaser from 'phaser';
import type { PlayerData } from '@obby-race/shared';

interface InterpolatedSnapshot {
  targetDistance: number;
  targetLanePos: number;
  currentDistance: number;
  currentLanePos: number;
}

/**
 * Smoothly interpolates remote and authoritative player states and server race clock
 * between snapshots so ships and abilities animate smoothly at 60+ FPS.
 */
export class StateInterpolator {
  private snapshots = new Map<string, InterpolatedSnapshot>();
  private smoothElapsedMs = 0;
  private lastServerElapsedMs = 0;

  public pushSnapshot(player: PlayerData): void {
    const existing = this.snapshots.get(player.id);
    if (!existing) {
      this.snapshots.set(player.id, {
        targetDistance: player.distance,
        targetLanePos: player.lanePosition,
        currentDistance: player.distance,
        currentLanePos: player.lanePosition,
      });
    } else {
      existing.targetDistance = player.distance;
      existing.targetLanePos = player.lanePosition;
    }
  }

  public syncClock(serverElapsedMs: number, dtMs: number): number {
    if (serverElapsedMs !== this.lastServerElapsedMs) {
      this.lastServerElapsedMs = serverElapsedMs;
      if (Math.abs(serverElapsedMs - this.smoothElapsedMs) > 250) {
        this.smoothElapsedMs = serverElapsedMs;
      } else {
        this.smoothElapsedMs = Phaser.Math.Linear(this.smoothElapsedMs, serverElapsedMs, 0.45);
      }
    } else {
      this.smoothElapsedMs += dtMs;
    }
    return this.smoothElapsedMs;
  }

  public step(players: PlayerData[], dtSeconds: number): void {
    const distLerp = 1 - Math.exp(-14 * dtSeconds);
    const laneLerp = 1 - Math.exp(-16 * dtSeconds);

    for (const player of players) {
      const snap = this.snapshots.get(player.id);
      if (!snap) {
        this.pushSnapshot(player);
        continue;
      }

      if (Math.abs(snap.targetDistance - snap.currentDistance) > 400) {
        snap.currentDistance = snap.targetDistance;
      } else {
        snap.currentDistance = Phaser.Math.Linear(
          snap.currentDistance,
          snap.targetDistance,
          distLerp
        );
      }

      snap.currentLanePos = Phaser.Math.Linear(
        snap.currentLanePos,
        snap.targetLanePos,
        laneLerp
      );

      player.distance = snap.currentDistance;
      player.lanePosition = snap.currentLanePos;
    }
  }

  public clear(): void {
    this.snapshots.clear();
    this.smoothElapsedMs = 0;
    this.lastServerElapsedMs = 0;
  }
}
