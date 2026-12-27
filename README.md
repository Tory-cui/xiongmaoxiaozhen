# 金碧正街 · 山城器物奇遇

> 3D 夜市剧情游戏 + 传统器物定制子系统（`subsystem-3d-craft`），FastAPI + Three.js，本地依赖零外网（画师联机小游戏除外）。

## 当前版本速览（2026-12 整合版）

| 模块 | 内容 |
| --- | --- |
| 夜市场景 | 程序化山城石阶街、深蓝紫星空 2540 星辰、月亮与定时烟花、火国朱红描金灯光、远山楼阁、夜市路人/小孩/猫狗 |
| 角色 | 果冻体苹果球角色（参考《果宝特攻》陆小果结构）：头身一体、果梗叶片与红波点头巾、浓眉大眼、球面贴花轻薄喜庆服饰 |
| 动作 | 带惯性的弹性步态、皮球式跳跃、贴地前滚翻、Web Audio 程序化音效、软避让与近镜头淡出防卡视野 |
| 演出 | 对话符文环特效、四机位电影运镜与黑边、打字机对话条 |
| 主线 | 4 位 NPC：象棋 / 羊了个羊双关卡 / 说书人剧情 / **画师「热梗你画我猜」**（联机小游戏，通过同源 iframe + postMessage 接入） |
| 器物 | 两步择器敷彩、9 色分部位搭配、一键导出 STL |

### 快速启动

```bash
pip install -r requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

浏览器打开 **http://127.0.0.1:8000/game/** 进入游戏；**http://127.0.0.1:8000/** 是独立的器物敷彩页面。

### 操作

| 按键 | 作用 |
| --- | --- |
| `W A S D` / 方向键 | 行走 |
| 鼠标拖拽 / 滚轮 | 环视（可抬头望月） / 镜头远近 |
| `空格` / `R` | 皮球跳跃 / 贴地前滚翻 |
| `Shift` / `M` / `V` | 疾行 / 音效开关 / 观景自由视角 |
| `E` | 靠近 NPC 对话，选「来一局热梗你画我猜」进入画师摊位 |

> 画师摊位的小游戏为联机版，需联网加载云 SDK 与房间服务；其余场景与角色完全本地运行。

---

## 原始设计说明（3D 器物定制子系统）

本模块是【跨地域传统器物审美采集与文化传播系统】中的**制造交互子系统**：
向不同地区用户展示两款中国传统文创器物，支持匿名审美选择采集与实物 3D 打印验证。

- **用户可见界面极简、两步流程**：打开页面先「壹 择器」，只展示川渝熊猫手环与荆楚神龙项链两款器物卡片；点选后进入「贰 敷彩」，**一次只显示一款** 3D 模型（默认中性灰模 / 可恢复固定白色），支持拖拽旋转、滚轮缩放、**分部位多色搭配**（每款 4 个部位，可分别选 9 款中国传统色，也可「一键搭配」），以及一个「一键导出 STL」按钮（系统保存窗口自选文件夹 / U 盘）；点「重择器物」可返回第一步。
- **传统山地文化国风视觉**：宣纸底、墨色、朱砂印章、竹青赭木、古金描边；背景 SVG 融入远山、竹枝、古树树干、火焰纹、熊猫与老虎剪影，古朴大气兼具典雅，纯装饰不拦截 3D 操作。
- **后台建模**：Tripo 生成模型 + Blender 清洗归一化并导出白色预览 / STL / 预置 G-code；用户不接触建模工具。
- **技术栈**：FastAPI + SQLite + Three.js（本地依赖，零外网），稳定、开源、广泛，便于后期加入 Agent 文化介绍与数据收集。
> 以下为立项初期的范围说明，游戏部分现已实现，以本文档开头「当前版本速览」为准。

- 立项时计划「游戏部分后续阶段开发」，曾仅预留与主项目通关入口 / 游戏主流程的对接扩展点；现已扩展为完整 3D 夜市剧情游戏。
- 仍不含文化介绍、地区选择、统计看板、Agent、电商与多语言；留给后续接力开发。

---

## 1. 本地启动完整流程

### 环境要求
- Python 3.10+（推荐 3.11 / 3.13）
- 现代浏览器（Chrome / Edge，支持 WebGL 与 ES Module importmap）
- 仅后台替换 Tripo 资产时需要 Blender 与 Tripo API Key（日常演示不需要）：
  - Blender 便携版解压于 `D:\五棵松\Blender\blender.exe`（官方 5.3.1，安装包与过程文件统一放 `D:\五棵松`）
  - Tripo 密钥填在 `backend/.env` 的 `TRIPO_API_KEY`（不提交 Git）；默认走中国站 `https://openapi.tripo3d.com/v3`（国内网络可直连），原始 GLB 与任务回执下载到 `D:\五棵松\tripo_raw`

