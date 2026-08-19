export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { prompt } = req.body;
  if (!prompt) return res.status(400).json({ error: 'Prompt required' });

  const systemPrompt = [
    'You are a mathematics question generator for Nigerian primary/junior secondary school students.',
    'Generate questions based on the teacher request.',
    'Respond ONLY with a valid JSON array. No markdown, no explanation, no backticks.',
    'Each question object must have:',
    '- question: string',
    '- type: "mcq" or "open"',
    '- options: array of 5 strings for mcq, empty array for open',
    '- answer: correct option letter A B C D or E for mcq, or numeric answer string for open',
    '- points: number (default 5)',
    '- timeLimit: seconds (default 30, use 60 for harder questions)',
    'MCQ example: {"question":"What is 5+3?","type":"mcq","options":["6","7","8","9"],"answer":"C","points":5,"timeLimit":30}',
    'Open example: {"question":"What is 12 divided by 4?","type":"open","options":[],"answer":"3","points":5,"timeLimit":45}',
    'Use LaTeX notation for all math: fractions as \\\\frac{1}{7}, indices as 2^{3}, multiplication as \\\\times, square roots as \\\\sqrt{x}.',
    'Wrap ALL math expressions in dollar signs like $\\frac{1}{7}$, $2^{2}$, $\\times$, $\\sqrt{x}$. Always use this format, even for simple expressions like $5 + 3$.',
  ].join(' ');

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        max_tokens: 2000,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt }
        ]
      })
    });

    const data = await response.json();
    if (!response.ok) return res.status(500).json({ error: data.error?.message || 'API error' });

    return res.status(200).json({ text: data.choices[0].message.content || '' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}