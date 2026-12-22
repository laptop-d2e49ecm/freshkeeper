# 鲜食管家（FreshKeeper）软件系统设计说明书（SSDS）

**文档元信息**

| 元信息项 | 内容 |
| :--- | :--- |
| 文档名称 | 鲜食管家（FreshKeeper）软件系统设计说明书（SSDS） |
| 项目编号 | FK-2026-001 |
| 文档编号 | XUPTSE.2026.FRESHKEEPER.SSDS-01 |
| 文档版本 | v1.0（SDD 实施蓝图；后续可无缝套入课程官方 SSDS 模板） |
| 编写日期 | 2026-12-15 |
| 上游权威源 | `SRS-01`（`docs/requirements/freshkeeper_srs.md`）、`PDS-01 v1.1`（`docs/requirements/freshkeeper_pds_v1.1.md`）、`AN-02` 领域模型（`20_领域模型.puml`） |
| 下游产出 | 数据库迁移脚本、领域服务与 API 代码、Mobile-First PWA 前端、FR/DC/NFR 自动化验收测试 |

---

## 第1章 设计概述与工程边界（对应课程 8.1）

### 1.1 设计原则：权威源唯一 + 单向派生
本文档严格承接 `SRS-01`（17 条 `FR`、1 条 `NFR`、12 条 `DC`、1 项 `IF-01`）与 `PDS-01 v1.1`（17 个 `PF`、5 个核心页面），回答“系统怎么实现、用什么技术、数据怎么存、如何部署运行”。

严格防范 AI 系统设计的五大风险：
1. **防过度设计**：单人个人生活工具，采用**单体全栈分层架构 + 本地 SQLite（Prisma ORM 抽象）**，不引入微服务、消息队列、Redis 集群或 K8s。
2. **防反向越界**：不修改 SRS/PDS 业务边界——不新增 OCR、电商下单、营养分析、回收站或菜谱采纳态；不输出食品安全结论词（`DC-05`）。
3. **防模式堆砌**：仅在确实存在变化点的 `IF-01` 菜谱建议生成处使用策略/适配器接口（本地规则引擎 + 可选外部大模型），其余模块保持直白清晰的分层服务。
4. **防方案空泛**：每个数据表、索引、接口、状态校验与 NFR 均给出明确约束与可执行的验证手段。

### 1.2 技术选型与形态决策

| 维度 | 选型方案 | 决策依据 |
| :--- | :--- | :--- |
| 应用形态 | **Mobile-First PWA（移动优先 Web App）** | 对齐 `PDS 2.4 / 7.3`“移动优先（兼顾 PC 浏览）”，手机端可“添加到主屏幕”实现全屏底部 Tab 导航体验，PC 端直接浏览器打开演示答辩 |
| 前端与全栈框架 | **Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS** | 单一工程实现页面渲染与 REST API，强类型约束端到端契约，构建与答辩演示零运维成本 |
| ORM 与数据库 | **Prisma ORM + SQLite**（标准 SQL 迁移 + `CHECK` / `FOREIGN KEY` 约束） | 符合个人单机/答辩现场离线运行需求（拓扑复杂度 ≤ 个人运维能力）；业务层通过 Prisma 解耦，未来如需云端多用户部署可平滑切换 PostgreSQL |
| 认证与会话 | 用户名 + 口令（Node `crypto.scrypt` 加盐哈希 + `timingSafeEqual`）+ HMAC-SHA256 签名 `HttpOnly` Cookie | 满足 `FR-01-01`、`NFR-01`、`DC-12`，支持多账户（账户 A / 账户 B）本地注册与严格数据隔离验证 |
| 菜谱建议引擎（`IF-01`） | 双模式适配器：**内置本地家常菜谱规则引擎（默认，离线可用）** + 可选 OpenAI 兼容大模型模式 | 解决 `AN-02 Q-20-07` 与零成本运行要求；输出统一经过 Zod 校验与食品安全禁词过滤器（`DC-05`） |
| 测试框架 | **Vitest**（领域单元测试 + 真实 SQLite 数据库集成测试 + 接口权限隔离测试） | 将 SRS 的 17 条 FR 与 71 条 Gherkin 验收条件转化为可自动执行的测试套件 |

