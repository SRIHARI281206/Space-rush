import Phaser from 'phaser';
import type { DailyMissionState, PlayerProfileData, SpaceshipDefinition } from '@obby-race/shared';
import { ProfileManager } from '../services/ProfileManager.ts';
import { AuthManager } from '../services/AuthManager.ts';
import { drawSpaceshipHull } from '../entities/Spaceship.ts';
import { getSafeInsets, isLandscapePhone } from '../utils/ResponsiveLayout.ts';

interface ShipCardUI {
  ship: SpaceshipDefinition;
  bg: Phaser.GameObjects.Rectangle;
  preview: Phaser.GameObjects.Graphics;
  nameText: Phaser.GameObjects.Text;
  statusText: Phaser.GameObjects.Text;
  actionBtn: Phaser.GameObjects.Text;
}

interface MissionRowUI {
  mission: DailyMissionState;
  bg: Phaser.GameObjects.Rectangle;
  titleText: Phaser.GameObjects.Text;
  progressText: Phaser.GameObjects.Text;
  claimBtn: Phaser.GameObjects.Text;
}

/**
 * Hangar / Shop & Daily Missions screen accessible from MenuScene.
 * Responsive across desktop, tablet, portrait phone, and landscape phone viewports.
 */
export class HangarScene extends Phaser.Scene {
  private titleText!: Phaser.GameObjects.Text;
  private coinText!: Phaser.GameObjects.Text;
  private feedbackText!: Phaser.GameObjects.Text;
  private previewTitle!: Phaser.GameObjects.Text;
  private previewDesc!: Phaser.GameObjects.Text;
  private previewShipGraphics!: Phaser.GameObjects.Graphics;
  private backBtn!: Phaser.GameObjects.Text;

  private shipCards: ShipCardUI[] = [];
  private missionRows: MissionRowUI[] = [];
  private inspectedShipId = 'interceptor';
  private resizeHandler!: () => void;

  constructor() {
    super({ key: 'HangarScene' });
  }

  private getActiveProfile(): PlayerProfileData {
    const auth = AuthManager.getInstance();
    if (auth.isLoggedIn() && auth.getOnlineProfile()) {
      return auth.getOnlineProfile()!;
    }
    return ProfileManager.getInstance().getProfile();
  }

