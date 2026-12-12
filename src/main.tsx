import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {
  initEdgeToEdgeSafeAreas,
  initNativeSplashFailsafe,
} from './services/nativeBridge';

initNativeSplashFailsafe(2500);
void initEdgeToEdgeSafeAreas();

createRoot(document.getElementById('root')!).render(<App />);
