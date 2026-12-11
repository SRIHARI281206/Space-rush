import { type Lane } from './constants.js';
import type { ObstacleData } from './types.js';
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
export declare function mulberry32(seed: number): () => number;
export declare function generateMatchSeed(): number;
/**
 * Generates a hybrid course configuration combining fixed landmark sections
 * and deterministic seed-randomized obstacle layouts.
 */
export declare function generateCourse(seed: number, totalDistance?: number, density?: number): CourseConfig;