  public create(): void {
    const pm = ProfileManager.getInstance();
    this.inspectedShipId = this.getActiveProfile().selectedShipId;
    this.shipCards = [];
    this.missionRows = [];

    this.titleText = this.add
      .text(0, 0, 'HANGAR & MISSIONS', {
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#00e5ff',
        strokeThickness: 3,
      })
      .setOrigin(0, 0.5);

    this.coinText = this.add
      .text(0, 0, '', {
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffd166',
        backgroundColor: '#0b132bcc',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(1, 0.5);

    this.backBtn = this.add
      .text(0, 0, '← MENU', {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#8be9fd',
        backgroundColor: '#0b132bcc',
        padding: { x: 12, y: 7 },
      })
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true });

    this.backBtn.on('pointerdown', () => this.scene.start('MenuScene'));

    this.previewShipGraphics = this.add.graphics();
    this.previewTitle = this.add
      .text(0, 0, '', {
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);
    this.previewDesc = this.add
      .text(0, 0, '', {
        fontSize: '12px',
        color: '#cbd5e1',
        align: 'center',
      })
      .setOrigin(0.5);

    this.feedbackText = this.add
      .text(0, 0, '', {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#00ff88',
        align: 'center',
      })
      .setOrigin(0.5);

    // Create 5 spaceship cards
    for (const ship of pm.getCatalog()) {
      const bg = this.add
        .rectangle(0, 0, 120, 96, 0x0b132b, 0.85)
        .setStrokeStyle(2, ship.colorHex, 0.7)
        .setInteractive({ useHandCursor: true });

      const preview = this.add.graphics();
      drawSpaceshipHull(preview, ship.shape, ship.colorHex);
      preview.setScale(0.45);

      const nameText = this.add
        .text(0, 0, ship.name, {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffffff',
          align: 'center',
        })
        .setOrigin(0.5);

      const statusText = this.add
        .text(0, 0, '', {
          fontSize: '11px',
          color: '#94a3b8',
        })
        .setOrigin(0.5);

      const actionBtn = this.add
        .text(0, 0, '', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#040610',
          backgroundColor: '#00e5ff',
          padding: { x: 8, y: 4 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      bg.on('pointerdown', () => {
        this.inspectedShipId = ship.id;
        this.feedbackText.setText('');
        this.refreshUI();
      });

      actionBtn.on('pointerdown', async () => {
        this.inspectedShipId = ship.id;
        const auth = AuthManager.getInstance();
        const prof = this.getActiveProfile();
        const unlocked = prof.unlockedShips.includes(ship.id);

        if (auth.isLoggedIn()) {
          if (unlocked) {
            const res = await auth.selectShipOnline(ship.id);
            this.feedbackText
              .setText(res.ok ? `Equipped ${ship.name}!` : res.error ?? 'Selection failed')
              .setColor(res.ok ? '#00ff88' : '#ff3d8b');
          } else {
            const res = await auth.purchaseShipOnline(ship.id);
            this.feedbackText
              .setText(
                res.ok
                  ? `Unlocked & Equipped ${ship.name}!`
                  : res.error ?? 'Insufficient coins!'
              )
              .setColor(res.ok ? '#00ff88' : '#ff3d8b');
          }
          this.refreshUI();
          return;
        }

        if (unlocked) {
          const res = pm.equipShip(ship.id);
          if (res.ok) {
            this.feedbackText
              .setText(`Equipped ${ship.name}!`)
              .setColor('#00ff88');
          }
        } else {
          const res = pm.buyShip(ship.id);
          if (res.ok) {
            this.feedbackText
              .setText(`Unlocked & Equipped ${ship.name}!`)
              .setColor('#00ff88');
          } else {
            this.feedbackText
              .setText(res.reason ?? 'Insufficient coins!')
              .setColor('#ff3d8b');
          }
        }
        this.refreshUI();
      });

      this.shipCards.push({
        ship,
        bg,
        preview,
        nameText,
        statusText,
        actionBtn,
      });
    }

    // Create 3 daily mission rows
    for (const mission of this.getActiveProfile().missions) {
      const bg = this.add
        .rectangle(0, 0, 320, 44, 0x0b132b, 0.85)
        .setStrokeStyle(1, 0x4cc9f0, 0.6);

      const titleText = this.add
        .text(0, 0, `${mission.title}: ${mission.description}`, {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffffff',
        })
        .setOrigin(0, 0.5);

      const progressText = this.add
        .text(0, 0, '', {
          fontSize: '11px',
          color: '#8be9fd',
        })
        .setOrigin(0, 0.5);

      const claimBtn = this.add
        .text(0, 0, '', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#040610',
          backgroundColor: '#ffd166',
          padding: { x: 8, y: 4 },
        })
        .setOrigin(1, 0.5)
        .setInteractive({ useHandCursor: true });

      claimBtn.on('pointerdown', async () => {
        const auth = AuthManager.getInstance();
        if (auth.isLoggedIn()) {
          const res = await auth.claimMissionOnline(mission.id);
          this.feedbackText
            .setText(
              res.ok
                ? `Claimed +${res.coinsAwarded ?? 0} coins!`
                : res.error ?? 'Cannot claim yet'
            )
            .setColor(res.ok ? '#ffd166' : '#ff3d8b');
          this.refreshUI();
          return;
        }

        const res = pm.claimMission(mission.id);
        if (res.ok) {
          this.feedbackText
            .setText(`Claimed +${res.coinsAwarded} coins!`)
            .setColor('#ffd166');
        } else {
          this.feedbackText
            .setText(res.reason ?? 'Cannot claim yet')
            .setColor('#ff3d8b');
        }
        this.refreshUI();
      });

      this.missionRows.push({
        mission,
        bg,
        titleText,
        progressText,
        claimBtn,
      });
    }

    this.refreshUI();
    this.layout();
    this.resizeHandler = () => this.layout();
    this.scale.on('resize', this.resizeHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.resizeHandler);
    });
  }

