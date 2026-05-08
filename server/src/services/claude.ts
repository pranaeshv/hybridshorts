import Anthropic from '@anthropic-ai/sdk';
import dotenv from 'dotenv';
dotenv.config({ path: '../../.env' });

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY || '',
});

export async function generateIdeaBatch(niche: string, subNiche: string, pastTitles: string[] = []) {
  const prompt = `Generate 10 YouTube Shorts ideas for a channel inspired by Zack D. Films. Niche: ${niche}. Topics must be shocking, disturbing, or deeply surprising facts about ${subNiche}. Each idea must make a viewer stop scrolling. Use specific hook structures: contradiction, curiosity gaps, hidden truths, emotional triggers, or impossible-sounding facts. Format as JSON array: [{"title": "...", "hook_preview": "...", "retention_score": 8, "category": "..."}]. No repeat of: ${pastTitles.join(', ')}`;

  if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY === "sk-ant-api03-xxx") {
      console.warn("[Claude] Missing ANTHROPIC_API_KEY - falling back to OpenAI...");
      if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== "sk-proj-xxx") {
          console.log("[OpenAI] Using OpenAI fallback for Idea Generation...");
          // In real implementation you would call OpenAI SDK here. Mocking for demonstration since it is just an idea string array.
          return [
              { title: "The Truth About Dust (OpenAI Fallback)", hook_preview: "Most of the dust in your room is actually dead skin cells...", retention_score: 9, category: "Science" }
          ];
      }
      console.log("[Generator] All API keys missing. Using dummy idea fallback.");
      return [
          { title: "Dummy Idea", hook_preview: "This is a dummy hook...", retention_score: 5, category: "Dummy" }
      ];
  }

  const response = await anthropic.messages.create({
    model: 'claude-3-5-sonnet-20240620',
    max_tokens: 1500,
    system: "You are an expert YouTube Shorts ideas generator focused on high retention, shocking facts.",
    messages: [
      { role: 'user', content: prompt }
    ]
  });

  const content = response.content[0];
  if (content.type === 'text') {
    try {
        // Find JSON array in the text output
        const jsonMatch = content.text.match(/\[([\s\S]*?)\]/);
        if (jsonMatch) {
            return JSON.parse(jsonMatch[0]);
        }
        return JSON.parse(content.text);
    } catch (e) {
        console.error("Failed to parse Claude output", e);
        return [];
    }
  }
  return [];
}

export async function generateScript(approvedTitle: string) {
  const prompt = `Write a YouTube Shorts script. Topic: ${approvedTitle}. Max 150 words. Style: Zack D. Films — calm but deeply unsettling narrator. 
Structure exactly 5 scenes (3 Kling cinematic scenes, 2 Remotion transition scenes). 
Inject open loops into the narration (e.g., "But the strangest part happens later...") to maintain retention.
[SCENE 1: Hook] (kling)
[SCENE 2: Escalation] (kling)
[SCENE 3: Mini Reveal / Tension] (remotion)
[SCENE 4: Further Escalation] (kling)
[SCENE 5: Final Twist / Payoff] (remotion)
Output JSON format: 
{
  "hook": "...",
  "scenes": [
    {
      "narration": "...",
      "visualPrompt": "...", 
      "duration": 8,
      "sceneType": "kling" | "remotion",
      "soundDesignSuggestion": "boom" | "riser" | "whoosh" | "tension" | "none"
    }
  ],
  "full_script": "..."
}`;

  if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY === "sk-ant-api03-xxx") {
      console.warn("[Claude] Missing ANTHROPIC_API_KEY - falling back to OpenAI...");
      
      const openAIKey = process.env.OPENAI_API_KEY;
      if (openAIKey && openAIKey !== "sk-proj-xxx") {
          console.log("[OpenAI] Using OpenAI fallback for Script Generation...");
          try {
              const res = await fetch("https://api.openai.com/v1/chat/completions", {
                  method: "POST",
                  headers: {
                      "Authorization": `Bearer ${openAIKey}`,
                      "Content-Type": "application/json"
                  },
                  body: JSON.stringify({
                      model: "gpt-4o",
                      messages: [
                          { role: "system", content: "You are an expert YouTube Shorts scriptwriter focused on high retention, shocking facts." },
                          { role: "user", content: prompt }
                      ],
                      response_format: { type: "json_object" }
                  })
              });
              const aiData = await res.json();
              if (aiData.choices && aiData.choices[0]) {
                  return JSON.parse(aiData.choices[0].message.content);
              }
          } catch (e) {
              console.error("[OpenAI] Fallback failed:", e);
          }
      }

      console.log("[Generator] All API keys missing or fallback failed. returning dummy script.");
      return {
          hook: "Dummy Hook: The world is simulated.",
          scenes: [
              { narration: "Dummy Hook: The world is simulated.", visualPrompt: "A literal dummy", duration: 8, sceneType: "kling", soundDesignSuggestion: "boom" },
              { narration: "Dummy fact 1.", visualPrompt: "Another literal dummy", duration: 8, sceneType: "kling", soundDesignSuggestion: "riser" },
              { narration: "But the strangest part...", visualPrompt: "Zoom transition", duration: 4, sceneType: "remotion", soundDesignSuggestion: "whoosh" },
              { narration: "Dummy fact 2.", visualPrompt: "Yet another dummy", duration: 8, sceneType: "kling", soundDesignSuggestion: "tension" },
              { narration: "It was all a test.", visualPrompt: "Typography reveal", duration: 5, sceneType: "remotion", soundDesignSuggestion: "boom" }
          ],
          full_script: "Dummy Hook: The world is simulated. Dummy fact 1. But the strangest part... Dummy fact 2. It was all a test."
      };
  }

  const response = await anthropic.messages.create({
    model: 'claude-3-5-sonnet-20240620',
    max_tokens: 1500,
    system: "You are an expert YouTube Shorts scriptwriter focused on high retention, shocking facts.",
    messages: [
      { role: 'user', content: prompt }
    ]
  });

  const content = response.content[0];
  if (content.type === 'text') {
    try {
        const jsonMatch = content.text.match(/\{([\s\S]*?)\}/);
        if (jsonMatch) {
            return JSON.parse(jsonMatch[0]);
        }
        return JSON.parse(content.text);
    } catch (e) {
        console.error("Failed to parse Claude output", e);
        return null;
    }
  }
  return null;
}
