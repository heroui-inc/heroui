import {useIsMounted} from "./use-is-mounted";

// The agent SDK uses randomUUID on mount and subtle.digest for session storage.
// Both can be missing on HTTP previews. Wait for hydration to check the browser.
export function useDocsAgentAvailable(): boolean {
  const mounted = useIsMounted();

  return (
    mounted &&
    typeof window.crypto?.randomUUID === "function" &&
    typeof window.crypto?.subtle?.digest === "function"
  );
}
