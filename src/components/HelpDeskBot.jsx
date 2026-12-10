import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MessageSquare,
  Headphones,
  X,
  Send,
  CreditCard,
  Target,
  Coins,
  LifeBuoy,
  RotateCcw,
  AlertCircle,
  Phone,
  ArrowRight,
  ChevronRight,
  Copy,
} from 'lucide-react';
import { CREDIT_PACKAGES } from '../config/packages';
import { emailToPhone } from '../utils/phone';
import { submitSupportTicket } from '../utils/supportManager';

const QUICK_ACTIONS = [
  {
    id: 'payment',
    icon: CreditCard,
    label: 'Delayed MoMo Payment',
    desc: 'Verify a Moolre deposit or use Manual Transaction ID',
  },
  {
    id: 'prediction',
    icon: Target,
    label: 'CoinFlip & Mines Guide',
    desc: 'How both predictors & shared tokens work',
  },
  {
    id: 'pricing',
    icon: Coins,
    label: 'Token Rates & Packages',
    desc: 'Official FlipCord MoMo packs',
  },
  {
    id: 'complaint',
    icon: LifeBuoy,
    label: 'Submit a Support Ticket',
    desc: 'Send an issue directly to our support team',
  },
];

const MINI_PILLS = [
  { label: 'Delayed MoMo', action: 'payment' },
  { label: 'Predictor Guide', action: 'prediction' },
  { label: 'Token Rates', action: 'pricing' },
  { label: 'My Balance', action: 'balance' },
  { label: 'Open Ticket', action: 'complaint' },
];

function FormattedSupportText({ content, onCopy, copiedId }) {
  if (!content) return null;
  const lines = content.split('\n');

  const parseInline = (text) => {
    const parts = [];
    let keyCounter = 0;
    const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let match;
    let lastIndex = 0;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) parts.push(text.substring(lastIndex, match.index));
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        parts.push(
          <strong key={`b-${keyCounter++}`} className="font-bold text-white">
            {token.slice(2, -2)}
          </strong>
        );
      } else if (token.startsWith('`') && token.endsWith('`')) {
        const codeVal = token.slice(1, -1);
        const isCopied = copiedId === codeVal;
        parts.push(
          <button
            key={`c-${keyCounter++}`}
            type="button"
            onClick={() => onCopy?.(codeVal)}
            className="inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 rounded bg-yellow-500/15 hover:bg-yellow-500/25 text-yellow-300 font-mono text-[11px] border border-yellow-500/30 transition-colors"
          >
            <span>{codeVal}</span>
            {isCopied ? (
              <span className="text-[9px] text-emerald-400 font-sans">Copied</span>
            ) : (
              <Copy className="w-2.5 h-2.5 opacity-70" />
            )}
          </button>
        );
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) parts.push(text.substring(lastIndex));
    return parts.length > 0 ? parts : text;
  };

  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-zinc-300">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;

        const numMatch = trimmed.match(/^(\d+)\.\s*(.*)$/);
        if (numMatch) {
          return (
            <div
              key={idx}
              className="flex items-start gap-2 bg-white/[0.03] border border-white/8 rounded-xl px-2.5 py-2 my-1"
            >
              <span className="w-5 h-5 rounded-full bg-yellow-500/20 text-yellow-400 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                {numMatch[1]}
              </span>
              <div className="flex-1 text-zinc-300">{parseInline(numMatch[2])}</div>
            </div>
          );
        }

        if (trimmed.startsWith('•') || trimmed.startsWith('-')) {
          const itemText = trimmed.replace(/^[•-]\s*/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 shrink-0 mt-1.5" />
              <div className="flex-1 text-zinc-300">{parseInline(itemText)}</div>
            </div>
          );
        }

        return <div key={idx}>{parseInline(line)}</div>;
      })}
    </div>
  );
}

const makeWelcomeMessage = () => ({
  id: 'welcome-' + Date.now(),
  sender: 'bot',
  text: "Hello! 👋 Welcome to **FlipCord Support**.\n\nNeed help with Moolre MoMo top-ups, CoinFlip Predictor, Mines Predictor, or your token balance? Pick a topic below or type your question.",
  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  showActions: true,
});