### 步骤

```bash
# 1) 进入子系统目录
cd subsystem-3d-craft

# 2) 创建并激活虚拟环境（可选但推荐）
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate

# 3) 安装依赖
pip install -r requirements.txt

# 4) 复制环境变量模板（禁止提交 .env；密钥只放这里）
cp backend/.env.example backend/.env
# Windows PowerShell: Copy-Item backend\.env.example backend\.env

# 5) 启动服务（在项目根目录执行）
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

> 若使用 Git Bash 且 `uvicorn` 不在 PATH，用 `python -m uvicorn` 即可。

### 访问入口

| 入口 | 地址 |
| --- | --- |
| 演示页面（先择器、再敷彩，一次只显示一款 3D 模型） | http://127.0.0.1:8000/ |
| **金碧正街 3D 剧情游戏（主线先行版）** | **http://127.0.0.1:8000/game/** |
| **接口文档（Swagger UI）** | **http://127.0.0.1:8000/docs** |
| ReDoc 文档 | http://127.0.0.1:8000/redoc |
| OpenAPI JSON | http://127.0.0.1:8000/openapi.json |
| SQLite 数据库 | `backend/data/craft.db`（首次启动自动创建） |

### 两款器物与后台 Tripo 建模提示词

提示词原文存于 `backend/model_config.json` 的 `tripo_prompt` 字段，供 AIPing 后续文化讲解复用。

| 器物 ID | 展示名称 | Tripo 建模描述提示词 |
| --- | --- | --- |
| `chuanyu_bracelet` | 川渝熊猫手环 | 川渝熊猫手环：外圈带有浓郁的川渝风格传统悬浮纹路，内圈带有密集川渝特色纹路，外圈有熊猫为主体吉祥物，搭载火焰元素，结合川渝传统和现代元素，炫酷时尚。尺寸要求：手环厚度1厘米，内圈直径18厘米。 |
| `jingchu_pendant` | 荆楚神龙项链 | 荆楚神龙项链：以水系元素为主，外圈是荆楚传统风格的水系神龙图样，内圈带有传统波浪花纹，核心加一把越王勾践剑，只做项链吊坠部分，优雅厚重。造型与尺寸要求：吊坠整体做成大型水滴状，大概体积为20立方厘米，仅制作吊坠不含链条。 |

### Tripo + Blender 后台资产管线

当前 `assets/models/` 下已替换为 **Tripo 真实生成、经 Blender 5.3.1 处理的资产**：川渝熊猫手环 384,028 面、荆楚神龙项链 323,218 面；原始 Tripo GLB 备份在 `D:\五棵松\tripo_raw`。两款均为固定白色材质、无贴图，前端灰模与 9 色 DIY 正常。

后台建模有两种入口（均产出相同标准三件资产）：

**入口 A：Tripo Studio 网页版免费积分（当前采用）** — 在 https://studio.tripo3d.com 按上表提示词生成并下载 GLB，命名为 `chuanyu_bracelet.glb` / `jingchu_pendant.glb` 放入 `D:\五棵松\tripo_raw`，再执行：

```bash
"D:/五棵松/Blender/blender.exe" -b -P assets/models/tripo_blender_pipeline.py -- chuanyu_bracelet "D:/五棵松/tripo_raw/chuanyu_bracelet.glb"
"D:/五棵松/Blender/blender.exe" -b -P assets/models/tripo_blender_pipeline.py -- jingchu_pendant "D:/五棵松/tripo_raw/jingchu_pendant.glb"
```

**入口 B：Tripo 官方 v3 API（需 API 余额，可在 `backend/.env` 配 `TRIPO_API_KEY`）**：

```bash
python assets/models/tripo_generate.py --check              # 校验密钥与账户余额（不扣费）
python assets/models/tripo_generate.py --dry-run --all      # 预览将提交的提示词（不扣费）
python assets/models/tripo_generate.py --all                # 生成两款器物 + 自动跑 Blender 转换
python assets/models/tripo_generate.py --model jingchu_pendant  # 只重做单款器物
```

脚本读取 `model_config.json` 的 `tripo_prompt`，提交 `text-to-model` 任务、轮询进度、把原始 GLB 与任务回执下载到 `D:\五棵松\tripo_raw`，随后调用 `D:\五棵松\Blender\blender.exe` 覆盖标准三件资产。

若已有 Tripo 生成的 GLB，也可单独执行 Blender 后台脚本：

```bash
"D:/五棵松/Blender/blender.exe" -b -P assets/models/tripo_blender_pipeline.py -- chuanyu_bracelet path/to/tripo_panda.glb
"D:/五棵松/Blender/blender.exe" -b -P assets/models/tripo_blender_pipeline.py -- jingchu_pendant path/to/tripo_dragon.glb
```

Blender 脚本自动完成：导入 Tripo GLB → 合并网格 → 按包围盒自动校正正面朝向（最薄轴朝相机、长轴竖直，兼容 Blender Z-up → glTF Y-up 转换）→ 居中归一化 → 按几何区域分成 4 个白色材质槽 → 导出三件资产：

```
assets/models/chuanyu_bracelet/preview.glb      # Three.js 预览（4 个固定白色材质槽）
assets/models/chuanyu_bracelet/export.stl       # 一键导出 STL（可放入文件夹 / U 盘打印）
assets/models/chuanyu_bracelet/pre_sliced.gcode # 预置占位 G-code
assets/models/jingchu_pendant/preview.glb
assets/models/jingchu_pendant/export.stl
assets/models/jingchu_pendant/pre_sliced.gcode
```

分部位材质槽对应 `model_config.json` 的 `parts`（与 GLB 中 `Part_0_Body` ~ `Part_3_Accent` 一一对应）：
- 川渝熊猫手环：主体环身 / 熊猫与火焰 / 外圈悬浮纹 / 高浮雕点缀
- 荆楚神龙项链：水滴内盘与剑身 / 外圈边框与挂环 / 波浪纹与剑格 / 水系神龙浮雕

前端按槽位独立赋予 9 款传统色；STL 与 G-code 仍为单份无颜色几何体。

替换资产无需改任何业务代码。正式打印前请用切片软件由 `export.stl` 生成对应设备的 G-code 覆盖 `pre_sliced.gcode`。
`assets/models/generate_demo_assets.py` 可在没有 Blender 时重新生成白色演示占位资产。

---

## 2. 目录结构（固定，接力不得挪动）

```
subsystem-3d-craft/
├── backend/
│   ├── main.py              # FastAPI 入口、9 个 REST 接口、白名单与二次确认
│   ├── database.py          # SQLite 表定义（session / event_log / print_job）与 CRUD
│   ├── printer_api.py       # 打印机适配器（接力修改点：OctoPrint / Moonraker / Mock）
│   ├── event_service.py     # 事件埋点服务（接力给数据分析）
│   ├── model_config.json    # 器物配置表、Tripo 提示词、9 款传统色（新增器物只改这里）
│   └── .env.example         # 环境变量模板（.env 禁止提交）
├── frontend/
│   ├── index.html           # 两步国风页面：壹择器 / 贰敷彩、国风 SVG 背景、单画布、一键导出
│   ├── script.js            # 择器卡片、单 Three.js 预览（切换即释放）、分部位 9 色 DIY、导出与事件上报
│   ├── style.css            # 传统山地文化国风样式（宣纸/墨/朱砂/竹青/赭木/古金）
│   └── three/               # 本地 Three.js r160 模块（含 OrbitControls / GLTFLoader）
├── game/                # 金碧正街 3D 剧情游戏（主线先行版，复用本地 Three.js 与本子系统 API）
│   ├── index.html           # 游戏 HUD、对话/小游戏/器物选择权弹窗
│   ├── style.css            # 金碧山水国风 UI
│   ├── scene.js             # 金碧正街街道、柔和人物、第三人称控制器与 NPC 交互
│   ├── story.js             # 剧情文本、线索、任务状态机与 localStorage 存档
│   ├── xiangqi.js           # 简单中国象棋（老陈）
│   ├── sheep.js             # 简易羊了个羊（阿禾）
│   └── main.js              # 装配入口
├── assets/
│   └── models/
│       ├── chuanyu_bracelet/    # preview.glb / export.stl / pre_sliced.gcode
│       ├── jingchu_pendant/     # preview.glb / export.stl / pre_sliced.gcode
│       ├── generate_demo_assets.py    # 白色演示占位资产生成脚本
│       ├── tripo_generate.py          # Tripo v3 API 后台建模 + 下载 + 串联 Blender
│       └── tripo_blender_pipeline.py  # Tripo GLB -> Blender 后台转换脚本
├── tests/
│   └── test_api.py          # 端到端接口自动化测试（辅助目录）
├── README.md                # 本文件：接力文档
├── requirements.txt
└── .gitignore
```

---

## 3. REST 接口清单（契约稳定，勿随意改入参出参）

全部接口在 `/docs` 有完整注释、参数说明与返回示例。
前端当前只使用 `/api/models`、`/api/models/{id}/glb`、`/api/models/{id}/stl`、`/api/events`；打印机接口保留在后端供后期 Agent / OpenDev 调用。

| 方法 | 路径 | 说明 | 关键约束 |
| --- | --- | --- | --- |
| GET | `/api/models` | 获取两款器物、Tripo 提示词与 9 款传统色 | 由 `model_config.json` 驱动 |
| GET | `/api/models/{id}/glb` | 获取白色预览 GLB | 资产白名单 |
| GET | `/api/models/{id}/stl` | 获取导出用预置 STL | 文件名含器物名 + 时间戳；颜色不影响 |
| POST | `/api/printer/connect` | 连接测试 | 可传 `address` / `printer_type` 覆盖；密钥只读 `.env` |
| GET | `/api/printer/status` | 打印机状态/进度/温度 | 同步回写 `print_job` |
| POST | `/api/printer/print` | 下发打印任务 | **必须 `confirm: true`**；仅预置 G-code；需先连接成功 |
| POST | `/api/printer/stop` | 紧急停止 | 独立接口，随时可调用 |
| POST | `/api/events` | 上报行为事件 | 7 种事件类型白名单，不做分析 |
| GET | `/api/print/jobs` | 查询打印任务 | 支持 `session_id` / `model_id` / `limit` 过滤 |

### 关键请求示例

```json
// POST /api/events（前端选色、导出、选择等均上报）
{"session_id": "<uuid>", "event_type": "color_change", "model_id": "chuanyu_bracelet", "color_id": "zhusha", "status": "ok", "consent": false, "region": "CN-SW"}
// 响应: {"ok": true, "event_id": 12, "event_type": "color_change", "consent": false}

