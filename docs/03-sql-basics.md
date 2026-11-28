# 3. SQL 入门：INSERT、SELECT、WHERE、UPDATE

← [回到目录](README.md)

SQL Editor 就是草稿纸：写一段、Run、看结果、清空（Cmd+A → Delete）、再写下一段。建表的 SQL 跑过一次就别再跑，会报 `already exists`。

## INSERT：加数据

```sql
INSERT INTO devices (dev_eui, name, customer, type)
VALUES ('70B3D57ED0000001', 'Cold Room Sensor 1', 'Demo Foods', 'temperature');
```

- `INSERT INTO 表名 (列名…)`：往哪张表的哪几列写。
- `VALUES (值…)`：值的顺序和列名一一对应。
- 文字用单引号 `'...'`。数字不用。
- 没写的列（`created_at`）用默认值。

加一条消息：

```sql
INSERT INTO uplinks (dev_eui, received_at, f_cnt, battery, rssi, temperature)
VALUES ('70B3D57ED0000001', now(), 1, 3.6, -85, 4.2);
```

- `now()` = 当前时间。
- dev_eui 必须先在 devices 里存在（外键）。

我自己写的水表（没温度，就不写 temperature 列）：

```sql
INSERT INTO devices (dev_eui, name, customer, type)
VALUES ('70B3D57ED0000002', 'Water Meter 1', 'Demo Water', 'water_meter');

INSERT INTO uplinks (dev_eui, received_at, f_cnt, battery, rssi)
VALUES ('70B3D57ED0000002', now(), 1, 3.6, -85);
```

约定：
- **每台设备的 f_cnt 各自从 1 开始数**，不会接着别的设备数。
- **battery 统一用电压（V）**。同一列单位必须一致，不然以后算"低电量"会错。

## SELECT：查数据

```sql
SELECT * FROM uplinks;
```

`*` = 所有列。

## WHERE：筛选

```sql
SELECT * FROM uplinks WHERE temperature > 4;
```

- `>` 不含 4，`>=` 含 4。写告警规则要分清。
- **NULL 的规则**：水表的 temperature 是空（NULL）。`NULL > 4` 既不是真也不是假，所以那一行被跳过。一张表里混着各种设备，这样筛正好只剩温度计。

## UPDATE：改数据

```sql
UPDATE uplinks SET f_cnt = 1, battery = 3.6
WHERE dev_eui = '70B3D57ED0000002';
```

⚠️ **UPDATE 一定要带 WHERE**，不然整张表每一行都会被改。

## 常见报错

| 报错 | 原因 |
|---|---|
| `already exists` | 表已经建过了 |
| `duplicate key value violates unique constraint` | 主键或 UNIQUE 重复，比如同一台设备 INSERT 了两次 |
| `violates foreign key constraint` | uplinks 里的 dev_eui 在 devices 里没有 |
| `violates check constraint` | type 不是那三种之一 |

## UNIQUE 什么时候会拦

用 `now()` 插两次**不会**报错：每次时间不同。想看它拦截，把时间写死，同一条跑两次：

```sql
INSERT INTO uplinks (dev_eui, received_at, f_cnt, battery, rssi, temperature)
VALUES ('70B3D57ED0000001', '2026-11-28 10:00:00+01', 2, 3.6, -85, 4.5);
-- 第二次运行会报 duplicate key
```

这就是 TTN 重发同一条消息时的情况。

## 时间显示的是 UTC

查出来是 `09:30:30+00`，`+00` = UTC。荷兰冬天是 UTC+1，所以实际是 10:30。数据库统一存 UTC，网页显示时再转当地时间。

## f_cnt 和 RSSI

- **f_cnt**：设备每发一条 +1。收到 5 然后 8 → 6、7 丢了。突然变小 → 设备重启了。
- **RSSI**：网关收到的信号强度，dBm，负数，越接近 0 越强。约 -30~-90 好，-90~-110 一般，-110~-120 以下很弱。TTS JSON 里在 `rx_metadata[0].rssi`。
- 一起看：f_cnt 跳号 **且** RSSI 很低 → 多半是覆盖问题，建议加网关或挪位置。

→ 下一步：[第一个 API](04-first-api.md)
