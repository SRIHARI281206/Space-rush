import Phaser from 'phaser';
import { isMobileLayout, prefersReducedMotion } from '../utils/ResponsiveLayout.ts';

interface Star {
  xNorm: number;
  yNorm: number;
  radius: number;
  speed: number;
  alpha: number;
  twinklePhase: number;
  color: number;
}

interface Planet {
  xNorm: number;
  yNorm: number;
  radius: number;
  color: number;
  ringColor?: number;
}

/**
 * Renders the deep-space parallax background: stars, nebulae, and distant planets.
 * Runs behind MenuScene, LobbyScene, RaceScene, and ResultScene.
 */
export class WorldScene extends Phaser.Scene {
  private graphics!: Phaser.GameObjects.Graphics;
  private stars: Star[] = [];
  private planets: Planet[] = [];
  private elapsed = 0;
  private warpSpeedMultiplier = 1;
  private themeNebulaA = 0x2d0b4e;
  private themeNebulaB = 0x063858;

  constructor() {
    super({ key: 'WorldScene' });
  }

  public create(): void {
    this.graphics = this.add.graphics();
    this.initSpaceObjects();
  }

  public setWarpSpeed(multiplier: number): void {
    this.warpSpeedMultiplier = multiplier;
  }

  public setTheme(themeTag: string): void {
    if (themeTag === 'asteroid_corridor') {
      this.themeNebulaA = 0x4a2511;
      this.themeNebulaB = 0x2c1d3d;
    } else if (themeTag === 'pulsar_straight') {
      this.themeNebulaA = 0x162a68;
      this.themeNebulaB = 0x450b5e;
    } else if (themeTag === 'warp_tunnel') {
      this.themeNebulaA = 0x064439;
      this.themeNebulaB = 0x0c2d5e;
    } else {
      this.themeNebulaA = 0x2d0b4e;
      this.themeNebulaB = 0x063858;
    }
  }

  private initSpaceObjects(): void {
    this.stars = [];
    const starCount = isMobileLayout(this) ? 70 : 140;
    const starColors = [0xffffff, 0xb8e8ff, 0xffd6f0, 0x99d5ff];
    for (let i = 0; i < starCount; i++) {
      this.stars.push({
        xNorm: Math.random(),
        yNorm: Math.random(),
        radius: 0.7 + Math.random() * 1.9,
        speed: 0.015 + Math.random() * 0.06,
        alpha: 0.35 + Math.random() * 0.65,
        twinklePhase: Math.random() * Math.PI * 2,
        color: starColors[i % starColors.length],
      });
    }

    this.planets = [
      {
        xNorm: 0.16,
        yNorm: 0.16,
        radius: 42,
        color: 0x2c1d5e,
        ringColor: 0x00e5ff,
      },
      {
        xNorm: 0.84,
        yNorm: 0.13,
        radius: 26,
        color: 0x5c1f4a,
      },
    ];
  }

  public update(_time: number, delta: number): void {
    const dt = Math.min(delta, 100) / 1000;
    this.elapsed += dt;

    const { width, height } = this.scale;
    const g = this.graphics;
    g.clear();

    // Deep space gradient bands
    g.fillStyle(0x040610, 1);
    g.fillRect(0, 0, width, height);

    g.fillStyle(0x0a0e24, 0.75);
    g.fillRect(0, height * 0.1, width, height * 0.35);

    // Dynamic glowing nebulae per course section theme
    g.fillStyle(this.themeNebulaA, 0.24);
    g.fillEllipse(width * 0.28, height * 0.2, width * 0.45, height * 0.22);
    g.fillStyle(this.themeNebulaB, 0.24);
    g.fillEllipse(width * 0.72, height * 0.22, width * 0.48, height * 0.2);

    // Distant orbital station silhouette on horizon
    g.lineStyle(1.5, 0x4cc9f0, 0.16);
    g.strokeCircle(width * 0.5, height * 0.17, 18);
    g.beginPath();
    g.moveTo(width * 0.5 - 32, height * 0.17);
    g.lineTo(width * 0.5 + 32, height * 0.17);
    g.strokePath();

    // Distant planets
    for (const planet of this.planets) {
      const px = planet.xNorm * width;
      const py = planet.yNorm * height;
      g.fillStyle(planet.color, 0.85);
      g.fillCircle(px, py, planet.radius);

      // Planet rim highlight
      g.lineStyle(2, 0x8be9fd, 0.25);
      g.strokeCircle(px, py, planet.radius);

      if (planet.ringColor) {
        g.lineStyle(3, planet.ringColor, 0.35);
        g.strokeEllipse(px, py, planet.radius * 2.7, planet.radius * 0.65);
      }
    }

    // Animated starfield radiating slightly or drifting
    const cx = width * 0.5;
    const horizonY = height * 0.24;

    for (const star of this.stars) {
      star.yNorm += star.speed * dt * this.warpSpeedMultiplier;
      if (star.yNorm > 1) {
        star.yNorm = 0;
        star.xNorm = Math.random();
      }

      const sx = star.xNorm * width;
      const sy = star.yNorm * height;
      const twinkle = 0.7 + 0.3 * Math.sin(this.elapsed * 3.5 + star.twinklePhase);
      const alpha = star.alpha * twinkle;

      if (this.warpSpeedMultiplier > 1.5 && sy > horizonY && !prefersReducedMotion()) {
        const dx = (sx - cx) * 0.03;
        const dy = (sy - horizonY) * 0.03;
        g.lineStyle(star.radius, star.color, alpha * 0.7);
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + dx, sy + dy);
        g.strokePath();
      } else {
        g.fillStyle(star.color, alpha);
        g.fillCircle(sx, sy, star.radius);
      }
    }
  }
}
