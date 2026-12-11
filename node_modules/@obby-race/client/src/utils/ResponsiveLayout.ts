import type Phaser from 'phaser';

export interface SafeInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * Determines whether the current layout should use mobile/touch UI
 * based on viewport dimensions and touch capability (not user-agent sniffing).
 */
export function isMobileLayout(scene: Phaser.Scene): boolean {
  const { width, height } = scene.scale;
  return scene.sys.game.device.input.touch || width < 900 || height < 520;
}

export function isPortrait(scene: Phaser.Scene): boolean {
  return scene.scale.height > scene.scale.width;
}

export function isLandscapePhone(scene: Phaser.Scene): boolean {
  const { width, height } = scene.scale;
  return width > height && height < 500;
}

export function getSafeInsets(): SafeInsets {
  if (typeof window === 'undefined' || typeof getComputedStyle === 'undefined') {
    return { top: 0, bottom: 0, left: 0, right: 0 };
  }
  const style = getComputedStyle(document.documentElement);
  const parse = (prop: string): number => {
    const val = parseFloat(style.getPropertyValue(prop));
    return Number.isFinite(val) ? val : 0;
  };
  return {
    top: parse('--sat'),
    bottom: parse('--sab'),
    left: parse('--sal'),
    right: parse('--sar'),
  };
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
