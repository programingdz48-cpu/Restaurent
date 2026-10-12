// Separated to fix Vite Fast Refresh HMR warning:
// "useApp export is incompatible" — hooks and components must be in separate files
import { useContext } from 'react';
import AppContext from './AppContext';

export const useApp = () => useContext(AppContext);
