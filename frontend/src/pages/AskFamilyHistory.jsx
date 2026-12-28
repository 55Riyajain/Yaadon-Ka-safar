import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RotateCcw, Send } from 'lucide-react';
import { Button } from '../components/Button';

const INITIAL_MESSAGES = [
  {
    id: 'welcome',
    role: 'assistant',
    text: 'Namaste! Once connected to your backend API, you can ask questions grounded in your saved family memories and transcripts.',
    time: 'Now',
    memoryIds: [],
  },
];

export function AskFamilyHistory({ memories }) {
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [input, setInput] = useState('');
  const [thinking] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, thinking]);

  const askQuestion = (rawText) => {
    const text = rawText.trim();
    if (!text) return;

    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text, time: nowTime },
      {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: 'Backend chat is not connected yet. Wire this form to POST /api/chat/ask to receive answers based on your saved family memories.',
        time: nowTime,
        memoryIds: [],
      },
    ]);
    setInput('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    askQuestion(input);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
            Ask Your Family History
          </h1>
          <p className="text-sm sm:text-base text-umber mt-1.5 max-w-2xl">
            Ask questions about your saved family stories and transcripts once connected to your backend API.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => setMessages(INITIAL_MESSAGES)}>
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Chat
        </Button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 card-heirloom rounded-3xl flex flex-col min-h-[540px] max-h-[70vh] overflow-hidden">
          <div className="px-6 py-4 border-b border-sand-border bg-parchment/60 flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-espresso">Family Story Assistant</p>
            <span className="text-xs text-taupe tabular-nums">
              {memories.length === 0
                ? 'No memories yet'
                : `${memories.length} ${memories.length === 1 ? 'memory' : 'memories'} available`}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const cited = (msg.memoryIds || [])
                .map((mid) => memories.find((m) => m.id === mid))
                .filter(Boolean);

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                      isUser
                        ? 'bg-chestnut text-warm-white rounded-br-sm'
                        : 'bg-parchment text-espresso border border-sand-border rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {cited.length > 0 && (
                    <div className="mt-3 w-full max-w-[88%] grid sm:grid-cols-2 gap-2.5">
                      {cited.map((mem) => (
                        <Link
                          key={mem.id}
                          to={`/memories/${mem.id}`}
                          className="p-2.5 rounded-xl bg-cream border border-sand-border hover:border-sienna/60 transition-colors flex items-center gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-espresso truncate">{mem.title}</p>
                            <p className="text-[11px] text-taupe tabular-nums">
                              {mem.year} · {mem.memberName.split(' ')[0]}
                            </p>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-taupe shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}

                  <span className="text-[11px] text-taupe mt-1.5 px-1 tabular-nums">
                    {isUser ? 'You' : 'Archive Companion'} · {msg.time}
                  </span>
                </div>
              );
            })}

            {thinking && (
              <div className="rounded-2xl rounded-bl-sm bg-parchment border border-sand-border px-4 py-3 text-sm text-taupe w-fit">
                Looking through saved memories…
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-sand-border bg-warm-white flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about a family story, recipe, festival, or letter…"
              className="flex-1 px-4 py-2.5 rounded-xl bg-cream border border-sand-strong text-sm text-espresso placeholder:text-taupe/70 focus:border-sienna outline-none"
            />
            <Button type="submit" variant="primary" size="md" disabled={!input.trim() || thinking}>
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </form>
        </div>

        <aside className="lg:col-span-4 space-y-5">
          <div className="card-heirloom rounded-2xl p-5 sm:p-6 space-y-3">
            <h2 className="font-serif text-xl text-espresso font-medium">
              Backend Connection
            </h2>
            <p className="text-xs text-umber leading-relaxed">
              This page is ready to connect to your FastAPI endpoint{' '}
              <code className="font-mono text-[11px] bg-parchment px-1.5 py-0.5 rounded border border-sand-border">
                POST /api/chat/ask
              </code>
              . Answers will only use saved transcripts and stories from your family space.
            </p>
            {memories.length === 0 && (
              <Button to="/record" variant="subtle" size="sm" className="w-full mt-2">
                Record First Memory
              </Button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default AskFamilyHistory;
