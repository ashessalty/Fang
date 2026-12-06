// Today's token usage: .usage
import { budgetLimits, getUsage } from '../src/core/budget.js';

export const command = ['usage', 'budget'];
export const tags = ['tools'];

export default async function (m) {
  const usage = getUsage(m.sender, m.chat);
  const limits = budgetLimits();

  return m.reply(
    [
      'Token usage today',
      `You:   ${usage.user} / ${limits.user}`,
      `Chat:  ${usage.chat} / ${limits.chat}`,
      `Total: ${usage.global} / ${limits.global}`,
    ].join('\n'),
  );
}
