/**
 * THE ASSISTANT: a model at work on the one list of the desk. One job: put the two together, for one message.
 *
 * It has two tools, `look` and `ask`, whatever the desk can do. When an action needs a yes, the list asks the person
 * itself, and the model has no way to say it. For each message there is a new assistant. It knows what has happened
 * before from its first look, as the trail of the desk stays, also what the person has done in the meantime.
 */
import { Agent, defineTool, isPaused, type LLMProvider } from 'agentfootprint';
import { agentTools, type Tool } from 'foottrailjs/tools';
import type { Desk } from '../desk/wiring.js';

const ROLE =
  'You are the assistant of a small support desk, and work beside the person who uses it. Keep replies short, and say only ' +
  'what has really happened. When the desk says no, say so, and give its reason.';

/** Puts a question to the person. `false` is a no. */
export type AskPerson = (question: string) => Promise<boolean>;

export interface Helpers {
  readonly provider: LLMProvider;
  readonly model: string;
  readonly askPerson: AskPerson;
}

/** One call of the model, with what it got to read for it. */
export interface Call {
  readonly name: string;
  readonly input: unknown;
  readonly answer: unknown;
}

export interface Reply {
  readonly text: string;
  readonly calls: readonly Call[];
}

export async function answerTo(message: string, desk: Desk, { provider, model, askPerson }: Helpers): Promise<Reply> {
  const calls: Call[] = [];
  const { system, tools, turn } = agentTools(
    desk.list.agent(),
    async (question) => (await askPerson(question.join(' '))) && 'user',
  );
  const asTool = ({ name, description, inputSchema }: Tool) =>
    defineTool<object>({
      name,
      description,
      inputSchema,
      async execute(input, { toolCallId, signal }) {
        const [told] = await turn([{ name, input, id: toolCallId }], signal);
        const answer: unknown = JSON.parse(JSON.stringify(told)); // only what the model may read, as data
        calls.push({ name, input, answer });
        return answer;
      },
    });

  const agent = Agent.create({ provider, model, name: 'Desk assistant', maxIterations: 16 })
    .system(`${ROLE}\n\n${system}`)
    .tools(tools.map(asTool))
    .build();
  const said = await agent.run({ message });
  return { text: isPaused(said) ? 'The assistant has stopped with a question of its own, and this app has no way to answer it.' : said, calls };
}
