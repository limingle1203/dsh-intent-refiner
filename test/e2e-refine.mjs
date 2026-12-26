// Pure-function tests for the refine pipeline (no host packages needed).
import { render, ruleIntent, tooLong, shouldSkip } from '../lib/engine/refine.js'

let failed = 0
function check(name, ok, extra) {
  console.log(`${ok ? '✅' : '❌'} ${name}${ok || extra === undefined ? '' : ' — ' + JSON.stringify(extra)}`)
  if (!ok) failed += 1
}

const original = '帮我看看这个季度的数据，好像不太对，随便整理一下给老板发过去'

// 1. 模型给了 rewritten → 直接用它当要粘贴的话，不带「原话/目标」标签
{
  const intent = { ...ruleIntent(original), rewritten: '请帮我看一下这个季度的数据，核对有没有错，整理成一份简明汇报给老板。', goal: '整理数据' }
  const out = render(intent, original)
  check('render 优先用 rewritten', out === intent.rewritten, out)
  check('rewritten 不带原话/目标标签', !/原话：|目标：/.test(out), out)
}

// 2. 老输出（没有 rewritten）→ 保留兜底格式
{
  const out = render({ ...ruleIntent(original), constraints: ['保持简洁'] }, original)
  check('无 rewritten 时退回原话/目标', out.includes('原话：') && out.includes('目标：') && out.includes('约束：'), out)
}

// 3. tooLong：允许约 2 倍 + 200，再长就拦
{
  check('短改写不拦', !tooLong(original, original + '补一句'))
  check('超长改写被拦', tooLong('短', 'x'.repeat(500)))
}

// 4. ruleIntent：离线不改写
{
  const r = ruleIntent(original)
  check('ruleIntent 不改写', r.goal === original.replace(/[，。！？、；\s]+$/u, '') && r.rewritten === undefined)
}

// 5. shouldSkip 兼容性还在
check('寒暄被跳过', shouldSkip('早安') && shouldSkip('ok') && shouldSkip('念念'))
check('命令被跳过', shouldSkip('/help 我该怎么办才好呢'))
check('长日常话不跳过', !shouldSkip(original))

console.log(failed === 0 ? '\n🎉 全部通过' : `\n❌ ${failed} 项失败`)
process.exit(failed === 0 ? 0 : 1)
