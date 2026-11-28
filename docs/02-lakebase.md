# 2. Lakebase：角色、连接池、建表

← [回到目录](README.md)

## 做了什么

1. 在项目设置里打开 **password roles**，建了角色 `vercel_app`，密码存进密码管理器。
2. 在 Connect 窗口打开 **Connection pooling**，确认主机名会多一个 `-pooler`。
3. 在 SQL Editor 建了两张表，并给 `vercel_app` 授权。

## 连接池：为什么要开

Vercel 的函数是 serverless：每个请求可能起一个新实例，各自开一条数据库连接。TTN 消息一多，Postgres 的连接数很快就满了。

**拆开讲：**

- **连接**：应用和数据库之间的一条"电话线"。打电话前要拨号、验证密码（几十毫秒）；Postgres 每条线还要占一份内存，所以同时能开的线有上限（小型实例大约一两百条）。
- **普通服务器**：一台一直开着的机器，启动时拨好 10 条线，之后所有请求轮流用这 10 条。
- **Serverless（Vercel）**：没有一直开着的机器。来一个请求就临时起一个小实例，用完可能就销毁。100 台设备同时发消息 → 可能同时起 100 个实例 → 每个都要自己拨一条线 → 100 条线同时打进 Postgres。
- **结果**：线满了以后，新请求报 `too many connections`，消息丢了。

**比喻**：餐厅只有 20 张桌子（Postgres 的连接上限）。连接池就是门口的领位员：客人（请求）先排队，有桌子空出来马上安排，每桌吃得快（一个查询几毫秒），所以 20 张桌子能接待几千个客人。没有领位员，大家同时往里挤，门就堵死了。

开了连接池（PgBouncer）以后，应用连的是 `...-pooler...` 这个地址，它把大量短连接排队、复用少量真实连接。

- 主机名带 `-pooler` = 走连接池；不带 = 直连。
- 连接池只能配**密码角色**用，OAuth 不行。所以要先建 `vercel_app`。

> 面试点：serverless 应用连 Postgres，一定要走连接池。这是 Neon/Lakebase 客户常问的问题。

**为什么客户常问**：Lakebase 的卖点之一是 "serverless Postgres"，所以来买的客户本身多半也在用 serverless（Vercel、AWS Lambda、Databricks Apps、AI agent）。他们上线后流量一涨，第一个碰到的问题往往就是连接数满了（Postgres 能同时开的连接有上限，比如 100 条；第 101 个请求连不进来，直接报 `too many connections`，这条请求就失败了）。问题本身不难，但如果你能先提出来，客户会觉得你懂行。

**面试时可以这样说**："In my demo, Vercel functions write every TTN uplink to Lakebase. Serverless functions open a new connection per instance, so I turned on the built-in PgBouncer pooler. That's one of the first things I'd check with any customer running serverless apps or agents."

### 连接上限从哪来

- 每条连接在 Postgres 里是一个**单独的进程**，连着就一直占内存（几 MB），哪怕什么都不干。
- 所以有个设置 `max_connections` 限制总数，保护服务器：宁可拒绝第 101 条，也不让前 100 条一起被拖垮。
- 满了以后，新请求直接报 `too many connections`，不排队，直接失败。
- Lakebase 里上限跟着计算大小走：计算单位（CU）越多，内存越多，允许的连接越多。

### 和收费的关系

Lakebase 收两样钱：

- **计算**：按运行时长计费（DBU）。一个 CU = 一份 CPU + 内存的固定搭配。缩到零时不收计算费。
- **存储**：按 GB 每月。

内存不单独收费，打包在 CU 里。**没有连接池，想要更多连接就只能买更大的计算**，哪怕 CPU 闲着。有了连接池，小计算也扛得住流量高峰。

> 面试点："Compute is the cost driver. The pooler lets customers handle traffic spikes without paying for a bigger compute just to get more connections."

### 连接池 = 排队 + 共用

- 几千个请求都可以连到连接池。连接池自己只和 Postgres 开少数几条真实连接，一直开着。
- 请求只在一个事务期间借用一条真实连接（几毫秒），用完马上还。都在忙就稍等一下，不会被拒绝。
- 真实连接一直开着，省掉了每次重新拨号、验证密码，反而更快。

**代价：像共享工位，来什么带什么，不依赖之前的设定。**

每次分到的可能是不同的连接，上一次在连接上改过的设置（比如 `SET timezone = ...`）下一次不一定还在。我们的每个请求都是一句完整的 `INSERT` 或 `SELECT`，时间统一存 UTC，所以不受影响。

> 面试点："With a pooler, each request should be self-contained. That's fine for most apps, and it's how ours works."

## Read Replicas（只读副本）

Lakebase 面板里看到的这个功能：

- **是什么**：数据库的一个"只读分身"。数据和主库一样，但只能查，不能写。
- **为什么有用**：大多数应用读远多于写。把读请求（仪表盘、报表、AI agent 查数据）分到副本上，主库就能专心处理写入（TTN 消息），两边互不拖慢。
- **为什么 Lakebase 做这个很快**：计算和存储是分开的。副本不用复制一份数据，只是多开一台计算机器，读同一份存储，几秒就能建好。传统 Postgres 要把整个数据库复制过去。
- **我们的项目用不用**：现在不用，数据量太小。但可以讲成扩展路径："If 1,000 customers open the dashboard at once, I'd add a read replica for the dashboard and the agent, and keep the primary for TTN writes."

