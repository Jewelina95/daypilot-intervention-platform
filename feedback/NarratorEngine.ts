import OpenAI from 'openai';
import { logger } from '../utils/TraceLogger';
import {
  UserContext,
  UserProfile,
  InterventionMessage,
  InterventionType,
  UrgencyLevel,
  CommunicationStyle,
  AIAgentConfig
} from '../types';
import { v4 as uuidv4 } from 'uuid';

export class NarratorEngine {
  private openai: OpenAI;
  private agentConfig: AIAgentConfig;

  constructor(apiKey: string) {
    logger.info('NarratorEngine', 'Initializing Narrator Engine');

    this.openai = new OpenAI({
      apiKey: apiKey
    });

    this.agentConfig = {
      model: process.env.OPENAI_MODEL || 'gpt-4',
      temperature: 0.7,
      maxTokens: 500,
      systemPrompt: `You are an empathetic energy coaching assistant. Your capabilities:
- Generate personalized, contextual intervention suggestions based on current energy state
- Craft clear, actionable recommendations for immediate energy optimization
- Adapt communication style to user preferences (gentle/direct/scientific)
- Provide explanations for why specific interventions will help
- Output: Compelling, personalized energy management guidance
Tone: Supportive, knowledgeable, and practical.`
    };

    logger.info('NarratorEngine', 'Narrator Engine initialized successfully', {
      model: this.agentConfig.model,
      temperature: this.agentConfig.temperature
    });
  }

  async generatePersonalizedAdvice(
    userContext: UserContext,
    userProfile: UserProfile,
    interventionType: InterventionType,
    urgency: UrgencyLevel
  ): Promise<InterventionMessage> {
    logger.info('NarratorEngine', 'Generating personalized advice', {
      userId: userContext.userId,
      interventionType,
      urgency,
      energyLevel: userContext.currentState.energyLevel,
      stressLevel: userContext.currentState.stressLevel
    });

    try {
      const style = userProfile.preferredStyle;
      const prompt = this.buildPrompt(userContext, userProfile, interventionType, urgency, style);

      logger.debug('NarratorEngine', 'Sending request to OpenAI', {
        promptLength: prompt.length,
        model: this.agentConfig.model
      });

      const response = await this.openai.chat.completions.create({
        model: this.agentConfig.model,
        temperature: this.agentConfig.temperature,
        max_tokens: this.agentConfig.maxTokens,
        messages: [
          {
            role: 'system',
            content: this.agentConfig.systemPrompt
          },
          {
            role: 'user',
            content: prompt
          }
        ]
      });

      const generatedContent = response.choices[0].message.content || '';

      logger.info('NarratorEngine', 'Successfully generated advice', {
        userId: userContext.userId,
        responseLength: generatedContent.length,
        tokensUsed: response.usage?.total_tokens
      });

      const interventionMessage = this.parseResponse(
        generatedContent,
        userContext,
        interventionType,
        urgency
      );

      logger.debug('NarratorEngine', 'Intervention message created', {
        interventionId: interventionMessage.interventionId,
        messageLength: interventionMessage.content.message.length
      });

      return interventionMessage;

    } catch (error) {
      logger.error('NarratorEngine', 'Failed to generate personalized advice', error);
      throw error;
    }
  }

  private buildPrompt(
    userContext: UserContext,
    userProfile: UserProfile,
    interventionType: InterventionType,
    urgency: UrgencyLevel,
    style: CommunicationStyle
  ): string {
    const styleGuide = this.getStyleGuide(style);

    const prompt = `Generate a personalized intervention message with the following context:

USER STATE:
- Energy Level: ${(userContext.currentState.energyLevel * 100).toFixed(0)}%
- Stress Level: ${(userContext.currentState.stressLevel * 100).toFixed(0)}%
- Current Context: ${userContext.currentState.context}
- Time of Day: ${userContext.timeOfDay}
- Activity: ${userContext.activity || 'unknown'}

INTERVENTION TYPE: ${interventionType}
URGENCY: ${urgency}
COMMUNICATION STYLE: ${style}

STYLE GUIDE:
${styleGuide}

Please provide:
1. A compelling title (max 10 words)
2. The main message (2-3 sentences)
3. 2-3 specific actionable steps
4. Brief reasoning for why this will help (1 sentence)

Format your response as JSON:
{
  "title": "...",
  "message": "...",
  "actions": ["action 1", "action 2", "action 3"],
  "reasoning": "..."
}`;

    return prompt;
  }

  private getStyleGuide(style: CommunicationStyle): string {
    const guides = {
      [CommunicationStyle.GENTLE]: `Use warm, encouraging language. Focus on suggestions rather than directives.
Include friendly emojis where appropriate. Emphasize self-care and gradual improvement.`,

      [CommunicationStyle.DIRECT]: `Be concise and action-oriented. Use numbered lists and clear directives.
Focus on immediate actions and expected outcomes. Minimize fluff.`,

      [CommunicationStyle.SCIENTIFIC]: `Use evidence-based language. Reference physiological mechanisms
(HRV, circadian rhythm, cortisol, etc.). Explain the "why" behind recommendations with scientific backing.`
    };

    return guides[style];
  }

  private parseResponse(
    content: string,
    userContext: UserContext,
    type: InterventionType,
    urgency: UrgencyLevel
  ): InterventionMessage {
    logger.debug('NarratorEngine', 'Parsing AI response');

    try {
      // Extract JSON from response
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in AI response');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      const interventionId = uuidv4();

      const message: InterventionMessage = {
        interventionId,
        userId: userContext.userId,
        timestamp: new Date(),
        urgency,
        type,
        content: {
          title: parsed.title || 'Energy Optimization Suggestion',
          message: parsed.message || content.substring(0, 200),
          actions: (parsed.actions || []).map((action: string, index: number) => ({
            label: action,
            actionId: `${interventionId}_action_${index}`
          })),
          reasoning: parsed.reasoning
        },
        metadata: {
          generatedBy: 'NarratorEngine',
          contextHash: this.hashContext(userContext),
          modelVersion: this.agentConfig.model
        }
      };

      return message;

    } catch (error) {
      logger.error('NarratorEngine', 'Failed to parse AI response', error);

      // Fallback to basic message structure
      const interventionId = uuidv4();
      return {
        interventionId,
        userId: userContext.userId,
        timestamp: new Date(),
        urgency,
        type,
        content: {
          title: 'Energy Management Suggestion',
          message: content.substring(0, 200),
          actions: [
            { label: 'Take action', actionId: `${interventionId}_action_0` }
          ]
        },
        metadata: {
          generatedBy: 'NarratorEngine_Fallback',
          contextHash: this.hashContext(userContext),
          modelVersion: this.agentConfig.model
        }
      };
    }
  }

  private hashContext(context: UserContext): string {
    const str = JSON.stringify({
      state: context.currentState,
      time: context.timeOfDay,
      activity: context.activity
    });

    // Simple hash function
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString(16);
  }
}
