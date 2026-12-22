---
title: FreshKeeper 鲜食管家
emoji: 🥗
colorFrom: yellow
colorTo: green
sdk: docker
app_port: 7860
---

# 鲜食管家（FreshKeeper）

面向独居用户的轻量级个人家庭食材台账与使用决策助手（Mobile-First PWA）。  
严格遵循 **SDD（规范驱动开发）** 全链路：`BRS → URS → SRS → PDS v1.1 → SSDS → 代码实现 → 自动化验收测试`。

## 文档目录
- 需求与产品规范（上游权威源）：`docs/requirements/`（BRS / URS / SRS / PDS v1.1 / 用例图 / 领域模型）
- 系统设计说明书：`docs/design/freshkeeper_ssds.md`（按课程第 8 章结构编写，可直接套入官方模板）

## 本地启动与体验

1. 安装依赖（如已安装可跳过）：
   ```bash
   pnpm install
   ```
2. 执行数据库正式迁移（创建 `.data/freshkeeper.db`）：
   ```bash
   pnpm run db:migrate
   ```
3. 启动本地服务（默认端口 `3002`）：
   ```bash
   pnpm run dev
   ```
   浏览器打开 http://localhost:3002 即可体验（手机局域网访问或开发者工具切换手机视图即可看到底部 4 栏 App 形态，支持“添加到主屏幕”全屏运行）。

## 自动化质检与验证

```bash
# 运行覆盖全部 17 条 FR / NFR-01 / DC-01~12 的自动化验收测试
pnpm run test

# TypeScript 类型检查
pnpm run typecheck

# 生产构建（仅生成 Prisma Client + 编译 Next.js，绝不触碰数据库迁移或 Seed）
pnpm run build
```
