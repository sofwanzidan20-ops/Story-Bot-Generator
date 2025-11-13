
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { StoryboardImage } from '../types';

/**
 * Initializes the GoogleGenAI client.
 * The API key is assumed to be provided via process.env.API_KEY.
 * @returns An instance of GoogleGenAI.
 */
const getGenAIClient = () => {
  // Ensure the API key is accessed at the point of client initialization.
  if (!process.env.API_KEY) {
    throw new Error("API_KEY is not defined. Please ensure it's set in the environment.");
  }
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

/**
 * Analyzes a given story and breaks it down into 4 distinct narrative scene descriptions.
 * @param story The input story text (max 2 paragraphs).
 * @returns A promise that resolves to an array of 4 scene descriptions.
 * @throws Error if the API call fails or the response is not as expected.
 */
export async function analyzeStoryForScenes(story: string): Promise<string[]> {
  const ai = getGenAIClient();
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash', // Suitable for basic text tasks
      contents: {
        parts: [{
          text: `Break this story into exactly 4 distinct narrative scenes. For each scene, provide a concise, vivid description (1-2 sentences) suitable for an image generation prompt. Ensure the descriptions are clear and visual. If there are recurring characters, describe them consistently in each scene description to maintain visual continuity. Output a JSON array of these 4 scene descriptions.

Here is the story:
"${story}"

Example JSON Output:
[
  "A young wizard named Elara, with long silver hair and a blue cloak, casts a spell under a moonlit sky.",
  "Elara, the silver-haired wizard, discovers a hidden treasure chest in a cave.",
  "A dragon with golden scales soars over ancient ruins at dawn.",
  "Elara watches the golden dragon from a cliffside, her silver hair blowing in the wind."
]
`
        }]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.STRING,
            description: 'A concise description of a scene suitable for image generation.',
          },
          minItems: 4,
          maxItems: 4,
        },
      },
    });

    const jsonStr = response.text.trim();
    const sceneDescriptions: string[] = JSON.parse(jsonStr);

    if (!Array.isArray(sceneDescriptions) || sceneDescriptions.length !== 4) {
      throw new Error("Failed to parse 4 scene descriptions from the model response.");
    }

    return sceneDescriptions;

  } catch (error) {
    console.error("Error analyzing story for scenes:", error);
    throw new Error(`Failed to analyze story for scenes: ${(error as Error).message}`);
  }
}

/**
 * Generates an image for a given scene description.
 * @param sceneDescription The description of the scene to visualize.
 * @returns A promise that resolves to a base64 encoded image URL.
 * @throws Error if the API call fails or the image generation is unsuccessful.
 */
export async function generateImageForScene(sceneDescription: string): Promise<string> {
  const ai = getGenAIClient();
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image', // General purpose image model
      contents: {
        parts: [
          {
            text: `Storyboard sketch style, black and white, minimalist, focusing on composition and character poses. ${sceneDescription}`,
          },
        ],
      },
      config: {
          responseModalities: [Modality.IMAGE], // Must be an array with a single `Modality.IMAGE` element.
      },
    });

    const candidate = response.candidates?.[0];
    const part = candidate?.content?.parts?.[0];

    if (part?.inlineData?.data && part?.inlineData?.mimeType) {
      const base64ImageBytes: string = part.inlineData.data;
      const mimeType = part.inlineData.mimeType;
      return `data:${mimeType};base64,${base64ImageBytes}`;
    } else {
      if (candidate?.finishReason === 'SAFETY') {
        throw new Error("Image generation was blocked for safety reasons. Please try a different prompt.");
      }
      throw new Error("No image data received from the model. The prompt may have been too complex or filtered.");
    }
  } catch (error) {
    console.error("Error generating image for scene:", sceneDescription, error);
    throw new Error(`Failed to generate image for scene: ${(error as Error).message}`);
  }
}
