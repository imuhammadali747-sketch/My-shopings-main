import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import '../../location-selector.js';

import '../../design-tokens.css';
import '../../nav.css';
import '../../style.css';
import '../../storefront.css';
import '../../footer.css';
import '../../scroll-reveal.css';
import '../../Mahsulotlar/mahsulotlar.css';
import '../../Xizmatlar/xizmatlar.css';
import '../../Biz haqimizda/bizhaqimizda.css';
import '../../Bog\'lanish/bog\'lanish.css';
import '../../shorts.css';
import '../../posts.css';
import './design-system.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
