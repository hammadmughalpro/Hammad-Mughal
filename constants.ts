import { LanguageOption, ScenarioOption } from "./types";

export const LANGUAGES: LanguageOption[] = [
  { id: 'es', name: 'Spanish', flag: '🇪🇸', voiceName: 'Puck' },
  { id: 'fr', name: 'French', flag: '🇫🇷', voiceName: 'Charon' },
  { id: 'de', name: 'German', flag: '🇩🇪', voiceName: 'Fenrir' },
  { id: 'ja', name: 'Japanese', flag: '🇯🇵', voiceName: 'Kore' },
  { id: 'en', name: 'English (Practice)', flag: '🇺🇸', voiceName: 'Zephyr' },
];

export const SCENARIOS: ScenarioOption[] = [
  {
    id: 'coffee',
    title: 'Ordering Coffee',
    description: 'Practice ordering drinks and snacks at a local cafe.',
    icon: '☕',
    systemPromptContext: 'You are a barista at a busy coffee shop. The user is a customer ordering a drink. Be polite but brisk. Ask about sizes, milk preferences, and if they want food.'
  },
  {
    id: 'interview',
    title: 'Job Interview',
    description: 'Answer common interview questions for a new job.',
    icon: '💼',
    systemPromptContext: 'You are a hiring manager conducting a job interview. Ask the user about their background, strengths, and why they want the job. Keep the tone professional.'
  },
  {
    id: 'market',
    title: 'Local Market',
    description: 'Bargain for fresh produce at a street market.',
    icon: '🍎',
    systemPromptContext: 'You are a friendly but firm vendor at a street market selling fresh fruits and vegetables. The user is a customer. Engage in light bargaining.'
  },
  {
    id: 'directions',
    title: 'Asking Directions',
    description: 'You are lost! Ask a local for help getting to a landmark.',
    icon: '🗺️',
    systemPromptContext: 'You are a helpful local pedestrian. The user is lost and asking for directions. Give clear instructions using landmarks (turn left at the post office, etc.).'
  },
  {
    id: 'casual',
    title: 'Casual Chat',
    description: 'Just a friendly conversation about hobbies and life.',
    icon: '👋',
    systemPromptContext: 'You are a friendly acquaintance meeting the user at a park. Chat casually about the weather, hobbies, and weekend plans. Keep it low pressure.'
  }
];
