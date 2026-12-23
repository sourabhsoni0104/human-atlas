import {createRoot} from 'react-dom/client';
import Home from '../app/page';
import ErrorBoundary from './error-boundary';
import {registerServiceWorker} from './register-sw';
import '../app/globals.css';
createRoot(document.getElementById('root')!).render(<ErrorBoundary><Home/></ErrorBoundary>);
registerServiceWorker();