// POST /api/printer/print（后期 Agent / OpenDev 调用，前端当前不展示）
{"model_id": "chuanyu_bracelet", "session_id": "<uuid>", "color_id": "zhusha", "confirm": true, "region": "CN-SW"}
// 响应: {"job_id": "<uuid>", "model_id": "...", "status": "printing", "accepted": true, "filename": "pre_sliced.gcode", "message": "..."}
```

> `region` 为可选扩展字段：由 OpenDev 主文化体验前端在地区选择后显式传入（iframe 用 `?region=CN-SW` 或 `window.CRAFT_REGION`），本模块**不通过 IP 推断地区或国籍**。所有 POST 接口均可携带 `region`，会随事件一并入库。
> 9 款传统色 ID：`zhusha` 朱砂、`yanzhi` 胭脂、`tenghuang` 藤黄、`zheshi` 赭石、`shiqing` 石青、`shilv` 石绿、`yuebai` 月白、`dailan` 黛蓝、`xuanmo` 玄墨。

### 数据库表结构（SQLite）

- `session(session_id, created_at, last_seen_at, consent, region)`：随机会话，不含设备标识 / IP。
- `event_log(id, session_id, timestamp, model_id, color_id, event_type, job_id, status, detail, consent, region)`：匿名审美与操作埋点（`region` 供 LongCat 地区偏好分析）。
- `print_job(job_id, session_id, model_id, gcode_path, status, progress, temperature_nozzle, temperature_bed, printer_message, created_at, updated_at)`：打印任务。

---

## 4. 接力分工提示

### OpenDev —— 主文化体验前端与游戏主流程（文化介绍、地区选择、体验流程、解锁入口、游戏通关入口）
- **嵌入方式**：本子系统可独立部署，主项目通过 iframe 嵌入 `http://127.0.0.1:8000/?region=<地区标识>`，或把 `frontend/` 静态资源集成进主站并配置 `window.CRAFT_API_BASE = '<本后端地址>'` / `?api=<本后端地址>`。
- **地区透传**：主体验完成地区选择后，通过 `?region=CN-SW` 或 `window.CRAFT_REGION` 传入地区标识；前端会自动随全部埋点与打印接口上报，无需改本模块代码。
- **体验流程 / 游戏通关入口联动**：轮询 `GET /api/print/jobs` 判断 `status == "completed"`；或通过 `postMessage` 在主项目与 iframe 之间传递通关/解锁状态（扩展点见 `frontend/index.html` 与 `backend/main.py` 顶部 TODO）。游戏部分后续开发，本模块只提供状态与接口，不实现玩法。