## 两张表

在 SQL Editor（左边菜单）运行，用的是你自己的邮箱账号：

```sql
CREATE TABLE devices (
  dev_eui    text PRIMARY KEY,
  name       text NOT NULL,
  customer   text NOT NULL,
  type       text NOT NULL CHECK (type IN ('temperature','switch','water_meter')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE uplinks (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dev_eui     text NOT NULL REFERENCES devices(dev_eui),
  received_at timestamptz NOT NULL,
  f_cnt       integer,
  battery     numeric,
  rssi        integer,
  temperature numeric,
  payload     jsonb,
  UNIQUE (dev_eui, received_at)
);

GRANT USAGE ON SCHEMA public TO vercel_app;
GRANT SELECT, INSERT, UPDATE ON devices, uplinks TO vercel_app;
```

### 逐行解释

**devices（设备表，一台设备一行）**

| 写法                         | 意思                      |
| -------------------------- | ----------------------- |
| `dev_eui text PRIMARY KEY` | 主键：每台设备的 DevEUI 唯一，不能重复 |
| `NOT NULL`                 | 必填                      |
| `CHECK (type IN (...))`    | 只允许这三种类型，写错了直接报错        |
| `timestamptz`              | 带时区的时间；数据库里统一存成 UTC     |
| `DEFAULT now()`            | 不填就自动写当前时间              |

**uplinks（消息表，一条消息一行）**

| 写法                                    | 意思                                          |
| ------------------------------------- | ------------------------------------------- |
| `bigint GENERATED ALWAYS AS IDENTITY` | 自动编号 1、2、3……                                |
| `REFERENCES devices(dev_eui)`         | **外键**：dev_eui 必须是 devices 里已有的设备，不认识的设备进不来 |
| `numeric`                             | 精确小数（电池、温度）                                 |
| `jsonb`                               | 存整段 JSON。不同设备字段不同，原始数据都塞这里，不会丢              |
| `UNIQUE (dev_eui, received_at)`       | 同一台设备、同一时间只能有一条。用来防 TTN **重发**同一条消息         |

### 三个容易卡住的地方

**`CHECK (type IN ('temperature','switch','water_meter'))`：为什么要它**

数据库自己守门，不靠应用代码。没有它，有人写错一个字（`'temprature'`、`'Temperature'`）也能存进去。以后第 7 步查"所有温度计" `WHERE type = 'temperature'`，写错的那台就被漏掉，它的告警永远不会触发，而且没人发现。有了 CHECK，写错当场报错，脏数据根本进不来。

- 好处：不管数据从哪来（应用、SQL Editor、以后的脚本），规则都一样。
- 加新类型（比如门磁 `door`）时要改这条规则，这是故意的：每加一种设备都想清楚。

**`payload jsonb`：为什么要它**

不同设备发的字段不一样：温度计有 `temperature`，水表有 `volume`，门磁有 `open`。不可能每种字段都单独建一列。所以：

- 常用、要筛选的字段（battery、rssi、temperature）单独成列，查起来快、简单。
- 整段原始数据存进 `payload`。以后想用新字段，数据已经在了，不用回头找。
- `jsonb` 是 Postgres 存 JSON 的格式（b = binary），能直接查里面的字段：`payload->>'volume'`。

面试点："Relational columns for what we query every day, jsonb for everything else. Postgres handles both, so you don't need a separate document database."

**`UNIQUE (dev_eui, received_at)`：为什么是两列一起**

UNIQUE 后面括号里有两列，意思是"这两列的**组合**不能重复"，不是各自不能重复。

| dev_eui | received_at | 能进吗 |
|---|---|---|
| 0001 | 10:00 | ✅ |
| 0001 | 10:05 | ✅ 同一台设备，不同时间 |
| 0002 | 10:00 | ✅ 不同设备，同一时间 |
| 0001 | 10:00 | ❌ 和第一行完全一样 = 重发 |

TTN 发 webhook 时如果没收到我们的回复（比如网络慢），会再发一次同一条消息。没有这条规则，同一条消息就会存两次，f_cnt 和统计都会乱。第 5 步的 `ON CONFLICT … DO NOTHING` 就是配合它用的：撞上了就安静跳过。

**GRANT（授权）**

表是你邮箱账号建的，所有者是你。`vercel_app` 默认什么权限都没有，不加这两行，应用连上后会报 `permission denied`。

- `USAGE ON SCHEMA public`：允许进入 public 这个"文件夹"。
- `SELECT, INSERT, UPDATE`：能读、能写、能改。没给 `DELETE`：应用用不到，就不给（最小权限原则）。

## 区域

Free Edition 固定在 us-east-2（美国东部）。demo 用假数据，没关系；Vercel 函数默认也在美东，两边离得近反而快。真实欧洲客户会关心数据在哪个区域（GDPR）。

→ 下一步：[SQL 入门](03-sql-basics.md)
