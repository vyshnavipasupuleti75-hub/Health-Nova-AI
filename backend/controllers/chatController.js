import { randomUUID } from 'crypto';
import { generateAIReply } from '../services/aiService.js';
import { getRuleBasedHealthFallback } from '../services/chatService.js';

export async function chat(req, res) {
  const requestId = req.get('x-request-id') || req.body?.requestId || randomUUID();
  const { message, language, history = [] } = req.body || {};
  console.info(`[chat:${requestId}] Backend request received user=${req.user?._id || 'unknown'} messageChars=${message?.length || 0} language=${language}`);

  if (typeof message !== 'string' || !message.trim()) {
    console.warn(`[chat:${requestId}] Rejected empty message`);
    return res.status(400).json({ message: 'A question is required', requestId });
  }

  try {
    const safeHistory = Array.isArray(history) ? history.slice(-16) : [];
    const result = await generateAIReply({ message: message.trim(), language, history: safeHistory, requestId });
    const reply = result.reply?.trim() || 'I’m here to help. Please try asking that another way.';
    console.info(`[chat:${requestId}] Complete response sent to frontend provider=${result.provider} chars=${reply.length} complete=${result.complete !== false}`);
    return res.json({ reply, language: result.language, provider: result.provider, complete: result.complete !== false, requestId });
  } catch (error) {
    const providerStatus = Number.isInteger(error.status) ? error.status : null;
    const providerCode = error.providerCode || error.code || error.name || 'UNKNOWN';
    console.error(`[chat:${requestId}] Chat provider failure status=${providerStatus || 'network'} code=${providerCode}`);

    if (error.status === 429 || error.status === 503) {
      const fallback = getRuleBasedHealthFallback(message, language);
      if (fallback) {
        const quota = error.status === 429;
        const label = fallback.language === 'te'
          ? quota ? 'నియమాధారిత సాధారణ ఆరోగ్య సమాచారం · AI సమాధానం కాదు లేదా వైద్య నిర్ధారణ కాదు · Gemini వినియోగ పరిమితి ముగిసింది' : 'నియమాధారిత సాధారణ ఆరోగ్య సమాచారం · AI సమాధానం కాదు లేదా వైద్య నిర్ధారణ కాదు · Gemini తాత్కాలికంగా బిజీగా ఉంది'
          : quota ? 'Rule-based general guidance · not AI-generated or a diagnosis · Gemini quota exhausted' : 'Rule-based general guidance · not AI-generated or a diagnosis · Gemini temporarily busy';
        console.info(`[chat:${requestId}] Served labelled local health fallback after Gemini status=${providerStatus} topicMatched=true`);
        return res.json({
          reply: fallback.reply,
          language: fallback.language,
          provider: 'local-fallback',
          complete: true,
          label,
          providerFailure: { provider: 'gemini', status: providerStatus, code: providerCode },
          requestId,
        });
      }
    }

    if (error.status === 429) return res.status(503).json({
      message: language === 'te' ? 'నోవా AI వినియోగ పరిమితిని చేరుకుంది. కొంతసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.' : 'Nova has reached the AI service usage limit. Please try again later.',
      code: 'AI_QUOTA_EXCEEDED', diagnostic: { provider: 'gemini', status: providerStatus, code: providerCode }, requestId,
    });
    if (error.status === 503) return res.status(503).json({
      message: language === 'te' ? 'Gemini AI సేవ ప్రస్తుతం బిజీగా ఉంది. కొద్దిసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.' : 'Gemini is temporarily busy. Please try again shortly.',
      code: 'AI_PROVIDER_BUSY', diagnostic: { provider: 'gemini', status: providerStatus, code: providerCode }, requestId,
    });
    if (error.publicCode === 'AI_RESPONSE_BLOCKED') return res.status(502).json({
      message: language === 'te' ? 'ఈ ప్రశ్నకు సురక్షితమైన సమాధానం రూపొందించలేకపోయాను. ప్రశ్నను మరోలా అడగండి.' : 'I could not generate a safe answer to that question. Please rephrase it.',
      code: 'AI_RESPONSE_BLOCKED', diagnostic: { provider: 'gemini', status: providerStatus, code: providerCode }, requestId,
    });

    const code = error.publicCode || 'AI_PROVIDER_ERROR';
    const status = code === 'AI_PROVIDER_TIMEOUT' ? 504 : 502;
    const messageForUser = language === 'te'
      ? 'Gemini AI సేవను చేరుకోలేకపోయాను. దయచేసి కొద్దిసేపటి తర్వాత మళ్లీ ప్రయత్నించండి.'
      : code === 'AI_PROVIDER_TIMEOUT' ? 'Gemini took too long to respond. Please try again.' : 'Could not reach Gemini to answer this question. Please try again shortly.';
    return res.status(status).json({ message: messageForUser, code, diagnostic: { provider: 'gemini', status: providerStatus, code: providerCode }, requestId });
  }
}
