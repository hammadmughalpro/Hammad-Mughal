import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Content } from '@google/genai';
import { LANGUAGES, SCENARIOS } from './constants';
import { AppState, ChatMessage, LanguageOption, ScenarioOption, AppMode } from './types';
import { createPcmBlob, decode, decodeAudioData, blobToBase64 } from './services/audioUtils';
import Visualizer from './components/Visualizer';

// Fix for TypeScript errors regarding webkitAudioContext
declare global {
  interface Window {
    webkitAudioContext: typeof AudioContext;
  }
}

// --- Icons ---
const Icons = {
  Live: () => <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>,
  Chat: () => <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>,
  Transcribe: () => <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>,
  TTS: () => <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg>,
  Brain: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" /></svg>,
  Stop: () => <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>,
  Play: () => <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
};

// --- Helper Components ---

const ModeButton: React.FC<{ 
  active: boolean; 
  onClick: () => void; 
  label: string; 
  icon: React.ReactNode 
}> = ({ active, onClick, label, icon }) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl transition-all duration-200 ${
      active 
        ? 'bg-indigo-600 text-white shadow-md' 
        : 'text-slate-600 hover:bg-indigo-50 hover:text-indigo-600'
    }`}
  >
    <span className={active ? 'text-white' : 'text-slate-400'}>{icon}</span>
    <span className="font-medium">{label}</span>
  </button>
);

const ChatInterface: React.FC = () => {
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [thinkingMode, setThinkingMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [history]);

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    
    const userMsg: ChatMessage = { id: Date.now().toString(), role: 'user', text: input, timestamp: Date.now(), isFinal: true };
    setHistory(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // Prepare contents from history + new message
      const contents: Content[] = history.map(msg => ({
        role: msg.role,
        parts: [{ text: msg.text }]
      }));
      contents.push({ role: 'user', parts: [{ text: userMsg.text }] });

      const config: any = {
        // Use gemini-3-pro-preview as requested for chat
        model: 'gemini-3-pro-preview', 
        contents: contents,
        config: {}
      };

      if (thinkingMode) {
        config.config.thinkingConfig = { thinkingBudget: 32768 };
        // Do not set maxOutputTokens when using thinkingBudget
      }

      const response = await ai.models.generateContent(config);
      
      const modelMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: response.text || 'No response',
        timestamp: Date.now(),
        isFinal: true,
        isThinking: thinkingMode
      };
      
      setHistory(prev => [...prev, modelMsg]);
    } catch (e: any) {
      console.error(e);
      setHistory(prev => [...prev, { id: Date.now().toString(), role: 'model', text: `Error: ${e.message}`, timestamp: Date.now(), isFinal: true }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full max-h-[calc(100vh-2rem)] bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
        <h2 className="font-bold text-slate-800 flex items-center gap-2"><Icons.Chat /> AI Chat</h2>
        <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
                <span className={`text-sm font-medium ${thinkingMode ? 'text-indigo-600' : 'text-slate-500'}`}>Deep Thinking</span>
                <div className="relative">
                    <input type="checkbox" checked={thinkingMode} onChange={e => setThinkingMode(e.target.checked)} className="sr-only" />
                    <div className={`w-10 h-6 rounded-full transition-colors ${thinkingMode ? 'bg-indigo-600' : 'bg-slate-300'}`}></div>
                    <div className={`absolute left-1 top-1 w-4 h-4 bg-white rounded-full transition-transform ${thinkingMode ? 'translate-x-4' : ''}`}></div>
                </div>
            </label>
        </div>
      </div>
      
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
        {history.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <Icons.Brain />
            <p className="mt-2">Start a conversation using Gemini 3 Pro</p>
          </div>
        )}
        {history.map(msg => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[80%] rounded-2xl px-5 py-3 shadow-sm ${
              msg.role === 'user' 
                ? 'bg-indigo-600 text-white rounded-br-none' 
                : 'bg-white text-slate-800 border border-slate-200 rounded-bl-none'
            }`}>
               {msg.isThinking && <div className="text-xs text-indigo-500 font-bold mb-1 flex items-center gap-1"><Icons.Brain /> Thought Process Used</div>}
               <div className="whitespace-pre-wrap">{msg.text}</div>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start animate-pulse">
             <div className="bg-slate-200 h-10 w-20 rounded-full"></div>
          </div>
        )}
      </div>

      <div className="p-4 bg-white border-t border-slate-100">
        <div className="flex gap-2">
          <input 
            className="flex-1 border border-slate-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
            placeholder="Type your message..."
            value={input}
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            onChange={e => setInput(e.target.value)}
            disabled={loading}
          />
          <button 
            onClick={handleSend}
            disabled={loading || !input.trim()}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white rounded-xl px-6 font-medium transition-colors"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
};

