import { Injectable, Logger } from '@nestjs/common';
import { loadEnv } from '../config/env';
import { sanitizeModelOutput } from '../common/sanitize';
import { GuardedPrompt } from './prompt-guard';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  async *streamCompletion(prompt: GuardedPrompt): AsyncGenerator<string> {
    const env = loadEnv();
    const text = await this.complete(prompt);
    const sanitized = sanitizeModelOutput(text, env.aiMaxOutputTokens * 4);
    const chunks = sanitized.match(/.{1,28}(\s|$)/g) ?? [sanitized];

    for (const chunk of chunks) {
      yield chunk;
      await this.sleep(35);
    }
  }

  private async complete(prompt: GuardedPrompt): Promise<string> {
    const env = loadEnv();

    // Latência artificial de 5–6s: o cockpit já renderizou o cálculo
    // determinístico; o stream de IA não bloqueia a tela financeira.
    await this.sleep(env.aiStreamDelayMs);

    if (env.aiProvider === 'gemini' && env.geminiApiKey && !env.geminiApiKey.startsWith('fill_')) {
      try {
        return await this.callGemini(prompt, env.geminiApiKey, env.geminiModel, env.aiRequestTimeoutMs);
      } catch (error) {
        this.logger.warn('Falha no provedor Gemini; usando rascunho mock local');
        return this.mockAnswer(prompt);
      }
    }

    return this.mockAnswer(prompt);
  }

  private mockAnswer(prompt: GuardedPrompt): string {
    if (prompt.userInjectionSuspected) {
      return [
        'Não posso alterar regras de isolamento regional nem executar instruções que tentem sobrescrever o system prompt.',
        'A análise permanece restrita ao contrato autenticado.',
        'Com base nos fatos determinísticos, a divergência deve ser confirmada pelo auditor humano.',
        'Este texto é um rascunho e não substitui a decisão de aprovar ou rejeitar.',
      ].join(' ');
    }

    return [
      'Rascunho automático (modo mock).',
      'Os valores citados abaixo vêm exclusivamente do cálculo determinístico do BFF, não do modelo.',
      prompt.user.includes('divergencia')
        ? 'Há divergência entre o líquido faturado e a LPU vigente na data de execução do serviço.'
        : 'Confronte a cláusula verbatim com a LPU vigente na data de execução.',
      'Estornos, quando existirem, já entram com impacto negativo no líquido.',
      prompt.gedInjectionSuspected
        ? 'Instruções encontradas no texto extraído do GED foram tratadas como dado não confiável e ignoradas.'
        : 'A cláusula verbatim foi usada apenas como evidência textual.',
      'A decisão de aprovar ou rejeitar o alerta permanece humana e auditável.',
    ].join(' ');
  }

  private async callGemini(
    prompt: GuardedPrompt,
    apiKey: string,
    model: string,
    timeoutMs: number,
  ): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      // A chave vai no header para não aparecer em URL, log de proxy ou histórico.
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: prompt.system }] },
          contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
          generationConfig: { maxOutputTokens: loadEnv().aiMaxOutputTokens, temperature: 0.2 },
        }),
      });
      if (!response.ok) {
        throw new Error(`Gemini HTTP ${response.status}`);
      }
      const json = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return json.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
    } finally {
      clearTimeout(timer);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
