# 发布指南

本包已准备好发布（0.1.0 纯 Host 版）。以下步骤需要你在**自己的账号**下执行。

## 前置条件

```bash
npm login                          # 登录你的 npm 账号
gh auth login                      # 登录你的 GitHub 账号
```

## 1. 发布到 npm

```bash
cd dsh-intent-refiner
npm run build                      # tsc 编译到 lib/
npm publish --access public        # 首次发布；后续为 npm publish
```

发布后验证：

```bash
dsh plugin --profile web add dsh-intent-refiner
dsh web                            # 启动无报错即加载成功
```

## 2. 创建 GitHub 仓库并推送

```bash
gh repo create dsh-intent-refiner --public --source=. --push
# 打上 dsh-plugin 标签（插件市场按此标签收录）
gh repo edit dsh-intent-refiner --add-topic dsh-plugin --add-topic deepseek-harness
```

## 3. 提交社区市场收录

打开 https://dshopen.org 提交收录申请，提供：
- npm 包名：`dsh-intent-refiner`
- GitHub 仓库地址
- 许可证（本包为 MIT）

收录后可在 README 放上市场徽章。

## 后续版本（浏览器半侧 UI）

开关条 + 预览卡片的 `client.js` 需在 DSH monorepo 内用 `clientBundle` 构建，
届时恢复 `package.json` 的 `dsh.client` 声明与 `./client` export 后发新版本。
参考实现见 `src/client/`。