### 1.3 上游待确认项（A-01 / Q-20-02）的设计落位
- **`A-01 / Q-20-06`（未设定提前提醒天数时的默认规则）**：在系统配置常量中定义为 `DEFAULT_REMINDER_ADVANCE_DAYS = 3`，**绝不在用户未主动设定时自动向 `reminder_settings` 表写入记录**，严格保持 `1 : 0..1` 关系（`DC-06`），并在界面明确区分“尚未设定（暂按默认 3 天规则生效）”与“已设定：提前 X 天”。
- **`Q-20-02`（多批次汇总与跨单位口径）**：仅对**名称相同且单位完全一致**的在库未超期批次汇总可用余量；**严禁跨单位自动换算**（如“克”与“把”不互换）。

---

## 第2章 软件体系架构（对应课程 8.3）

### 2.1 C4 架构视图（L1 语境 → L2 容器 → L3 组件）

```mermaid
flowchart TB
    U["独居食材管理者 (移动端 PWA / PC 浏览器)"]
    subgraph System["FreshKeeper 单体全栈系统 (Next.js App Router)"]
        UI["UI 表现层 (src/components & src/app)<br/>4大主视图 + 录入/消耗/修正/删除弹窗"]
        API["REST API 接口层 (src/app/api/*)<br/>鉴权拦截 + Zod 参数校验 + 统一错误映射"]
        BIZ["业务逻辑层 (src/lib/services/*)<br/>Auth / Inventory / Expiry / Consumption / Recipe / Stats"]
        GUARD["合规与安全守卫 (src/lib/domain/*)<br/>期限四路径状态机 / 食品安全禁词过滤 / 隔离校验"]
        ADAPTER["IF-01 菜谱建议适配器 (src/lib/recipe/*)<br/>LocalRuleAdvisor (默认) / OptionalLlmAdvisor"]
        REPO["数据访问层 (Prisma Client)"]
    end
    DB[("SQLite 数据库 (.data/freshkeeper.db)<br/>6 张业务表 + CHECK/FK/索引")]
    LLM["可选：外部兼容大模型 API (仅在配置 Key 时启用)"]

    U -->|HTTPS / HTTP| UI
    UI -->|JSON + HttpOnly Cookie| API
    API --> BIZ
    BIZ --> GUARD
    BIZ --> ADAPTER
    BIZ --> REPO
    REPO --> DB
    ADAPTER -.可选.-> LLM
```

### 2.2 逻辑分层与模块职责边界
1. **UI 表现层 (`src/app/`、`src/components/`)**：仅处理视图状态、四态展示（加载/空/错/成功）、表单轻校验与交互反馈；**禁止直接读写数据库，禁止在前端写死业务安全判断**。
2. **API 路由层 (`src/app/api/`)**：统一调用 `requireAuthUser()` 拦截未登录请求（返回 `401`）；用 Zod `.strict()` 校验输入并拒绝伪造 `userId` 或 `status`；统一将领域错误转换为无技术堆栈的用户可读提示。
3. **领域规则与业务服务层 (`src/lib/domain/`、`src/lib/services/`)**：单一权威业务规则中心，负责四项必填校验、保质期换算与确认四路径、统一提前天数筛选、原子扣减库存并独立落库消耗、菜谱有效库存过滤与禁词守卫。
4. **数据访问层 (`prisma/`)**：通过 Prisma 事务与 SQL 约束保障数据一致性。

---

## 第3章 接口契约设计（对应课程 8.4）

除登录/注册/退出与健康检查外，所有 `/api/*` 均要求有效登录 Cookie，未登录统一返回 `401 UNAUTHORIZED`；越权访问他人记录统一按“资源不存在”返回 `404 NOT_FOUND`，杜绝泄露他人记录存在性（`NFR-01`）。

