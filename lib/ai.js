import { http } from './util.js'

const histories = new Map()
const MAX_HISTORIES = 500 // chats kept in memory; the least recently used is dropped
export const clearHistory = (chatId) => histories.delete(chatId)

export async function ask(app, chatId, prompt, image) {
  const { ai } = app.config
  if (!ai.apiKey && ai.provider !== 'openai') throw new Error('AI is not configured. Set AI_API_KEY (and optionally AI_PROVIDER, AI_MODEL, AI_BASE_URL).')
  const hist = histories.get(chatId) ?? []
  let text

  if (ai.provider === 'anthropic') {
    const content = image
      ? [{ type: 'image', source: { type: 'base64', media_type: image.mime, data: image.data } }, { type: 'text', text: prompt }]
      : prompt
    const r = await http(`${ai.baseUrl || 'https://api.anthropic.com'}/v1/messages`, {
      method: 'POST', timeout: 60000,
      headers: { 'content-type': 'application/json', 'x-api-key': ai.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: ai.model || 'claude-sonnet-5-5', max_tokens: 1024, system: ai.system, messages: [...hist, { role: 'user', content }] }),
    })
    text = r.content?.filter((b) => b.type === 'text').map((b) => b.text).join('')
  } else {
    // OpenAI-compatible chat completions
    const content = image
      ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:${image.mime};base64,${image.data}` } }]
      : prompt
    const r = await http(`${ai.baseUrl || 'https://api.openai.com/v1'}/chat/completions`, {
      method: 'POST', timeout: 60000,
      headers: { 'content-type': 'application/json', ...(ai.apiKey && { authorization: `Bearer ${ai.apiKey}` }) },
      body: JSON.stringify({ model: ai.model || 'gpt-4o-mini', messages: [{ role: 'system', content: ai.system }, ...hist, { role: 'user', content }] }),
    })
    text = r.choices?.[0]?.message?.content
  }
  if (!text) throw new Error('The AI returned an empty answer.')
  hist.push({ role: 'user', content: prompt }, { role: 'assistant', content: text })
  // re-insert so the map stays in least-recently-used order, then cap it
  histories.delete(chatId)
  histories.set(chatId, hist.slice(-ai.memory * 2))
  if (histories.size > MAX_HISTORIES) histories.delete(histories.keys().next().value)
  return text.trim()
}
