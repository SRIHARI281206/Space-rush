import Phaser from 'phaser';
import { BOT_DIFFICULTIES, type BotDifficulty } from '@obby-race/shared';
import { AudioManager } from '../systems/AudioManager.ts';
import { ProfileManager } from '../services/ProfileManager.ts';
import { AuthManager } from '../services/AuthManager.ts';
import {
  getSafeInsets,
  isLandscapePhone,
  isMobileLayout,
} from '../utils/ResponsiveLayout.ts';

interface MenuButton {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  sub: Phaser.GameObjects.Text;
}

export class MenuScene extends Phaser.Scene {
  private titleText!: Phaser.GameObjects.Text;
  private subtitleText!: Phaser.GameObjects.Text;
  private buttons: MenuButton[] = [];
  private difficultyBtn!: Phaser.GameObjects.Text;
  private audioBtn!: Phaser.GameObjects.Text;
  private hangarBtn!: Phaser.GameObjects.Text;
  private coinBadge!: Phaser.GameObjects.Text;
  private accountBtn!: Phaser.GameObjects.Text;
  private controlsHint!: Phaser.GameObjects.Text;
  private selectedDifficultyIdx = 1; // 'normal'
  private resizeHandler!: () => void;

  constructor() {
    super({ key: 'MenuScene' });
  }

