import Phaser from 'phaser';
import { MATCHMAKING_TIMEOUT_MS, type BotDifficulty } from '@obby-race/shared';
import { NetworkManager } from '../network/NetworkManager.ts';
import { getSafeInsets, isLandscapePhone } from '../utils/ResponsiveLayout.ts';

interface LobbyData {
  botDifficulty?: BotDifficulty;
}

export class LobbyScene extends Phaser.Scene {
  private titleText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private detailText!: Phaser.GameObjects.Text;
  private progressBarBg!: Phaser.GameObjects.Rectangle;
  private progressBarFill!: Phaser.GameObjects.Rectangle;
  private cancelBtn!: Phaser.GameObjects.Text;

  private botDifficulty: BotDifficulty = 'normal';
  private transitioned = false;
  private connecting = false;
  private resizeHandler!: () => void;

  constructor() {
    super({ key: 'LobbyScene' });
  }

  public init(data: LobbyData): void {
    this.botDifficulty = data?.botDifficulty ?? 'normal';
    this.transitioned = false;
    this.connecting = false;
  }

  public create(): void {
    this.titleText = this.add
      .text(0, 0, 'ONLINE MATCHMAKING', {
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#00ff88',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.statusText = this.add
      .text(0, 0, 'Connecting to race server...', {
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#8be9fd',
      })
      .setOrigin(0.5);

    this.detailText = this.add
      .text(0, 0, `Bot Fallback Difficulty: ${this.botDifficulty.toUpperCase()}`, {
        fontSize: '14px',
        color: '#cbd5e1',
        align: 'center',
      })
      .setOrigin(0.5);

    this.progressBarBg = this.add
      .rectangle(0, 0, 320, 14, 0x111d42, 0.9)
      .setStrokeStyle(1, 0x00e5ff, 0.8);

    this.progressBarFill = this.add
      .rectangle(0, 0, 320, 10, 0x00e5ff, 1)
      .setOrigin(0, 0.5);

    this.cancelBtn = this.add
      .text(0, 0, 'CANCEL & BACK', {
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ff3d8b',
        backgroundColor: '#0b132bcc',
        padding: { x: 20, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.cancelBtn.on('pointerdown', async () => {
      await NetworkManager.getInstance().leaveRoom();
      this.scene.start('MenuScene');
    });

    this.layout();
    this.resizeHandler = () => this.layout();
    this.scale.on('resize', this.resizeHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.resizeHandler);
    });

    this.startMatchmaking();
  }

  private async startMatchmaking(): Promise<void> {
    if (this.connecting) return;
    this.connecting = true;
    const net = NetworkManager.getInstance();

    try {
      await net.joinMatchmaking('Pilot', this.botDifficulty);
      if (this.scene.isActive('LobbyScene')) {
        this.statusText.setText('Searching for human opponent...');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect to server';
      if (this.scene.isActive('LobbyScene')) {
        this.statusText.setText('Connection Failed').setColor('#ff3d8b');
        this.detailText.setText(
          `${msg}\nMake sure the Colyseus server is running on port 2567.`
        );
      }
    }
  }

  public update(): void {
    if (this.transitioned) return;
    const snapshot = NetworkManager.getInstance().readSnapshot();
    if (!snapshot) return;

    const { width } = this.scale;
    const barW = Math.min(360, width * 0.78);

    if (snapshot.matchmakingStatus === 'searching') {
      const remSec = Math.ceil(snapshot.matchmakingRemainingMs / 1000);
      this.statusText.setText(`Searching for opponent... (${remSec}s)`);
      this.detailText.setText(
        `Waiting up to ${Math.round(MATCHMAKING_TIMEOUT_MS / 1000)}s for a 2nd human player.\nBot (${this.botDifficulty.toUpperCase()}) will join automatically if none found.`
      );
      const ratio = Math.max(
        0,
        Math.min(1, snapshot.matchmakingRemainingMs / MATCHMAKING_TIMEOUT_MS)
      );
      this.progressBarFill.setSize(barW * ratio, 10);
    } else if (snapshot.matchmakingStatus === 'opponent_found') {
      this.statusText.setText('Human Opponent Found!').setColor('#00ff88');
      this.progressBarFill.setSize(barW, 10).setFillStyle(0x00ff88);
    } else if (snapshot.matchmakingStatus === 'bot_fallback') {
      this.statusText.setText('Bot Opponent Joined!').setColor('#ffab00');
      this.progressBarFill.setSize(barW, 10).setFillStyle(0xffab00);
    }

    if (snapshot.phase === 'countdown' || snapshot.phase === 'racing') {
      this.transitioned = true;
      this.scene.start('RaceScene', { mode: 'online' });
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    const safe = getSafeInsets();
    const cx = width * 0.5;
    const compact = width < 520 || isLandscapePhone(this);
    const barW = Math.min(360, width - safe.left - safe.right - 48);

    this.titleText
      .setFontSize(compact ? '24px' : '34px')
      .setPosition(cx, safe.top + height * 0.2);
    this.statusText
      .setFontSize(compact ? '16px' : '20px')
      .setPosition(cx, height * 0.36);
    this.detailText
      .setFontSize(compact ? '12px' : '14px')
      .setPosition(cx, height * 0.48)
      .setWordWrapWidth(width - 36);

    this.progressBarBg.setSize(barW, 14).setPosition(cx, height * 0.6);
    this.progressBarFill.setPosition(cx - barW * 0.5, height * 0.6);

    this.cancelBtn.setPosition(cx, Math.min(height - safe.bottom - 32, height * 0.76));
  }
}
