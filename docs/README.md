# IoT Device Health：搭建日志

这个项目给 Databricks Lakebase 的求职用：TTN 模拟设备 → Vercel → Lakebase Postgres → Lakehouse 算正常范围 → AI agent 起草提醒。

这里每一步一个文件，写清楚做了什么、为什么这样做、用到的代码。有疑问直接在对应文件里找。

## 架构

```
TTN 设备 ──webhook──▶ Vercel（Next.js API）──▶ Lakebase Postgres（上行消息）
    │ 注册到 Unity Catalog ▼ Lakehouse：SQL 算每台设备的正常范围（Delta 表）
    │ synced table（Snapshot，每天）▼
Vercel 页面 + AI agent ◀── 读 ── Lakebase（消息 + 正常范围）──▶ 起草提醒 → 人批准
```

## 步骤

| # | 文件 | 状态 |
|---|---|---|
| 1 | [准备：repo、Vercel、环境变量](01-setup.md) | ✅ 11/27–28 |
| 2 | [Lakebase：角色、连接池、建表](02-lakebase.md) | ✅ 11/28 |
| 3 | [SQL 入门：INSERT、SELECT、WHERE、UPDATE](03-sql-basics.md) | ✅ 11/28 |
| 4 | [第一个 API：/api/uplinks](04-first-api.md) | ✅ 11/28，本地和线上都通 |
| 5 | [接收 TTN：webhook + 设备](05-ttn-webhook.md) | 🔄 代码已给，待建文件、配 TTN |
| 6 | Lakehouse 闭环（历史数据 → 正常范围 → synced table） | ⏳ |
| 7 | 三条 SQL：失联、低电量、温度超范围 | ⏳ |
| 8 | 设备页面 | ⏳ |
| 9 | AI agent + 起草提醒 | ⏳ |
| 10 | 价值说明、视频、销售话术 | ⏳ |

## 名词表

- **Lakebase**：Databricks 的托管 Postgres，底层是 Neon 引擎。计算和存储分开，所以能秒级建分支、闲置时缩到零。
- **OLTP / OLAP**：OLTP 是应用实时读写的数据库（Lakebase）；OLAP 是做大批量分析的（Lakehouse / Delta 表）。
- **连接池（PgBouncer）**：把很多短连接排队，复用少数几条真实连接。Serverless 应用必备。
- **Read replica（只读副本）**：只能查、不能写的数据库分身。读请求分过去，主库专心写。Lakebase 存算分离，几秒就能建一个。
- **Webhook**：TTN 收到消息后，主动 POST 到我们给的网址。
- **Synced table**：把 Lakehouse 的表自动同步进 Lakebase（反向 ETL），应用就能低延迟读到分析结果。
- **f_cnt**：设备的消息计数器，每条 +1。跳号 = 丢包；突然变小 = 设备重启。
- **RSSI**：网关收到的信号强度（dBm，负数，越接近 0 越强）。-120 以下快收不到了。
- **DevEUI**：每台 LoRaWAN 设备唯一的 16 位十六进制 ID。

## 安全规则

- 密码和完整的连接字符串只放 `.env.local`、Vercel 环境变量、密码管理器。不进 git，不发聊天。
- 公司 TTS 账号和客户数据不碰，只用个人 TTN 账号。
- 文档里的数据都是假的。
