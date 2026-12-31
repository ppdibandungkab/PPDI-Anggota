import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { FeedbackProvider } from './context/FeedbackContext';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <FeedbackProvider>
      <App />
    </FeedbackProvider>
  </AppErrorBoundary>
);