| 接口 | 方法 | 对应 FR / PF | 核心职责与约束 |
| :--- | :--- | :--- | :--- |
| `/api/auth/register` | `POST` | FR-01-01 / PF-U-01 | 创建个人账户（用户名 + 密码）并签发登录会话 Cookie |
| `/api/auth/login` | `POST` | FR-01-01 / PF-U-01 | 校验个人凭证并进入本人记录空间 |
| `/api/auth/logout` | `POST` | FR-01-01 / PF-U-02 | 清除会话 Cookie，退出当前账户 |
| `/api/auth/me` | `GET` | FR-01-01 / PF-U-01 | 返回当前已登录用户最小标识（`id`, `username`），未登录返回 `401` |
| `/api/overview` | `GET` | FR-07-02 / PF-U-17 | 返回当前在库总项数、需优先处理项数及提醒设置状态（不计已用完/已删除） |
| `/api/inventory` | `GET` | FR-03-01, FR-04-01 / PF-U-05, PF-U-08 | `?view=all` 返回全部「在库」批次；`?view=priority` 仅返回有效确认期限且进入提前天数（含已超期）的在库批次 + 提示依据 |
| `/api/inventory` | `POST` | FR-02-01~03 / PF-U-03, PF-U-04 | 校验 4 项必填 + 期限四路径，独立批次新建在库记录（不合并同种食材） |
| `/api/inventory/[id]` | `PATCH` | FR-03-02, FR-02-03 / PF-U-06, PF-U-04 | 修正剩余数量（`>=0`，归 0 自动转 `DEPLETED`）或修正/补充/确认到期日期 |
| `/api/inventory/[id]` | `DELETE` | FR-03-03 / PF-U-07 | 物理删除库存记录；不新增消耗记录；历史消耗记录因 `ON DELETE SET NULL` 完整保留 |
| `/api/inventory/[id]/consume` | `POST` | FR-05-01 / PF-U-14 | 数据库事务内校验 `0 < qty <= remainingQty` → 写入独立 `ConsumptionRecord` → 扣减 `remainingQty`（归 0 自动置 `DEPLETED`） |
| `/api/consumptions` | `GET` | FR-05-02, FR-07-01 / PF-U-15, PF-U-16 | 按 `startDate` / `endDate` 查询本人历史消耗明细（倒序），起止倒置返回 `400`；附带口径说明 |
| `/api/reminder-setting` | `GET` / `PUT` | FR-04-03 / PF-U-10 | 查询或保存用户唯一提前提醒天数（正整数 `1..365`）；未设定时 `GET` 返回 `isConfigured: false, effectiveAdvanceDays: 3` |
| `/api/recipes/suggest` | `POST` | FR-06-01~03 / PF-U-11~13 | 主动获取菜谱建议：严格排除已用完/已删/已超期，优先临期未超期，校验 `DC-05` 零禁词，零库存扣减，不记录采纳态 |

---

## 第4章 UI 层设计（对应课程 8.5）

严格映射 `PDS-01 v1.1` 第 4、6、7 章，采用单一 Responsive Mobile-First 壳层：
- **未登录态**：全屏「账户入口页」（支持登录 / 注册个人空间），完全屏蔽底部/顶部业务导航栏与任何业务数据（`NFR-01`）。
- **已登录态**：
  - 移动端（`< 768px`）：底部固定 4 栏导航（`概览与库存`、`菜谱建议`、`消耗回顾`、`我的`）+ 右下角悬浮 `+ 记录新购食材` 按钮 + 底部滑出式表单抽屉。
  - PC 端（`>= 768px`）：顶部水平导航栏 + 居中最大宽度容器（在库食材卡片双列网格布局）。
