import React, { useState, useCallback, useEffect } from 'react';
import { analyzeStoryForScenes, generateImageForScene } from './services/geminiService';
import { StoryboardImage } from './types';

// FIX: The global declaration for `window.aistudio` is removed as it conflicts with an existing global type.
// The TypeScript compiler error "Property 'aistudio' must be of type 'AIStudio'" suggests
// that `window.aistudio` is already typed, likely in a project-wide `d.ts` file.

// Helper component for displaying loading states
const LoadingSpinner: React.FC<{ text?: string }> = ({ text = "Generating storyboard..."}) => (
  <div className="flex items-center justify-center p-4">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
    <p className="ml-3 text-gray-700">{text}</p>
  </div>
);

// Helper component for displaying errors
const ErrorMessage: React.FC<{ message: string }> = ({ message }) => (
  <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mt-4" role="alert">
    <strong className="font-bold">Error:</strong>
    <span className="block sm:inline ml-2">{message}</span>
  </div>
);

// Main StoryBotGenerator App component
function App() {
  const [storyInput, setStoryInput] = useState<string>('');
  const [storyboardImages, setStoryboardImages] = useState<StoryboardImage[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isKeyReady, setIsKeyReady] = useState<boolean>(false);
  const [checkingKeystatus, setCheckingKeyStatus] = useState<boolean>(true);

  useEffect(() => {
    const checkApiKey = async () => {
      try {
        if (window.aistudio && await window.aistudio.hasSelectedApiKey()) {
          setIsKeyReady(true);
        }
      } catch (e) {
        console.error("Error checking for API key", e);
        setError("Could not verify API key status. Please refresh the page.");
      } finally {
        setCheckingKeyStatus(false);
      }
    };
    checkApiKey();
  }, []);

  const handleSelectKey = async () => {
    setError(null);
    try {
      if (window.aistudio) {
        await window.aistudio.openSelectKey();
        // Optimistically assume key is selected to avoid race conditions
        setIsKeyReady(true);
      }
    } catch (e) {
      console.error("Error opening select key dialog", e);
      setError("Could not open API key selection. Please try again.");
    }
  };

  const handleGenerateStoryboard = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    setStoryboardImages([]); // Clear previous images

    if (!storyInput.trim()) {
      setError('Please enter a short story to generate a storyboard.');
      setIsLoading(false);
      return;
    }

    try {
      // Step 1: Analyze story for scenes
      const sceneDescriptions = await analyzeStoryForScenes(storyInput);
      console.log('Scene descriptions:', sceneDescriptions);

      // Step 2: Generate an image for each scene concurrently
      const imagePromises = sceneDescriptions.map(async (desc, index) => {
        try {
          const imageUrl = await generateImageForScene(desc);
          return { id: `scene-${index}`, sceneDescription: desc, imageUrl };
        } catch (imageError) {
          console.error(`Error generating image for scene ${index}:`, imageError);
          // Return a placeholder or null if image generation fails for one scene
          return { id: `scene-${index}`, sceneDescription: desc, imageUrl: 'https://picsum.photos/400/225?grayscale' };
        }
      });

      const generatedImages = await Promise.all(imagePromises);
      setStoryboardImages(generatedImages);

    } catch (err) {
      console.error('Overall storyboard generation error:', err);
      if ((err as Error).message.includes('Requested entity was not found')) {
        setError("Your API key is invalid. Please select a new one.");
        setIsKeyReady(false); // Reset key state to show selection screen again
      } else {
        setError(`Failed to generate storyboard: ${(err as Error).message}`);
      }
    } finally {
      setIsLoading(false);
    }
  }, [storyInput]);

  const handleDownloadAll = useCallback(() => {
    if (storyboardImages.length === 0) return;

    storyboardImages.forEach((img, index) => {
      // Create a temporary link element
      const link = document.createElement('a');
      link.href = img.imageUrl;
      // Set a filename for the download
      link.download = `storyboard-panel-${index + 1}.jpeg`;
      
      // Append to the body, click, and then remove
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });
  }, [storyboardImages]);

  if (checkingKeystatus) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <LoadingSpinner text="Checking API key status..."/>
      </div>
    );
  }

  if (!isKeyReady) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-4 bg-gray-100">
        <div className="w-full max-w-lg bg-white shadow-2xl rounded-lg p-8 text-center space-y-6">
          <h1 className="text-3xl font-bold text-gray-800">API Key Required</h1>
          <p className="text-gray-600">
            To generate storyboards, this application needs access to the Gemini API. Please select an API key to continue. Project access and billing are managed through your Google Cloud project.
          </p>
          <button
            className="w-full bg-indigo-600 text-white font-bold py-3 px-6 rounded-md transition duration-300 ease-in-out transform hover:scale-105 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 text-xl"
            onClick={handleSelectKey}
          >
            Select API Key
          </button>
          <p className="text-sm text-gray-500">
            For more information on billing, see the{' '}
            <a
              href="https://ai.google.dev/gemini-api/docs/billing"
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-600 hover:underline"
            >
              Gemini API billing documentation
            </a>.
          </p>
          {error && <ErrorMessage message={error} />}
        </div>
      </div>
    );
  }


  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-4 bg-gray-100">
      <div className="w-full max-w-4xl bg-white shadow-2xl rounded-lg p-8 space-y-6">
        <h1 className="text-4xl font-extrabold text-center text-gray-800 mb-6">
          Story Bot Generator
        </h1>

        <div className="text-center mb-8">
          <p className="text-gray-600 text-lg">
            Enter a short story (max 2 paragraphs), and I'll break it down into 4 visual storyboard panels!
          </p>
        </div>

        <textarea
          className="w-full p-4 bg-white border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 text-lg resize-y min-h-[150px] text-gray-900 placeholder:text-gray-400"
          placeholder="e.g., A young wizard named Elara discovered a shimmering orb in a forgotten forest. Its light pulsed with ancient magic, hinting at untold powers. She felt drawn to its mystery, a destiny unfolding before her. With a deep breath, she reached out, ready for whatever adventure awaited."
          value={storyInput}
          onChange={(e) => setStoryInput(e.target.value)}
          rows={5}
          disabled={isLoading}
        ></textarea>

        <button
          className="w-full bg-indigo-600 text-white font-bold py-3 px-6 rounded-md transition duration-300 ease-in-out transform hover:scale-105 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed text-xl"
          onClick={handleGenerateStoryboard}
          disabled={isLoading || !storyInput.trim()}
        >
          {isLoading ? 'Generating...' : 'Generate Storyboard'}
        </button>

        {isLoading && <LoadingSpinner />}
        {error && <ErrorMessage message={error} />}

        {storyboardImages.length > 0 && (
          <div className="mt-10">
            <h2 className="text-3xl font-bold text-gray-800 text-center mb-6">Your Storyboard</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {storyboardImages.map((img) => (
                <div key={img.id} className="bg-white border border-gray-200 rounded-lg shadow-md overflow-hidden transform hover:scale-105 transition duration-300 ease-in-out">
                  <img
                    src={img.imageUrl}
                    alt={img.sceneDescription}
                    className="w-full h-auto object-cover border-b-2 border-gray-200"
                    onError={(e) => {
                      e.currentTarget.src = 'https://picsum.photos/400/225?grayscale'; // Fallback to a placeholder
                    }}
                  />
                  <p className="p-4 text-sm text-gray-700 leading-snug font-medium">
                    {img.sceneDescription}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-8 text-center">
              <button
                className="w-auto bg-green-600 text-white font-bold py-3 px-8 rounded-md transition duration-300 ease-in-out transform hover:scale-105 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 text-xl"
                onClick={handleDownloadAll}
              >
                Download All 4 Panels
              </button>
            </div>
            
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
