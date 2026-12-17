import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { StockageService } from './stockage.service';

/** Ajoute le jeton de connexion du trésorier aux appels vers l'API privée. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(StockageService).session();
  if (session && req.url.startsWith('/api/') && !req.url.startsWith('/api/public/') && !req.url.startsWith('/api/auth/')) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${session.jeton}` } });
  }
  return next(req);
};
