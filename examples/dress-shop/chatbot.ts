/**
 * Dress-shop chatbot — Claude drives the mock app through HCIFootprint.
 *
 * The loop demonstrates the full serving contract:
 *  - Claude gets two tools, whatever the shop offers: `look` and `ask` (list.ts puts the shop on the list)
 *  - a look says what can be done now, what cannot and why, and what has happened since the last one
 *  - the list asks the person at the prompt for a yes, before Claude places an order
 *  - type `!affordance-id {json}` at the prompt to simulate a MANUAL user action
 *    between questions — the next look tells Claude of it.
 *
 * Run:  npm run demo:chat   (credentials resolve from ANTHROPIC_API_KEY or `ant auth login`)
 */
import readline from 'node:readline/promises';
import Anthropic from '@anthropic-ai/sdk';
import { agentTools } from 'foottrailjs/tools';
import { shopList } from './list.js';
import { createDressShopApp } from './store.js';

const MODEL = 'claude-opus-4-8';

const ROLE = 'You are the shopping assistant for a small dress store. Keep replies short and grounded in what actually happened.';

async function main(): Promise<void> {
  const app = createDressShopApp();
  const session = app.session;
  const client = new Anthropic();
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const history: Anthropic.MessageParam[] = [];

  /** The person says yes at the prompt, and sees what is in the cart. */
  const agent = agentTools(shopList(app).agent({ kind: 'agent', run: 'chat' }), async (question) => {
    const answer = await rl.question(`${question.join(' ')} (${String(app.appState()['cart'])})? y/n> `);
    return answer.trim() === 'y' && 'user';
  });
  const tools = agent.tools.map(({ name, description, inputSchema }) => ({ name, description, input_schema: inputSchema }));

  console.log('dress-shop chatbot — chat normally; `!affordance-id {"json":"payload"}` simulates a');
  console.log('manual user click; /state /quit are local commands.\n');

  for (;;) {
    const line = (await rl.question('you> ')).trim();
    if (!line) continue;
    if (line === '/quit') break;
    if (line === '/state') {
      console.log(JSON.stringify(session.state(), null, 2));
      continue;
    }
    if (line.startsWith('!')) {
      // Simulated MANUAL action: the human drives the app directly (source 'user').
      const [id, ...rest] = line.slice(1).split(' ');
      const payload = rest.length > 0 ? JSON.parse(rest.join(' ')) : undefined;
      const result = session.fire(id, { source: 'user', payload });
      console.log(result.ok ? `  [user fired ${id}]` : `  [rejected: ${result.reason}]`);
      await new Promise((resolve) => setTimeout(resolve, 0)); // let the handler settle
      continue;
    }

    // ── one chat turn: the question in, tool loop until end_turn ────────────
    history.push({ role: 'user', content: line });

    for (;;) {
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: 16000,
        thinking: { type: 'adaptive' },
        system: `${ROLE}\n\n${agent.system}`,
        tools,
        messages: history,
      });

      for (const block of response.content) {
        if (block.type === 'text') console.log(`claude> ${block.text}`);
      }
      history.push({ role: 'assistant', content: response.content });

      if (response.stop_reason !== 'tool_use') break;

      const calls = response.content.filter((block) => block.type === 'tool_use');
      for (const { name, input } of calls) console.log(`  [${name} ${JSON.stringify(input)}]`);
      const answers = await agent.turn(calls);
      history.push({
        role: 'user',
        content: calls.map(({ id }, at) => ({ type: 'tool_result', tool_use_id: id, content: JSON.stringify(answers[at]) })),
      }); // all results in ONE message
    }
  }
  rl.close();
}

main().catch((error) => {
  if (error instanceof Anthropic.AuthenticationError) {
    console.error(
      'No Claude API credentials found. Set ANTHROPIC_API_KEY or run `ant auth login`, then retry.',
    );
    process.exit(1);
  }
  throw error;
});
