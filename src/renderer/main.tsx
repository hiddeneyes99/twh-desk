import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/mulish/600.css';
import '@fontsource/mulish/700.css';
import '@fontsource/mulish/800.css';
import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/instrument-sans/700.css';
import '@fontsource/spline-sans-mono/400.css';
import '@fontsource/spline-sans-mono/500.css';
import 'material-symbols/outlined.css';
import { App } from './App';
import { DesktopWidgetHost } from './components/widgets/DesktopWidgetHost';
import { SettingsProvider } from './contexts/SettingsContext';
import './styles.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root container #root not found');
}

const widgetId = new URLSearchParams(window.location.search).get('widgetId');

createRoot(rootEl).render(
  <StrictMode>
    {widgetId ? (
      <DesktopWidgetHost widgetId={widgetId} />
    ) : (
      <SettingsProvider>
        <App />
      </SettingsProvider>
    )}
  </StrictMode>
);