  public create(): void {
    if (!this.scene.isActive('WorldScene')) {
      this.scene.launch('WorldScene');
      this.scene.sendToBack('WorldScene');
    }

    this.buttons = [];

    this.titleText = this.add
      .text(0, 0, 'ULTIMATE OBBY RACE', {
        fontSize: '44px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#00e5ff',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.subtitleText = this.add
      .text(0, 0, 'FUTURISTIC 3-LANE SPACE RACING', {
        fontSize: '15px',
        color: '#8be9fd',
        letterSpacing: 3,
      })
      .setOrigin(0.5);

    this.createModeButton(
      '1. PLAY SOLO',
      'Practice run on the 3-lane space highway',
      0x4cc9f0,
      () => this.scene.start('RaceScene', { mode: 'solo' })
    );

    this.createModeButton(
      '2. LOCAL MULTIPLAYER',
      '',
      0xff3d8b,
      () => this.scene.start('RaceScene', { mode: 'local' })
    );

    this.createModeButton(
      '3. ONLINE MULTIPLAYER',
      '1v1 Real-Time Race (10s Matchmaking + Bot Fallback)',
      0x00ff88,
      () =>
        this.scene.start('LobbyScene', {
          botDifficulty: this.getSelectedDifficulty(),
        })
    );

    this.difficultyBtn = this.add
      .text(0, 0, '', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffd166',
        backgroundColor: '#0c1633cc',
        padding: { x: 14, y: 8 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.difficultyBtn.on('pointerdown', () => {
      this.selectedDifficultyIdx =
        (this.selectedDifficultyIdx + 1) % BOT_DIFFICULTIES.length;
      this.updateDifficultyLabel();
    });
    this.updateDifficultyLabel();

    this.audioBtn = this.add
      .text(0, 0, '', {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#8be9fd',
        backgroundColor: '#0c1633cc',
        padding: { x: 14, y: 7 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.audioBtn.on('pointerdown', () => {
      const audio = AudioManager.getInstance();
      audio.unlock();
      audio.toggleMute();
      this.updateAudioLabel();

    this.coinBadge = this.add
      .text(0, 0, '', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffd166',
        backgroundColor: '#0b132bcc',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(1, 0.5);

    this.accountBtn = this.add
      .text(0, 0, '', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#8be9fd',
        backgroundColor: '#0b132bcc',
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true });

    this.accountBtn.on('pointerdown', async () => {
      const auth = AuthManager.getInstance();
      if (auth.isLoggedIn()) {
        await auth.logout();
        this.refreshAccountUI();
      } else {
        this.scene.start('AuthScene', { mode: 'login' });
      }
    });

    this.refreshAccountUI();
    void AuthManager.getInstance()
      .initSession()
      .then(() => {
        if (this.scene.isActive('MenuScene')) {
          this.refreshAccountUI();
        }
      });

    this.hangarBtn = this.add
      .text(0, 0, 'HANGAR & MISSIONS', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#040610',
        backgroundColor: '#ffd166',
        padding: { x: 16, y: 8 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.hangarBtn.on('pointerdown', () => this.scene.start('HangarScene'));
    });
    this.updateAudioLabel();

    this.coinBadge = this.add
      .text(0, 0, '', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffd166',
        backgroundColor: '#0b132bcc',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(1, 0.5);

    this.accountBtn = this.add
      .text(0, 0, '', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#8be9fd',
        backgroundColor: '#0b132bcc',
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true });

    this.accountBtn.on('pointerdown', async () => {
      const auth = AuthManager.getInstance();
      if (auth.isLoggedIn()) {
        await auth.logout();
        this.refreshAccountUI();
      } else {
        this.scene.start('AuthScene', { mode: 'login' });
      }
    });

    this.refreshAccountUI();
    void AuthManager.getInstance()
      .initSession()
      .then(() => {
        if (this.scene.isActive('MenuScene')) {
          this.refreshAccountUI();
        }
      });

    this.hangarBtn = this.add
      .text(0, 0, 'HANGAR & MISSIONS', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#040610',
        backgroundColor: '#ffd166',
        padding: { x: 16, y: 8 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    this.hangarBtn.on('pointerdown', () => this.scene.start('HangarScene'));

    this.controlsHint = this.add
      .text(0, 0, '', {
        fontSize: '13px',
        color: '#94a3b8',
        align: 'center',
      })
      .setOrigin(0.5);

    this.layout();
    this.resizeHandler = () => this.layout();
    this.scale.on('resize', this.resizeHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.resizeHandler);
    });
  }

  private getSelectedDifficulty(): BotDifficulty {
    return BOT_DIFFICULTIES[this.selectedDifficultyIdx];
  }

  private updateDifficultyLabel(): void {
    this.difficultyBtn.setText(
      `Bot Difficulty: ${this.getSelectedDifficulty().toUpperCase()}  (Tap to Cycle)`
    );
  }

  private updateAudioLabel(): void {
    const audio = AudioManager.getInstance();
    const state = audio.isMuted()
      ? 'MUTED'
      : `ON (${Math.round(audio.getMasterVolume() * 100)}%)`;
    this.audioBtn.setText(`Audio: ${state}`);
  }

  private refreshAccountUI(): void {
    const auth = AuthManager.getInstance();
    if (auth.isLoggedIn()) {
      const acct = auth.getAccount();
      const onlineCoins = auth.getOnlineProfile()?.coins ?? 0;
      this.accountBtn
        .setText(`${acct?.username ?? 'Account'} • LOGOUT`)
        .setColor('#00ff88');
      this.coinBadge.setText(`COINS: ${onlineCoins}`);
    } else {
      const localCoins = ProfileManager.getInstance().getProfile().coins;
      this.accountBtn.setText('LOGIN / REGISTER').setColor('#8be9fd');
      this.coinBadge.setText(`COINS: ${localCoins}`);
    }
  }

  private createModeButton(
    title: string,
    subtitle: string,
    accentColor: number,
    onClick: () => void
  ): void {
    const bg = this.add
      .rectangle(0, 0, 420, 74, 0x0b132b, 0.85)
      .setStrokeStyle(2, accentColor, 0.9)
      .setInteractive({ useHandCursor: true });

    const label = this.add
      .text(0, 0, title, {
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const sub = this.add
      .text(0, 0, subtitle, {
        fontSize: '12px',
        color: '#cbd5e1',
        align: 'center',
      })
      .setOrigin(0.5);

    bg.on('pointerover', () => bg.setFillStyle(0x162447, 0.95));
    bg.on('pointerout', () => bg.setFillStyle(0x0b132b, 0.85));
    bg.on('pointerdown', onClick);

    this.buttons.push({ bg, label, sub });
  }

  private layout(): void {
    const { width, height } = this.scale;
    const safe = getSafeInsets();
    const cx = width * 0.5;
    const mobile = isMobileLayout(this);
    const shortLandscape = isLandscapePhone(this);
    const compactWidth = width < 520;

    // Device-specific tutorial & control hints
    if (mobile) {
      this.buttons[1]?.sub.setText('2 Players • Separate Touch Zones (Best in Landscape)');
      this.controlsHint.setText(
        'Touch Controls: Tap ◀ / ▶ to switch lanes • JUMP • ROLL • ATTACK'
      );
    } else {
      this.buttons[1]?.sub.setText(
        'P1: A/D, W Jump, S Roll, F Attack  |  P2: ◀/▶, ▲ Jump, ▼ Roll, Enter Attack'
      );
      this.controlsHint.setText(
        'Desktop: P1 [A/D, W Jump, S Roll, F Attack]  •  P2 [◀/▶, ▲ Jump, ▼ Roll, Enter Attack]'
      );
    }

    const titleSize = shortLandscape ? '24px' : compactWidth ? '26px' : '44px';
    const titleY = safe.top + (shortLandscape ? 32 : compactWidth ? 56 : height * 0.12);
    this.titleText.setFontSize(titleSize).setPosition(cx, titleY);
    this.accountBtn
      .setFontSize(compactWidth || shortLandscape ? '11px' : '12px')
      .setPosition(safe.left + 12, safe.top + 22);
    this.coinBadge
      .setFontSize(compactWidth || shortLandscape ? '12px' : '14px')
      .setPosition(width - safe.right - 12, safe.top + 22);

    this.subtitleText
      .setFontSize(shortLandscape ? '11px' : compactWidth ? '11px' : '15px')
      .setPosition(cx, titleY + (shortLandscape ? 24 : compactWidth ? 26 : 38));

    if (shortLandscape) {
      // 3-column or compact 2-row layout for landscape phones (e.g. 844x390)
      const btnW = Math.min(250, (width - safe.left - safe.right - 48) / 3);
      const btnH = 88;
      const btnY = height * 0.45;
      const xs = [cx - btnW - 12, cx, cx + btnW + 12];
      this.buttons.forEach((btn, i) => {
        btn.bg.setSize(btnW, btnH).setPosition(xs[i], btnY);
        btn.label.setFontSize('14px').setPosition(xs[i], btnY - 16);
        btn.sub
          .setFontSize('10px')
          .setWordWrapWidth(btnW - 18)
          .setPosition(xs[i], btnY + 14);
      });

      const metaY = height * 0.72;
      this.hangarBtn.setFontSize('12px').setPosition(cx - 170, metaY);
      this.difficultyBtn.setFontSize('12px').setPosition(cx + 15, metaY);
      this.audioBtn.setFontSize('12px').setPosition(cx + 195, metaY);
      this.controlsHint
        .setFontSize('11px')
        .setPosition(cx, height - safe.bottom - 16)
        .setWordWrapWidth(width * 0.92);
    } else {
      const btnW = Math.min(460, width - safe.left - safe.right - 28);
      const btnH = compactWidth ? 60 : 70;
      const gap = compactWidth ? 70 : 82;
      const startY = titleY + (compactWidth ? 74 : 104);

      this.buttons.forEach((btn, i) => {
        const y = startY + i * gap;
        btn.bg.setSize(btnW, btnH).setPosition(cx, y);
        btn.label.setFontSize(compactWidth ? '16px' : '20px').setPosition(cx, y - 13);
        btn.sub
          .setFontSize(compactWidth ? '11px' : '12px')
          .setWordWrapWidth(btnW - 24)
          .setPosition(cx, y + 13);
      });

      const afterBtnsY = startY + this.buttons.length * gap + 6;
      this.hangarBtn.setFontSize(compactWidth ? '13px' : '14px').setPosition(cx, afterBtnsY);
      this.difficultyBtn.setFontSize(compactWidth ? '12px' : '13px').setPosition(cx, afterBtnsY + 38);
      this.audioBtn.setFontSize(compactWidth ? '12px' : '13px').setPosition(cx, afterBtnsY + 72);
      this.controlsHint
        .setFontSize(compactWidth ? '11px' : '13px')
        .setPosition(cx, height - safe.bottom - 20)
        .setWordWrapWidth(width - 28);
    }
  }
}
