# 1. 准备：repo、Vercel、环境变量

← [回到目录](README.md)

## 做了什么

1. 在 `~/Documents/iot-device-health.nosync` 用 create-next-app 建了 Next.js 项目（默认选项）。
   - `.nosync` 后缀让 iCloud 不同步这个文件夹，免得 `node_modules` 被上传。
2. 用 `gh` 登录 GitHub，建了公开仓库 `im00im00/iot-device-health` 并推送。
3. Vercel 用个人账号（Continue with GitHub，Hobby 免费版），导入这个仓库。之后每次 `git push` 都会自动部署。
   - 没用 As It Is 的 Vercel 账号：那是公司/项目的账号，求职项目要和它分开。
4. 在 Databricks Free Edition 建了 Lakebase 项目 `iot-device-health`（区域 us-east-2，分支 production）。

## GitHub 登录和推送

```bash
gh auth login          # 选 GitHub.com → HTTPS → 浏览器登录
gh auth status         # 确认已登录
cd ~/Documents/iot-device-health.nosync
gh repo create iot-device-health --public --source=. --push
```

> 设备授权流程不会自动跳转回终端：浏览器里看到 Congratulations 就是成功了，回终端看 `gh auth status`。

## 环境变量 DATABASE_URL

**为什么需要它**：代码要连数据库，必须知道四件事：连哪台服务器（主机名）、用哪个账号（用户名）、密码、哪个数据库。`DATABASE_URL` 把这四样打包成一行。

**为什么放环境变量，不直接写进代码**：

- 代码在公开的 GitHub 上，写进代码 = 密码公开。
- 本地和线上可以用不同的值，代码一个字不用改。
- 换密码只改设置，不用改代码、不用重新提交。

应用连数据库用的地址，格式：

```
postgresql://用户名:密码@主机名/数据库名?sslmode=require
```

我们最终用的（密码不写在这里）：

```
postgresql://vercel_app:【密码】@ep-polished-fire-d8jfrgq4-pooler.database.us-east-2.cloud.databricks.com/databricks_postgres?sslmode=require
```

放在三个地方：

| 地方 | 做法 |
|---|---|
| Vercel | Settings → Environment Variables → `DATABASE_URL`，类型 Secret，Production / Preview / Development 都勾 |
| 本地 | 项目根目录的 `.env.local`（和 `package.json` 同一层） |
| 备份 | 密码管理器 |

`.env.local` 内容：

```
DATABASE_URL="postgresql://vercel_app:你的密码@ep-polished-fire-d8jfrgq4-pooler...?sslmode=require"
```

确认它不会进 git：

```bash
git check-ignore .env.local   # 输出 .env.local 就是已忽略
```

create-next-app 的 `.gitignore` 默认就忽略 `.env*`。

## 为什么用户名不是我的邮箱

Lakebase 的 Connect 窗口默认显示用你 Databricks 账号（邮箱）登录的字符串。那是 **OAuth**：密码位置放的是临时 token，**一小时过期**。Vercel 这种一直在线的应用用不了。

所以另建了一个 **Postgres 密码角色** `vercel_app`，密码固定。详见 [第 2 步](02-lakebase.md)。

## 密码里有特殊符号怎么办

连接字符串里 `@ : / # ? %` 有特殊含义，密码里有这些要编码：`@` → `%40`，`:` → `%3A`，`/` → `%2F`，`#` → `%23`，`?` → `%3F`，`%` → `%25`。

→ 下一步：[Lakebase](02-lakebase.md)
