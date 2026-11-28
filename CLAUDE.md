@AGENTS.md

# IoT Device Health（Lakebase 求职项目）

Linlin 的求职 demo，目标岗位：Databricks Lakebase Sales Specialist, Benelux。她边做边学，面试时要能讲清楚每一步为什么这样做。

## 先读

- `docs/README.md`：架构、步骤进度、名词表。每一步的细节在 `docs/0X-*.md`。
- 计划（12 步）在 Claude Doc「Lakebase 求职项目：IoT 设备健康 Agent」。

## 技术栈

- Next.js 16（开了 cacheComponents：路由里用 `await connection()`，不要用 `export const dynamic`）
- Lakebase Postgres（Databricks Free Edition，us-east-2，分支 production），用 `pg`，共用 `lib/db.ts` 的 Pool
- 连接：密码角色 `vercel_app` + 连接池（主机名带 `-pooler`）；`DATABASE_URL`、`WEBHOOK_SECRET` 在 `.env.local` 和 Vercel
- 表：`devices`（dev_eui 主键）、`uplinks`（外键 dev_eui，UNIQUE (dev_eui, received_at)，payload jsonb）
- 数据来源：个人 TTN 账号（eu1）webhook → `/api/ttn`
- 部署：Vercel 个人账号，push 到 GitHub `im00im00/iot-device-health` 自动部署

## 怎么跟她合作

- 用英文解释，简短。代码、表名、页面文字、数据都用英文。
- 她 SQL 不熟，在学：SQL 先给模板和解释，让她自己写；她卡住再给答案。新概念用一两句话讲清楚，并说明面试时怎么讲。
- 每完成一步，更新 `docs/` 里对应的文件（做了什么、代码、逐行解释、踩的坑），并更新 `docs/README.md` 的状态。文件之间用相对 Markdown 链接（她用 Obsidian 和 GitHub 看）。
- 改动前说清楚改哪些文件；不删她的文件。

## 安全

- 永远不要读取、打印或提交 `.env.local`，也不要把密码或完整连接字符串写进任何文件或输出。
- 只用假数据。不碰公司（TTI/TTS）账号和客户数据。
- commit 可以帮她写，push 前先问。
