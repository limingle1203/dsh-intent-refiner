# dsh-intent-refiner

把口语化、略含糊的一段话改写成 AI 能直接理解的完整指令，供你复制粘贴发送。它**不改写、不代发**——只在你点「改写」的那一刻工作。

## 用法

1. 输入框上方有个「改写」小按钮，点一下展开面板。
2. 把想说的话原样贴进文本框（口语、乱、不完整都行）。
3. 点「改写」：模型把它写成一段完整的话（保持原意，不替你加步骤）。
4. 点「复制」，然后自己去对话框粘贴发送。

不会自动拦截你发出的消息，不会替你把话发出去，也不会在后台改写任何东西。

## 配置

在 DSH 插件设置卡片中调整：

| 字段 | 默认 | 说明 |
| --- | --- | --- |
| `provider` | `llm` | 转译引擎：`llm` 复用宿主模型 / `rule` 离线放行 / `openai` / `ollama` |
| `model` | `''` | 模型 id（留空 = 跟随宿主默认模型） |
| `llmProvider` | `''` | `llm` 的路由名（留空 = 跟随宿主默认 provider） |
| `baseUrl` | `''` | `openai`（如 `https://api.openai.com/v1`）/ `ollama` 端点 |
| `apiKey` | `''` | `openai` 密钥 |
| `maxTokens` | `512` | 转译调用的最大输出长度 |
| `timeoutMs` | `12000` | 转译超时；超时/出错/改写过长都退回原话显示，不报错 |
| `riskLevel` | `balanced` | 风险分级阈值：`conservative` / `balanced` / `aggressive` |

## 版本

- **0.3.0（当前）**：改成手动改写——dock 上的「改写」面板（贴原话 → 改写 → 复制）；删掉 `agent/pre-step` 自动改写、开关条、`/state` `/last-refine` `/send` 路由和「已转译」角标。模型直接返回一段可直接粘贴的话（`rewritten`），不再输出「原话：/目标：」标签。
- **0.2.0**：去掉模板话、改用宿主默认模型、开关持久化、失败退回原话。
- **0.1.0**：首版。

## 安装

```bash
dsh plugin add github:limingle1203/dsh-intent-refiner
```

（还没有发到 npm；从 GitHub 装。装完刷新/重启 DSH，输入框上方会出现「改写」按钮。）

## 开发

```bash
npm install
npm run build      # tsc 编译到 lib/
```

## License

MIT
