import React from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';

import { safeReturnUrl } from '../../lib/returnUrl';
import { isPermittedAdmin } from '../../lib/security/sessionIntegrity';

interface PublicOnlyRouteProps {
  children: React.ReactNode;
}

export const PublicOnlyRoute: React.FC<PublicOnlyRouteProps> = ({ children }) => {
  const currentUser = useAppStore(state => state.currentUser);
  const [params] = useSearchParams();
  if (!currentUser) return <>{children}</>;

  // Firebase can publish the session before the sign-in promise resolves.
  // Choose the destination here once, using the same check as AdminRoute.
  const admin = isPermittedAdmin(currentUser);
  const owner = currentUser.role === 'owner';
  const fallback = owner ? '/chu-tro' : admin ? '/admin' : '/';
  const target = safeReturnUrl(params.get('returnUrl') || params.get('next'));
  const allowed = target && target !== '/' &&
    (!/^\/(admin|quan-tri)(?:[/?#]|$)/i.test(target) || admin) &&
    (!/^\/chu-tro(?:[/?#]|$)/i.test(target) || owner);
  return <Navigate to={allowed ? target : fallback} replace />;
};
