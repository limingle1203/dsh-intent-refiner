# 浏览器半侧（client UI）· 落地蓝本

本目录是「开关条 + 预览卡片 + 已转译角标」的浏览器半侧参考实现，供在 DSH monorepo 内落地时使用。

## 已核验的关键机制（DSH 0.3.0-rc）

| 机制 | 结论 |
| --- | --- |
| bundle 格式 | `client.js` 是 lazy-CJS factory：`window.__ModuleLoader__.load({ id, factory: (require) => {…return module.exports} })`，factory 的 `require` 从共享模块表解析 `@deepseek-ai/dsh-client-ui-slots/client` 等 |
| 浏览器侧插件 | 与 Host 侧同构的 Cordis 插件（`name` / `inject` / `apply(ctx)`），由 client-modules 的 enrollment 挂载 |
| slot 注册 | `ctx.slots.inject('slotName', () => ctx.slots.register({ name, id, locale }, Component))` |
| 开关条 slot | `conversation.input.left`（list，composer 工具栏左侧） |
| 角标 slot | `conversation.chat.user.before`（chain，用户消息上方） |
| synced config | 浏览器侧 `apply(ctx, config)` 收到 `SyncedConfigRef`，Host 的 `.volatile()` 字段经 boot graph 同步 |

## 预览卡片的两块剩余工程（monorepo 内完成）

1. **跨进程调用 refine**：浏览器侧调 Host 侧转译引擎，需定义一个 remote service（`remote:refine`，走 typert protocol 双向绑定，参考 `@deepseek-ai/dsh-api-session-controller` 的 remote 定义方式）。这是预览卡片的核心障碍——浏览器和 Host 是两个进程。
2. **composer 提交拦截**：开启态下拦截 composer 提交，先调 remote refine 弹卡片，确认后 `agent.followup(rewritten)`。拦截点需按 `ui-conversation` 的 composer 提交链路接入。

## 构建

完整构建需复刻 DSH 仓库的 `clientBundle`（`packages/client/tsdown.client.ts`：Rolldown 打包 + lightningcss + CJS factory + 模块表 external + assets），该 preset 依赖仓库内部脚本、未发布到 npm。官方明确「仓库之外的包要自己复刻这一步构建」。

因此：**浏览器半侧的可运行构建应在 DSH monorepo 内完成**（把本包作为 `packages/community/intent-refiner` 加入 workspace，复用 clientBundle）。`switch-bar.tsx` / `preview-card.tsx` 是正确接入点的蓝本。
