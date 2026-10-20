# 观阅

观阅是一个只给自己用的本地观影记录工具，面向 Android，用 Expo 构建。作品分为漫画、电影、剧集。每一次观看都是一条手动保存的记录：保存时间在写入时确定，之后不能改，备注可以不写。数据留在本机，没有账号，断网也能用。

这里不记录进度、评分、封面或统计。界面按「票根手账」来做：记录画成票根，时间线的日期是邮戳。

## 文档

| 文件 | 内容 |
| --- | --- |
| `docs/prd.md` | 产品需求（定稿 v1）。和设计稿不一致时，以这里为准 |
| `docs/test-cases-v1.md` | 测试用例 v1.9 |
| `docs/source-design-v0.1.md` | 源设计说明 |
| `docs/source-ui-v0.1.md` | 源界面说明 |

## 设计

当前设计稿在 `design/v0.3/`，以 `SPEC.md`（UI SPEC v0.3.1）为准。

- `overview-*.png`：总览
- `png/`：各页面的浅色与深色稿

解剖目录 `anat/` 里原先只有一份 HTML，按入库约定没有放进来。票根结构以 `SPEC.md` §2.17 和 `overview-tickets.png` 为准。

## 工程

单仓。共享规则在 `packages/shared`（纯 TypeScript，可单测）。安卓应用在 `apps/mobile`（Expo、Expo Router、expo-sqlite）。

```bash
npm install
npm test
npm run typecheck
npm start
```

网页上查看票根示意：启动后打开 `/dev/tickets`。浅色加 `?scheme=light`，深色加 `?scheme=dark`。

之后打包的 APK 文件名用 `huishou-<versionName>-vc<versionCode>-arm64.apk`（例 `huishou-0.1.0-vc16-arm64.apk`）。GitHub Release 的标题用「回首」。包名仍是 `com.leonxgp.guanyue`。
