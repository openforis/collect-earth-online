import React, { Suspense, lazy, memo, useEffect, useRef } from "react";
import { useAtom, useAtomValue } from "jotai";
import "../../css/chat-widget.css";
import conversationCss from "../../css/chat-conversation.css?inline";
import SvgIcon from "./svg/SvgIcon";
import { chatHiddenAtom, chatWidgetAtom } from "../state/chatWidget";
import { CHAT_ERROR_MESSAGE, CHAT_STATUS_ENDPOINT, askAssistant } from "../utils/chatAdapter";

// Deep Chat is large, so it only loads the first time the chat is opened.
const DeepChat = lazy(() => import("deep-chat-react").then((m) => ({ default: m.DeepChat })));

// Deep Chat adds a Google Fonts link for Inter to the page unless this inline style names a font.
const CHAT_STYLE = { fontFamily: "inherit" };

// resets the conversation whenever it re-renders.
const CONNECT = { handler: askAssistant };
const ERROR_MESSAGES = { displayServiceErrorMessages: true, overrides: { default: CHAT_ERROR_MESSAGE } };
const INTRO_MESSAGE = { text: "Hi! Ask me anything about using Collect Earth Online." };
const TEXT_INPUT = { placeholder: { text: "Ask a question…" } };

const focusInput = (chat) => chat?.focusInput?.();

// Memoised so opening and closing the panel never re-renders Deep Chat.
const ChatConversation = memo(({ chatRef }) => (
  <Suspense fallback={<p className="ceo-chat-loading">Loading…</p>}>
    <DeepChat
      ref={chatRef}
      auxiliaryStyle={conversationCss}
      connect={CONNECT}
      errorMessages={ERROR_MESSAGES}
      introMessage={INTRO_MESSAGE}
      onComponentRender={focusInput}
      style={CHAT_STYLE}
      textInput={TEXT_INPUT}
    />
  </Suspense>
));

const ChatWidget = ({ placement }) => {
  const [{ enabled, open, loaded }, setState] = useAtom(chatWidgetAtom);
  const hidden = useAtomValue(chatHiddenAtom);
  const launcherRef = useRef(null);
  const chatRef = useRef(null);

  const setEnabled = (isEnabled) => setState((s) => ({ ...s, enabled: isEnabled }));
  const openChat = () => setState((s) => ({ ...s, open: true, loaded: true }));
  const closeChat = () => {
    setState((s) => ({ ...s, open: false }));
    launcherRef.current?.focus();
  };

  useEffect(() => {
    fetch(CHAT_STATUS_ENDPOINT)
      .then((response) => (response.ok ? response.json() : {}))
      .then((data) => setEnabled(data?.enabled === true))
      .catch(() => setEnabled(false));
  }, []);

  useEffect(() => {
    const closeOnEscape = (e) => e.key === "Escape" && closeChat();
    if (open) document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  useEffect(() => {
    if (open) focusInput(chatRef.current);
  }, [open]);

  const className = ["ceo-chat", placement === "raised" && "ceo-chat--raised", open && "ceo-chat--open"]
    .filter(Boolean)
    .join(" ");

  return enabled && (
    <div className={className} hidden={hidden}>
      <section aria-label="CEO Assistant" className="ceo-chat-panel" hidden={!open} id="ceo-chat-panel" role="dialog">
        <header className="ceo-chat-header">
          <div>
            <h2>CEO Assistant</h2>
            <p>Answers from the Collect Earth Online docs and blog</p>
          </div>
          <button aria-label="Close chat" className="ceo-chat-close" onClick={closeChat} type="button">
            <SvgIcon icon="close" size="1.25rem" />
          </button>
        </header>
        <div className="ceo-chat-body">
          {loaded && <ChatConversation chatRef={chatRef} />}
        </div>
      </section>
      <button
        ref={launcherRef}
        aria-controls="ceo-chat-panel"
        aria-expanded={open}
        aria-label={open ? "Close chat" : "Open chat"}
        className="ceo-chat-launcher"
        onClick={open ? closeChat : openChat}
        type="button"
      >
        {open ? <SvgIcon icon="close" size="1.5rem" /> : <SvgIcon icon="chat" size="1.625rem" />}
      </button>
    </div>
  );
};

// Navbar item that shows or hides the chat bubble on every page.
export const ChatToggleNavItem = () => {
  const [{ enabled }, setState] = useAtom(chatWidgetAtom);
  const [hidden, setHidden] = useAtom(chatHiddenAtom);
  const toggle = () => {
    setHidden(!hidden);
    setState((s) => ({ ...s, open: false }));
  };

  return enabled && (
    <li className="nav-item ceo-chat-toggle">
      <button className="nav-link border-0 bg-transparent" onClick={toggle} type="button">
        {hidden ? "Show chatbot" : "Hide chatbot"}
      </button>
    </li>
  );
};

export default ChatWidget;
