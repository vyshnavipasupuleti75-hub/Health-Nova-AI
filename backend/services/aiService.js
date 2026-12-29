import { detectLanguage, getChatReply } from './chatService.js';

const DEFAULT_MODEL = 'gemini-flash-latest';
// Google recommended this model for this key when the previous request returned 404.
const DEFAULT_FALLBACK_MODEL = 'gemini-3.8-flash';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function requestGemini({ apiKey, model, contents, instruction, requestId, deadline }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const timeoutMs = Math.min(30000, deadline - Date.now());
  if (timeoutMs <= 0) {
    const error = new Error('Gemini response exceeded the chat request time budget');
    error.status = 504;
    error.providerCode = 'REQUEST_DEADLINE_EXCEEDED';
    error.model = model;
    throw error;
  }
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instruction }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 1200 },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    error.model = model;
    error.providerCode ||= error.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR';
    throw error;
  }

  let data;
  try {
    data = await response.json();
  } catch {
    const error = new Error('Gemini returned a malformed JSON response');
    error.status = response.status;
    error.providerCode = 'MALFORMED_RESPONSE';
    throw error;
  }
  console.info(`[chat:${requestId}] Gemini HTTP response model=${model} status=${response.status}`);
  if (response.ok) return { data, model };

  const error = new Error(`Gemini request failed (HTTP ${response.status})`);
  error.status = response.status;
  error.providerCode = data?.error?.status || `HTTP_${response.status}`;
  error.model = model;
  throw error;
}

async function requestWithOverloadFallback(options) {
  const { model, fallbackModel, requestId } = options;
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await requestGemini(options);
    } catch (error) {
      lastError = error;
      if (error.status !== 503 && error.name !== 'TimeoutError') throw error;
      if (attempt === 0) {
        console.warn(`[chat:${requestId}] Gemini model overloaded; retrying primary model=${model} once`);
        await sleep(400);
      }
    }
  }
  if (!fallbackModel || model === fallbackModel) throw lastError;
  console.warn(`[chat:${requestId}] Gemini model remains overloaded; trying fallback model=${fallbackModel}`);
  return requestGemini({ ...options, model: fallbackModel });
}

function buildContents(history, message) {
  const contents = history
    .filter((item) => item?.text && ['user', 'assistant'].includes(item.role))
    .map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.text }],
    }));

  contents.push({ role: 'user', parts: [{ text: message }] });
  return contents;
}

export async function generateAIReply({ message, language, history = [], requestId = 'unknown' }) {
  const replyLanguage = detectLanguage(message) === 'te' || language === 'te' ? 'te' : 'en';
  const apiKey = process.env.GEMINI_API_KEY;

  // Greetings and short social exchanges do not need a model call. This also makes
  // normal conversation reliable when Gemini is rate limited or unavailable.
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|thanks|thank you|bye|goodbye)[!.\s]*$/i.test(message.trim())) {
    return { ...getChatReply(message, replyLanguage, history), provider: 'local', complete: true };
  }

  if (!apiKey || process.env.AI_PROVIDER?.toLowerCase() === 'local') {
    console.info(`[chat:${requestId}] Gemini API skipped; using local response`);
    return { ...getChatReply(message, replyLanguage, history), provider: 'local', complete: true };
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || DEFAULT_FALLBACK_MODEL;
  const instruction = replyLanguage === 'te'
    ? 'You are Nova, a concise health-education assistant. Reply in Telugu. Do not diagnose or prescribe. For emergencies, advise immediate local emergency care.'
    : 'You are Nova, a concise health-education assistant. Reply in English. Do not diagnose or prescribe. For emergencies, advise immediate local emergency care.';

  console.info(`[chat:${requestId}] Calling Gemini API model=${model} fallback=${fallbackModel}`);
  try {
    const requestContents = buildContents(history, message);
    const requestDeadline = Date.now() + 110000;
    let reply = '';
    let finishReason;
    let activeModel = model;
    for (let continuation = 0; continuation < 3; continuation += 1) {
    if (Date.now() >= requestDeadline) {
      const error = new Error('Gemini response exceeded the chat request time budget');
      error.status = 504;
      error.providerCode = 'REQUEST_DEADLINE_EXCEEDED';
      throw error;
    }
    const { data, model: responseModel } = await requestWithOverloadFallback({
      apiKey, model: activeModel, fallbackModel, contents: requestContents, instruction, requestId, deadline: requestDeadline,
    });
    activeModel = responseModel;
    const candidate = data.candidates?.[0];
    finishReason = candidate?.finishReason;
    const chunk = candidate?.content?.parts
      ?.map((part) => part.text || '')
      .join('')
      .trim();
    const blockReason = data.promptFeedback?.blockReason;
    if (blockReason || ['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'RECITATION', 'SPII'].includes(finishReason)) {
      const error = new Error('Gemini blocked this response for safety reasons');
      error.status = 422;
      error.providerCode = finishReason || blockReason;
      throw error;
    }
    console.info(`[chat:${requestId}] Gemini candidate finishReason=${finishReason || 'MISSING'} parts=${candidate?.content?.parts?.length || 0}`);
    if (chunk) reply += `${reply ? '\n' : ''}${chunk}`;
    if (finishReason !== 'MAX_TOKENS') break;
    if (!chunk) {
      const error = new Error('Gemini reached its output limit without returning a continuation');
      error.status = 502;
      error.providerCode = 'EMPTY_CONTINUATION';
      throw error;
    }
    requestContents.push(candidate.content, { role: 'user', parts: [{ text: 'Continue the previous answer from exactly where it stopped. Do not repeat completed text. Finish the current sentence and any unfinished list item.' }] });
    }
    if (!reply) {
      const error = new Error('Gemini returned an empty response');
      error.status = 502;
      error.providerCode = 'EMPTY_RESPONSE';
      throw error;
    }
    const complete = finishReason === 'STOP';
    const incompleteNote = replyLanguage === 'te'
      ? '\n\n(ఈ సమాధానం పూర్తికాకపోవచ్చు. కొనసాగించమని అడగండి.)'
      : '\n\n(This answer may be incomplete. Please ask me to continue.)';
    return { reply: complete ? reply : `${reply}${incompleteNote}`, language: replyLanguage, provider: 'gemini', complete };
  } catch (error) {
    if (error.status === 429) error.publicCode = 'AI_QUOTA_EXCEEDED';
    else if (error.status === 503) error.publicCode = 'AI_PROVIDER_BUSY';
    else if (error.name === 'TimeoutError' || error.name === 'AbortError') error.publicCode = 'AI_PROVIDER_TIMEOUT';
    else if (error.status === 422) error.publicCode = 'AI_RESPONSE_BLOCKED';
    else if (error.name === 'TypeError' && !error.status) error.publicCode = 'AI_NETWORK_ERROR';
    else error.publicCode ||= 'AI_PROVIDER_ERROR';
    console.error(`[chat:${requestId}] Gemini request failed model=${error.model || model} status=${error.status || 'network'} code=${error.providerCode || error.code || error.name || 'UNKNOWN'}`);
    throw error;
  }
}