  private refreshUI(): void {
    const pm = ProfileManager.getInstance();
    const profile = this.getActiveProfile();

    this.coinText.setText(`COINS: ${profile.coins}`);

    const inspected =
      pm.getCatalog().find((s) => s.id === this.inspectedShipId) ??
      pm.getCatalog()[0];
    drawSpaceshipHull(
      this.previewShipGraphics,
      inspected.shape,
      inspected.colorHex
    );
    this.previewTitle.setText(inspected.name);
    this.previewDesc.setText(`${inspected.description} (Cosmetic Only)`);

    for (const card of this.shipCards) {
      const unlocked = profile.unlockedShips.includes(card.ship.id);
      const equipped = profile.selectedShipId === card.ship.id;
      const isInspected = this.inspectedShipId === card.ship.id;

      card.bg.setStrokeStyle(
        isInspected ? 3 : 1.5,
        equipped ? 0x00ff88 : card.ship.colorHex,
        isInspected ? 1 : 0.65
      );

      if (equipped) {
        card.statusText.setText('EQUIPPED').setColor('#00ff88');
        card.actionBtn
          .setText('ACTIVE')
          .setBackgroundColor('#1e293b')
          .setColor('#94a3b8');
      } else if (unlocked) {
        card.statusText.setText('UNLOCKED').setColor('#8be9fd');
        card.actionBtn
          .setText('SELECT')
          .setBackgroundColor('#00e5ff')
          .setColor('#040610');
      } else {
        card.statusText.setText(`${card.ship.cost} COINS`).setColor('#ffd166');
        const canAfford = profile.coins >= card.ship.cost;
        card.actionBtn
          .setText(`BUY`)
          .setBackgroundColor(canAfford ? '#ffd166' : '#334155')
          .setColor(canAfford ? '#040610' : '#94a3b8');
      }
    }

    profile.missions.forEach((m, idx) => {
      const row = this.missionRows[idx];
      if (!row) return;
      row.progressText.setText(
        `${Math.min(m.progress, m.target)} / ${m.target}  •  +${m.rewardCoins}c`
      );
      if (m.claimed) {
        row.claimBtn
          .setText('CLAIMED')
          .setBackgroundColor('#1e293b')
          .setColor('#94a3b8');
      } else if (m.progress >= m.target) {
        row.claimBtn
          .setText('CLAIM')
          .setBackgroundColor('#00ff88')
          .setColor('#040610');
      } else {
        row.claimBtn
          .setText('IN PROGRESS')
          .setBackgroundColor('#334155')
          .setColor('#cbd5e1');
      }
    });
  }

