import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from '../src/App.jsx';
import { JournalProvider } from '../src/context/JournalContext.jsx';
import '../src/index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter><JournalProvider><App /></JournalProvider></BrowserRouter>
);