const TranscribeInterface: React.FC = () => {
  const [recording, setRecording] = useState(false);
  const [transcription, setTranscription] = useState('');
  const [processing, setProcessing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream); // Use default mime type (usually audio/webm)
      
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        stream.getTracks().forEach(track => track.stop());
        await processAudio(blob, recorder.mimeType || 'audio/webm');
      };

      recorder.start();
      setRecording(true);
      setTranscription(''); 
    } catch (err) {
      console.error("Error accessing microphone:", err);
      setTranscription("Error: Could not access microphone.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      setProcessing(true);
    }
  };

  const processAudio = async (audioBlob: Blob, mimeType: string) => {
    try {
      const base64Audio = await blobToBase64(audioBlob);
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash', // Required model for transcription
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType, 
                data: base64Audio
              }
            },
            { text: "Transcribe this audio exactly as spoken." }
          ]
        }
      });

      setTranscription(response.text || "No speech detected.");
    } catch (e: any) {
      setTranscription(`Error processing audio: ${e.message}`);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="flex flex-col h-full max-h-[calc(100vh-2rem)] bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="p-6 border-b border-slate-100 bg-slate-50">
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Audio Transcription</h2>
        <p className="text-slate-500">Record your voice and let Gemini 2.5 Flash transcribe it.</p>
      </div>
      
      <div className="flex-1 p-8 flex flex-col items-center justify-center space-y-8">
        <button
          onClick={recording ? stopRecording : startRecording}
          disabled={processing}
          className={`w-32 h-32 rounded-full flex items-center justify-center shadow-xl transition-all transform hover:scale-105 ${
            recording 
            ? 'bg-red-500 hover:bg-red-600 animate-pulse ring-4 ring-red-200' 
            : 'bg-indigo-600 hover:bg-indigo-700 ring-4 ring-indigo-100'
          }`}
        >
          {recording ? (
            <span className="text-white"><Icons.Stop /></span>
          ) : (
            <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" /></svg>
          )}
        </button>
        
        <div className="text-slate-500 font-medium">
          {recording ? "Recording... Tap to stop" : processing ? "Transcribing..." : "Tap microphone to record"}
        </div>

        {transcription && (
          <div className="w-full max-w-2xl bg-slate-50 p-6 rounded-xl border border-slate-200">
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-2">Result</h3>
            <p className="text-slate-800 text-lg leading-relaxed whitespace-pre-wrap">{transcription}</p>
          </div>
        )}
      </div>
    </div>
  );
};

