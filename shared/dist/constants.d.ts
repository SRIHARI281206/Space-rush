export declare const LANE: {
    readonly LEFT: 0;
    readonly CENTER: 1;
    readonly RIGHT: 2;
};
export type Lane = (typeof LANE)[keyof typeof LANE];
export declare const LANE_COUNT = 3;
export declare const DEFAULT_LANE: Lane;
export declare const LANE_NAMES: Record<Lane, string>;
export declare const BASE_SPEED = 450;
export declare const LANE_SWITCH_SPEED = 9;
export declare const RACE_DISTANCE = 16000;
export declare const COUNTDOWN_SECONDS = 3;
export declare const JUMP_DURATION_MS = 800;
export declare const JUMP_HEIGHT_PX = 110;
export declare const JUMP_COOLDOWN_MS = 1500;
export declare const ROLL_DURATION_MS = 500;
export declare const ROLL_ROTATION_DEG = 360;
export declare const ROLL_COOLDOWN_MS = 3000;
export declare const OBSTACLE_DENSITY = 0.78;
export declare const OBSTACLE_MIN_REACTION_GAP = 420;
export declare const OBSTACLE_SAFE_START_DISTANCE = 850;
export declare const OBSTACLE_SAFE_END_MARGIN = 550;
export declare const KNOCKBACK_DISTANCE = 180;
export declare const KNOCKBACK_SPEED_MULTIPLIER = 0.55;
export declare const KNOCKBACK_RECOVERY_MS = 1100;
export declare const MOVING_GATE_PERIOD_MS = 2200;
export declare const ATTACK_COOLDOWN_MS = 5000;
export declare const PROJECTILE_SPEED = 1150;
export declare const PROJECTILE_LIFETIME_MS = 1800;
export declare const PROJECTILE_LENGTH = 50;
export declare const PROJECTILE_WIDTH_LANES = 0.45;
export declare const PROJECTILE_KNOCKBACK_DISTANCE = 140;
export declare const PROJECTILE_RECOVERY_MS = 950;
export declare const JUMP_EVADES_PROJECTILE = true;
export declare const ROLL_EVADES_PROJECTILE = true;
export declare const DEFAULT_SERVER_PORT = 2567;
export declare const RACE_ROOM_NAME = "race_room";
export declare const MATCHMAKING_TIMEOUT_MS = 10000;
export declare const DISCONNECT_GRACE_PERIOD_MS = 8000;
export declare const SERVER_TICK_RATE = 30;
export declare const INPUT_RATE_LIMIT_MS = 50;
export declare const BOT_DIFFICULTIES: readonly ["easy", "normal", "hard"];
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
export declare const BOT_DIFFICULTY_CONFIG: Record<BotDifficulty, BotDifficultyParams>;
export declare const SHIP_COLORS: {
    readonly PLAYER_1: 58879;
    readonly PLAYER_2: 16727435;
    readonly BOT: 16755456;
};
export declare const RESERVED_CONTROLS: {
    readonly PLAYER_1: {
        readonly JUMP: "KeyW";
        readonly ROLL: "KeyS";
        readonly ATTACK: "KeyF";
    };
    readonly PLAYER_2: {
        readonly JUMP: "ArrowUp";
        readonly ROLL: "ArrowDown";
        readonly ATTACK: "Enter";
    };
};
