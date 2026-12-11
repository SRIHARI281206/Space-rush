import Phaser from 'phaser';
import {
  LANE_COUNT,
  RACE_DISTANCE,
  getMovingGateClosedRatio,
  type CourseConfig,
  type ObstacleData,
  type ProjectileData,
} from '@obby-race/shared';

export interface ProjectedPoint {
  x: number;
  y: number;
  scale: number;
  alpha: number;
  visible: boolean;
}

/**
 * Handles 2.5D perspective projection and rendering of the 3-lane futuristic space highway.
 * Separates logical gameplay coordinates (distance, lanePosition) from screen projection.
 */
export class TrackSystem {
  private scene: Phaser.Scene;
  private graphics: Phaser.GameObjects.Graphics;
  private course: CourseConfig;

  private cameraDistance = 0;
  private zoom = 1;
  private panX = 0;
  private viewportWidth = 0;
  private viewportHeight = 0;

  private readonly focalLength = 320;
  private readonly maxDrawDistance = 2600;
  private readonly minRelDistance = -180;

  constructor(scene: Phaser.Scene, course: CourseConfig) {
    this.scene = scene;
    this.course = course;
    this.graphics = scene.add.graphics();
    this.graphics.setDepth(10);
  }

  public setCameraState(cameraDistance: number, zoom: number, panX = 0): void {
    this.cameraDistance = cameraDistance;
    this.zoom = zoom;
    this.panX = panX;
  }

  public setViewportSize(width: number, height: number): void {
    this.viewportWidth = width;
    this.viewportHeight = height;
  }

  public getGameObjects(): Phaser.GameObjects.GameObject[] {
    return [this.graphics];
  }

  public setCourse(course: CourseConfig): void {
    this.course = course;
  }

  /**
   * Projects logical world coordinates (distance along track, continuous lanePosition 0..2)
   * into 2D screen coordinates using perspective convergence toward the horizon.
   */
  public project(worldDistance: number, lanePosition: number): ProjectedPoint {
    const width = this.viewportWidth > 0 ? this.viewportWidth : this.scene.scale.width;
    const height = this.viewportHeight > 0 ? this.viewportHeight : this.scene.scale.height;
    const relDist = worldDistance - this.cameraDistance;

    if (relDist < this.minRelDistance || relDist > this.maxDrawDistance) {
      return { x: width * 0.5, y: height * 0.24, scale: 0.1, alpha: 0, visible: false };
    }

    const z = Math.max(90, relDist + this.focalLength);
    const perspective = this.focalLength / z;

    const horizonX = width * 0.5 + this.panX;
    const horizonY = height * 0.24;
    const baseShipY = height * 0.78;

    const laneWidthAtZero = Math.min(width * 0.19, 210) * this.zoom;
    const laneOffset = lanePosition - 1; // -1 (LEFT), 0 (CENTER), +1 (RIGHT)

    const x = horizonX + laneOffset * laneWidthAtZero * perspective;
    const y = horizonY + (baseShipY - horizonY) * perspective;
    const scale = Math.max(0.12, Math.min(1.55, perspective * this.zoom));

    const fadeStart = this.maxDrawDistance * 0.72;
    const alpha =
      relDist > fadeStart
        ? Math.max(0, 1 - (relDist - fadeStart) / (this.maxDrawDistance - fadeStart))
        : 1;

    return { x, y, scale, alpha, visible: true };
  }

