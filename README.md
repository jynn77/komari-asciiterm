# komari-asciiterm

一个全字符终端风格的 [Komari](https://github.com/komari-monitor/komari) 主题，视觉参考 [xiao.sh](https://xiao.sh/)。

## 特性

- 全字符终端界面：块字标题、框线面板、字符进度条、迷你走势图
- xiao.sh 同款灵鲤水面背景：Worley 噪声水面、游动尾流、点击追逐
- 三网延迟字符网格：`░ ▒ ▓ █` 表示延迟档位，支持 1 / 6 / 24 小时
- 节点详情：系统、资源、网络、套餐与延迟面板
- 实时数据：Komari `/api/nodes` + `/api/clients` WebSocket，断线自动重连与轮询兜底
- 键盘操作：`↑↓` 选择节点，`Enter` 打开，`Esc` 返回
- 深色 CRT 扫描线与暗角效果

## 安装

在 Komari 管理后台的主题管理中导入 Release 中的 ZIP，或使用仓库地址导入：

```text
https://github.com/jynn77/komari-asciiterm
```

## 开发

```bash
npm install
npm run dev
```

开发服务器默认代理 `http://127.0.0.1:9911`，可通过环境变量指定：

```bash
KOMARI_HUB=https://your-komari.example npm run dev
```

无后端预览：

```text
http://localhost:5173/?demo=1
```

## 构建与打包

```bash
npm run lint
npm test
npm run pack:komari
```

打包产物为 `komari-asciiterm-theme.zip`，ZIP 根目录包含 `komari-theme.json`、`preview.png` 和 `dist/`。

## 致谢

- 视觉参考：[xiao.sh](https://xiao.sh/)
- 灵鲤与水面引擎：[i098/ascii-koi](https://github.com/i098/ascii-koi) 与 [i098/ascii-pond](https://github.com/i098/ascii-pond)，Apache-2.0，已 vendor 到 `src/vendor/ascii-koi/`
- Komari 数据适配层在本作者的 `komari-glyphscape` 项目基础上复用

## 许可证

本项目采用 MIT License。`src/vendor/ascii-koi/` 遵循其上游 Apache-2.0 许可证。
