import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PROTOTYPE_MODE } from '@/prototype/config';
import { loadRuntimeConfig, RuntimeConfigError } from '@/shared/config/runtime';
import { ConfigErrorScreen } from './ConfigErrorScreen';
import { AppProviders } from './providers';
import '@/shared/ui/styles.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');
const root = createRoot(container);

/** Real builds load config.json first (same artifact everywhere; only config differs). */
async function start() {
  if (!PROTOTYPE_MODE) {
    try {
      await loadRuntimeConfig();
    } catch (e) {
      root.render(
        <StrictMode>
          <ConfigErrorScreen
            message={e instanceof RuntimeConfigError ? e.message : 'config.json could not be loaded.'}
          />
        </StrictMode>,
      );
      return;
    }
  }
  root.render(
    <StrictMode>
      <AppProviders />
    </StrictMode>,
  );
}

void start();
