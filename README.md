# 勇者之路 — 精灵物语

HTML5 Canvas + Java WebSocket 实现的联机冒险游戏。前端负责渲染和输入，Java 服务端负责房间管理和状态同步。

## 项目结构

```
├── index.html          游戏入口
├── js/
│   ├── main.js         启动入口
│   ├── game.js         游戏主循环
│   ├── entity.js       实体系统（玩家/敌人/NPC）
│   ├── level.js        关卡地图
│   ├── scene.js        场景管理（菜单/战斗/剧情）
│   ├── renderer.js     Canvas 渲染器
│   ├── collision.js    碰撞检测
│   ├── input.js        键盘输入
│   ├── network.js      WebSocket 客户端通信
│   └── sound.js        音效管理
├── src/
│   └── GameServer.java Java WebSocket 联机服务器
├── resources/          游戏资源配置
├── *.png               游戏图片素材
└── start-server.bat    服务器启动脚本（Windows）
```

## 技术栈

| 技术 | 用途 |
|------|------|
| HTML5 Canvas | 游戏画面渲染 |
| 原生 JavaScript | 游戏逻辑、实体系统、场景管理 |
| Java (零依赖) | WebSocket 服务器，房间管理、状态同步 |

## 运行方式

### 启动服务器

需要 JDK 8+，双击 `start-server.bat` 或手动编译运行：

```bash
javac -encoding UTF-8 src/GameServer.java -d out
java -cp out GameServer
```

服务器默认监听端口 `9000`。

### 打开游戏

浏览器打开 `index.html`，支持单人模式和双人联机模式。

## 联机说明

- 服务器支持创建/加入房间，最多 2 人同屏
- 房主为权威端，负责游戏逻辑计算
- 客户端通过 WebSocket 发送输入，接收状态同步