  public render(raceElapsedMs = 0, projectiles: ProjectileData[] = []): void {
    const g = this.graphics;
    g.clear();

    const startDist = Math.max(0, Math.floor((this.cameraDistance - 150) / 100) * 100);
    const endDist = Math.min(
      this.course.totalDistance + 300,
      this.cameraDistance + this.maxDrawDistance
    );

    const step = 100;

    // Draw track surface segments from far to near (painter's algorithm)
    for (let d = Math.floor(endDist / step) * step; d >= startDist; d -= step) {
      const dNext = d + step;
      const leftFar = this.project(dNext, -0.5);
      const rightFar = this.project(dNext, LANE_COUNT - 0.5);
      const leftNear = this.project(d, -0.5);
      const rightNear = this.project(d, LANE_COUNT - 0.5);

      if (!leftFar.visible && !leftNear.visible) continue;

      const isEven = Math.floor(d / step) % 2 === 0;
      const section = this.course.sections.find(
        (s) => d >= s.startDistance && d < s.endDistance
      );
      let surfaceColor = isEven ? 0x0d1633 : 0x111d42;
      if (section?.themeTag === 'asteroid_corridor') {
        surfaceColor = isEven ? 0x181326 : 0x221b33;
      } else if (section?.themeTag === 'warp_tunnel') {
        surfaceColor = isEven ? 0x091d2c : 0x0d283b;
      } else if (section?.themeTag === 'pulsar_straight') {
        surfaceColor = isEven ? 0x131136 : 0x1a1747;
      }
      const surfaceAlpha = Math.min(leftNear.alpha, 0.92);

      g.fillStyle(surfaceColor, surfaceAlpha);
      g.beginPath();
      g.moveTo(leftFar.x, leftFar.y);
      g.lineTo(rightFar.x, rightFar.y);
      g.lineTo(rightNear.x, rightNear.y);
      g.lineTo(leftNear.x, leftNear.y);
      g.closePath();
      g.fillPath();

      // Animated lane divider dashes
      if (isEven) {
        for (let laneBoundary = 0.5; laneBoundary <= 1.5; laneBoundary += 1) {
          const bFar = this.project(dNext - 15, laneBoundary);
          const bNear = this.project(d + 15, laneBoundary);
          if (bFar.visible && bNear.visible) {
            g.lineStyle(Math.max(1.5, 3.5 * bNear.scale), 0x4cc9f0, 0.55 * bNear.alpha);
            g.beginPath();
            g.moveTo(bFar.x, bFar.y);
            g.lineTo(bNear.x, bNear.y);
            g.strokePath();
          }
        }
      }

      // Outer neon track boundaries
      const edgeWidth = Math.max(2, 5 * leftNear.scale);
      g.lineStyle(edgeWidth, 0x00e5ff, 0.85 * leftNear.alpha);
      g.beginPath();
      g.moveTo(leftFar.x, leftFar.y);
      g.lineTo(leftNear.x, leftNear.y);
      g.strokePath();

      g.lineStyle(edgeWidth, 0xff3d8b, 0.85 * rightNear.alpha);
      g.beginPath();
      g.moveTo(rightFar.x, rightFar.y);
      g.lineTo(rightNear.x, rightNear.y);
      g.strokePath();
    }

    // Draw Start Line & grand Finish Gate
    this.drawGateLine(0, 0x00e5ff, 0.9);
    this.drawFinishGate(this.course.totalDistance || RACE_DISTANCE);

    // Draw section milestone arches for visual speed reference
    for (const section of this.course.sections) {
      if (section.index === 0) continue;
      this.drawSectionArch(section.startDistance, section.kind === 'fixed_mid' ? 0xffd166 : 0x7209b7);
    }

    // Draw visible obstacles far-to-near in 2.5D perspective
    const visibleObstacles = this.course.obstacles
      .filter(
        (obs) =>
          obs.active &&
          obs.distance >= this.cameraDistance - 150 &&
          obs.distance <= this.cameraDistance + this.maxDrawDistance
      )
      .sort((a, b) => b.distance - a.distance);

    for (const obs of visibleObstacles) {
      this.drawObstacle(obs, raceElapsedMs);
    }

    // Draw energy projectiles in 2.5D perspective
    for (const proj of projectiles) {
      if (!proj.active) continue;
      this.drawProjectile(proj);
    }
  }

