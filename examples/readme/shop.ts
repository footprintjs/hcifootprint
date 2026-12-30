import { createActions, createTrail } from 'foottrailjs';
import { agentTools } from 'foottrailjs/tools';
import { buildNavigationGraph } from 'hcifootprint';
import { joinActionList } from 'hcifootprint/action-list';

// Your app, as it is.
const shop = { inCart: 0 };

// 1. Say what can be done on the page.
const map = buildNavigationGraph('shop', {
  pages: {
    shop: {
      actions: {
        add: { does: 'Put the red dress into the cart', input: 'none', reads: ['inCart'], writes: ['inCart'] },
        order: {
          does: 'Order what is in the cart',
          input: 'none',
          reads: ['inCart'], // a yes counts only while nothing of this has changed
          writes: ['inCart'],
          enabledWhen: { inCart: { gt: 0 } }, // when the button is live
          confirm: true, // an agent needs the yes of a person
        },
      },
    },
  },
});

// 2. Connect your functions, and say what stands there now.
const session = map.createSession({ node: 'shop', state: { inCart: 0 } });
const set = (inCart: number) => {
  shop.inCart = inCart;
  session.updateState({ inCart }); // after each change, whoever made it
};
session.registerActions('shop', {
  handlers: { add: () => set(shop.inCart + 1), order: () => set(0) },
});

// 3. Give an agent two tools. Where you want a yes, a person is asked.
const list = createActions(createTrail());
joinActionList(session, list);
const agent = agentTools(list.agent(), async (question) => {
  console.log('A person reads:', question);
  return 'user' as const; // in your app: what they have clicked on
});

// Your model gets `agent.system` and `agent.tools`. Whatever it calls, you give to `agent.turn`:
await agent.turn([{ name: 'look' }]);
for (const action of ['shop.order', 'shop.add', 'shop.order']) {
  const [answer] = await agent.turn([{ name: 'ask', input: { action } }]);
  console.log(action, JSON.stringify(answer));
}
