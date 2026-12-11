/**
 * Swappable LLM provider interface for the grounded AI "Ustadh" (/v1/tutor/*).
 * Default implementation targets Gemini Flash via native Node 22 fetch (zero extra SDK deps).
 */

export interface TutorModelInput {
  system: string;
  user: string;
}

export interface TutorModelAdapter {
  generate(input: TutorModelInput): Promise<{ answer: string }>;
}

export function createGeminiTutorAdapter(opts: {
  apiKey: string;
  model?: string;
  fetchImpl?: typeof fetch;
}): TutorModelAdapter {
  const model = opts.model ?? 'gemini-2.5-flash';
  const fetchFn = opts.fetchImpl ?? fetch;

  return {
    async generate(input: TutorModelInput): Promise<{ answer: string }> {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(opts.apiKey)}`;
      const res = await fetchFn(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: input.system }] },
          contents: [{ role: 'user', parts: [{ text: input.user }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 320,
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`Gemini tutor request failed with HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) throw new Error('Gemini tutor returned an empty explanation');
      return { answer: text };
    },
  };
}
