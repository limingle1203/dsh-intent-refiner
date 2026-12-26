# 发布指南

本包目前通过 GitHub 仓库直接安装，**不发 npm**。DSH 插件市场（dsh-market）的收录来自
`awesome-dsh-plugin/awesome-dsh-plugin` 的 `data/plugins/*.yml`，提交方式是一个 PR。

## 当前状态

- GitHub：https://github.com/limingle1203/dsh-intent-refiner （public）
- 安装：`dsh plugin add github:limingle1203/dsh-intent-refiner`
- 市场：已向 `awesome-dsh-plugin/awesome-dsh-plugin` 提交收录条目（一个 YAML 文件）

## 市场收录条目

文件：`data/plugins/limingle1203__dsh-intent-refiner.yml`

```yaml
url: https://github.com/limingle1203/dsh-intent-refiner
name: limingle1203/dsh-intent-refiner
category: ui
description:
  en: Manual dock panel that rewrites a casual Chinese/English message into one clear instruction to copy and paste yourself.
  zh: 输入框上方的手动改写面板：贴一段口语化的话，改成 AI 好懂的完整指令，复制后自己粘贴发送。
```

注意：`description` 里如果有 `: `（冒号加空格）必须加引号。仓库要满 1 天才能过 CI。

## 发布新版本

1. 改 `package.json` 的 `version`
2. 把 `lib/`（编译产物）和 `client.js` 一起提交——市场从仓库根直接装，没有构建步骤
3. `git tag vX.Y.Z && git push origin main --tags`
4. 市场条目不需要改版本号（只指向仓库）
