import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Sliders, HelpCircle, Eye, EyeOff, Loader2, Check, X } from 'lucide-react';

interface AISettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: any;
  onSave: (config: any) => void;
  isSaving: boolean;
}

export const AISettingsModal: React.FC<AISettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSave,
  isSaving,
}) => {
  const [provider, setProvider] = useState('openai');
  const [apiKey, setApiKey] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [model, setModel] = useState('gpt-4o-mini');
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(2048);
  const [systemPrompt, setSystemPrompt] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  useEffect(() => {
    if (settings) {
      setProvider(settings.provider || 'openai');
      setModel(settings.model || 'gpt-4o-mini');
      setEndpoint(settings.endpoint || '');
      setTemperature(settings.temperature !== undefined ? settings.temperature : 0.7);
      setMaxTokens(settings.maxTokens || 2048);
      setSystemPrompt(settings.systemPrompt || '');
      setApiKey('');
    }
  }, [settings, isOpen]);

  const handleProviderChange = (val: string) => {
    setProvider(val);
    if (val === 'gemini') {
      setModel('gemini-1.5-flash');
      setEndpoint('');
    } else if (val === 'claude') {
      setModel('claude-3-5-sonnet-20240620');
      setEndpoint('');
    } else if (val === 'deepseek') {
      setModel('deepseek-chat');
      setEndpoint('https://api.deepseek.com');
    } else if (val === 'ollama') {
      setModel('llama3.2');
      setEndpoint('http://localhost:11434');
    } else if (val === 'lmstudio') {
      setModel('local-model');
      setEndpoint('http://localhost:1234/v1');
    } else {
      setModel('gpt-4o-mini');
      setEndpoint('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      provider,
      apiKey: apiKey.trim(),
      endpoint: endpoint.trim(),
      model: model.trim(),
      temperature,
      maxTokens,
      systemPrompt: systemPrompt.trim(),
    });
  };

  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prevFocused?.focus();
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0.12 : 0.2, ease: [0.23, 1, 0.32, 1] }}
          onClick={onClose}
          className="fixed inset-0 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md z-50"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-settings-title"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={
              shouldReduceMotion
                ? { opacity: 0, transition: { duration: 0.12 } }
                : { opacity: 0, scale: 0.96, y: 8, transition: { duration: 0.15, ease: [0.23, 1, 0.32, 1] } }
            }
            transition={{ duration: shouldReduceMotion ? 0.12 : 0.2, ease: [0.23, 1, 0.32, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md glass-panel rounded-2xl border border-white/5 flex flex-col overflow-hidden relative shadow-2xl"
          >
        <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-primary" aria-hidden="true" />
            <h3 id="ai-settings-title" className="text-base font-bold text-white">AI Assistant Settings</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI settings"
            className="p-1 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto overscroll-contain max-h-[75vh]">
          <div className="space-y-1.5">
            <label htmlFor="ai-provider" className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider flex items-center gap-1">
              <span>AI Provider Model</span>
              <span title="Select cloud endpoints or locally hosted LLM engines.">
                <HelpCircle className="w-3.5 h-3.5 text-zinc-600" aria-hidden="true" />
              </span>
            </label>
            <select
              id="ai-provider"
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value)}
              className="w-full h-10 px-3 rounded-xl text-base sm:text-sm text-white bg-zinc-950 border border-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            >
              <option value="openai">OpenAI (ChatGPT)</option>
              <option value="gemini">Google Gemini</option>
              <option value="claude">Anthropic Claude</option>
              <option value="deepseek">DeepSeek AI</option>
              <option value="ollama">Ollama (Local LLM)</option>
              <option value="lmstudio">LM Studio (Local LLM)</option>
            </select>
          </div>

          {['openai', 'gemini', 'claude', 'deepseek'].includes(provider) && (
            <div className="space-y-1.5">
              <label htmlFor="ai-api-key" className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider">
                API Credentials Key
              </label>
              <div className="relative">
                <input
                  id="ai-api-key"
                  type={showApiKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={settings?.apiKey ? '••••••••••••••••' : 'Enter API Key (write "mock" for testing)'}
                  className="w-full h-10 pl-3 pr-10 rounded-xl text-base sm:text-sm text-white glass-input"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                  className="absolute right-3.5 top-3 text-zinc-500 hover:text-white"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
              <p className="text-[10px] text-zinc-500">
                Keys are masked for security. If empty, the backend falls back to environment variables. Set to{' '}
                <code className="text-primary font-bold">mock</code> to activate local sandbox mode.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider">
                Active Model Name
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g. gpt-4o-mini"
                className="w-full h-10 px-3 rounded-xl text-sm text-white glass-input outline-none"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider">
                API Endpoint Base (Optional)
              </label>
              <input
                type="text"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="Defaults to standard provider URL"
                className="w-full h-10 px-3 rounded-xl text-sm text-white glass-input outline-none"
              />
            </div>
          </div>

          <div className="border-t border-white/5 pt-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider">
                  <span>Temperature</span>
                  <span className="text-primary font-semibold">{temperature}</span>
                </div>
                <input
                  type="range"
                  min="0.0"
                  max="1.5"
                  step="0.1"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full h-1 accent-primary bg-white/10 rounded-lg cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider">
                  Max Tokens Limit
                </label>
                <input
                  type="number"
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(parseInt(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl text-sm text-white glass-input outline-none"
                  min="1"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-wider">
                Core System Instructions (Prompt)
              </label>
              <textarea
                rows={3}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="Instruct the model on its identity and tone."
                className="w-full p-3 rounded-xl text-sm text-white glass-input outline-none resize-none leading-normal"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-10 rounded-xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.05] text-zinc-400 hover:text-white text-xs font-bold transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 h-10 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>Save Config</span>
            </button>
          </div>
        </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
