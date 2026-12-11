import Phaser from 'phaser';
import type { RaceResult, RaceRewardSummary } from '@obby-race/shared';
import { ProfileManager } from '../services/ProfileManager.ts';
import { AuthManager } from '../services/AuthManager.ts';
import { getSafeInsets, isLandscapePhone } from '../utils/ResponsiveLayout.ts';

interface ResultSceneData {
  result: RaceResult;
}

interface PodiumCard {
  bg: Phaser.GameObjects.Rectangle;
  badge: Phaser.GameObjects.Text;
  name: Phaser.GameObjects.Text;
  meta: Phaser.GameObjects.Text;
}

export class ResultScene extends Phaser.Scene {
  private result!: RaceResult;
  private titleText!: Phaser.GameObjects.Text;
  private summaryText!: Phaser.GameObjects.Text;
  private rewardText!: Phaser.GameObjects.Text;
  private rewardSummary!: RaceRewardSummary;
  private cards: PodiumCard[] = [];
  private rematchBtn!: Phaser.GameObjects.Text;
  private menuBtn!: Phaser.GameObjects.Text;
  private resizeHandler!: () => void;

  constructor() {
    super({ key: 'ResultScene' });
  }

  public init(data: ResultSceneData): void {
    this.result = data.result;
    this.cards = [];
  }

