import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getValidEnv(name: string): string {
  const val = (process.env[name] || '').trim();
  if (!val || val.startsWith('MY_')) return '';
  return val;
}

interface CandidatePostInput {
  id: string;
  text: string;
  category?: string;
  hashtags?: string[];
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  authorId: string;
  isReel?: boolean;
}

interface CandidateCreatorInput {
  uid: string;
  name: string;
  username: string;
  bio: string;
  followersCount: number;
  isVerified?: boolean;
}

function scoreAlgorithmicRecommendations(payload: {
  userInterests: string[];
  likedCategories: string[];
  followedAuthorIds: string[];
  viewedPostIds: string[];
  hiddenPostIds: string[];
  candidatePosts: CandidatePostInput[];
  candidateCreators: CandidateCreatorInput[];
}) {
  const interestSet = new Set(payload.userInterests.map((t) => t.toLowerCase()));
  const likedCatSet = new Set(payload.likedCategories.map((t) => t.toLowerCase()));
  const followedSet = new Set(payload.followedAuthorIds);
  const viewedSet = new Set(payload.viewedPostIds);
  const hiddenSet = new Set(payload.hiddenPostIds);

  const scoredPosts = payload.candidatePosts
    .filter((p) => !hiddenSet.has(p.id))
    .map((p) => {
      let score = p.likesCount * 2 + p.commentsCount * 3 + Math.min(p.viewsCount, 500) * 0.1;
      const reasons: string[] = [];

      const catLower = (p.category || '').toLowerCase();
      if (catLower && (interestSet.has(catLower) || likedCatSet.has(catLower))) {
        score += 18;
        reasons.push(`Matches your interest in ${p.category}`);
      }

      const matchedTag = (p.hashtags || []).find((tag) =>
        interestSet.has(tag.replace(/^#/, '').toLowerCase())
      );
      if (matchedTag) {
        score += 15;
        reasons.push(`Features ${matchedTag}`);
      }

      if (followedSet.has(p.authorId)) {
        score += 8;
        reasons.push('From a creator you follow');
      }

      if (p.isReel) {
        score += 4;
      }

      // De-prioritize already viewed posts to avoid repeats
      if (viewedSet.has(p.id)) {
        score -= 25;
      }

      return {
        id: p.id,
        score,
        reason: reasons[0] || (p.isReel ? 'Trending video on VIBOOK' : 'Popular in your network'),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  const scoredCreators = payload.candidateCreators
    .filter((c) => !followedSet.has(c.uid))
    .map((c) => {
      let score = c.followersCount * 2 + (c.isVerified ? 10 : 0);
      const bioLower = c.bio.toLowerCase();
      const matchedInterest = payload.userInterests.find((tag) =>
        bioLower.includes(tag.toLowerCase())
      );
      if (matchedInterest) score += 16;
      return {
        uid: c.uid,
        score,
        reason: matchedInterest
          ? `Creates around ${matchedInterest}`
          : c.isVerified
          ? 'Verified VIBOOK creator'
          : 'Growing creator on VIBOOK',
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  return {
    source: 'algorithmic' as const,
    posts: scoredPosts.map(({ id, reason }) => ({ id, reason })),
    creators: scoredCreators.map(({ uid, reason }) => ({ uid, reason })),
  };
}

// --- Phase 4 Rate Limiter & Telemetry ---
interface RateBucket {
  timestamps: number[];
}
const aiRateBuckets = new Map<string, RateBucket>();
const aiUsageStats = {
  assistantRequests: 0,
  translateRequests: 0,
  recommendationRequests: 0,
  rateLimitedBlocks: 0,
  lastActivityAt: 0,
};

function checkRateLimit(key: string, maxRequests: number, windowMs = 10 * 60 * 1000): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const bucket = aiRateBuckets.get(key) || { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);
  if (bucket.timestamps.length >= maxRequests) {
    aiRateBuckets.set(key, bucket);
    aiUsageStats.rateLimitedBlocks += 1;
    return { allowed: false, remaining: 0 };
  }
  bucket.timestamps.push(now);
  aiRateBuckets.set(key, bucket);
  aiUsageStats.lastActivityAt = now;
  return { allowed: true, remaining: Math.max(0, maxRequests - bucket.timestamps.length) };
}

const SUPPORTED_TRANSLATION_LANGUAGES: Record<string, string> = {
  en: 'English',
  ur: 'Urdu',
  ar: 'Arabic',
  tr: 'Turkish',
  ru: 'Russian',
  vi: 'Vietnamese',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  hi: 'Hindi',
};

const STUDIO_CC0_TRACKS = [
  {
    id: 'cc0_lofi_horizon',
    title: 'Aurora Horizon (Lo-Fi Pad)',
    artist: 'VIBOOK Studio Synth · CC0',
    genre: 'Chill',
    bpm: 82,
    durationSec: 28,
    license: 'CC0 Public Domain · Built-in Synth Preview',
    source: 'vibook_cc0_studio' as const,
    synthPreset: 'aurora' as const,
  },
  {
    id: 'cc0_midnight_pulse',
    title: 'Midnight Pulse (Ambient Arp)',
    artist: 'VIBOOK Studio Synth · CC0',
    genre: 'Electronic',
    bpm: 108,
    durationSec: 24,
    license: 'CC0 Public Domain · Built-in Synth Preview',
    source: 'vibook_cc0_studio' as const,
    synthPreset: 'pulse' as const,
  },
  {
    id: 'cc0_warm_acoustic',
    title: 'Sunlit Chords (Warm Keys)',
    artist: 'VIBOOK Studio Synth · CC0',
    genre: 'Acoustic',
    bpm: 92,
    durationSec: 30,
    license: 'CC0 Public Domain · Built-in Synth Preview',
    source: 'vibook_cc0_studio' as const,
    synthPreset: 'sunlit' as const,
  },
  {
    id: 'cc0_focus_groove',
    title: 'Deep Focus Drift (Minimal)',
    artist: 'VIBOOK Studio Synth · CC0',
    genre: 'Focus',
    bpm: 96,
    durationSec: 26,
    license: 'CC0 Public Domain · Built-in Synth Preview',
    source: 'vibook_cc0_studio' as const,
    synthPreset: 'focus' as const,
  },
  {
    id: 'cc0_arcade_synth',
    title: 'Neon Arcade (Synthwave)',
    artist: 'VIBOOK Studio Synth · CC0',
    genre: 'Gaming',
    bpm: 118,
    durationSec: 22,
    license: 'CC0 Public Domain · Built-in Synth Preview',
    source: 'vibook_cc0_studio' as const,
    synthPreset: 'arcade' as const,
  },
];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    const geminiConfigured = Boolean(getValidEnv('GEMINI_API_KEY'));
    const translationApiConfigured = Boolean(getValidEnv('TRANSLATION_API_KEY'));
    const musicProviderName = getValidEnv('FREESOUND_API_KEY')
      ? 'Freesound CC API'
      : getValidEnv('JAMENDO_CLIENT_ID')
      ? 'Jamendo Licensed API'
      : null;

    res.json({
      ok: true,
      aiConfigured: geminiConfigured,
      translationConfigured: geminiConfigured || translationApiConfigured,
      musicProviderConfigured: Boolean(musicProviderName),
      musicProviderName,
      paymentProviderConfigured: Boolean(getValidEnv('STRIPE_SECRET_KEY')),
      turnConfigured: Boolean(getValidEnv('TURN_SERVER_URL')),
    });
  });

  app.get('/api/phase4/integrations', (_req, res) => {
    const geminiConfigured = Boolean(getValidEnv('GEMINI_API_KEY'));
    const translationApiConfigured = Boolean(getValidEnv('TRANSLATION_API_KEY'));
    const freesoundConfigured = Boolean(getValidEnv('FREESOUND_API_KEY'));
    const jamendoConfigured = Boolean(getValidEnv('JAMENDO_CLIENT_ID'));
    const stripeConfigured = Boolean(getValidEnv('STRIPE_SECRET_KEY'));

    res.json({
      aiAssistant: {
        configured: geminiConfigured,
        provider: geminiConfigured ? 'Gemini (gemini-4-hydrogen)' : null,
        rateLimitPer10Min: 25,
      },
      translation: {
        configured: geminiConfigured || translationApiConfigured,
        provider: translationApiConfigured
          ? 'Google Cloud Translation'
          : geminiConfigured
          ? 'Gemini Multilingual Engine'
          : null,
        supportedLanguages: SUPPORTED_TRANSLATION_LANGUAGES,
      },
      music: {
        externalProviderConfigured: freesoundConfigured || jamendoConfigured,
        providerName: freesoundConfigured
          ? 'Freesound CC API'
          : jamendoConfigured
          ? 'Jamendo API'
          : 'Built-in CC0 Studio Synth',
      },
      payments: {
        configured: stripeConfigured,
        providerName: stripeConfigured ? 'Stripe' : null,
      },
      usage: aiUsageStats,
    });
  });

  app.get('/api/ai/usage', (_req, res) => {
    res.json({
      aiConfigured: Boolean(getValidEnv('GEMINI_API_KEY')),
      ...aiUsageStats,
      activeRateBuckets: aiRateBuckets.size,
      limits: {
        assistantPer10Min: 25,
        translatePer10Min: 45,
      },
    });
  });

  app.get('/api/calls/ice-config', (_req, res) => {
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ];
    const turnUrl = getValidEnv('TURN_SERVER_URL');
    if (turnUrl) {
      const entry: { urls: string; username?: string; credential?: string } = { urls: turnUrl };
      const turnUser = getValidEnv('TURN_USERNAME');
      const turnCred = getValidEnv('TURN_CREDENTIAL');
      if (turnUser) entry.username = turnUser;
      if (turnCred) entry.credential = turnCred;
      iceServers.push(entry);
    }
    res.json({
      iceServers,
      turnConfigured: Boolean(turnUrl),
    });
  });

  app.get('/api/monetization/config', (_req, res) => {
    const stripeKey = getValidEnv('STRIPE_SECRET_KEY');
    res.json({
      paymentProviderConfigured: Boolean(stripeKey),
      providerName: stripeKey ? 'Stripe' : null,
      payoutsMinimumUsd: 10,
    });
  });

  app.get('/api/music/tracks', async (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const freesoundKey = getValidEnv('FREESOUND_API_KEY');
    const jamendoClientId = getValidEnv('JAMENDO_CLIENT_ID');

    if (freesoundKey && q) {
      try {
        const fsUrl = `https://freesound.org/apiv2/search/text/?query=${encodeURIComponent(q)}&fields=id,name,username,duration,previews,license&page_size=12&token=${encodeURIComponent(freesoundKey)}`;
        const fsRes = await fetch(fsUrl);
        if (fsRes.ok) {
          const data = (await fsRes.json()) as {
            results?: Array<{
              id: number;
              name: string;
              username: string;
              duration: number;
              license: string;
              previews?: { 'preview-lq-mp3'?: string };
            }>;
          };
          const tracks = (data.results || [])
            .filter((item) => item.previews?.['preview-lq-mp3'])
            .map((item) => ({
              id: `fs_${item.id}`,
              title: item.name,
              artist: item.username,
              genre: 'Creative Commons',
              bpm: 100,
              durationSec: Math.round(item.duration || 30),
              previewUrl: item.previews?.['preview-lq-mp3'],
              license: item.license || 'Creative Commons',
              source: 'freesound' as const,
            }));
          return res.json({
            providerConfigured: true,
            providerName: 'Freesound CC API',
            tracks: tracks.length > 0 ? tracks : STUDIO_CC0_TRACKS,
          });
        }
      } catch (err) {
        console.error('Freesound lookup failed, returning CC0 studio tracks:', err);
      }
    }

    if (jamendoClientId) {
      try {
        const jUrl = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(jamendoClientId)}&format=json&limit=12${q ? `&namesearch=${encodeURIComponent(q)}` : ''}`;
        const jRes = await fetch(jUrl);
        if (jRes.ok) {
          const data = (await jRes.json()) as {
            results?: Array<{
              id: string;
              name: string;
              artist_name: string;
              duration: number;
              audio: string;
              license_ccurl?: string;
            }>;
          };
          const tracks = (data.results || [])
            .filter((item) => item.audio)
            .map((item) => ({
              id: `jm_${item.id}`,
              title: item.name,
              artist: item.artist_name,
              genre: 'CC Licensed',
              bpm: 100,
              durationSec: Number(item.duration || 30),
              previewUrl: item.audio,
              license: item.license_ccurl || 'Creative Commons (Jamendo)',
              source: 'jamendo' as const,
            }));
          if (tracks.length > 0) {
            return res.json({
              providerConfigured: true,
              providerName: 'Jamendo Licensed API',
              tracks,
            });
          }
        }
      } catch (err) {
        console.error('Jamendo lookup failed, returning CC0 studio tracks:', err);
      }
    }

    const filtered = q
      ? STUDIO_CC0_TRACKS.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.genre.toLowerCase().includes(q)
        )
      : STUDIO_CC0_TRACKS;

    return res.json({
      providerConfigured: Boolean(freesoundKey || jamendoClientId),
      providerName: freesoundKey ? 'Freesound CC API' : jamendoClientId ? 'Jamendo Licensed API' : null,
      tracks: filtered,
    });
  });

  app.post('/api/ai/assistant', async (req, res) => {
    try {
      const body = req.body || {};
      const userKey = `assistant:${String(body.userId || req.ip || 'anon').slice(0, 64)}`;
      const rl = checkRateLimit(userKey, 25);
      if (!rl.allowed) {
        return res.status(429).json({
          error: 'Rate limit reached for AI Content Assistant. Please wait a few minutes before trying again.',
          rateLimitRemaining: 0,
        });
      }
      aiUsageStats.assistantRequests += 1;

      const geminiKey = getValidEnv('GEMINI_API_KEY');
      if (!geminiKey) {
        return res.status(503).json({
          configured: false,
          source: 'unconfigured',
          error: 'GEMINI_API_KEY is not configured on the server.',
          rateLimitRemaining: rl.remaining,
        });
      }

      const mode = ['captions', 'hashtags', 'ideas', 'improve'].includes(body.mode)
        ? String(body.mode)
        : 'captions';
      const topicOrDraft = String(body.topicOrDraft || '').trim().slice(0, 1500);
      const tone = String(body.tone || 'engaging').trim().slice(0, 40);
      const languageCode = String(body.language || 'en').trim().slice(0, 10);
      const languageName = SUPPORTED_TRANSLATION_LANGUAGES[languageCode] || 'English';

      if (!topicOrDraft) {
        return res.status(400).json({ error: 'Provide a topic, draft, or prompt first.' });
      }

      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const prompt = [
        `You are the VIBOOK AI Content Assistant helping a social media creator draft content.`,
        `Mode: ${mode}`,
        `Desired tone: ${tone}`,
        `Output language: ${languageName} (${languageCode})`,
        `Creator input/draft: "${topicOrDraft}"`,
        `Instructions:`,
        `- If mode is "captions", return 3 distinct ready-to-edit social post captions.`,
        `- If mode is "hashtags", return 3 short caption hooks plus 8 relevant searchable #hashtags.`,
        `- If mode is "ideas", return 3 fresh creative post concepts with clear openings.`,
        `- If mode is "improve", rewrite and polish the creator's draft in 3 distinct variations preserving their meaning.`,
        `Return concise, authentic social copy without markdown formatting or meta commentary.`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              hashtags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              tip: { type: Type.STRING },
            },
            required: ['suggestions', 'hashtags', 'tip'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      return res.json({
        configured: true,
        source: 'gemini',
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 5) : [],
        hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 12) : [],
        tip: typeof parsed.tip === 'string' ? parsed.tip : '',
        rateLimitRemaining: rl.remaining,
      });
    } catch (err) {
      console.error('AI assistant error:', err);
      return res.status(502).json({
        configured: Boolean(getValidEnv('GEMINI_API_KEY')),
        error: 'AI assistant request could not be completed right now.',
      });
    }
  });

  app.post('/api/ai/translate', async (req, res) => {
    try {
      const body = req.body || {};
      const userKey = `translate:${String(body.userId || req.ip || 'anon').slice(0, 64)}`;
      const rl = checkRateLimit(userKey, 45);
      if (!rl.allowed) {
        return res.status(429).json({
          error: 'Translation rate limit reached. Please wait a few minutes.',
          rateLimitRemaining: 0,
        });
      }
      aiUsageStats.translateRequests += 1;

      const text = String(body.text || '').trim().slice(0, 3000);
      const targetLanguage = String(body.targetLanguage || 'en').trim().toLowerCase();
      const targetLabel = SUPPORTED_TRANSLATION_LANGUAGES[targetLanguage] || 'English';

      if (!text) {
        return res.status(400).json({ error: 'Text to translate is required.' });
      }

      const translationApiKey = getValidEnv('TRANSLATION_API_KEY');
      if (translationApiKey) {
        const gRes = await fetch(
          `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(translationApiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ q: text, target: targetLanguage, format: 'text' }),
          }
        );
        if (gRes.ok) {
          const gData = (await gRes.json()) as {
            data?: { translations?: Array<{ translatedText?: string; detectedSourceLanguage?: string }> };
          };
          const first = gData.data?.translations?.[0];
          if (first?.translatedText) {
            return res.json({
              configured: true,
              provider: 'Google Cloud Translation',
              originalText: text,
              translatedText: first.translatedText,
              detectedSourceLanguage: first.detectedSourceLanguage || 'auto',
              targetLanguage,
              rateLimitRemaining: rl.remaining,
            });
          }
        }
      }

      const geminiKey = getValidEnv('GEMINI_API_KEY');
      if (!geminiKey) {
        return res.status(503).json({
          configured: false,
          error: 'Translation API is not configured on the server (set GEMINI_API_KEY or TRANSLATION_API_KEY).',
        });
      }

      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Translate the following social media text accurately into ${targetLabel} (${targetLanguage}). Preserve @mentions, #hashtags, emojis, and tone. Do not add explanations.\n\nText:\n${text}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translatedText: { type: Type.STRING },
              detectedSourceLanguage: { type: Type.STRING },
            },
            required: ['translatedText', 'detectedSourceLanguage'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      return res.json({
        configured: true,
        provider: 'Gemini Translation',
        originalText: text,
        translatedText: String(parsed.translatedText || ''),
        detectedSourceLanguage: String(parsed.detectedSourceLanguage || 'auto'),
        targetLanguage,
        rateLimitRemaining: rl.remaining,
      });
    } catch (err) {
      console.error('Translation endpoint error:', err);
      return res.status(502).json({
        configured: Boolean(getValidEnv('GEMINI_API_KEY') || getValidEnv('TRANSLATION_API_KEY')),
        error: 'Translation service temporarily unavailable.',
      });
    }
  });

  app.post('/api/ai/recommendations', async (req, res) => {
    aiUsageStats.recommendationRequests += 1;
    aiUsageStats.lastActivityAt = Date.now();
    try {
      const body = req.body || {};
      const userInterests: string[] = Array.isArray(body.userInterests)
        ? body.userInterests.slice(0, 20).map(String)
        : [];
      const likedCategories: string[] = Array.isArray(body.likedCategories)
        ? body.likedCategories.slice(0, 20).map(String)
        : [];
      const followedAuthorIds: string[] = Array.isArray(body.followedAuthorIds)
        ? body.followedAuthorIds.slice(0, 100).map(String)
        : [];
      const viewedPostIds: string[] = Array.isArray(body.viewedPostIds)
        ? body.viewedPostIds.slice(0, 200).map(String)
        : [];
      const hiddenPostIds: string[] = Array.isArray(body.hiddenPostIds)
        ? body.hiddenPostIds.slice(0, 100).map(String)
        : [];
      const candidatePosts: CandidatePostInput[] = Array.isArray(body.candidatePosts)
        ? body.candidatePosts.slice(0, 40)
        : [];
      const candidateCreators: CandidateCreatorInput[] = Array.isArray(body.candidateCreators)
        ? body.candidateCreators.slice(0, 25)
        : [];

      const baseline = scoreAlgorithmicRecommendations({
        userInterests,
        likedCategories,
        followedAuthorIds,
        viewedPostIds,
        hiddenPostIds,
        candidatePosts,
        candidateCreators,
      });

      const geminiKey = getValidEnv('GEMINI_API_KEY');
      if (!geminiKey || (candidatePosts.length === 0 && candidateCreators.length === 0)) {
        return res.json(baseline);
      }

      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const prompt = [
        'Rank VIBOOK social feed posts and creators for a member based on their interests and engagement history.',
        'Avoid already-viewed post IDs when fresh relevant items exist, and return short, natural human reasons.',
        `User Interests: ${JSON.stringify(userInterests)}`,
        `Liked Categories: ${JSON.stringify(likedCategories)}`,
        `Already Viewed Post IDs: ${JSON.stringify(viewedPostIds.slice(0, 40))}`,
        `Candidate Posts: ${JSON.stringify(
          candidatePosts
            .filter((p) => !hiddenPostIds.includes(p.id))
            .slice(0, 25)
            .map((p) => ({
              id: p.id,
              category: p.category || '',
              hashtags: p.hashtags || [],
              text: p.text.slice(0, 160),
              likes: p.likesCount,
              comments: p.commentsCount,
              isReel: Boolean(p.isReel),
            }))
        )}`,
        `Candidate Creators: ${JSON.stringify(
          candidateCreators
            .filter((c) => !followedAuthorIds.includes(c.uid))
            .slice(0, 15)
            .map((c) => ({
              uid: c.uid,
              name: c.name,
              bio: c.bio.slice(0, 140),
              followers: c.followersCount,
              verified: Boolean(c.isVerified),
            }))
        )}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              posts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ['id', 'reason'],
                },
              },
              creators: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    uid: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ['uid', 'reason'],
                },
              },
            },
            required: ['posts', 'creators'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      const validPostIds = new Set(candidatePosts.map((p) => p.id));
      const validCreatorUids = new Set(candidateCreators.map((c) => c.uid));

      const aiPosts = Array.isArray(parsed.posts)
        ? parsed.posts.filter((x: { id?: string }) => x?.id && validPostIds.has(x.id)).slice(0, 12)
        : baseline.posts;
      const aiCreators = Array.isArray(parsed.creators)
        ? parsed.creators.filter((x: { uid?: string }) => x?.uid && validCreatorUids.has(x.uid)).slice(0, 6)
        : baseline.creators;

      return res.json({
        source: 'gemini',
        posts: aiPosts.length > 0 ? aiPosts : baseline.posts,
        creators: aiCreators.length > 0 ? aiCreators : baseline.creators,
      });
    } catch (err) {
      console.error('AI recommendations error, falling back:', err);
      const body = req.body || {};
      return res.json(
        scoreAlgorithmicRecommendations({
          userInterests: Array.isArray(body.userInterests) ? body.userInterests : [],
          likedCategories: Array.isArray(body.likedCategories) ? body.likedCategories : [],
          followedAuthorIds: Array.isArray(body.followedAuthorIds) ? body.followedAuthorIds : [],
          viewedPostIds: Array.isArray(body.viewedPostIds) ? body.viewedPostIds : [],
          hiddenPostIds: Array.isArray(body.hiddenPostIds) ? body.hiddenPostIds : [],
          candidatePosts: Array.isArray(body.candidatePosts) ? body.candidatePosts : [],
          candidateCreators: Array.isArray(body.candidateCreators) ? body.candidateCreators : [],
        })
      );
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VIBOOK server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VIBOOK server:', err);
  process.exit(1);
});
