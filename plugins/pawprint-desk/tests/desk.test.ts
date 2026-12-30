import { expect, test } from 'claude-code/testing'

const BED = [{ id: 'cloud-bed', name: 'Cloudrest Bed', before: 6400, after: 4480, cost: 4800, profit: -320, margin: -7.1 }]
const TUG = [{ id: 'rope-tug', name: 'Harbor Rope Tug', before: 1299, after: 1039, cost: 420, profit: 619, margin: 59.6 }]

/** Stands in for Claude Code: runs the preview, answers the question, and records what got through. */
function desk(on, { plan = BED, answer = 'Refuse', exitCode = 0, stdout = JSON.stringify(plan) } = {}) {
  const seen = { ran: [] as any[], asked: [] as string[], previews: [] as string[][], spawned: 0 }
  on('process.run', ($, e) => {
    seen.previews.push(e.argv)
    return { value: { exitCode, stdout, stderr: exitCode ? 'Unknown product: bed' : '' } }
  })
  on('tool.call', ($, e) => {
    if (e.tool !== 'AskUserQuestion') {
      seen.ran.push(e)
      return { result: 'ok' }
    }
    seen.asked.push(e.questions[0].question)
    if (answer === 'nobody') return { deny: 'nobody to ask' }
    return { result: { answers: { [e.questions[0].question]: answer } } }
  })
  on('agent.spawn', ($, e) => {
    seen.spawned += 1
    return { model: e.model ?? 'opus' }
  })
  return seen
}
const bash = (command: string) => ({ tool: 'Bash', command })

test('a losing sale waits, shows the loss, and stops on Refuse', async ($, on) => {
  const seen = desk(on)
  const result = await $.tool.call(bash('npm run sale -- apply 30 cloud-bed --ends 2027-01-05'))
  expect(seen.asked[0]).toContain('$64.00 → $44.80, we paid $48.00. $3.20 lost on each one.')
  expect(seen.asked[0]).toContain('until 2027-01-05')
  expect(result.deny).toContain('did not approve')
  expect(seen.ran).toHaveLength(0)
})

test('a yes runs the exact command', async ($, on) => {
  const seen = desk(on, { plan: TUG, answer: 'Put it live' })
  await $.tool.call(bash('npm run sale -- apply 20 rope-tug'))
  expect(seen.asked[0]).toContain('at least 10% margin')
  expect(seen.ran).toHaveLength(1)
  expect(seen.ran[0].command).toBe('npm run sale -- apply 20 rope-tug')
})

test('dismissing the question, or nobody there, means no', async ($, on) => {
  const seen = desk(on, { answer: 'nobody' })
  const result = await $.tool.call(bash('npm run sale -- apply 30 cloud-bed'))
  expect(result.deny).toContain('did not approve')
  expect(seen.ran).toHaveLength(0)
})

test('typing something else means no', async ($, on) => {
  const seen = desk(on, { answer: 'hmm, maybe' })
  await $.tool.call(bash('npm run sale -- apply 30 cloud-bed'))
  expect(seen.ran).toHaveLength(0)
})

test('a failed preview stops the sale without asking', async ($, on) => {
  const seen = desk(on, { exitCode: 1 })
  const result = await $.tool.call(bash('npm run sale -- apply 30 bed'))
  expect(result.deny).toContain('Unknown product: bed')
  expect(seen.asked).toHaveLength(0)
  expect(seen.ran).toHaveLength(0)
})

test('a broken check stops the sale', async ($, on) => {
  const seen = desk(on, { stdout: 'not json' })
  const result = await $.tool.call(bash('npm run sale -- apply 30 cloud-bed'))
  expect(result.deny).toContain('the check itself failed')
  expect(seen.ran).toHaveLength(0)
})

for (const command of [
  'npm run sale -- preview 20 && npm run sale -- apply 30',
  'npm run sale -- apply $PERCENT',
  'npm run sale -- apply 30; echo done',
  'node -e "import(\'./src/services/promos.js\').then((m) => m.applySale(store, x))"',
  'sqlite3 data/pawprint.db "UPDATE products SET sale_price = 1"',
]) {
  test('can\'t read it, so refuses: ' + command.slice(0, 48), async ($, on) => {
    const seen = desk(on, { answer: 'Put it live' })
    const result = await $.tool.call(bash(command))
    expect(result.deny).toContain('Price hold')
    expect(seen.ran).toHaveLength(0)
  })
}

test('previews, ending a sale and other commands are left alone', async ($, on) => {
  const seen = desk(on)
  for (const command of ['npm run sale -- preview 30', 'npm run sale -- end', 'npm test', 'git commit -m "apply feedback"']) await $.tool.call(bash(command))
  expect(seen.ran).toHaveLength(4)
  expect(seen.asked).toHaveLength(0)
})

test('a general helper with no model moves to the cheaper one', async ($, on) => {
  const seen = desk(on)
  await $.tool.call({ tool: 'Agent', subagent_type: 'general-purpose', prompt: 'x', description: 'x' })
  await $.tool.call({ tool: 'Agent', prompt: 'x', description: 'x' })
  expect(seen.ran.map((e) => e.model)).toEqual(['haiku', 'haiku'])
})

test('a chosen model, a named agent and a fork keep theirs', { options: { helperModel: 'haiku' } }, async ($, on) => {
  const seen = desk(on)
  await $.tool.call({ tool: 'Agent', subagent_type: 'general-purpose', model: 'opus', prompt: 'x', description: 'x' })
  await $.tool.call({ tool: 'Agent', subagent_type: 'tech-lead', prompt: 'x', description: 'x' })
  await $.tool.call({ tool: 'Agent', subagent_type: 'fork', prompt: 'x', description: 'x' })
  expect(seen.ran.map((e) => e.model ?? null)).toEqual(['opus', null, null])
})

test('the limit refuses the next one, but not a resumed one', { options: { maxAgents: 2 } }, async ($, on) => {
  const seen = desk(on)
  const results = await Promise.all([$.agent.spawn({}), $.agent.spawn({}), $.agent.spawn({})])
  expect(results.filter((r) => r.deny)).toHaveLength(1)
  await $.agent.spawn({ resume: { agentId: 'a1' } })
  expect(seen.spawned).toBe(3)
  const crew = await $.command.run({ command: 'crew', args: '' })
  expect(crew.text).toBe('Subagents started: 2 of 2. Moved to haiku: 0. Refused: 1.')
})
