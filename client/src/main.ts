import Phaser from 'phaser';
import { WorldScene } from './scenes/WorldScene.ts';
import { MenuScene } from './scenes/MenuScene.ts';
import { LobbyScene } from './scenes/LobbyScene.ts';
import { RaceScene } from './scenes/RaceScene.ts';
import { ResultScene } from './scenes/ResultScene.ts';
import { HangarScene } from './scenes/HangarScene.ts';
import { AuthScene } from './scenes/AuthScene.ts';
import { AuthManager } from './services/AuthManager.ts';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  backgroundColor: '#040610',
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  scene: [WorldScene, MenuScene, LobbyScene, RaceScene, ResultScene, HangarScene, AuthScene],
};

void AuthManager.getInstance().initSession();
const game = new Phaser.Game(config);
game.scene.start('MenuScene');
