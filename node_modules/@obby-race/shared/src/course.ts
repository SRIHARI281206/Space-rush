import {
  LANE,
  LANE_COUNT,
  MOVING_GATE_PERIOD_MS,
  OBSTACLE_DENSITY,
  OBSTACLE_MIN_REACTION_GAP,
  OBSTACLE_SAFE_END_MARGIN,
  OBSTACLE_SAFE_START_DISTANCE,
  RACE_DISTANCE,
  type Lane,
} from './constants.js';
import type { ObstacleData, ObstacleType } from './types.js';

export type CourseSectionKind = 'fixed_start' | 'fixed_mid' | 'fixed_finish' | 'random';

export interface CourseSection {
  index: number;
  startDistance: number;
  endDistance: number;
  kind: CourseSectionKind;
  themeTag: 'nebula_gate' | 'asteroid_corridor' | 'pulsar_straight' | 'warp_tunnel';
  /** Hint lane for future obstacle placement & bot pathing */
  recommendedLane: Lane;
  /** Obstacle indices belonging to this section */
  obstacleSlots: number[];
}

export interface CourseConfig {
  seed: number;
  totalDistance: number;
  sections: CourseSection[];
  obstacles: ObstacleData[];
}

/**
 * Mulberry32 deterministic PRNG so client and server generate identical courses from a seed.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateMatchSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff) + 1;
}

const THEMES: CourseSection['themeTag'][] = [
  'nebula_gate',
  'asteroid_corridor',
  'pulsar_straight',
  'warp_tunnel',
];

const OBSTACLE_TYPES: ObstacleType[] = [
  'LOW_BARRIER',
  'OVERHEAD_LASER',
  'ASTEROID',
  'TRACK_GAP',
  'MOVING_GATE',
];

const OBSTACLE_LENGTH: Record<ObstacleType, number> = {
  LOW_BARRIER: 45,
  OVERHEAD_LASER: 45,
  ASTEROID: 75,
  TRACK_GAP: 135,
  MOVING_GATE: 50,
};

/**
 * Generates a hybrid course configuration combining fixed landmark sections
 * and deterministic seed-randomized obstacle layouts.
 */
export function generateCourse(
  seed: number,
  totalDistance = RACE_DISTANCE,
  density = OBSTACLE_DENSITY
): CourseConfig {
  const rng = mulberry32(seed);
  const sectionCount = 10;
  const sectionLength = totalDistance / sectionCount;
  const sections: CourseSection[] = [];
  const obstacles: ObstacleData[] = [];

  for (let i = 0; i < sectionCount; i++) {
    const startDistance = Math.round(i * sectionLength);
    const endDistance = Math.round((i + 1) * sectionLength);

    let kind: CourseSectionKind = 'random';
    let themeTag: CourseSection['themeTag'] = THEMES[Math.floor(rng() * THEMES.length)];
    let recommendedLane: Lane = Math.floor(rng() * LANE_COUNT) as Lane;

    if (i === 0) {
      kind = 'fixed_start';
      themeTag = 'nebula_gate';
      recommendedLane = LANE.CENTER;
    } else if (i === Math.floor(sectionCount / 2)) {
      kind = 'fixed_mid';
      themeTag = 'warp_tunnel';
      recommendedLane = LANE.CENTER;
    } else if (i === sectionCount - 1) {
      kind = 'fixed_finish';
      themeTag = 'pulsar_straight';
      recommendedLane = LANE.CENTER;
    }

    sections.push({
      index: i,
      startDistance,
      endDistance,
      kind,
      themeTag,
      recommendedLane,
      obstacleSlots: [],
    });
  }

  // Deterministic wave-based obstacle generation with guaranteed safe lane & reaction gap
  const maxObstacleDist = totalDistance - OBSTACLE_SAFE_END_MARGIN;
  let cursor = OBSTACLE_SAFE_START_DISTANCE;
  let waveIndex = 0;

  while (cursor < maxObstacleDist) {
    const section =
      sections.find((s) => cursor >= s.startDistance && cursor < s.endDistance) ??
      sections[sections.length - 1];

    // Fixed showcase wave early in the race so all 5 types appear reliably
    const shouldSpawn = waveIndex < 5 || rng() <= density;

    if (shouldSpawn) {
      // Guarantee at least one completely clear lane per wave
      const safeLane =
        section.kind !== 'random'
          ? section.recommendedLane
          : (Math.floor(rng() * LANE_COUNT) as Lane);

      const candidateLanes = [LANE.LEFT, LANE.CENTER, LANE.RIGHT].filter(
        (l) => l !== safeLane
      );
      const countInWave = rng() < 0.45 ? 2 : 1;

      for (let k = 0; k < countInWave; k++) {
        const lane = candidateLanes[k] as Lane;
        const type: ObstacleType =
          waveIndex < 5
            ? OBSTACLE_TYPES[(waveIndex + k) % OBSTACLE_TYPES.length]
            : OBSTACLE_TYPES[Math.floor(rng() * OBSTACLE_TYPES.length)];

        const obs: ObstacleData = {
          id: `obs_${waveIndex}_${lane}`,
          type,
          lane,
          distance: Math.round(cursor),
          length: OBSTACLE_LENGTH[type],
          widthLanes: 0.42,
          active: true,
        };

        if (type === 'MOVING_GATE') {
          obs.timingPeriodMs = MOVING_GATE_PERIOD_MS;
          obs.timingPhaseOffsetMs = Math.round(rng() * MOVING_GATE_PERIOD_MS);
        }

        const obsIdx = obstacles.length;
        obstacles.push(obs);
        section.obstacleSlots.push(obsIdx);
      }
    }

    const jitter = Math.round(rng() * 140);
    cursor += OBSTACLE_MIN_REACTION_GAP + jitter;
    waveIndex += 1;
  }

  return {
    seed,
    totalDistance,
    sections,
    obstacles,
  };
}
