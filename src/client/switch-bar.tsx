/**
 * 浏览器半侧 · 输入栏下方开关条（参考实现）
 *
 * 说明：DSH 的浏览器半侧通过 `dsh.client` 声明 + `./client` 导出（lazy-CJS factory 格式）接入，
 * 完整构建需在 DSH monorepo 内使用 clientBundle（packages/client/tsdown.client.ts）复刻，
 * 独立包自行复刻 lazy-CJS factory 构建。本文件展示正确的 slot 接入方式，供在 monorepo 内落地时使用。
 *
 * 关键扩展点（已按 DSH 0.3.0-rc 源码核验）：
 * - 'conversation.composer.bar'  kind:'single' scope:'session-maybe'  —— composer 工具栏
 * - 'conversation.input.left'    kind:'list'   scope:'session'        —— 工具栏左侧紧凑控件（推荐挂开关）
 * - 'conversation.input.right'   kind:'list'   scope:'session'        —— 发送按钮前的控件
 * - 'conversation.chat.user.before' kind:'chain' scope:'session'      —— 用户消息上方装饰（「已转译」角标）
 * - 'conversation.chat.user-actions' kind:'list' scope:'session'      —— 用户消息操作行（回看原文）
 */

// import type { Context } from '@deepseek-ai/cordis'
// import { useState } from 'react'

// export const name = 'dsh-intent-refiner-client'

// export function apply(ctx: Context): void {
//   // 开关条：注册到 composer 工具栏左侧
//   ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
//     name: 'conversation.input.left',
//     id: 'intent-refiner-switch',
//     locale: 'intentRefiner',
//   }, SwitchBar))

//   // 已转译角标：注册到用户消息上方
//   ctx.slots.inject('conversation.chat.user.before', () => ctx.slots.register({
//     name: 'conversation.chat.user.before',
//     id: 'intent-refiner-badge',
//     locale: 'intentRefiner',
//   }, ({ source }) => {
//     // 仅当消息 source.kind === 'intent-refiner' 时渲染角标
//     if ((source as { kind?: string })?.kind !== 'intent-refiner') return null
//     return <Badge label="已转译" onClick={() => openDetail()} />
//   }))
// }

// function SwitchBar() {
//   const [enabled, setEnabled] = useState(false)
//   // 开启态写入 ctx.config（Host 侧 `enabled` 字段），并给 composer 加高亮边框
//   return (
//     <button
//       role="switch"
//       aria-checked={enabled}
//       onClick={() => setEnabled(!enabled)}
//     >
//       {enabled ? '意图转译 · 已开启' : '意图转译 · 关闭'}
//     </button>
//   )
// }

export {}
