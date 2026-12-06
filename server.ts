import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface TutorHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface TutorRequestBody {
  question?: string;
  styleName?: string;
  tuningName?: string;
  tuningNotes?: string[];
  capoFret?: number;
  currentChordName?: string;
  history?: TutorHistoryTurn[];
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/tutor', async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(400).json({
        error:
          'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets to use the AI Guitar Tutor.',
      });
      return;
    }

    const body = (req.body ?? {}) as TutorRequestBody;
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    if (!question) {
      res.status(400).json({ error: 'Please enter a guitar question or chord request.' });
      return;
    }

    const tuningNotes = Array.isArray(body.tuningNotes) && body.tuningNotes.length >= 4
      ? body.tuningNotes.slice(0, 8)
      : ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];
    const stringCount = tuningNotes.length;
    const styleName = typeof body.styleName === 'string' ? body.styleName : 'Steel-String Dreadnought';
    const tuningName = typeof body.tuningName === 'string' ? body.tuningName : 'Standard';
    const capoFret = typeof body.capoFret === 'number' ? Math.max(0, Math.min(12, body.capoFret)) : 0;
    const currentChordName =
      typeof body.currentChordName === 'string' && body.currentChordName
        ? body.currentChordName
        : 'None selected';

    const historyText = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((t) => `${t.role === 'user' ? 'Student' : 'Tutor'}: ${String(t.text).slice(0, 400)}`)
          .join('\n')
      : '';

    const systemInstruction = [
      'You are an encouraging, crystal-clear beginner acoustic guitar tutor.',
      'Explain finger positions, chord shapes, thumb placement, wrist posture, and strumming cleanly for someone holding a guitar.',
      'Always map fret arrays from LOWEST/THICKEST string (index 0) to HIGHEST/THINNEST string (last index).',
      `The student currently has a ${stringCount}-string guitar (${styleName}), tuned to ${tuningName} (${tuningNotes.join(' ')}), capo on fret ${capoFret}, and currently viewing chord: ${currentChordName}.`,
      'When teaching or recommending a chord or fingering position, populate suggestedChord with exact arrays of length ' +
        stringCount +
        ' (-1 for muted X, 0 for open O, 1..15 for fret relative to the nut; and fingers 0 for open/mute, 1=index, 2=middle, 3=ring, 4=pinky).',
      'If the user asks a general technique question where no specific chord diagram applies, set includeChord to false.',
      'Keep reply concise (2-4 sentences) and fingerTips practical (2-4 short items).',
    ].join(' ');

    const userPrompt = historyText
      ? `Recent conversation:\n${historyText}\n\nStudent's new question: ${question}`
      : question;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Warm, clear beginner guitar coaching response (2-4 sentences).',
              },
              fingerTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2 to 4 short actionable finger placement or posture tips.',
              },
              practiceStep: {
                type: Type.STRING,
                description: 'One short 60-second drill for the student to try on the virtual fretboard or with the microphone.',
              },
              includeChord: {
                type: Type.BOOLEAN,
                description: 'True if a specific chord diagram or fingering position should be loaded onto the virtual fretboard.',
              },
              suggestedChord: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  frets: {
                    type: Type.ARRAY,
                    items: { type: Type.INTEGER },
                    description: `Array of ${stringCount} integers from lowest string to highest (-1=mute, 0=open, 1..15=fret).`,
                  },
                  fingers: {
                    type: Type.ARRAY,
                    items: { type: Type.INTEGER },
                    description: `Array of ${stringCount} integers from lowest string to highest (0=open/mute, 1=index, 2=middle, 3=ring, 4=pinky).`,
                  },
                  strumNote: {
                    type: Type.STRING,
                    description: 'Brief guidance on which strings to strum or avoid.',
                  },
                },
                required: ['name', 'frets', 'fingers', 'strumNote'],
              },
            },
            required: ['reply', 'fingerTips', 'practiceStep', 'includeChord'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
      const message = errorObj?.message || 'Failed to reach the AI Guitar Tutor service.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LuthierTune server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