- **视觉基调**：蔬果鼠尾草绿为主色、暖米白背景、暖琥珀色标示临期日期状态（避免刺眼大红制造焦虑），等宽清晰数字展示余量与天数。
- **边界提示常驻**：
  - 「需优先处理」顶部：*“日期状态仅供参考，是否可食用请自行判断”*；
  - 「菜谱建议」顶部：*“基于当前未超期在库食材提供参考，不构成食品安全判断，不会自动扣减库存”*；
  - 「消耗回顾」顶部：*“以下仅反映您已记录的消耗，不代表真实发生的全部使用”*。

---

## 第5章 业务逻辑层核心设计（对应课程 8.6）

### 5.1 期限录入四路径规则（`FR-02-02`、`FR-02-03`、`DC-03`、`DC-04`）

| 路径 | 用户输入 | 入库字段值 | 是否进入「需优先处理」 |
| :--- | :--- | :--- | :--- |
| 路径 1：不提供期限 | 留空 | `expiryDate=null, expirySource=null, shelfLifeDays=null, isExpiryConfirmed=null` | 否 |
| 路径 2：直接填到期日 | `expiryDate` | `expiryDate=输入值, expirySource="DIRECT_INPUT", shelfLifeDays=null, isExpiryConfirmed=true` | 是（按日期比较） |
| 路径 3：填保质期并确认（或改填） | `shelfLifeDays` + 确认 | 确认：`expiryDate=purchaseDate+days, expirySource="SHELF_LIFE_CALC", isExpiryConfirmed=true`<br/>改填：降级为路径 2（`DIRECT_INPUT`，废弃原换算结果） | 是 |
| 路径 4：填保质期但未确认 / 无法换算 | `shelfLifeDays` 未确认或无效 | 未确认：`expirySource="SHELF_LIFE_CALC", isExpiryConfirmed=false`<br/>无法换算：四字段均置空 | **严禁进入！** |

### 5.2 记录食材消耗事务流程（`FR-05-01`、`DC-07`、`DC-08`、`DC-09`）
```
BEGIN TRANSACTION
  1. 查询 inventory_records WHERE id = :id AND user_id = :sessionUserId
     - 不存在 → 回滚，返回 404
     - status != 'IN_STOCK' → 回滚，返回 409（该批次已用完）
  2. 校验 0 < consumedQty <= remainingQty
     - 超出 → 回滚，返回 400（附带当前剩余数量，引导修正库存）
  3. INSERT INTO consumption_records (..., inventory_record_id = :id, ingredient_name = record.name, unit = record.unit, ...)
  4. newRemaining = remainingQty - consumedQty
     newStatus = (newRemaining == 0) ? 'DEPLETED' : 'IN_STOCK'
  5. UPDATE inventory_records SET remaining_qty = newRemaining, status = newStatus WHERE id = :id AND user_id = :sessionUserId
COMMIT
```

### 5.3 菜谱建议生成与禁词守卫（`FR-06-01~03`、`IF-01`、`DC-05`、`DC-10`）
1. **有效食材筛选**：仅取本人 `status = 'IN_STOCK'` 且**未超期**（无有效期限依据，或 `expiryDate >= today`）的批次；凡 `expiryDate < today` 且已确认者强制剔除。
2. **临期优先标记**：有效食材中，具备有效期限依据且 `0 <= (expiryDate - today) <= effectiveAdvanceDays` 者标为 `isNearExpiry = true`，优先推荐。
3. **同单位可用量汇总（`Q-20-02`）**：按 `(归一化名称, 单位)` 累加在库余量，不跨单位换算；每项 `SuggestionIngredient` 据此派生 `needsSupplement`。
4. **食品安全禁词守卫（`DC-05`）**：任何生成的建议说明与提示文本均经 `assertNoFoodSafetyClaims()` 校验，严禁出现“可食用 / 不可食用 / 已变质 / 变质 / 腐败 / 坏了不能吃”等结论词。
5. **零库存联动**：整个 `POST /api/recipes/suggest` **绝对不执行**任何 `inventory_records` 的 `UPDATE/DELETE` 和 `consumption_records` 的 `INSERT`。

---

