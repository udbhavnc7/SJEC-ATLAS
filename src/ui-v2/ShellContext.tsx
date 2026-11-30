import { createContext, useContext, type ReactNode } from 'react';

const UiV2ShellContext = createContext(false);

export function UiV2ShellProvider({ children }: { children: ReactNode }) {
  return <UiV2ShellContext.Provider value>{children}</UiV2ShellContext.Provider>;
}

export function useUiV2Shell() {
  return useContext(UiV2ShellContext);
}
