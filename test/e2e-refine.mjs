import { Context } from '@deepseek-ai/cordis'
import { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } from '@deepseek-ai/dsh-agent-loop-testkit'
import { createUserMessage, LlmAdapter } from '@deepseek-ai/dsh-llm'
import { brandString } from '@deepseek-ai/dsh-brand'
import * as intentRefiner from '../lib/index.js'

// 假模型：记录每次收到的请求，返回固定文本
class MockAdapter extends LlmAdapter {
  requests = []
  constructor() { super() }
  resolveModel(provider, model) { return Promise.resolve({ provider, id: model, name: model }) }
  async * stream(options) {
    this.requests.push(options)
    const text = '收到，我会先核对数据口径，再整理成给老板的简明汇报。'
    yield { type: 'block-start', index: 0, blockType: 'text' }
    for (const c of text) yield { type: 'text-delta', index: 0, text: c }
    yield { type: 'block-end', index: 0, block: { type: 'text', text } }
    yield { type: 'usage', usage: { inputTokens: 10, outputTokens: text.length } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
}

function waitForIdle(ctx, agent) {
  return new Promise((resolve) => {
    const off = ctx.on('agent/status', ({ agent: a, status }) => {
      if (a === agent && status === 'idle') { off(); resolve() }
    })
  })
}

async function main() {
  const ctx = new Context()
  await mountAgentLoopTestDependencies(ctx, { systemPrompt: {} })
  const harness = await mountAgentLoopTestHarness(ctx)
  const mock = new MockAdapter()
  ctx.llm.registerAdapter(['mock'], mock)
  await ctx.plugin(intentRefiner, {
    enabled: true, mode: 'direct', riskLevel: 'balanced', provider: 'rule',
    model: '', llmProvider: 'deepseek', baseUrl: '', apiKey: '', timeoutMs: 1500,
  })
  const agent = await harness.create(brandString('e2e-session'), { provider: 'mock', model: 'mock-model' })

  const input = '帮我看看这个季度的数据，好像不太对，随便整理一下给老板发过去'
  agent.followup(createUserMessage({ content: [{ type: 'text', text: input }], source: { kind: 'user' } }))
  await waitForIdle(ctx, agent)

  const req = mock.requests[0]
  const modelSaw = req.messages
    .map(m => (m.content ?? []).filter(b => b.type === 'text').map(b => b.text).join(''))
    .join(' | ')
  console.log('=== 模型实际收到的消息 ===')
  console.log(modelSaw)
  console.log('')

  const refined = modelSaw.includes('【任务目标】')
  const events = agent.session.snapshotEvents()
  const finalText = events
    .filter(e => e.type === 'assistant/message')
    .map(e => e.data.message.content.filter(b => b.type === 'text').map(b => b.text).join(''))
    .join('')

  console.log('转译是否生效（模型收到【任务目标】）:', refined ? '✅ 是' : '❌ 否')
  console.log('Agent 最终回复:', JSON.stringify(finalText))

  await ctx.fiber.dispose()
  if (refined) { console.log('\n🎉 端到端验证通过：输入 → 转译 → 执行'); process.exit(0) }
  console.log('\n❌ 转译未生效'); process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
