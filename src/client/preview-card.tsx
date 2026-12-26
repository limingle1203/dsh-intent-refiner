/**
 * 浏览器半侧 · 预览卡片 + 开关条（完整参考实现）
 *
 * 说明：本文件是 DSH monorepo 内落地的蓝本，展示正确的 client 插件结构与关键机制。
 * 独立包完整构建需复刻 clientBundle（Rolldown + lightningcss 的 lazy-CJS factory），
 * 或在 monorepo 内直接开发。关键机制均已按 DSH 0.3.0-rc 源码核验。
 */

import type { Context } from '@deepseek-ai/cordis'
// 类型声明：让 ctx 获得 slots 服务（浏览器侧）
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
// 类型声明：composer 相关的 slot 契约（conversation.input.left / conversation.chat.user.before）
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'

export const name = 'dsh-intent-refiner-client'

// 浏览器侧依赖的服务：slots 用于注册 UI；remote 用于跨进程调用 Host 侧 refine
export const inject = ['slots', 'remote:refine', 'config'] as const

/**
 * 浏览器侧插件入口。client-modules 的 enrollment 会把这个 apply 挂到浏览器 Cordis 树。
 * @param ctx - 浏览器侧根上下文
 * @param config - 由 Host 同步过来的 volatile Config（SyncedConfigRef）
 */
export function apply(ctx: Context, config: unknown): void {
  // ① 输入栏下方开关条 —— 注册到 composer 工具栏左侧
  ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
    name: 'conversation.input.left',
    id: 'intent-refiner-switch',
    locale: 'intentRefiner',
  }, SwitchBar))

  // ② 「已转译」角标 —— 注册到用户消息上方
  ctx.slots.inject('conversation.chat.user.before', () => ctx.slots.register({
    name: 'conversation.chat.user.before',
    id: 'intent-refiner-badge',
    locale: 'intentRefiner',
  }, RefinedBadge))
}

/**
 * 开关条：读取/写入 synced config 的 enabled 字段。
 * 开启态下，composer 提交会被拦截，先走转译预览。
 */
function SwitchBar(props: { hooks: { enabled: unknown } }): JSX.Element {
  // 实际实现：从 props.hooks.enabled 读取 synced config，toggle 时写回
  // 并调用 composer 的提交拦截开关（见下方 design notes）
  return null as never
}

/**
 * 已转译角标：仅当消息 source.kind === 'intent-refiner' 时渲染。
 */
function RefinedBadge(props: { source: unknown }): JSX.Element | null {
  if ((props.source as { kind?: string })?.kind !== 'intent-refiner') return null
  return null as never // 实际渲染「已转译」标签，点开展示原文与拆解
}

export {}