### LongCat —— 数据统计分析模块（地区偏好报表、市场策略分析）
- **数据源**：`backend/data/craft.db` 的 `event_log` 表（只读查询即可，WAL 模式支持并发读）。
- **推荐查询**：
  ```sql
  SELECT region, model_id, color_id, COUNT(*) AS cnt
  FROM event_log WHERE event_type IN ('select', 'color_change') AND region IS NOT NULL
  GROUP BY 1,2,3 ORDER BY cnt DESC;
  ```
  或调用 `backend/event_service.py` 的 `query_events(region=...)`。
- **字段语义**：`event_type` 为 `select / color_change / export / printer_connect / print_submit / stop / error`；`region` 由 OpenDev 传入（未选择地区时为 NULL）；`consent` 为布尔预留位，当前恒为 `0`，接入隐私弹窗后需按 `consent = 1` 过滤再统计。
- **隐私边界**：库中无设备唯一标识、无 IP、无国籍推断字段，请勿在分析中引入此类采集。

### AIPing —— 大模型引导 Agent（讲解文化、操作指引、回答用户疑问）
- **文化素材**：`GET /api/models` 返回的 `tripo_prompt` 与 `description` 可作为器物造型讲解输入。
- **Agent 推荐调用顺序**：
  1. `GET /api/models` 获取合法 `model_id` 与 `palette[].id`，校验用户意图中的器物/颜色是否合法；
  2. 如需打印，先 `POST /api/printer/connect` 确认 `connected == true`；
  3. 得到用户明确确认后 `POST /api/printer/print`，**必须带 `confirm: true`**；
  4. `GET /api/printer/status` / `GET /api/print/jobs` 回传进度、温度与状态；
  5. 用户喊停时调用 `POST /api/printer/stop`。
