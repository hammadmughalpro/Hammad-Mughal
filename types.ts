export interface LanguageOption {
  id: string;
  name: string;
  flag: string;
  voiceName: string; // Gemini voice name mapping
}

export interface ScenarioOption {
  id: string;
  title: string;
  description: string;
  icon: string;
  systemPromptContext: string;
}

export type AppState = 'SETUP' | 'CONNECTING' | 'ACTIVE' | 'ERROR';
export type AppMode = 'LIVE' | 'CHAT' | 'TRANSCRIBE' | 'TTS';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  isFinal: boolean;
  isThinking?: boolean; // To mark thinking responses
}

export interface AudioVisualizerProps {
  isActive: boolean;
  analyser: AnalyserNode | null;
}
