# dsh-intent-refiner

把含糊、口语化的需求拆解重构为 AI 更易执行的任务指令，应用于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）。

默认**关闭**，日常聊天零打扰；开启后，首轮用户输入会先经过「意图转译」再交给 Agent 执行。

## 状态

- **M1 已完成**：`agent/pre-step` 无感改写链路（`direct` 模式）+ 转译引擎四种 provider（`rule` 离线 / `llm` 复用宿主模型 / `openai` 兼容端点 / `ollama` 本地），`openai` 已端到端验证。
- **Host 侧已实测加载**：`dsh plugin --profile web add <本包>` 识别为 bundle，`dsh web` 启动无报错，插件行进入 profile。
- **端到端已验证**：`npm run test:e2e` 用假模型适配器走通「输入 → `agent/pre-step` 转译 → 模型收到结构化指令 → Agent 回复」，断言模型收到的消息含 `【任务目标】`。
- **UI 已核验、参考实现已就位**：开关条挂 `conversation.input.left`，角标挂 `conversation.chat.user.before`；完整浏览器半侧构建需在 DSH monorepo 内复刻 `clientBundle`（见 `src/client/README.md`）。

## 安装

```bash
dsh plugin add dsh-intent-refiner
```

## 配置

在 DSH 插件设置卡片中调整：

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | `false` | 总开关，关闭时完全旁路 |
| `mode` | `direct` | `direct` 无感改写并发送；`preview` 先弹确认卡片（UI 构建中） |
| `riskLevel` | `balanced` | 风险分级阈值：`conservative` / `balanced` / `aggressive` |
| `provider` | `rule` | 转译引擎：`rule` 离线 / `llm` / `openai` / `ollama` |
| `model` | `''` | 模型 id（`llm`/`openai`/`ollama` 使用） |
| `llmProvider` | `deepseek` | `llm` provider 的路由名 |
| `baseUrl` | `''` | `openai`（如 `https://api.openai.com/v1`）/ `ollama` 端点 |
| `apiKey` | `''` | `openai` 密钥 |
| `timeoutMs` | `1500` | 转译超时；超时原文直发 |

## 发布范围

- **0.1.0（当前）**：纯 Host 版——`agent/pre-step` 无感改写（`direct` 模式）+ 四 provider 转译引擎，`dsh plugin add dsh-intent-refiner` 即用。
- **后续版本**：浏览器半侧开关条 + 预览卡片（`preview` 模式），需在 DSH monorepo 内构建 `client.js` 后发布。

## 开发

```bash
npm install
npm run build      # tsc 编译到 lib/
```

## License

MIT
