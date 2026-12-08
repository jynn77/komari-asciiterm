# komari-asciiterm

一个全字符终端风格的 [Komari](https://github.com/komari-monitor/komari) 主题，视觉参考 [xiao.sh](https://xiao.sh/)。

## 特性

- 全字符终端界面：块字标题、框线面板、字符进度条、迷你走势图
- **全字符模式**（默认开启）：内容与水面共用同一张字符网格，字符绕开文字流动、面板框线由字符绘制、节点状态染色周围字符；可在设置中关闭回到卡片式面板
- xiao.sh 同款灵鲤水面背景：Worley 噪声水面、游动尾流、点击追逐
- 三网延迟字符网格：`·` 无数据、`░` <100ms、`▒` 100–250ms、`▓` ≥250ms、`█` 超时，支持 1 / 6 / 24 小时
- 节点详情：系统、资源、网络、套餐与延迟面板
- 实时数据：Komari `/api/nodes` + `/api/clients` WebSocket，断线自动重连与轮询兜底
- 键盘操作：`↑↓` 选择节点，`Enter` 打开，`Esc` 返回
- 窄屏自动精简表格列（900px / 560px），无需横向滚动
- 深色 CRT 扫描线与暗角效果，可在后台单独关闭

## 两种渲染方式

| | 面板模式 | 全字符模式（默认） |
| --- | --- | --- |
| 背景 | 水面压暗为壁纸（0.38 不透明度） | 水面与内容同层（0.86），共用同一字符网格 |
| 面板 | 半透明实底 + CSS 边框 | 无实底，框线由 `┌─┐│└┘` 字符绘制 |
| 文字与字符 | 文字盖在字符上 | 字符绕开文字，文字周围留出让位通道 |
| 数据关联 | 无 | 节点在线状态与 CPU 负载给周围字符染色 |
| 表格列 | 按像素布局 | 按 `ch` 字符单元对齐 |

切换方式：

- 后台主题设置 → 背景 → **全字符模式**（默认开启，关闭即回到面板模式）
- 预览时用 URL 参数：`?demo=1&settings={"char_mode":false}` 关闭全字符模式

全字符模式的实现参考了 xiao.sh 的做法：用 `TreeWalker` + `Range.getClientRects()` 把每个词的像素矩形换算成字符网格坐标，标记占位并在左右膨胀出一圈 halo，绘制时让水面字符跳过占位格子。DOM 变化由 `MutationObserver` 触发重算，并节流到最多 90ms 一次。

## 安装

在 Komari 管理后台的主题管理中导入 Release 中的 ZIP，或使用仓库地址导入：

```text
https://github.com/jynn77/komari-asciiterm
```

## 设置

| 键 | 默认值 | 说明 |
| --- | --- | --- |
| `site_title` | `komari-asciiterm · TERMINAL` | 终端标题，留空则显示站点名称 |
| `show_summary` | 开 | 顶部总览：在线数、总网速、总流量、连接状态 |
| `footer` | 空 | 底部状态栏文字 |
| `show_price` | 开 | 详情页价格、付款周期与到期时间 |
| `show_ping` | 开 | 详情页三网延迟网格与丢包率（需后台配置延迟监控任务） |
| `ping_hours` | `1` | 延迟范围 `1` / `6` / `24` 小时 |
| `char_mode` | 开 | 全字符模式：内容与字符共用同一网格，字符绕开文字流动；关闭回到面板模式 |
| `pond` | 开 | xiao.sh 同款字符水面与锦鲤，关闭后为纯终端黑底 |
| `crt` | 开 | 扫描线与暗角效果，关闭后画面更清晰 |
| `koi_follow` | 开 | 点击水面任意位置，灵鲤游向该点 |

## 开发

```bash
npm install
npm run dev
```

开发服务器默认代理 `http://127.0.0.1:9911`，可通过环境变量指定：

```bash
KOMARI_HUB=https://your-komari.example npm run dev
```

无后端预览（内置示例节点、历史走势与三网延迟，不请求任何 `/api`）：

```text
http://localhost:5173/?demo=1
```

可用 `?settings=` 覆盖任意设置，便于逐项预览（值为 JSON 对象）：

```text
http://localhost:5173/?demo=1&settings={"crt":false,"pond":false,"ping_hours":"6"}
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