- **颜色说明**：`color_id` 仅用于埋点与对话上下文，Agent 不要声称颜色会改变 STL/G-code。
- **不可绕过**：不接受上传模型、不接受任意 G-code 文件路径，接口层只认 `model_config.json` 白名单。

---

## 5. 扩展清单（在哪里改）

| 扩展需求 | 修改位置 | 说明 |
| --- | --- | --- |
| 增加更多器物 | `backend/model_config.json` + `assets/models/<新id>/` | 追加一条 `models` 记录并放三件资产（含 `tripo_prompt`）；前端与接口自动识别，无需改业务代码 |
| 更换正式 Tripo 模型 | `assets/models/tripo_generate.py` + `assets/models/tripo_blender_pipeline.py` | 在 `backend/.env` 填 `TRIPO_API_KEY` 后执行 `python assets/models/tripo_generate.py --all`，自动调用 Tripo v3 API、下载到 `D:\五棵松\tripo_raw` 并跑 Blender 覆盖三件资产 |
| 接入隐私同意弹窗 | `frontend/index.html` / `script.js` 的 `sendEvent()` + `backend/event_service.py` | 先获取用户 `consent`，再随 `/api/events`、`/api/printer/print` 上报；后端可加同意校验 |
| 接入统计分析后台 | `backend/event_service.py` / `database.py` 的 `get_events()` | 当前只入库不分析；LongCat 可只读连接 SQLite 或导出 CSV，按 `region` 生成地区偏好报表 |
| 对接主项目通关入口 / 游戏主流程 | `backend/main.py` 顶部 TODO、`frontend/index.html` 底部 TODO | OpenDev 通过 `?region=` / `window.CRAFT_REGION` 透传地区；iframe postMessage 或查询 `/api/print/jobs` 联动体验流程、解锁入口与游戏通关 |
| 加入 Agent 文化介绍 | `backend/model_config.json` 的 `tripo_prompt` / `description` + `/api/models` | AIPing 读取器物描述与提示词生成讲解；无需改前端 |
| 增加多语言 | `frontend/script.js` 与 `index.html` 文案 | 抽离 i18n 字典；保持接口 ID 与枚举不变 |
| 更换/新增打印机固件 | `backend/printer_api.py` | 新增 `PrinterAdapter` 子类并在 `create_adapter()` 注册，其他模块零改动 |