## 第6章 数据存储设计（对应课程 8.7，对齐 8 条评判标准）

### 6.1 概念模型忠实映射（`AN-02 C-01~C-06` → 6 张物理表）
1. **概念忠实性**：6 个领域概念类严格一一映射为 6 张数据表，无凭空增删实体，不设 `deleted` 状态列或回收站表（`D-06`）。
2. **主键策略**：全表统一使用代理主键（`id` CUID/UUID 字符串），业务字段 `User.username` 设为 `UNIQUE` 约束。
3. **反范式有据**：`consumption_records` 故意冗余保存 `ingredient_name` 与 `unit` 快照（历史事实不随原批次修改或物理删除而丢失，满足 `DC-09`）。
4. **职责边界**：非空、数值范围（`purchased_qty > 0`、`remaining_qty >= 0`、`consumed_qty > 0`、`advance_days > 0`）、枚举合法性、外键 `ON DELETE SET NULL` 由数据库约束守底；跨字段业务语义（如保质期换算确认四路径）由领域服务保障。
5. **缓存策略**：本版本单用户轻量场景**不引入外部缓存**，数据库即为唯一读写权威源，杜绝缓存不一致风险。

### 6.2 物理表清单与关键约束

| 物理表 | 对应概念类 | 核心字段与数据库约束 |
| :--- | :--- | :--- |
| `users` | `C-01 User` | `id` (PK), `username` (UNIQUE), `password_hash`, `created_at` |
| `inventory_records` | `C-02 InventoryRecord` | `id` (PK), `user_id` (FK→`users` CASCADE), `name`, `purchased_qty > 0`, `unit`, `purchase_date` (YYYY-MM-DD), `remaining_qty >= 0`, `status IN ('IN_STOCK','DEPLETED')`, `expiry_date?`, `expiry_source IN ('DIRECT_INPUT','SHELF_LIFE_CALC')?`, `shelf_life_days > 0?`, `is_expiry_confirmed?`, `created_at`, `updated_at` |
| `reminder_settings` | `C-03 ReminderSetting` | `id` (PK), `user_id` (UNIQUE FK→`users` CASCADE, 保证 `1 : 0..1`), `advance_days > 0`, `updated_at` |
| `consumption_records` | `C-06 ConsumptionRecord` | `id` (PK), `user_id` (FK→`users` CASCADE), `inventory_record_id?` (FK→`inventory_records` **`ON DELETE SET NULL`**), `ingredient_name`, `consumed_qty > 0`, `unit`, `consumed_date` (YYYY-MM-DD), `reason IN ('COOKING','DIRECT_EAT','GIFT','DISCARD')`, `created_at` |
| `recipe_suggestions` | `C-04 RecipeSuggestion` | `id` (PK), `user_id` (FK→`users` CASCADE), `fetched_date` (YYYY-MM-DD), `description`, `created_at`（无采纳状态列） |
| `suggestion_ingredients` | `C-05 SuggestionIngredient` | `id` (PK), `suggestion_id` (FK→`recipe_suggestions` CASCADE), `name`, `required_qty > 0`, `unit`, `needs_supplement` (BOOLEAN), `is_priority_near_expiry` (BOOLEAN) |

### 6.3 索引 ↔ 查询路径双向闭环

| 索引名 | 所在表与字段 | 服务的具体查询/接口 |
| :--- | :--- | :--- |
| `users_username_key` (UNIQUE) | `users(username)` | `POST /api/auth/login`、`POST /api/auth/register` 唯一性校验 |
| `reminder_settings_user_id_key` (UNIQUE) | `reminder_settings(user_id)` | `GET/PUT /api/reminder-setting`、`GET /api/inventory?view=priority` 强制 `1:0..1` |
| `idx_inventory_user_status_expiry` | `inventory_records(user_id, status, expiry_date)` | `GET /api/inventory`、`GET /api/overview`、`POST /api/recipes/suggest` 按本人+在库+到期日查询 |
| `idx_consumption_user_date` | `consumption_records(user_id, consumed_date)` | `GET /api/consumptions`（`FR-05-02` / `FR-07-01` 时间段筛选与倒序展示） |
| `idx_consumption_inventory_id` | `consumption_records(inventory_record_id)` | 物理删除 `inventory_records` 时高效执行 `ON DELETE SET NULL` |
| `idx_suggestion_user_created` | `recipe_suggestions(user_id, created_at)` | 菜谱建议归属查询与历史记录追溯 |
| `idx_suggestion_ing_suggestion_id` | `suggestion_ingredients(suggestion_id)` | 加载某条菜谱建议下的全部建议食材项 |

