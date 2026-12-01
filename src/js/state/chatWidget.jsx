import { atom } from 'jotai';
import { getPreference } from '../utils/preferences';

export const CHAT_HIDDEN_PREFERENCE = "chat:hidden";

export const chatWidgetAtom = atom({
  enabled: false,
  hidden: getPreference(CHAT_HIDDEN_PREFERENCE) === "true", // set by the navbar's Show/Hide chatbot button
  open: false,
  loaded: false,
});
