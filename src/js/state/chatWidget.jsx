import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";

export const chatHiddenAtom = atomWithStorage("ceo:chat:hidden", false, undefined, {
  getOnInit: true,
});

export const chatWidgetAtom = atom({
  enabled: false,
  open: false,
  loaded: false,
});