代码中统一带 `// TODO: 接力扩展点` 标记，便于检索。

---

## 6. 已知限制

1. 页面采用「先择器、再敷彩」两步流程，一次只渲染一款器物；当前只支持两款固定器物，每款按几何区域划为 4 个可独立上色部位（部位名称见 `model_config.json` 的 `parts`），从 9 款中国传统色中分别配色，另有「一键搭配」和中性「灰模」预览模式（默认灰模便于看浮雕细节，「恢复白色」可回到固定白色资产）；配色仅改前端材质，不影响导出与打印文件，中性灰模/白色在埋点中记为 `color_id = null`，`detail.parts` 记录各部位配色映射。
2. 导出 STL 使用浏览器原生保存对话框（`showSaveFilePicker`）或 `<a download>` 回退；具体文件夹 / U 盘写入路径由操作系统弹窗决定，浏览器不能静默写入指定盘符。
3. `assets/models/` 当前为 Tripo 真实生成资产（经 Blender 统一归一化到最大边 2.0 场景单位并换白色材质）；**实际物理尺寸（手环厚 1 cm / 内圈直径 18 cm、吊坠约 20 cm³）需以实测包围盒在 Blender 或切片软件中按毫米校准后再打印**；如需回退演示占位资产可运行 `generate_demo_assets.py`。
4. 打印机连接/下发/急停接口保留在后端供后期 Agent 与 OpenDev 调用，当前前端界面按演示要求隐藏，不展示打印机配置。
5. 打印机状态轮询间隔 2 秒；OctoPrint/Moonraker 的进度口径由固件决定，mock 模式按 `.env` 的 `PRINTER_MOCK_PROGRESS_STEP` 模拟推进。
6. 事件埋点不做统计与可视化；`consent` 为预留字段，当前恒为 `false`。
7. 本模块不采集 IP、不判定用户地区或国籍；`region` 完全依赖 OpenDev 主文化体验前端显式传入，独立演示时为空。
8. 未做用户鉴权与 HTTPS（定位为本地演示 / 内网黑客松）；上线公网前需由接力方补充鉴权与 TLS。

---

## 7. 测试用例

### 自动化接口测试

```bash
cd subsystem-3d-craft
pytest -q tests/test_api.py
```

覆盖：前端两步国风结构与静态资源禁缓存、器物列表与 9 色板、Tripo 提示词、GLB 白色材质与 STL 文件名时间戳、非法器物 404、连接测试（mock）、未二次确认拒绝打印、合法下发打印、状态/进度/温度回传、急停、事件入库与非法事件拒绝、地区标识透传与按地区过滤、任务查询。

### 手工验收清单（浏览器）

1. 打开 http://127.0.0.1:8000/ → 先进入「壹 择器」，只看见「川渝熊猫手环」「荆楚神龙项链」两张国风线描卡片，此时**没有 3D 画布**。
2. 点任一器物（如「川渝熊猫手环」）→ 进入「贰 敷彩」，页面**只显示这一款**中性灰模 3D 模型（可「恢复白色」回到固定白色资产）；拖拽旋转、滚轮缩放正常。
3. 在「择部位」中点选任一部位（如「熊猫与火焰」），再在「敷传统色」点 9 款传统色中任意一款（如朱砂、石青）→ 仅该部位变色，可给不同部位搭配不同颜色；点「一键搭配」快速套用推荐 4 色方案；点「灰模」或「恢复白色」可整体还原。
4. 点击「重择器物」→ 回到第一步并释放旧 3D 场景；再点「荆楚神龙项链」→ 只显示吊坠一款，之前为手环选的颜色仍然保留。
5. 点击「一键导出 STL」→ 系统保存窗口弹出；文件名形如 `川渝熊猫手环_20261224_220000.stl`；选文件夹 / U 盘保存成功提示。
6. 查询 `backend/data/craft.db` 的 `event_log` → 能看到 `select / color_change / export` 等记录与 `region` 字段。

