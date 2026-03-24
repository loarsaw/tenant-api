import { Tenant, User, ApiKey } from './index';

declare global {
  namespace Express {
    interface Request {
      tenant: Tenant;
      currentUser: User;
      apiKey: ApiKey;
    }
  }
}

export {};
