import { createGameApp, type GameApp, type GameAppSnapshot } from './game/app.ts';

export interface InspectHandle {
  getSnapshot(): GameAppSnapshot;
  dispose(): void;
  enterPlay(): Promise<string>;
  leavePlay(): void;
}

declare global {
  interface Window {
    __ETHICS_OF_WAR_INSPECT__?: InspectHandle;
  }
}

const viewport = document.querySelector<HTMLElement>('#game-viewport');
if (!viewport) {
  throw new Error('Expected #game-viewport container element in index.html.');
}

let activeApp: GameApp | null = null;
let startGeneration = 0;

async function boot(container: HTMLElement): Promise<void> {
  const generation = ++startGeneration;
  activeApp?.dispose();
  activeApp = null;

  const app = await createGameApp({
    container,
    onRestartRequested: () => {
      void boot(container);
    },
  });

  if (generation !== startGeneration) {
    app.dispose();
    return;
  }

  activeApp = app;

  // Expose a read-only inspection handle only when explicitly requested via ?inspect=1.
  if (new URLSearchParams(window.location.search).get('inspect') === '1') {
    window.__ETHICS_OF_WAR_INSPECT__ = {
      getSnapshot: () => activeApp?.getSnapshot() ?? app.getSnapshot(),
      dispose: () => {
        activeApp?.dispose();
      },
      enterPlay: async () => (activeApp ? activeApp.enterPlay() : 'none'),
      leavePlay: () => {
        activeApp?.leavePlay();
      },
    };
  }
}

const handlePageHide = (): void => {
  activeApp?.dispose();
  activeApp = null;
};

window.addEventListener('pagehide', handlePageHide);

void boot(viewport);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    startGeneration++;
    window.removeEventListener('pagehide', handlePageHide);
    activeApp?.dispose();
    activeApp = null;
    delete window.__ETHICS_OF_WAR_INSPECT__;
  });
}
