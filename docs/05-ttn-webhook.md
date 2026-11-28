# 5. 接收 TTN：webhook + 设备

← [回到目录](README.md)

状态：🔄 代码已给，待建文件、push、配 TTN。

## 目标

TTN 每收到一条设备消息，就 POST 到我们的 `/api/ttn`，我们把它写进 Lakebase。之后不用再手写 INSERT。

## 建文件

```bash
cd ~/Documents/iot-device-health.nosync
mkdir -p lib app/api/ttn
touch lib/db.ts app/api/ttn/route.ts
```

`lib/db.ts` 见 [第 4 步](04-first-api.md)。

`app/api/ttn/route.ts`：

```ts
import { pool } from "@/lib/db";
import { connection } from "next/server";

export async function POST(req: Request) {
  await connection();

  // 只接受带正确暗号的请求
  if (req.headers.get("x-webhook-secret") !== process.env.WEBHOOK_SECRET) {
    return new Response("unauthorized", { status: 401 });
  }

  const body = await req.json();
  const up = body.uplink_message;
  if (!up) return new Response("ignored"); // 不是上行消息就跳过

  const d = up.decoded_payload ?? {};
  await pool.query(
    `INSERT INTO uplinks (dev_eui, received_at, f_cnt, battery, rssi, temperature, payload)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (dev_eui, received_at) DO NOTHING`,
    [
      body.end_device_ids.dev_eui,
      body.received_at,
      up.f_cnt ?? null,
      d.battery ?? null,
      up.rx_metadata?.[0]?.rssi ?? null,
      d.temperature ?? null,
      d,
    ]
  );
  return new Response("ok");
}
```

### 逐行解释

| 代码 | 意思 |
|---|---|
| `POST` | TTN 用 POST 推数据（GET 是读，POST 是送） |
| `x-webhook-secret` | 暗号。网址是公开的，谁都能往里 POST；只有带对暗号的才收 |
| `401` | HTTP 状态码"未授权" |
| `body.uplink_message` | TTN 还会推别的事件（入网等），只处理上行消息 |
| `?? {}` / `?? null` | 左边没有值就用右边的。字段缺了也不会崩 |
| `?.` | 可选链：`rx_metadata` 不存在时不报错，直接得到 undefined |
| `$1 … $7` | 参数占位符。数据单独传，不拼进 SQL → 防 SQL 注入 |
| `ON CONFLICT … DO NOTHING` | 撞上 UNIQUE（TTN 重发）时安静跳过，不报错不重复 |

### TTS JSON → 列

| 列 | TTS JSON 里的位置 |
|---|---|
| dev_eui | `end_device_ids.dev_eui` |
| received_at | `received_at` |
| f_cnt | `uplink_message.f_cnt` |
| rssi | `uplink_message.rx_metadata[0].rssi` |
| temperature | `uplink_message.decoded_payload.temperature` |
| battery | `uplink_message.decoded_payload.battery` |
| payload | 整个 `decoded_payload` |

## 暗号 WEBHOOK_SECRET

```bash
openssl rand -hex 24
```

- 加进 `.env.local`：`WEBHOOK_SECRET="..."`
- Vercel 加同名变量（Secret，三个环境都勾）。**新变量要等下次部署才生效**。

```bash
git add . && git status
git commit -m "Add TTN webhook endpoint"
git push
```

## TTN 控制台（个人账号，eu1.cloud.thethings.network）

没有真设备也能做：TTN 可以 **Simulate uplink**，走的流程和真消息一样，也会触发 webhook。

1. **建应用**：Applications → Create application，ID `iot-device-health`。
2. **手动加设备**：End devices → Register end device → Enter end device specifics manually
   - Frequency plan：Europe 863-870 MHz (SF9 for RX2)
   - LoRaWAN version：1.0.3
   - JoinEUI：全 0
   - DevEUI：`70B3D57ED0000001`（和数据库里的温度计一致，不然外键会拦）
   - AppKey：Generate
   - End device ID：`cold-room-sensor-1`
3. **配 webhook**：Integrations → Webhooks → Add webhook → Custom webhook
   - Base URL：`https://你的项目.vercel.app/api/ttn`
   - Additional headers：`x-webhook-secret` = 你的暗号
   - 勾 Uplink message
4. **模拟一条**：设备页 → Messaging → Simulate uplink，FPort 1，decoded payload：
   ```json
   {"temperature": 5.1, "battery": 3.5}
   ```
   （如果只能填十六进制 bytes，需要先配 payload formatter。）
5. 打开 `/api/uplinks`，应该多出一条。

模拟消息可能没有 `rssi`（没有真网关收），会存成 NULL，正常。

## 以后换真设备

- 设备和 gateway 都注册在**个人 TTN 账号**，不放公司 TTS 租户。gateway 如果在公司账号下，要先在那边删掉/unclaim。
- 计划：温度传感器 ×2（主角，放冰箱演示温度异常）、门磁 ×1；水表继续模拟。
- 真设备的解码器来自 Device Repository，字段名各家不同（如 `TempC_SHT`、`BatV`）。到货后拿一条真实消息，改上面的字段映射。原始数据都在 `payload` 里，不会丢。
- 大量历史数据（几台设备 × 30 天）不靠 TTN，第 6 步用 SQL `generate_series` 生成。

→ 下一步：Lakehouse 闭环（待写）