  private layout(): void {
    const { width, height } = this.scale;
    const safe = getSafeInsets();
    const cx = width * 0.5;
    const compact = width < 640;
    const shortLandscape = isLandscapePhone(this);

    const topY = safe.top + 22;
    this.backBtn.setPosition(safe.left + 12, topY);
    this.coinText
      .setFontSize(compact || shortLandscape ? '13px' : '16px')
      .setPosition(width - safe.right - 12, topY);

    if (compact && !shortLandscape) {
      this.titleText
        .setOrigin(0.5, 0.5)
        .setFontSize('20px')
        .setPosition(cx, topY + 34);
    } else {
      this.titleText
        .setOrigin(0, 0.5)
        .setFontSize(shortLandscape ? '17px' : '26px')
        .setPosition(safe.left + 110, topY);
    }

    if (shortLandscape) {
      // Compact side-by-side layout for 844x390 landscape phone
      this.previewShipGraphics.setPosition(width * 0.16, height * 0.36).setScale(0.9);
      this.previewTitle.setFontSize('14px').setPosition(width * 0.16, height * 0.56);
      this.previewDesc
        .setFontSize('10px')
        .setWordWrapWidth(width * 0.28)
        .setPosition(width * 0.16, height * 0.68);
      this.feedbackText.setPosition(width * 0.16, height - safe.bottom - 18);

      const cardsAreaW = width * 0.64;
      const cardGap = 6;
      const cardW = Math.floor((cardsAreaW - cardGap * 4) / 5);
      const cardH = 104;
      const startX = width * 0.34 + cardW * 0.5;
      const cardY = height * 0.34;

      this.shipCards.forEach((c, i) => {
        const x = startX + i * (cardW + cardGap);
        c.bg.setSize(cardW, cardH).setPosition(x, cardY);
        c.preview.setPosition(x, cardY - 24).setScale(0.38);
        c.nameText.setFontSize('10px').setWordWrapWidth(cardW - 6).setPosition(x, cardY + 2);
        c.statusText.setFontSize('9px').setPosition(x, cardY + 20);
        c.actionBtn.setFontSize('10px').setPosition(x, cardY + 37);
      });

      const mW = cardsAreaW;
      const mX = width * 0.34 + mW * 0.5;
      this.missionRows.forEach((r, i) => {
        const y = height * 0.62 + i * 40;
        r.bg.setSize(mW, 34).setPosition(mX, y);
        r.titleText
          .setFontSize('11px')
          .setWordWrapWidth(mW - 116)
          .setPosition(mX - mW * 0.5 + 10, y - 6);
        r.progressText.setFontSize('10px').setPosition(mX - mW * 0.5 + 10, y + 8);
        r.claimBtn.setFontSize('10px').setPosition(mX + mW * 0.5 - 8, y);
      });
      return;
    }

    // Standard portrait / tablet / desktop layout
    const previewY = safe.top + (compact ? 114 : 112);
    this.previewShipGraphics.setPosition(cx, previewY).setScale(compact ? 0.95 : 1.2);
    this.previewTitle.setFontSize(compact ? '16px' : '20px').setPosition(cx, previewY + 46);
    this.previewDesc
      .setFontSize(compact ? '11px' : '13px')
      .setWordWrapWidth(width - 36)
      .setPosition(cx, previewY + 68);
    this.feedbackText.setPosition(cx, previewY + 90);

    const totalW = Math.min(820, width - safe.left - safe.right - 20);
    const cols = compact ? 3 : 5;
    const gap = compact ? 6 : 10;
    const cardW = Math.floor((totalW - gap * (cols - 1)) / cols);
    const cardH = compact ? 104 : 118;
    const cardsStartY = previewY + (compact ? 156 : 172);

    this.shipCards.forEach((c, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const rowCount = compact ? (row === 0 ? 3 : 2) : 5;
      const rowTotalW = rowCount * cardW + (rowCount - 1) * gap;
      const x = cx - rowTotalW * 0.5 + cardW * 0.5 + col * (cardW + gap);
      const y = cardsStartY + row * (cardH + 8);

      c.bg.setSize(cardW, cardH).setPosition(x, y);
      c.preview.setPosition(x, y - 28).setScale(compact ? 0.38 : 0.48);
      c.nameText
        .setFontSize(compact ? '10px' : '12px')
        .setWordWrapWidth(cardW - 8)
        .setPosition(x, y + 2);
      c.statusText.setFontSize(compact ? '9px' : '11px').setPosition(x, y + 22);
      c.actionBtn.setFontSize(compact ? '10px' : '11px').setPosition(x, y + 40);
    });

    const rowsUsed = compact ? 2 : 1;
    const missionsStartY = cardsStartY + rowsUsed * (cardH + 8) + 26;
    const mW = Math.min(620, width - safe.left - safe.right - 24);
    const mH = compact ? 56 : 48;
    const btnReserveW = compact ? 104 : 120;

    this.missionRows.forEach((r, i) => {
      const y = missionsStartY + i * (mH + 8);
      r.bg.setSize(mW, mH).setPosition(cx, y);
      r.titleText
        .setFontSize(compact ? '11px' : '13px')
        .setWordWrapWidth(mW - btnReserveW - 18)
        .setPosition(cx - mW * 0.5 + 12, y - (compact ? 11 : 9));
      r.progressText
        .setFontSize(compact ? '10px' : '11px')
        .setPosition(cx - mW * 0.5 + 12, y + (compact ? 13 : 9));
      r.claimBtn
        .setFontSize(compact ? '10px' : '11px')
        .setPosition(cx + mW * 0.5 - 10, y);
    });
  }
}
