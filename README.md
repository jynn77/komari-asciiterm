# komari-asciiterm

一个全字符终端风格的 [Komari](https://github.com/komari-monitor/komari) 主题，视觉参考 [xiao.sh](https://xiao.sh/)。

![komari-asciiterm 主题预览](preview.png)

## 特性

- 全字符终端界面：块字标题、框线面板、`▆` 字符进度条（负载配色 绿 → 蓝 → 黄 → 红 四档）、迷你走势图
- **全字符模式**（默认开启）：内容与水面共用同一张字符网格，字符绕开文字流动、面板框线由字符绘制、节点状态染色周围字符；可在设置中关闭回到卡片式面板
- **节点地图地球**：正交投影 + 字符点阵画出大陆（可切换线状图纸画法），节点按国家聚簇标在球面上，两侧国家码用虚线引线牵到标记，可单独关掉；自动缓慢自转，拖动可换视角。概览页与 `SYSTEM SUMMARY` 左右并排
- xiao.sh 同款灵鲤水面背景：Worley 噪声水面、游动尾流、点击追逐；锦鲤按原色绘制，不压暗
- 三网延迟字符网格：`·` 无数据、`▂` <100ms、`▃` 100–250ms、`▄` ≥250ms、`▅` 超时，只用下缘方块的高度，读数是一条细线而不是一堵实心墙；颜色与资源占比同一套规则（绿 → 蓝 → 黄 → 红），支持 1 / 6 / 24 小时
- 节点详情：系统、资源、网络、套餐与延迟面板
- 实时数据：Komari `/api/nodes` + `/api/clients` WebSocket，断线自动重连与轮询兜底
- 键盘操作：`↑↓` 选择节点，`Enter` 打开，`Esc` 返回；底部状态栏吸附在窗口最下沿，不随内容长短浮动
- 窄屏自动精简表格列（900px / 560px），无需横向滚动
- 节点列表：列按 `REG NODE → CPU / MEM / DISK → NET → UP TIME` 分组，宽屏下余量只分给组间；支持排序 `default`（与后台一致的权重顺序，在线优先）/ `name`（拼音）/ `reg`（国家），点同一键切换正逆序。`/api/nodes` 本身按数据库顺序返回，所以默认排序在前端按 `weight` 重算，才和后台列表一致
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
| `bg_mode` | `pond` | 背景：`pond` 字符灵鲤水面 / `waves` 条纹波浪丝带（换掉水面，不叠加） |
| `pond` | 开 | xiao.sh 同款字符水面与锦鲤，关闭后为纯终端黑底 |
| `waves_layout` | `helix` | 波浪主线：`helix` 双股反向缠绕 / `ribbon` 原始单股丝带 |
| `waves_palette` | `greenCyanBlue` | 波浪配色：`greenCyanBlue` / `jadeInk` / `violet` / `lavender` / `ember` / `ice` |
| `waves_ramp` | `minimal` | 波浪字符梯度（暗→亮）：`minimal` / `dots` / `classic` / `fine` / `round` / `blocks` / `wave` / `mixed` |
| `waves_mirror` / `waves_wires` / `waves_grain` / `waves_turns` / `waves_radius` / `waves_speed` / `waves_hover` | — | 波浪镜像、丝数、粒度、圈数、螺径、速度、鼠标搅动 |
| `globe` | 开 | 节点地图地球：按国家聚簇标出节点，拖动旋转视角；关闭后不显示该面板 |
| `globe_style` | `dots` | 地球样式：`dots` 字符点阵星球（陆地实心填充）/ `lines` 线状图纸地球（经纬网格 + 海岸线） |
| `globe_leaders` | 开 | 标签引线：球体两侧标出国家码并用虚线引线连到节点；关闭后球体更大、画面更干净 |
| `crt` | 开 | 扫描线与暗角效果，关闭后画面更清晰（快捷键 `r` 随时开关） |
| `koi_follow` | 开 | 点击水面任意位置，灵鲤游向该点 |

### 快捷键

| 键 | 作用 |
| --- | --- |
| `p` | 开/关 auto 配色（跟随系统）；退出 auto 时固定当前实际配色 |
| `d` | 直接切换深/浅色，并退出 auto |
| `r` | 开关 CRT 扫描线 |
| `b` | 隐藏入口：波浪背景（`bg_mode=waves`）下呼出/关闭背景设置面板（主线、配色、字符、镜像、丝数等实时可调） |
| `↑` `↓` / `Enter` / `Esc` | 选择节点 / 打开详情 / 返回 |

`p` / `d` / `r` 只改本次会话的显示，不改后台主题设置，刷新后恢复为设置值。
`b` 面板里的波浪参数会自动保存在本机浏览器，刷新后仍生效，且不会改动后台主题设置；`?settings=` 预览参数优先级最高，仅当次生效。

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

## 节点地图地球

首页 `NODE GLOBE` 面板里的球体是**字符画出来的**，两种画法共用同一套正交投影与图层缓冲。面板与 `SYSTEM SUMMARY` 左右并排：球的高度决定了整行的高度，摘要那边排成两列键值对（名称靠左、数值紧随其后），左右两端各留出空档，两端都不会顶到面板框线上。

| `globe_style` | 画法 | 用到的字符 |
| --- | --- | --- |
| `dots`（默认） | 字符点阵星球：陆地实心填充 | `•` 陆地 / `.` 网格 / `●` `○` 节点 |
| `lines` | 线状图纸地球：30° 经纬网 + 海岸线 | `·` 网格 / `·` 海岸线 / `●` `○` 节点 |

两种画法都能挂标签引线（`globe_leaders`，默认开）：每个地区一个两位国家码，用折线虚点引线从球面上的标记牵到球缘外的标签；关掉后引线槽让给球体，球会明显变大。

标签默认对齐标记所在的纬度，靠得太近时才上下让位——引线因此是一小段水平虚线，而不是横贯球面的梯子。

线状图纸是照着蓝图主题的 `line-grid` 做法画的：球缘一圈点勾出球体，经纬网每 30° 一条，海岸线按轮廓顶点逐段投影连成细线。点阵样式则是把大陆按 1° 陆海位图铺满，并在标记周围点亮一圈光晕。

几个实现要点：

- **线要逐格走**。海岸线用 Bresenham 在字符格之间连线；按 0.45 格采样再取整，斜线会把线两侧的格子都点亮，一条单线立刻变成两格粗的涂抹。
- **陆地改成填时反过来做**。`dots` 每帧对多边形做点在多边形内测试太慢，跨日期变更线的大陆还需要裁剪，所以改成「屏幕坐标 → 经纬度 → 查表」：多边形先按经度解缠（相邻顶点差超过 180° 就平移 ±360°），再用扫描线打进 1° 位图。
- **子网格**。球用自己的 1/2 × 1/4 字符格（约 4.2 × 4.75 px），比页面网格细，接近正方形，点阵才均匀。
- **字号分级**。海岸线和网格同形，但放大两号（7px vs 5px）——同一颗 1px 的点在手臂距离外会化掉，用 `•` 又会糊成一片，一线一档刚好。
- **画布按球裁**。球的大小由面板高度决定，不由宽度决定；画布再宽也只是球两侧的空白。所以列数按「球直径 + 两侧标签槽」算出上限，剩下的交给 flex 居中。
- **不产生垃圾**。图层缓冲与标签池在实例上复用，每帧只做 `fill(0)` 和覆写；自转 15 fps，标签页隐藏时暂停。

数据来源：[jacob-bytes/komari-theme-blueprint](https://github.com/jacob-bytes/komari-theme-blueprint) 的地图设计思路，世界轮廓来自其 vendor 的 [Komari-line-grid](https://github.com/DeterminantMatrix/Komari-line-grid)（MIT），国家中心坐标同样出自 blueprint（MIT）。

## 致谢

- 视觉参考：[xiao.sh](https://xiao.sh/)
- 地图地球的设计参考：[jacob-bytes/komari-theme-blueprint](https://github.com/jacob-bytes/komari-theme-blueprint)，世界轮廓数据经 [Komari-line-grid](https://github.com/DeterminantMatrix/Komari-line-grid)（MIT）
- 灵鲤与水面引擎：[i098/ascii-koi](https://github.com/i098/ascii-koi) 与 [i098/ascii-pond](https://github.com/i098/ascii-pond)，Apache-2.0，已 vendor 到 `src/vendor/ascii-koi/`
- Komari 数据适配层在本作者的 `komari-glyphscape` 项目基础上复用

## 许可证

本项目采用 MIT License。`src/vendor/ascii-koi/` 遵循其上游 Apache-2.0 许可证；`src/vendor/globe/` 沿用上游 MIT 许可证。