  public create(): void {
    const auth = AuthManager.getInstance();
    const pm = ProfileManager.getInstance();

    let rewardTextStr = '';
    if (this.result.mode === 'online') {
      if (auth.isLoggedIn()) {
        const acctId = auth.getAccountId()!;
        const srvReward = this.result.serverRewardsByPlayerId?.[acctId];
        if (srvReward) {
          this.rewardSummary = srvReward;
          const parts = [`+${srvReward.completionCoins} Finish`];
          if (srvReward.placementCoins > 0) parts.push(`+${srvReward.placementCoins} Rank`);
          if (srvReward.personalBestCoins > 0) parts.push(`+${srvReward.personalBestCoins} NEW BEST!`);
          rewardTextStr = `Account Earned: +${srvReward.totalCoinsEarned} (${parts.join(', ')})  •  Balance: ${srvReward.updatedCoins}`;
        } else {
          rewardTextStr = 'Online Account Match Complete';
        }
        void auth.fetchOnlineProfile();
      } else {
        rewardTextStr = 'Guest Online Race  •  Log in to save persistent rewards!';
      }
    } else {
      this.rewardSummary = pm.applyRaceResult(this.result);
      const profile = pm.getProfile();
      const r = this.rewardSummary;
      const rewardParts = [`+${r.completionCoins} Finish`];
      if (r.placementCoins > 0) rewardParts.push(`+${r.placementCoins} Rank`);
      if (r.personalBestCoins > 0) rewardParts.push(`+${r.personalBestCoins} NEW BEST!`);
      const readyMissions = profile.missions.filter(
        (m) => !m.claimed && m.progress >= m.target
      ).length;
      const missionNote =
        readyMissions > 0
          ? `  •  ${readyMissions} Mission Ready to Claim!`
          : '';
      rewardTextStr = `Coins Earned: +${r.totalCoinsEarned} (${rewardParts.join(', ')})  •  Balance: ${profile.coins}${missionNote}`;
    }

    const winner =
      this.result.players.find((p) => p.id === this.result.winnerId) ??
      this.result.players[0];

    this.titleText = this.add
      .text(0, 0, `${winner?.name?.toUpperCase() ?? 'RACER'} WINS!`, {
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#00ff88',
        stroke: '#040610',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    const matchBadge =
      this.result.mode === 'online'
        ? this.result.isGenuineHumanMatch
          ? 'Online 1v1 • Genuine Human Match'
          : 'Online 1v1 • Bot Fallback Match (Excluded from Human Leaderboards)'
        : this.result.mode === 'local'
          ? 'Local 2-Player Match'
          : 'Solo Practice Run';

    this.summaryText = this.add
      .text(0, 0, `${matchBadge}  •  Course Seed: ${this.result.seed}`, {
        fontSize: '14px',
        color: '#8be9fd',
        align: 'center',
      })
      .setOrigin(0.5);

    this.rewardText = this.add
      .text(0, 0, rewardTextStr, {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffd166',
        backgroundColor: '#0b132bd9',
        padding: { x: 12, y: 6 },
        align: 'center',
      })
      .setOrigin(0.5);

    const sorted = [...this.result.players].sort((a, b) => a.rank - b.rank);
    sorted.forEach((p, idx) => {
      const isWinner = p.id === winner?.id || idx === 0;
      const borderCol = isWinner ? 0x00ff88 : p.colorHex;
      const bg = this.add
        .rectangle(0, 0, 440, 74, isWinner ? 0x0e2438 : 0x0b132b, 0.9)
        .setStrokeStyle(isWinner ? 3 : 2, borderCol, 0.95);

      const badge = this.add
        .text(0, 0, isWinner ? `#1 WINNER` : `#${p.rank}`, {
          fontSize: '14px',
          fontStyle: 'bold',
          color: isWinner ? '#00ff88' : '#94a3b8',
        })
        .setOrigin(0, 0.5);

      const typeTag = p.isBot ? ' [BOT]' : ' [HUMAN]';
      const name = this.add
        .text(0, 0, `${p.name}${typeTag}`, {
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#ffffff',
        })
        .setOrigin(0, 0.5);

      const sec = p.finished ? `${(p.finishTimeMs / 1000).toFixed(2)}s` : 'DNF';
      const meta = this.add
        .text(0, 0, `Time: ${sec}   •   Distance: ${Math.round(p.distance)} u`, {
          fontSize: '13px',
          color: '#cbd5e1',
        })
        .setOrigin(0, 0.5);

      this.cards.push({ bg, badge, name, meta });
    });

    this.rematchBtn = this.add
      .text(0, 0, 'REMATCH', {
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#040610',
        backgroundColor: '#00e5ff',
        padding: { x: 26, y: 12 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.rematchBtn.on('pointerdown', () => {
      if (this.result.mode === 'online') {
        this.scene.start('LobbyScene');
      } else {
        this.scene.start('RaceScene', { mode: this.result.mode });
      }
    });

    this.menuBtn = this.add
      .text(0, 0, 'MAIN MENU', {
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#1e293b',
        padding: { x: 24, y: 12 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.menuBtn.on('pointerdown', () => this.scene.start('MenuScene'));

    this.layout();
    this.resizeHandler = () => this.layout();
    this.scale.on('resize', this.resizeHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.resizeHandler);
    });
  }

  private layout(): void {
    const { width, height } = this.scale;
    const safe = getSafeInsets();
    const cx = width * 0.5;
    const compact = width < 600;
    const shortLandscape = isLandscapePhone(this);

    this.titleText
      .setFontSize(shortLandscape ? '26px' : compact ? '26px' : '40px')
      .setPosition(cx, safe.top + (shortLandscape ? 32 : height * 0.14));
    this.summaryText
      .setFontSize(compact || shortLandscape ? '12px' : '14px')
      .setPosition(cx, safe.top + (shortLandscape ? 58 : height * 0.21))
      .setWordWrapWidth(width - 32);

    this.rewardText
      .setFontSize(compact || shortLandscape ? '11px' : '13px')
      .setWordWrapWidth(width - 32)
      .setPosition(cx, safe.top + (shortLandscape ? 84 : height * 0.28));

    const cardW = Math.min(460, width - safe.left - safe.right - 28);
    const cardH = shortLandscape ? 54 : 70;
    const cardGap = shortLandscape ? 62 : 82;
    const startY = safe.top + (shortLandscape ? 136 : height * 0.42);

    this.cards.forEach((c, idx) => {
      const y = startY + idx * cardGap;
      c.bg.setSize(cardW, cardH).setPosition(cx, y);
      c.badge.setPosition(cx - cardW * 0.5 + 14, y - (shortLandscape ? 12 : 16));
      c.name
        .setFontSize(compact || shortLandscape ? '15px' : '18px')
        .setPosition(cx - cardW * 0.5 + 108, y - (shortLandscape ? 12 : 16));
      c.meta
        .setFontSize(compact || shortLandscape ? '12px' : '13px')
        .setPosition(cx - cardW * 0.5 + 14, y + (shortLandscape ? 12 : 14));
    });

    const btnY = Math.min(height - safe.bottom - 38, startY + this.cards.length * cardGap + 24);
    const btnOffset = Math.min(105, width * 0.25);
    this.rematchBtn.setFontSize(compact ? '15px' : '18px').setPosition(cx - btnOffset, btnY);
    this.menuBtn.setFontSize(compact ? '15px' : '18px').setPosition(cx + btnOffset, btnY);
  }
}