const TTSInterface: React.FC = () => {
  const [text, setText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  
  const handleSpeak = async () => {
    if (!text.trim() || generating) return;
    setGenerating(true);
    setAudioUrl(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-preview-tts',
        contents: [{ parts: [{ text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } }
          }
        }
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        // For simple playback in browser without complex context, we can use a data URI
        // Note: Gemini returns raw PCM usually for Live, but TTS model specifically often works better with decode or just wrapping in wav header if raw.
        // The instructions say: decodeAudioData -> AudioContext.
        // Let's use the AudioContext method as per valid instruction pattern.
        const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
        const audioBytes = decode(base64Audio);
        const audioBuffer = await decodeAudioData(audioBytes, ctx, 24000, 1);
        
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);
        source.start();
      }
    } catch (e: any) {
        alert(`TTS Error: ${e.message}`);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="flex flex-col h-full max-h-[calc(100vh-2rem)] bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="p-6 border-b border-slate-100 bg-slate-50">
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Text to Speech</h2>
        <p className="text-slate-500">Convert text to lifelike speech using Gemini 2.5 TTS.</p>
      </div>
      
      <div className="flex-1 p-8 flex flex-col space-y-6">
        <textarea
          className="w-full flex-1 p-4 rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none resize-none text-lg"
          placeholder="Enter text here to speak..."
          value={text}
          onChange={e => setText(e.target.value)}
        />
        
        <button
          onClick={handleSpeak}
          disabled={generating || !text.trim()}
          className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-3"
        >
           {generating ? (
             <span className="animate-pulse">Generating Audio...</span>
           ) : (
             <>
               <Icons.Play /> Generate Speech
             </>
           )}
        </button>
      </div>
    </div>
  );
};