export default function HelpDeskBot({
  supabase,
  user,
  credits = 0,
  onOpenTopUp,
  hidden = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [messages, setMessages] = useState(() => [makeWelcomeMessage()]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);

  const [showComplaintForm, setShowComplaintForm] = useState(false);
  const [ticketCategory, setTicketCategory] = useState('Payment Issue');
  const [ticketPhone, setTicketPhone] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketError, setTicketError] = useState('');

  const chatEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      const t = setTimeout(() => inputRef.current?.focus(), 160);
      return () => clearTimeout(t);
    }
  }, [messages, isOpen, showComplaintForm, isTyping]);

  if (hidden) return null;

  const handleCopyCode = (text) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const addBotMessage = (text, options = {}) => {
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      setMessages((prev) => [
        ...prev,
        {
          id: 'bot-' + Date.now() + Math.random(),
          sender: 'bot',
          text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          showActions: Boolean(options.showActions),
          cta: options.cta || null,
        },
      ]);
    }, options.delay || 320);
  };

  const addUserMessage = (text) => {
    setMessages((prev) => [
      ...prev,
      {
        id: 'user-' + Date.now(),
        sender: 'user',
        text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const handleResetChat = () => {
    setShowComplaintForm(false);
    setIsTyping(false);
    setMessages([makeWelcomeMessage()]);
  };

  const handleQuickAction = (actionId, skipUserMsg = false) => {
    setShowComplaintForm(false);

    if (actionId === 'payment') {
      if (!skipUserMsg) addUserMessage('I need help with a Mobile Money top-up.');
      addBotMessage(
        'How **Moolre Mobile Money** crediting works:\n\n' +
          '1. **Automatic Crediting:** Once you approve the MoMo prompt inside Moolre Checkout, tokens credit automatically within 10–30 seconds.\n' +
          '2. **Manual ID Verification:** If you already paid and your balance has not updated, copy your Transaction ID from the SMS receipt (e.g. `54875742`), open **Top Up** → select your pack → tap **Manual ID** and paste it.\n' +
          '3. **Still need help?** Submit a support ticket with your phone number & Transaction ID.',
        {
          cta: [
            ...(onOpenTopUp ? [{ label: 'Open Top Up Modal', action: 'topup', primary: true }] : []),
            { label: 'Submit Delayed Payment Ticket', action: 'complaint' },
            { label: 'Back to Topics', action: 'menu' },
          ],
        }
      );
    } else if (actionId === 'prediction') {
      if (!skipUserMsg) addUserMessage('How do CoinFlip & Mines Predictors work?');
      addBotMessage(
        'Your **FlipCord** account gives you access to both predictors using one shared token balance:\n\n' +
          '• **CoinFlip Predictor:** Link your 1win, SportyBet, or Betwinner ID once, then tap Predict for a HEAD/TAIL signal (**1 token per round**).\n' +
          '• **Mines Predictor:** Connect your session (1Win, Sportybet, Betwinner, Betway, or Bet9ja), pick Traps (1, 3, 5, or 7), choose 1–7 safe boxes (**1 token per box**), and tap PREDICT.\n\n' +
          `Your current shared balance is **${credits} tokens**.`,
        {
          cta: [
            ...(onOpenTopUp ? [{ label: 'Top Up Shared Tokens', action: 'topup', primary: true }] : []),
            { label: 'Back to Topics', action: 'menu' },
          ],
        }
      );
    } else if (actionId === 'pricing') {
      if (!skipUserMsg) addUserMessage('What are the official token packages?');
      const pkgLines = CREDIT_PACKAGES.map(
        (p) => `• **${p.label} Pack:** ${p.amount} Tokens — **₵${p.price} GHS**${p.popular ? ' (Best Value)' : ''}`
      ).join('\n');
      addBotMessage(
        `Official **FlipCord** Token Packages (usable on both CoinFlip & Mines):\n\n${pkgLines}\n\nProcessed via **Moolre Checkout** (MTN MoMo, Telecel Cash & AT Money).`,
        {
          cta: [
            ...(onOpenTopUp ? [{ label: 'Get Tokens Now', action: 'topup', primary: true }] : []),
            { label: 'Back to Topics', action: 'menu' },
          ],
        }
      );
    } else if (actionId === 'balance') {
      if (!skipUserMsg) addUserMessage('Check my token balance.');
      addBotMessage(
        user
          ? `Your shared account balance is **${credits} tokens** (usable on both CoinFlip & Mines).`
          : 'Sign in from the top bar to view your shared token balance.',
        {
          cta: [
            ...(onOpenTopUp ? [{ label: 'Top Up Tokens', action: 'topup', primary: true }] : []),
            { label: 'Verify a Payment', action: 'payment' },
          ],
        }
      );
    } else if (actionId === 'complaint') {
      if (!skipUserMsg) addUserMessage('I want to submit a support ticket.');
      setShowComplaintForm(true);
      addBotMessage('Fill out the form below and our team will review your request:', { delay: 120 });
    } else if (actionId === 'menu') {
      if (!skipUserMsg) addUserMessage('Main menu');
      addBotMessage('How else can we help?', { showActions: true, delay: 200 });
    } else if (actionId === 'topup') {
      setIsOpen(false);
      onOpenTopUp?.();
    }
  };

  const handleSendText = (e) => {
    e?.preventDefault();
    const query = inputText.trim();
    if (!query) return;

    setInputText('');
    addUserMessage(query);
    const lower = query.toLowerCase();

    if (/momo|pay|cedis|money|top\s?up|deposit|credit|moolre/.test(lower)) {
      handleQuickAction('payment', true);
    } else if (/predict|mine|coin|flip|how|safe|star|box/.test(lower)) {
      handleQuickAction('prediction', true);
    } else if (/price|cost|rate|package|pack|ghs/.test(lower)) {
      handleQuickAction('pricing', true);
    } else if (/balance|token/.test(lower)) {
      handleQuickAction('balance', true);
    } else if (/ticket|help|issue|fail|wrong|admin|support|complaint/.test(lower)) {
      handleQuickAction('complaint', true);
    } else {
      addBotMessage('Choose one of the topics below or submit a direct support ticket:', {
        showActions: true,
        delay: 280,
      });
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!ticketMessage.trim()) {
      setTicketError('Please describe your issue.');
      return;
    }

    setTicketError('');
    setIsSubmittingTicket(true);

    try {
      const contact = user?.email ? emailToPhone(user.email) : 'Guest';
      const res = await submitSupportTicket(supabase, {
        userId: user?.id || null,
        userContact: contact,
        category: ticketCategory,
        message: ticketMessage.trim(),
        referenceId: ticketPhone.trim(),
        phoneNumber: ticketPhone.trim() || contact,
      });

      setShowComplaintForm(false);
      setTicketMessage('');
      setTicketPhone('');

      addBotMessage(
        `Ticket submitted! 🎉\n\n• **Reference:** \`${res.ticket.id}\`\n• **Category:** ${ticketCategory}\n• **Status:** Open for Admin Review\n\nKeep your MoMo SMS reference handy if this is about a payment.`,
        { cta: [{ label: 'Back to Topics', action: 'menu' }] }
      );
    } catch {
      setTicketError('Could not submit ticket. Please try again.');
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-3 right-3 sm:bottom-4 sm:right-4 lg:bottom-6 lg:right-6 z-40 w-11 h-11 lg:w-auto lg:h-auto lg:px-4 lg:py-2.5 rounded-full bg-gradient-to-r from-yellow-500 to-amber-500 text-black text-xs font-black shadow-[0_8px_28px_rgba(234,179,8,0.35)] border border-yellow-300/40 flex items-center justify-center gap-2 active:scale-95 transition-transform"
          title="Open FlipCord Support"
          aria-label="Open FlipCord Support"
        >
          <span className="relative flex items-center justify-center">
            <MessageSquare className="w-4 h-4" />
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-yellow-500" />
          </span>
          <span className="hidden lg:inline">Support</span>
        </button>
      )}

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-0 right-0 sm:bottom-6 sm:right-6 z-[120] w-full sm:w-[400px] h-[100dvh] sm:h-[600px] sm:max-h-[84dvh] bg-[#111114] text-white border border-white/10 sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="h-1 bg-gradient-to-r from-transparent via-yellow-500/70 to-transparent shrink-0" />

            {/* Header */}
            <div className="px-4 py-3.5 border-b border-white/8 bg-[#15151a] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="relative w-9 h-9 rounded-xl bg-yellow-500/15 border border-yellow-500/30 text-yellow-400 flex items-center justify-center">
                  <Headphones className="w-4 h-4" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#15151a]" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-white leading-tight">
                    FlipCord Support
                  </h3>
                  <p className="text-[10px] text-emerald-400 font-medium">Online · Instant Help</p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleResetChat}
                  className="w-8 h-8 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 flex items-center justify-center transition-colors"
                  title="Reset chat"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-8 h-8 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 flex items-center justify-center transition-colors"
                  title="Close support"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3.5 bg-[#0b0b0e]">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-start gap-2 max-w-[90%]">
                    {msg.sender === 'bot' && (
                      <div className="w-6 h-6 rounded-lg bg-yellow-500/15 border border-yellow-500/25 text-yellow-400 flex items-center justify-center shrink-0 mt-1">
                        <Headphones className="w-3 h-3" />
                      </div>
                    )}
                    <div
                      className={`px-3.5 py-2.5 rounded-2xl text-xs ${
                        msg.sender === 'user'
                          ? 'bg-gradient-to-r from-yellow-500 to-amber-500 text-black font-semibold rounded-tr-xs'
                          : 'bg-[#16161c] border border-white/8 text-zinc-200 rounded-tl-xs'
                      }`}
                    >
                      {msg.sender === 'bot' ? (
                        <FormattedSupportText
                          content={msg.text}
                          onCopy={handleCopyCode}
                          copiedId={copiedId}
                        />
                      ) : (
                        <div className="whitespace-pre-wrap">{msg.text}</div>
                      )}

                      {msg.cta && (
                        <div className="mt-2.5 pt-2.5 border-t border-white/8 flex flex-col gap-1.5">
                          {msg.cta.map((c, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleQuickAction(c.action)}
                              className={`w-full text-left px-3 py-2 rounded-xl text-[11px] font-bold flex items-center justify-between transition-all ${
                                c.primary
                                  ? 'bg-gradient-to-r from-yellow-500 to-amber-500 text-black'
                                  : 'bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200'
                              }`}
                            >
                              <span>{c.label}</span>
                              <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <span className="text-[9px] text-zinc-600 mt-1 px-1">{msg.timestamp}</span>

                  {msg.showActions && (
                    <div className="mt-2 pl-8 w-full space-y-1.5">
                      {QUICK_ACTIONS.map((action) => {
                        const Icon = action.icon;
                        return (
                          <button
                            key={action.id}
                            type="button"
                            onClick={() => handleQuickAction(action.id)}
                            className="w-full text-left p-2.5 rounded-xl bg-[#16161c] hover:bg-[#1c1c24] border border-white/8 hover:border-yellow-500/35 transition-all flex items-center justify-between gap-2 group"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 flex items-center justify-center shrink-0">
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-white group-hover:text-yellow-300 truncate">
                                  {action.label}
                                </p>
                                <p className="text-[10px] text-zinc-500 truncate">{action.desc}</p>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-yellow-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}

              {isTyping && (
                <div className="flex items-center gap-2 pl-1">
                  <div className="w-6 h-6 rounded-lg bg-yellow-500/15 border border-yellow-500/25 text-yellow-400 flex items-center justify-center">
                    <Headphones className="w-3 h-3" />
                  </div>
                  <div className="px-3 py-2 rounded-2xl bg-[#16161c] border border-white/8 flex gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-bounce" />
                  </div>
                </div>
              )}

              {showComplaintForm && (
                <form
                  onSubmit={handleFormSubmit}
                  className="bg-[#16161c] border border-yellow-500/25 rounded-2xl p-3.5 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between border-b border-white/8 pb-2">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <LifeBuoy className="w-3.5 h-3.5 text-yellow-400" />
                      Submit Support Ticket
                    </span>
                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-yellow-500/15 text-yellow-400 uppercase">
                      Priority
                    </span>
                  </div>

                  {ticketError && (
                    <div className="flex items-center gap-1.5 text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-2.5 py-2 text-[11px]">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{ticketError}</span>
                    </div>
                  )}

                  <select
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-yellow-500/40"
                  >
                    <option value="Payment Issue">Delayed / Uncredited MoMo Payment</option>
                    <option value="CoinFlip Issue">CoinFlip Predictor Issue</option>
                    <option value="Mines Issue">Mines Predictor Issue</option>
                    <option value="Account / Login">Account / Login Issue</option>
                    <option value="Other">Other</option>
                  </select>

                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={ticketPhone}
                      onChange={(e) => setTicketPhone(e.target.value)}
                      placeholder="Phone number or MoMo TX ID (optional)"
                      className="w-full bg-black/40 border border-white/10 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-yellow-500/40"
                    />
                  </div>

                  <textarea
                    rows={3}
                    value={ticketMessage}
                    onChange={(e) => setTicketMessage(e.target.value)}
                    placeholder="Describe what happened..."
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-yellow-500/40 resize-none"
                    required
                  />

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={isSubmittingTicket}
                      className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <span>{isSubmittingTicket ? 'Submitting…' : 'Submit Ticket'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowComplaintForm(false)}
                      className="px-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-zinc-400 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Mini pills */}
            <div className="px-3 py-2 border-t border-white/8 bg-[#131318] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              {MINI_PILLS.map((p) => (
                <button
                  key={p.action}
                  type="button"
                  onClick={() => handleQuickAction(p.action)}
                  className="whitespace-nowrap px-2.5 py-1 rounded-full bg-white/5 hover:bg-yellow-500/15 border border-white/10 hover:border-yellow-500/30 text-[10px] font-semibold text-zinc-300 hover:text-yellow-300 shrink-0 transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSendText}
              className="px-3 py-2.5 border-t border-white/8 bg-[#15151a] flex items-center gap-2 shrink-0 safe-bottom"
            >
              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ask about payments, CoinFlip, or Mines..."
                className="flex-1 bg-black/40 border border-white/10 rounded-full px-3.5 py-2 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-yellow-500/40"
              />
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="w-9 h-9 rounded-full bg-gradient-to-r from-yellow-500 to-amber-500 text-black flex items-center justify-center shrink-0 disabled:opacity-40"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
