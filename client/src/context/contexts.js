import { createContext } from 'react';

// The context objects live in their own file so the provider files export only components.
export const AuthContext = createContext(null);
export const ToastContext = createContext(null);