const App: React.FC = () => {
  // --- State ---
  const [mode, setMode] = useState<AppMode>('LIVE');
  
  // --- Live Session State ---
  const [appState, setAppState] = useState<AppState>('SETUP');
  const [selectedLanguage, setSelectedLanguage] = useState<LanguageOption>(LANGUAGES[0]);
  const [selectedScenario, setSelectedScenario] = useState<ScenarioOption>(SCENARIOS[0]);
  const [transcripts, setTranscripts] = useState<ChatMessage[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // --- Refs for Audio Contexts & Connection ---
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const sessionRef = useRef<any>(null);
  const nextStartTimeRef = useRef<number>(0);
  const outputNodeRef = useRef<GainNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceStreamRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const [audioAnalyser, setAudioAnalyser] = useState<AnalyserNode | null>(null);
  
  const transcriptContainerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (transcriptContainerRef.current) {
      transcriptContainerRef.current.scrollTop = transcriptContainerRef.current.scrollHeight;
    }
  }, [transcripts]);

  // Stop session when switching modes
  useEffect(() => {
    if (mode !== 'LIVE') {
      stopSession();
    }
  }, [mode]);

  // --- Cleanup Function ---
  const stopSession = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current = null; 
    }
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current = null;
    }
    if (sourceStreamRef.current) {
      sourceStreamRef.current.disconnect();
      sourceStreamRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    if (inputAudioContextRef.current) {
      inputAudioContextRef.current.close();
      inputAudioContextRef.current = null;
    }

    activeSourcesRef.current.forEach(source => {
        try { source.stop(); } catch(e) {}
    });
    activeSourcesRef.current.clear();
    
    if (outputAudioContextRef.current) {
      outputAudioContextRef.current.close();
      outputAudioContextRef.current = null;
    }
    
    setAppState('SETUP');
    setAudioAnalyser(null);
  }, []);

  // --- Start Live Session ---
  const startSession = async () => {
    setAppState('CONNECTING');
    setErrorMsg(null);
    setTranscripts([]);

    try {
      inputAudioContextRef.current = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
      outputAudioContextRef.current = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
      
      outputNodeRef.current = outputAudioContextRef.current.createGain();
      outputNodeRef.current.connect(outputAudioContextRef.current.destination);

      const analyser = outputAudioContextRef.current.createAnalyser();
      analyser.smoothingTimeConstant = 0.8;
      outputNodeRef.current.connect(analyser);
      setAudioAnalyser(analyser);

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      const systemInstruction = `
        You are a helpful language tutor. 
        Target Language: ${selectedLanguage.name}. 
        Scenario: ${selectedScenario.systemPromptContext}
        Your goal is to have a natural conversation in ${selectedLanguage.name}. 
        Correct the user only if they make significant mistakes, otherwise keep the flow. 
        Keep responses concise (under 3 sentences) to allow back-and-forth.
      `;

      const config = {
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: selectedLanguage.voiceName } },
          },
          systemInstruction: systemInstruction,
          inputAudioTranscription: { model: "gemini-2.5-flash-native-audio-preview-09-2025" },
          outputAudioTranscription: { model: "gemini-2.5-flash-native-audio-preview-09-2025" },
        },
      };

      let nextStartTime = 0;
      nextStartTimeRef.current = 0;

      const sessionPromise = ai.live.connect({
        ...config,
        callbacks: {
          onopen: () => {
            setAppState('ACTIVE');
            if (!inputAudioContextRef.current || !stream) return;
            const source = inputAudioContextRef.current.createMediaStreamSource(stream);
            sourceStreamRef.current = source;
            const processor = inputAudioContextRef.current.createScriptProcessor(4096, 1, 1);
            scriptProcessorRef.current = processor;

            processor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createPcmBlob(inputData);
              sessionPromise.then((session) => {
                  session.sendRealtimeInput({ media: pcmBlob });
              });
            };

            source.connect(processor);
            processor.connect(inputAudioContextRef.current.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
             const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
             if (base64Audio && outputAudioContextRef.current && outputNodeRef.current) {
                const ctx = outputAudioContextRef.current;
                nextStartTime = Math.max(nextStartTime, ctx.currentTime);
                const audioBytes = decode(base64Audio);
                const audioBuffer = await decodeAudioData(audioBytes, ctx, 24000, 1);
                const source = ctx.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(outputNodeRef.current);
                source.start(nextStartTime);
                nextStartTime += audioBuffer.duration;
                activeSourcesRef.current.add(source);
                source.onended = () => activeSourcesRef.current.delete(source);
             }
             const inputTrans = message.serverContent?.inputTranscription?.text;
             if (inputTrans) {
                setTranscripts(prev => [...prev, { id: Date.now().toString(), role: 'user', text: inputTrans, timestamp: Date.now(), isFinal: true }]);
             }
             const outputTrans = message.serverContent?.outputTranscription?.text;
             if (outputTrans) {
                setTranscripts(prev => [...prev, { id: Date.now().toString(), role: 'model', text: outputTrans, timestamp: Date.now(), isFinal: true }]);
             }
             if (message.serverContent?.interrupted) {
                 activeSourcesRef.current.forEach(src => src.stop());
                 activeSourcesRef.current.clear();
                 nextStartTime = outputAudioContextRef.current ? outputAudioContextRef.current.currentTime : 0;
             }
          },
          onclose: () => stopSession(),
          onerror: (err) => {
            console.error("Session error:", err);
            setErrorMsg("Connection error. Please try again.");
            stopSession();
            setAppState('ERROR');
          }
        }
      });
      sessionRef.current = sessionPromise;
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to access microphone or connect.");
      setAppState('ERROR');
      stopSession();
    }
  };

  // --- Render Helpers ---
  const renderLiveSetup = () => (
    <div className="flex flex-col items-center justify-center h-full max-w-4xl mx-auto w-full px-4 py-8">
        <div className="text-center mb-8">
          <h2 className="text-3xl font-bold text-slate-800">Live Tutor Setup</h2>
          <p className="text-slate-600 mt-2">Choose your language and scenario to begin.</p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                <h3 className="text-lg font-semibold mb-4 text-slate-800">Target Language</h3>
                <div className="space-y-2">
                    {LANGUAGES.map(lang => (
                        <button
                            key={lang.id}
                            onClick={() => setSelectedLanguage(lang)}
                            className={`flex w-full items-center p-3 rounded-xl border transition-all ${
                                selectedLanguage.id === lang.id 
                                ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' 
                                : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                            }`}
                        >
                            <span className="text-2xl mr-3">{lang.flag}</span>
                            <span className="font-medium text-slate-700">{lang.name}</span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
                <h3 className="text-lg font-semibold mb-4 text-slate-800">Scenario</h3>
                <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar max-h-[300px]">
                    {SCENARIOS.map(scenario => (
                        <button
                            key={scenario.id}
                            onClick={() => setSelectedScenario(scenario)}
                            className={`w-full text-left p-3 rounded-xl border transition-all ${
                                selectedScenario.id === scenario.id 
                                ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' 
                                : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                            }`}
                        >
                            <div className="font-medium text-slate-800 mb-1">{scenario.icon} {scenario.title}</div>
                            <p className="text-xs text-slate-500">{scenario.description}</p>
                        </button>
                    ))}
                </div>
            </div>
        </div>

        <div className="mt-8">
            <button 
                onClick={startSession}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-lg font-semibold py-3 px-10 rounded-full shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all flex items-center gap-2"
            >
                <span>Start Conversation</span>
            </button>
        </div>
        {appState === 'ERROR' && (
            <div className="mt-4 p-3 bg-red-50 text-red-700 rounded-lg border border-red-200 text-sm">
                {errorMsg}
            </div>
        )}
    </div>
  );

  const renderLiveActive = () => (
    <div className="flex flex-col h-full bg-slate-50 rounded-2xl overflow-hidden shadow-sm border border-slate-200">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-3">
                <span className="text-2xl">{selectedLanguage.flag}</span>
                <div>
                    <h2 className="font-bold text-slate-800">{selectedScenario.title}</h2>
                    <p className="text-xs text-slate-500">Speaking {selectedLanguage.name}</p>
                </div>
            </div>
            <button 
                onClick={stopSession}
                className="bg-red-100 text-red-600 hover:bg-red-200 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
                End Session
            </button>
        </header>
        <main className="flex-1 flex flex-col md:flex-row overflow-hidden">
            <div className="flex-1 flex flex-col items-center justify-center bg-gradient-to-b from-slate-50 to-white p-8 relative">
                <div className="w-full max-w-xs aspect-square flex items-center justify-center bg-white rounded-full shadow-2xl border-8 border-slate-100 mb-8">
                    <Visualizer isActive={appState === 'ACTIVE'} analyser={audioAnalyser} />
                </div>
                <div className="text-center space-y-2 z-10">
                    <p className="text-slate-500 font-medium">Listening...</p>
                </div>
            </div>
            <div className="w-full md:w-80 bg-white border-l border-slate-200 flex flex-col h-1/3 md:h-full">
                <div className="p-3 border-b border-slate-100 font-semibold text-slate-700 text-sm">Transcript</div>
                <div ref={transcriptContainerRef} className="flex-1 overflow-y-auto p-4 space-y-4">
                    {transcripts.map((msg, idx) => (
                        <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                                msg.role === 'user' ? 'bg-indigo-600 text-white rounded-br-none' : 'bg-slate-100 text-slate-800 rounded-bl-none'
                            }`}>
                                {msg.text}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </main>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-100 flex text-slate-900 font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-slate-200 flex-shrink-0 flex flex-col">
        <div className="p-6 border-b border-slate-100">
          <h1 className="text-2xl font-extrabold text-indigo-600 flex items-center gap-2">
             <Icons.Brain /> LinguaFlow
          </h1>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <ModeButton 
            active={mode === 'LIVE'} 
            onClick={() => setMode('LIVE')} 
            label="Live Tutor" 
            icon={<Icons.Live />} 
          />
          <ModeButton 
            active={mode === 'CHAT'} 
            onClick={() => setMode('CHAT')} 
            label="AI Chat" 
            icon={<Icons.Chat />} 
          />
          <ModeButton 
            active={mode === 'TRANSCRIBE'} 
            onClick={() => setMode('TRANSCRIBE')} 
            label="Transcribe" 
            icon={<Icons.Transcribe />} 
          />
          <ModeButton 
            active={mode === 'TTS'} 
            onClick={() => setMode('TTS')} 
            label="Text to Speech" 
            icon={<Icons.TTS />} 
          />
        </nav>
        <div className="p-4 text-xs text-slate-400 text-center">
          Powered by Gemini 2.5 & 3.0
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 h-screen overflow-hidden">
        {mode === 'LIVE' && (
           appState === 'SETUP' || appState === 'ERROR' ? renderLiveSetup() : renderLiveActive()
        )}
        {mode === 'CHAT' && <ChatInterface />}
        {mode === 'TRANSCRIBE' && <TranscribeInterface />}
        {mode === 'TTS' && <TTSInterface />}
      </main>
    </div>
  );
};

export default App;