---

## 8. 故障排查

| 现象 | 排查方法 |
| --- | --- |
| 页面空白 / 模型不显示 | 确认在**项目根目录**执行 `python -m uvicorn backend.main:app --port 8000`；打开浏览器控制台检查 `/style.css`、`/script.js`、`/three/...` 是否 404（后端已在所有 API 路由之后挂载根路径静态目录）；确认 WebGL 可用 |
| 器物列表加载失败 | 浏览器控制台查看 CORS 或 API 地址；独立托管前端时用 `?api=http://127.0.0.1:8000` |
| 前端单独部署时接口 404 | 设置 `window.CRAFT_API_BASE` 或 URL 参数 `?api=<后端地址>`；后端 `CORS_ORIGINS` 加入前端源 |
| 3D 预览空白 | 确认 `assets/models/<id>/preview.glb` 存在且格式合法；浏览器需支持 WebGL 与 importmap；查看控制台 GLTFLoader 报错 |
| Blender 脚本报找不到模块 | 必须用 Blender 内置 Python 执行：`blender -b -P assets/models/tripo_blender_pipeline.py -- <model_id> <glb>`，不要用系统 python |
| Tripo 模型颜色覆盖白色材质失败 | 检查 Blender 脚本是否执行到 `apply_white_material()`；`preview.glb` 的 `baseColorFactor` 应为 `[1,1,1,1]` |
| STL 导出没弹保存窗口 | 非 Chromium 浏览器会回退到 `<a download>`，由浏览器下载设置决定；允许该站点下载即可 |
| OctoPrint 连接 403 | 检查 `.env` 中 `PRINTER_API_KEY` 是否正确；密钥只允许配置在环境变量 |
| Moonraker 连接成功但 Klipper 未连接 | 检查 Klipper 服务状态；`/server/info` 的 `klippy_state` 会在连接消息中提示 |
| 事件未入库 | 检查 `DATABASE_PATH` 指向与写权限；查看 `backend/data/craft.db`；埋点失败不会影响主流程，详情见服务日志 |
| 端口 8000 被占用 | 更换端口：`python -m uvicorn backend.main:app --port 8001`，浏览器访问 8001 |

---

## 9. 交接说明（OpenDev / LongCat / AIPing 速览）

- **OpenDev 嵌入**：把本子系统作为独立服务启动，主项目 iframe 指向 `http://127.0.0.1:8000/?region=<地区标识>`（完成地区选择后传入）；体验流程/解锁入口/游戏通关联动可轮询 `GET /api/print/jobs`（`status == "completed"`）或通过 `postMessage` 约定消息。器物清单来自 `GET /api/models`，新增器物只改 `backend/model_config.json`。
- **LongCat 读取日志**：直接只读 SQLite `backend/data/craft.db` 的 `event_log` 表（或调用 `backend/event_service.query_events(region=...)`），按 `region / event_type / model_id / color_id / timestamp / consent` 生成地区偏好报表与市场策略分析；表内无设备标识与 IP，地区不由 IP 推断。
- **AIPing 调用打印接口**：负责讲解文化、操作指引并解答疑问；可读取 `GET /api/models` 的 `tripo_prompt` 讲解造型；调用打印时先 `POST /api/printer/connect` 确认 `connected=true` → 用户二次确认后 `POST /api/printer/print`（必带 `confirm: true`，只传白名单 `model_id`，不传任意文件路径）→ `GET /api/printer/status` 或 `GET /api/print/jobs` 回传进度/温度/状态 → 必要时 `POST /api/printer/stop`。所有接口契约见 http://127.0.0.1:8000/docs。

---

## 10. Git 仓库约定

- `.env`、`*.db`、`__pycache__/`、`.venv/` 已列入 `.gitignore`，**禁止提交任何密钥与本地数据库**。
- 提交前检查：`git status --short` 中不应出现 `.env` 或 `craft.db`。
- 推送到 GitHub：本地仓库已初始化，首次推送前由负责人添加远端并 push：
  ```bash
  git remote add origin <你的仓库地址>
  git push -u origin main
  ```

---

