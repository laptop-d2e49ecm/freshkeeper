# FreshKeeper 项目宪章（AGENTS.md · Layer 1 Constitution）

> 本文件是 FreshKeeper（鲜食管家）仓库级的**第一层全局系统指令（Constitution）**。所有参与需求、测试、开发的 AI Agent 与开发者在每次迭代前必须阅读并严格遵守。

---

## 1. [项目定位与权威源]
- **产品定位**：面向独居青年的移动优先（Mobile-First）食材台账、买菜防浪费账本与一人食私房菜谱助手。
- **权威源顺序**：
  - 核心基线：`docs/requirements/freshkeeper_srs.md`（SRS-01）与 `docs/design/freshkeeper_ssds.md`（SSDS-01）。
  - 增量特性：`docs/specs/v2.1_solo_ui_and_saved_recipes.md`、`docs/specs/v2.2_vision_receipt_ledger_and_recipe_ocr.md` 及后续 Delta Spec。
  - **上下文最小化原则**：开发与测试阶段只读取对应 Delta Spec + SRS/SSDS 接口契约，不把早期 BRS/URS 历史草稿整篇塞入实现上下文。

---

## 2. [技术栈与架构约束]
- **固定技术栈**：Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4 + Prisma ORM (SQLite，平滑兼容 PostgreSQL) + Zod + Vitest。
- **禁止过度设计**：保持单体全栈分层架构，严禁私自引入微服务、Redis、消息队列或未经评审的重型第三方依赖。
- **严格分层边界**：
  1. `src/components/` 与 `src/app/`（UI 层）：严禁直接操作数据库；视觉保持 **Solo Warm Editorial（奶油米白 `#FAF7F2` + 暖陶土橙 `#C96A3B` + 橄榄深绿 `#4F6F52` + 440px 手机竖屏壳）**。
  2. `src/app/api/`（API 层）：所有受保护接口必须首行调用 `requireAuthUser()`；所有写请求必须经过 `Zod .strict()` 校验，拒绝伪造 `userId` 或 `status`。
  3. `src/lib/services/` & `src/lib/domain/`（业务与领域层）：唯一业务规则中心；所有跨表写操作（如扣减库存 + 写入消耗）必须放在 Prisma 事务中。

---

## 3. [安全与业务红线（不可逾越）]
1. **严格账户隔离（NFR-01 / DC-12）**：所有查询、更新、删除必须同时带上 `userId` 条件，跨用户越权访问必须返回 `404` 或 `401`。
2. **零硬编码密钥**：`SESSION_SECRET`、`LLM_API_KEY`、`DATABASE_URL` 只能从环境变量读取，严禁写入源码或提交 `.env`。
3. **食品安全禁词红线（DC-05）**：任何前端提示、后端文案、AI 视觉/菜谱输出均严禁出现“绝对安全”“可以放心吃”“保证没变质”等食品安全结论词，必须经过 `src/lib/domain/safety.ts` 守卫。
4. **独立批次与零隐式扣减（DC-02 / DC-10）**：同种食材不同购买批次独立保存、绝不合并；查看菜谱绝不自动扣减库存；删除库存记录绝不删除历史消耗记录（`ON DELETE SET NULL`）。
5. **合规底线**：绝不编写绕过反爬/破解登录的抖音或小红书爬虫；外部菜谱统一采用“用户主动粘贴分享口令”或“用户主动上传截图 + 视觉模型解析”。

---

## 4. [SDD 交付与测试门禁（防漂移铁律）]
1. **先规约、后测试、再代码**：任何非纯视觉微调的新功能，必须先写 1 份 Delta Spec（含 EARS、Non-Goals、Gherkin），再独立编写验收测试跑出**红灯**，最后改业务代码跑成**绿灯**。
2. **严禁篡改测试凑绿灯**：开发修复阶段严禁删减或放宽 `tests/` 目录下的验收断言。
3. **合并前必过三道门禁**：
   - `pnpm run test`（全量 SRS + Delta Spec + HTTP API 验收测试 100% 通过）
   - `pnpm run typecheck`（`tsc --noEmit` 零报错）
   - `pnpm run build`（生产构建通过）
