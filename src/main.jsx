import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initializeStorage } from './storage';

initializeStorage().then(() => createRoot(document.getElementById('root')).render(<App/>));
