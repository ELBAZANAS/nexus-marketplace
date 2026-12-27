import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
const Website =
  document.documentElement.dataset.site === 'shop'
    ? lazy(() => import('./shop/Shop'))
    : lazy(() => import('./App'));
import './index.css';
import './storefront.css';
import './motion.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense
      fallback={
        <div className="loading-site" role="status">
          Nexus
        </div>
      }
    >
      <Website />
    </Suspense>
  </StrictMode>,
);
