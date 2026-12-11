export const LANE = {
  LEFT: 0,
  CENTER: 1,
  RIGHT: 2,
} as const;

export type Lane = (typeof LANE)[keyof typeof LANE];

export const LANE_COUNT = 3;
export const DEFAULT_LANE: Lane = LANE.CENTER;
export const LANE_NAMES: Record<Lane, string> = {
  [LANE.LEFT]: 'LEFT',
  [LANE.CENTER]: 'CENTER',
  [LANE.RIGHT]: 'RIGHT',
};

// Core race simulation constants
export const BASE_SPEED = 450; // world units per second
export const LANE_SWITCH_SPEED = 9.0; // lane units per second
export const RACE_DISTANCE = 16000; // total race length in world units (~35.5s)
export const COUNTDOWN_SECONDS = 3;

// Jump & Roll ability constants
export const JUMP_DURATION_MS = 800;
export const JUMP_HEIGHT_PX = 110;
export const JUMP_COOLDOWN_MS = 1500;

export const ROLL_DURATION_MS = 500;
export const ROLL_ROTATION_DEG = 360;
export const ROLL_COOLDOWN_MS = 3000;

// Obstacle generation & knockback recovery constants
export const OBSTACLE_DENSITY = 0.78; // 0.0 to 1.0 probability per wave slot
export const OBSTACLE_MIN_REACTION_GAP = 420; // world units between obstacle waves
export const OBSTACLE_SAFE_START_DISTANCE = 850;
export const OBSTACLE_SAFE_END_MARGIN = 550;

export const KNOCKBACK_DISTANCE = 180;
export const KNOCKBACK_SPEED_MULTIPLIER = 0.55;
export const KNOCKBACK_RECOVERY_MS = 1100;
export const MOVING_GATE_PERIOD_MS = 2200;

// Combat & Energy Projectile constants
export const ATTACK_COOLDOWN_MS = 5000;
export const PROJECTILE_SPEED = 1150; // world units per second
export const PROJECTILE_LIFETIME_MS = 1800;
export const PROJECTILE_LENGTH = 50;
export const PROJECTILE_WIDTH_LANES = 0.45;
export const PROJECTILE_KNOCKBACK_DISTANCE = 140;
export const PROJECTILE_RECOVERY_MS = 950;
export const JUMP_EVADES_PROJECTILE = true;
export const ROLL_EVADES_PROJECTILE = true;

// Online multiplayer & matchmaking constants
export const DEFAULT_SERVER_PORT = 2567;
export const RACE_ROOM_NAME = 'race_room';
export const MATCHMAKING_TIMEOUT_MS = 10000;
export const DISCONNECT_GRACE_PERIOD_MS = 8000;
export const SERVER_TICK_RATE = 30;
export const INPUT_RATE_LIMIT_MS = 50;

export const BOT_DIFFICULTIES = ['easy', 'normal', 'hard'] as const;
export type BotDifficulty = (typeof BOT_DIFFICULTIES)[number];

export interface BotDifficultyParams {
  decisionIntervalMs: number;
  lookAheadDistance: number;
  reactionDistance: number;
  avoidanceAccuracy: number;
  evadeProjectileChance: number;
  attackAccuracy: number;
  minLaneSwitchIntervalMs: number;
}

export const BOT_DIFFICULTY_CONFIG: Record<BotDifficulty, BotDifficultyParams> = {
  easy: {
    decisionIntervalMs: 320,
    lookAheadDistance: 320,
    reactionDistance: 150,
    avoidanceAccuracy: 0.55,
    evadeProjectileChance: 0.25,
    attackAccuracy: 0.35,
    minLaneSwitchIntervalMs: 500,
  },
  normal: {
    decisionIntervalMs: 170,
    lookAheadDistance: 480,
    reactionDistance: 210,
    avoidanceAccuracy: 0.82,
    evadeProjectileChance: 0.62,
    attackAccuracy: 0.68,
    minLaneSwitchIntervalMs: 300,
  },
  hard: {
    decisionIntervalMs: 90,
    lookAheadDistance: 620,
    reactionDistance: 260,
    avoidanceAccuracy: 0.96,
    evadeProjectileChance: 0.9,
    attackAccuracy: 0.92,
    minLaneSwitchIntervalMs: 180,
  },
};

// Visual & player identity defaults
export const SHIP_COLORS = {
  PLAYER_1: 0x00e5ff, // Neon Cyan
  PLAYER_2: 0xff3d8b, // Neon Magenta
  BOT: 0xffab00,      // Neon Amber
} as const;

// Reserved controls for future milestones (not implemented in Milestone 1)
export const RESERVED_CONTROLS = {
  PLAYER_1: { JUMP: 'KeyW', ROLL: 'KeyS', ATTACK: 'KeyF' },
  PLAYER_2: { JUMP: 'ArrowUp', ROLL: 'ArrowDown', ATTACK: 'Enter' },
} as const;
