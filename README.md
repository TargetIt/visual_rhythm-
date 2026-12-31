# Visual Rhythm · 节奏街机

[打开手机网页版](https://targetit.github.io/visual_rhythm-/) · [查看二维码](doc/visual-rhythm-qr.png) · [微信版说明](README_RHYTHM.md)

<a href="https://targetit.github.io/visual_rhythm-/"><img src="doc/visual-rhythm-qr.png" alt="扫码进入 Visual Rhythm" width="172"></a>

## 演奏

1. 选一套节奏，调节速度（50–200 BPM），选择经典、电子或像素鼓组。点「试听」可以听两个小节。
2. 点「开始游戏」。倒数四拍后，音符中心到达白线时轻触对应轨道或底部按键。并排音符需要同时按。电脑可用 A、S、D、F，空格暂停。
3. 每局八小节。相差不超过 50 毫秒为 PERFECT，不超过 100 毫秒为 GOOD。每次连击加成 10%，最高三倍。命中率为命中的音符数除以总音符数。
4. 右上角设置可以调整音量、节拍器、跟拍鼓声和延迟。耳机有延迟时，打开校准，跟提示音敲击八次。正值会让画面和判定窗口一起延后。
5. 点「自制谱面」编辑一小节。每格按强、弱、空循环。保存后选中谱面，再按一次可以修改或删除。

首次在线打开并完成缓存后，可断网重开。手机浏览器菜单支持时，可选择「添加到主屏幕」。设置、自制谱面及最近 100 局成绩保存在当前浏览器，清除站点数据会删除记录。

## 本地开发

需要 Node.js 22.12 或更高版本。没有第三方运行时依赖。使用 Python 3 提供本地静态服务。

```sh
node --test tests/*.test.mjs
node scripts/build-web.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

打开 <http://127.0.0.1:8080/>。修改源文件后重新构建并刷新。上线使用 HTTPS，离线功能依赖 Service Worker。

- `web/` 包含浏览器入口、像素画、演奏界面、打击音色和谱面编辑器。
- `web/js/engine.js` 负责生成时间序列和判定。网页版谱面采用 4/4 拍，每拍四格，每小节 16 格。每轨循环，`X` 为强音，`x` 为弱音，`-` 为空拍。
- `web/js/transport.js` 和 `web/js/game.js` 使用 Web Audio 时钟。首拍时间为零，音符位置和命中判定都以秒计算。
- 根目录的 `rhythm-patterns.json` 由两个版本共用。微信版入口仍为 `game.js`，原有代码在 `js/`。
- `.github/workflows/pages.yml` 在推送到 `main` 时运行测试，构建后只发布 `dist/` 中的网页资源与节奏库。也可以在 Actions 中手动运行。

<details>
<summary>微信小游戏原始模板说明</summary>

# 示例游戏

示例相关说明查阅[新手教程](https://developers.weixin.qq.com/minigame/dev/guide/develop/start.html)

## 源码目录介绍

```
├── audio                                      // 音频资源
├── images                                     // 图片资源
├── js
│   ├── base
│   │   ├── animation.js                       // 帧动画的简易实现
│   │   ├── pool.js                            // 对象池的简易实现
│   │   └── sprite.js                          // 游戏基本元素精灵类
│   ├── libs
│   │   └── tinyemitter.js                     // 事件监听和触发
│   ├── npc
│   │   └── enemy.js                           // 敌机类
│   ├── player
│   │   ├── bullet.js                          // 子弹类
│   │   └── index.js                           // 玩家类
│   ├── runtime
│   │   ├── background.js                      // 背景类
│   │   ├── gameinfo.js                        // 用于展示分数和结算界面
│   │   └── music.js                           // 全局音效管理器
│   ├── databus.js                             // 管控游戏状态
│   ├── main.js                                // 游戏入口主函数
│   └── render.js                              // 基础渲染信息
├── .eslintrc.js                               // 代码规范
├── game.js                                    // 游戏逻辑主入口
├── game.json                                  // 游戏运行时配置
├── project.config.json                        // 项目配置
└── project.private.config.json                // 项目个人配置
```

</details>