## 11. 金碧正街 3D 剧情游戏（主线先行版）

访问 **http://127.0.0.1:8000/game/**；无需额外启动服务，由同一后端挂载 `/game` 静态目录，复用 `/three/` 本地 Three.js 与本子系统 `/api/models`、`/api/models/{id}/glb`、`/api/models/{id}/stl`。

### 操作与主线

- **自由第三人称漫游**：`W A S D` / 方向键行走，鼠标拖拽环视，滚轮调整远近，靠近人物按 `E` 或点击底部提示对话；另有「街道导览」可一键走到某位人物附近（不替代自由行走）。
- **街道场景（古朴质感增强版）**：程序化生成重庆金碧正街风格山城石阶街，全部纹理由 Canvas 本地生成、无外部图片依赖——湿润错缝青石板、斑驳灰泥墙（水渍/露砖/墙脚青苔）、竖向老木纹、小青瓦瓦楞、土石草被坡地；建筑含吊脚木柱与斜撑、石砌挡墙、飞檐翘角与吻兽、檐下木椽、雕花窗棂与栏杆、竖排描金招牌、灯笼串与「金碧正街 / 山城器物」牌坊。两侧以黄葛树（板根/气根/分层树冠）、竹丛、石砌花池、三角梅藤蔓、山茶花与草丛密集填满，并补齐连续山坡、后景层叠屋舍与街尾远景，消除画面空白。
- **果冻体角色（整合版）**：所有人物改为参考《果宝特攻》陆小果结构的一体化苹果形果冻球，头身合一；顶部果梗 + 飘动叶片 + 红色波点头巾，浓眉大眼、可眨眼瞳孔、动眉与笑嘴，球面贴花轻薄喜庆围兜与金滚边，短手短脚直接嵌在球上。步态使用带惯性的 tanh 摆肢曲线与三次方落脚缓冲，跳跃为皮球拉伸挤压、翻滚为贴地纯滚动（转角 2π 与球周长严格同步），并配 Web Audio 程序化音效、圆体软避让与近镜头淡出。
- **4 位人物与主线**：

| 人物 | 位置 | 交互 | 奖励 |
| --- | --- | --- | --- |
| 老陈 · 街口棋翁 | 街口 | 简单中国象棋（完整走子规则 + 宽松 AI、提示一步、可重开） | 获胜获得「线索一 · 棋枰纹路」 |
| 阿禾 · 中街摊主 | 中街 | 羊了个羊双关卡（见下），两关独立牌局与独立重开 | 第一关「线索二 · 三合之数」；第二关「线索二 · 叠层之巧」 |
| 柳先生 · 说书人 | 下街 | 三页金碧旧事剧情，听完直接授予「手环与项链的选择权」 | 「线索三」+ 器物选择权 |
| 画师 · 街尾绘者 | 街尾 | 「热梗你画我猜」联机小游戏（`game/draw-guess/`，iframe 内嵌 + postMessage 联动） | 房间码 / 邀请链接，回合答案回显摊位底栏 |

- **羊了个羊双关卡**：
  - 第一关「入门」：3 种纹样 × 3 张 = 9 张、2 层、7 格槽位，撤回 / 重排不限次。
  - 第二关「进阶」：5 种纹样 × 6 张 = 30 张、4 层错落叠压、7 格槽位，撤回 3 次 / 重排 2 次，难度明显提升。
  - 牌面由 `assignSolvableTypes()` 按合法消除序列反向铺设，**保证至少存在一条可通关路径**；两关状态独立，切关不丢进度，「重开本关」仅重置当前关；通关线索分别写入 `localStorage`。
- **随时查看器物选择权**：获得后右上角「器物选择权 · 查看」常亮，点击弹出同域 iframe 加载 `/?region=JINBI_STREET&from=game`，完整复用「先择器 → 再敷彩（9 色分部位搭配）→ 一键导出 STL」流程；线索与解锁状态保存在浏览器 `localStorage`，刷新后仍可随时查看。

### 当前阶段定位与后续刻画

当前版本已跑通主线、完整步行体验、果冻体角色与街尾画师联机小游戏；人物与建筑均为程序化模型（零外部贴图依赖）。后续迭代重点：剧情事件写入 `event_log` 供 LongCat 分析、与主文化体验项目通关解锁联动（见 `game/main.js`、`game/story.js` 顶部 TODO）。