  private drawProjectile(proj: ProjectileData): void {
    const g = this.graphics;
    const head = this.project(proj.distance, proj.lane);
    const tail = this.project(Math.max(0, proj.distance - 85), proj.lane);
    if (!head.visible && !tail.visible) return;

    const s = head.scale;
    const a = head.alpha;

    // Outer plasma beam tail
    g.lineStyle(Math.max(4, 10 * s), proj.colorHex, 0.45 * a);
    g.beginPath();
    g.moveTo(tail.x, tail.y - 10 * tail.scale);
    g.lineTo(head.x, head.y - 10 * s);
    g.strokePath();

    // Inner bright core
    g.lineStyle(Math.max(2, 4 * s), 0xffffff, 0.95 * a);
    g.beginPath();
    g.moveTo(tail.x, tail.y - 10 * tail.scale);
    g.lineTo(head.x, head.y - 10 * s);
    g.strokePath();

    // Glowing plasma bolt head
    g.fillStyle(proj.colorHex, 0.45 * a);
    g.fillCircle(head.x, head.y - 10 * s, 14 * s);
    g.fillStyle(0xffffff, a);
    g.fillCircle(head.x, head.y - 10 * s, 6 * s);
  }

  private drawObstacle(obs: ObstacleData, raceElapsedMs: number): void {
    const g = this.graphics;
    const center = this.project(obs.distance, obs.lane);
    if (!center.visible) return;

    const halfLane = obs.widthLanes;
    const leftPt = this.project(obs.distance, obs.lane - halfLane);
    const rightPt = this.project(obs.distance, obs.lane + halfLane);
    const lanePixelW = Math.max(8, rightPt.x - leftPt.x);
    const s = center.scale;
    const a = center.alpha;

    if (obs.type === 'TRACK_GAP') {
      const farD = obs.distance + obs.length * 0.5;
      const nearD = obs.distance - obs.length * 0.5;
      const lf = this.project(farD, obs.lane - 0.46);
      const rf = this.project(farD, obs.lane + 0.46);
      const ln = this.project(nearD, obs.lane - 0.46);
      const rn = this.project(nearD, obs.lane + 0.46);
      if (!lf.visible && !ln.visible) return;

      g.fillStyle(0x020308, 0.96 * a);
      g.beginPath();
      g.moveTo(lf.x, lf.y);
      g.lineTo(rf.x, rf.y);
      g.lineTo(rn.x, rn.y);
      g.lineTo(ln.x, ln.y);
      g.closePath();
      g.fillPath();

      g.lineStyle(Math.max(2, 4 * s), 0xffbe0b, 0.9 * a);
      g.beginPath();
      g.moveTo(ln.x, ln.y);
      g.lineTo(rn.x, rn.y);
      g.moveTo(lf.x, lf.y);
      g.lineTo(rf.x, rf.y);
      g.strokePath();
      return;
    }

    if (obs.type === 'LOW_BARRIER') {
      const h = 24 * s;
      g.fillStyle(0xff6b00, 0.78 * a);
      g.fillRect(leftPt.x, center.y - h, lanePixelW, h);
      g.lineStyle(Math.max(1.5, 3 * s), 0xffd166, a);
      g.strokeRect(leftPt.x, center.y - h, lanePixelW, h);
      return;
    }

    if (obs.type === 'OVERHEAD_LASER') {
      const pylonH = 54 * s;
      const beamY = center.y - 38 * s;
      const beamH = Math.max(4, 10 * s);

      // Ground warning shadow
      g.fillStyle(0xff0044, 0.25 * a);
      g.fillEllipse(center.x, center.y, lanePixelW * 0.9, 10 * s);

      // Side pylons + overhead laser beam
      g.lineStyle(Math.max(2, 4 * s), 0x94a3b8, a);
      g.beginPath();
      g.moveTo(leftPt.x, center.y);
      g.lineTo(leftPt.x, center.y - pylonH);
      g.moveTo(rightPt.x, center.y);
      g.lineTo(rightPt.x, center.y - pylonH);
      g.strokePath();

      g.fillStyle(0xff0055, 0.9 * a);
      g.fillRect(leftPt.x, beamY - beamH * 0.5, lanePixelW, beamH);
      g.fillStyle(0xffffff, 0.85 * a);
      g.fillRect(leftPt.x, beamY - beamH * 0.15, lanePixelW, beamH * 0.3);
      return;
    }

    if (obs.type === 'ASTEROID') {
      const r = Math.min(lanePixelW * 0.46, 36 * s);
      const cy = center.y - r * 0.65;
      g.fillStyle(0x4a4458, 0.95 * a);
      g.lineStyle(Math.max(1.5, 3 * s), 0xff9f1c, 0.9 * a);
      g.beginPath();
      const pts = 7;
      for (let i = 0; i < pts; i++) {
        const ang = (i / pts) * Math.PI * 2;
        const rad = r * (i % 2 === 0 ? 1 : 0.78);
        const px = center.x + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fillPath();
      g.strokePath();
      return;
    }

    if (obs.type === 'MOVING_GATE') {
      const closedRatio = getMovingGateClosedRatio(obs, raceElapsedMs);
      const hazardous = closedRatio > 0.45;
      const gateColor = hazardous ? 0xff2a6d : 0x05d9e8;
      const gateH = 56 * s;
      const panelW = lanePixelW * 0.48 * closedRatio;

      // Left & right sliding energy doors
      g.fillStyle(gateColor, (hazardous ? 0.82 : 0.35) * a);
      g.fillRect(leftPt.x, center.y - gateH, panelW, gateH);
      g.fillRect(rightPt.x - panelW, center.y - gateH, panelW, gateH);

      g.lineStyle(Math.max(1.5, 3 * s), gateColor, a);
      g.strokeRect(leftPt.x, center.y - gateH, lanePixelW, gateH);
    }
  }

  private drawGateLine(distance: number, color: number, alphaBoost: number): void {
    const left = this.project(distance, -0.5);
    const right = this.project(distance, LANE_COUNT - 0.5);
    if (!left.visible && !right.visible) return;

    const g = this.graphics;
    const thickness = Math.max(3, 10 * left.scale);
    g.lineStyle(thickness, color, left.alpha * alphaBoost);
    g.beginPath();
    g.moveTo(left.x, left.y);
    g.lineTo(right.x, right.y);
    g.strokePath();
  }

  private drawFinishGate(distance: number): void {
    const left = this.project(distance, -0.5);
    const right = this.project(distance, LANE_COUNT - 0.5);
    if (!left.visible && !right.visible) return;

    const g = this.graphics;
    const s = Math.max(left.scale, right.scale);
    const a = Math.max(left.alpha, right.alpha);

    // Checkered emerald/white finish strip across all 3 lanes
    const segs = 6;
    for (let i = 0; i < segs; i++) {
      const t0 = -0.5 + (i / segs) * LANE_COUNT;
      const t1 = -0.5 + ((i + 1) / segs) * LANE_COUNT;
      const p0 = this.project(distance, t0);
      const p1 = this.project(distance, t1);
      g.lineStyle(Math.max(4, 14 * s), i % 2 === 0 ? 0x00ff88 : 0xffffff, a);
      g.beginPath();
      g.moveTo(p0.x, p0.y);
      g.lineTo(p1.x, p1.y);
      g.strokePath();
    }

    // Twin towering neon finish pylons + top banner arch
    const archH = 125 * s;
    g.lineStyle(Math.max(3, 8 * s), 0x00ff88, a);
    g.beginPath();
    g.moveTo(left.x, left.y);
    g.lineTo(left.x, left.y - archH);
    g.lineTo(right.x, right.y - archH);
    g.lineTo(right.x, right.y);
    g.strokePath();
  }

  private drawSectionArch(distance: number, color: number): void {
    const left = this.project(distance, -0.5);
    const right = this.project(distance, LANE_COUNT - 0.5);
    if (!left.visible || !right.visible) return;

    const g = this.graphics;
    const archHeight = 80 * left.scale;
    g.lineStyle(Math.max(1.5, 3 * left.scale), color, 0.45 * left.alpha);
    g.beginPath();
    g.moveTo(left.x, left.y);
    g.lineTo(left.x, left.y - archHeight);
    g.lineTo(right.x, right.y - archHeight);
    g.lineTo(right.x, right.y);
    g.strokePath();
  }

  public destroy(): void {
    this.graphics.destroy();
  }
}