---

## 第7章 部署运行设计（对应课程 8.8）

1. **拓扑实施化**：单节点 Next.js 全栈进程 + 同机 SQLite 文件（`.data/freshkeeper.db`），零额外中间件。
2. **环境分层**：开发/演示环境（`dev`，本地端口 `3002`）与测试环境（`test`，隔离临时 SQLite 数据库文件，每次跑完自动清理），二者**拓扑同构**、数据完全隔离。
3. **分发形态**：前端页面与 PWA 资源由 Next.js 直接输出静态资产；后端 API 同进程运行（若后续上云，仅将后端/全栈服务打包为单个 `Dockerfile` 镜像，静态资源可经 CDN/Nginx 加速）。
4. **数据库迁移规范**：`package.json` 的 `build` 脚本仅执行 `prisma generate && next build`，**绝不在构建阶段自动执行 `db push` 或破坏性 Seed**；数据库结构变更统一通过正式 `prisma migrate deploy` 执行。

---

## 第8章 系统非功能性设计（对应课程 8.9，四要素模板）

严格承接 `SRS-01` 唯一正式 `NFR-01`（不凭空编造上游无依据的高并发/SLA 指标），采用**指标 + 目标值 + 技术方案 + 度量方式**四要素定义：

| NFR 编号 | 维度 | 指标 | 目标值 | 技术方案（引用前文已有机制） | 度量方式 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **NFR-01** | 安全与访问隔离 | 未登录访问及跨账户（A 访问/修改 B）越权可见或可改记录数 | **0 项** | 第 2–3 章：API 层统一 `requireAuthUser()` 验签 `HttpOnly` Cookie；所有 Service 与 Prisma 查询强制附带 `where: { userId: session.userId }`；越权统一返回 `404` | Vitest API 安全集成测试（覆盖未登录拦截、A/B 跨账户查/改/删/消耗/菜谱隔离，断言全部被拒且数据零泄露） |

*(注：食品安全零结论措辞 `DC-05` 与历史消耗零丢失 `DC-09` 属数据/业务约束，同样通过自动化测试套件校验达到 0 处违禁词与 0 条丢失。)*

---

## 附录：SSDS ↔ SRS / PDS 全链路追溯摘要

- `FR-01-01` / `NFR-01` / `DC-12` → `src/lib/auth.ts` + `/api/auth/*` + 全量接口 `userId` 隔离
- `FR-02-01~03` / `DC-01~04` → `src/lib/domain/expiry.ts` + `POST /api/inventory` + 录入抽屉（四路径校验）
- `FR-03-01~03` / `DC-08~09` → `GET/PATCH/DELETE /api/inventory` + `ON DELETE SET NULL`
- `FR-04-01~03` / `DC-04~06` → `src/lib/domain/expiry.ts` + `GET /api/inventory?view=priority` + `/api/reminder-setting`
- `FR-05-01~02` / `DC-07~09` → `POST /api/inventory/[id]/consume`（事务）+ `GET /api/consumptions`
- `FR-06-01~03` / `DC-05,10` / `IF-01` → `src/lib/recipe/*` + `POST /api/recipes/suggest`（禁词守卫 + 零库存联动）
- `FR-07-01~02` / `DC-11` → `GET /api/consumptions`（时间段筛选）+ `GET /api/overview`
