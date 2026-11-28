# 4. 第一个 API：/api/uplinks

← [回到目录](README.md)

## 目标

打开一个网址，就能读出 Lakebase 里的消息。证明：应用 → `vercel_app` 角色 → 连接池 → Lakebase 这条路通了。

## 安装

```bash
cd ~/Documents/iot-device-health.nosync
npm install pg            # Node.js 连 Postgres 的库
npm install -D @types/pg  # 给 TypeScript 用的类型说明（只在开发时用）
```

## 代码

`lib/db.ts`（数据库连接，所有接口共用一个）：

```ts
import { Pool } from "pg";
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
```

`app/api/uplinks/route.ts`：

```ts
import { pool } from "@/lib/db";
import { connection } from "next/server";

export async function GET() {
  await connection();
  const { rows } = await pool.query(
    "SELECT * FROM uplinks ORDER BY received_at DESC LIMIT 50"
  );
  return Response.json(rows);
}
```

> 第一版没有 `lib/db.ts`，`Pool` 直接写在 route.ts 顶上。第 5 步抽出来了，两个接口共用。

### 逐行解释

| 代码 | 意思 |
|---|---|
| `app/api/uplinks/route.ts` | Next.js 的约定：这个路径的文件 = 网址 `/api/uplinks` |
| `Pool` | 连接池（应用这一侧的）。复用连接，不每次新开 |
| `process.env.DATABASE_URL` | 读环境变量：本地读 `.env.local`，线上读 Vercel 设置 |
| `export async function GET()` | 有人用 GET（浏览器打开）访问时执行 |
| `await connection()` | 告诉 Next.js：每次都现查数据库，不要缓存结果 |
| `ORDER BY received_at DESC LIMIT 50` | 按时间倒序，最多 50 条 |
| `Response.json(rows)` | 把结果作为 JSON 返回 |

## 运行

```bash
npm run dev
```

打开 http://localhost:3000/api/uplinks → 看到两条 JSON。
push 之后，`https://你的项目.vercel.app/api/uplinks` 也一样。✅ 11/28 两边都通了。

## 踩过的坑

**`Route segment config "dynamic" is not compatible with nextConfig.cacheComponents`**

我第一版写了 `export const dynamic = "force-dynamic"`，这是旧写法。Next.js 16 开了 `cacheComponents` 后不能用，改成在函数里 `await connection()`。

**数字变成了带引号的字符串**

```json
"battery":"3.6", "id":"2"
```

`pg` 故意的：Postgres 的 `numeric` 和 `bigint` 精度比 JavaScript 数字高，直接转数字可能丢精度，所以给字符串。页面显示时再 `Number(...)` 转。

## 存进度

```bash
git add .
git status        # 确认列表里没有 .env.local
git commit -m "Connect to Lakebase and add /api/uplinks"
git push          # Vercel 自动部署
```

→ 下一步：[接收 TTN](05-ttn-webhook.md)
